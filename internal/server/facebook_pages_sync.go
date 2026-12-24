package server

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type DiscoveredFacebookPage struct {
	ID               string `json:"id"`
	Name             string `json:"name"`
	Username         string `json:"username,omitempty"`
	Category         string `json:"category,omitempty"`
	AccessToken      string `json:"accessToken"`
	FanCount         int64  `json:"fanCount,omitempty"`
	PictureURL       string `json:"pictureUrl,omitempty"`
	AlreadyConnected bool   `json:"alreadyConnected"`
	DestinationID    string `json:"destinationId,omitempty"`
}

func (s *Server) exchangeFacebookUserToken(ctx context.Context, appID, appSecret, userToken string) (string, int64, bool, string) {
	appID = strings.TrimSpace(appID)
	appSecret = strings.TrimSpace(appSecret)
	userToken = strings.TrimSpace(userToken)
	if userToken == "" {
		return "", 0, false, "FACEBOOK_USER_ACCESS_TOKEN is empty"
	}
	if appID == "" || appSecret == "" {
		return userToken, 0, false, "FACEBOOK_APP_ID or FACEBOOK_APP_SECRET missing; using token directly without exchange"
	}

	params := url.Values{}
	params.Set("grant_type", "fb_exchange_token")
	params.Set("client_id", appID)
	params.Set("client_secret", appSecret)
	params.Set("fb_exchange_token", userToken)

	endpoint := fmt.Sprintf("%s/oauth/access_token?%s", s.fbGraphRoot(), params.Encode())
	data, _, err := s.fbDoJSON(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return userToken, 0, false, err.Error()
	}
	exchangedToken, _ := data["access_token"].(string)
	if strings.TrimSpace(exchangedToken) == "" {
		return userToken, 0, false, "Facebook token exchange did not return access_token"
	}
	var expiresIn int64
	if v, ok := data["expires_in"].(float64); ok {
		expiresIn = int64(v)
	}
	return strings.TrimSpace(exchangedToken), expiresIn, true, ""
}

func (s *Server) discoverFacebookPages(ctx context.Context, appID, appSecret, userToken string) ([]DiscoveredFacebookPage, bool, int64, string, error) {
	appID = firstNonEmpty(appID, s.cfg.Facebook.AppID)
	appSecret = firstNonEmpty(appSecret, s.cfg.Facebook.AppSecret)
	userToken = firstNonEmpty(userToken, s.cfg.Facebook.UserAccessToken)

	if userToken == "" {
		return nil, false, 0, "", fmt.Errorf("Set FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, and FACEBOOK_USER_ACCESS_TOKEN in .env (or paste a User Access Token)")
	}

	effectiveToken, expiresIn, exchanged, exchangeWarning := s.exchangeFacebookUserToken(ctx, appID, appSecret, userToken)

	params := url.Values{}
	params.Set("fields", "id,name,username,category,access_token,fan_count,picture{url}")
	params.Set("limit", "100")
	params.Set("access_token", effectiveToken)

	endpoint := fmt.Sprintf("%s/me/accounts?%s", s.fbGraphRoot(), params.Encode())
	data, _, err := s.fbDoJSON(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, exchanged, expiresIn, exchangeWarning, err
	}

	existingByPageID := map[string]SocialDestination{}
	if s.socialDB != nil {
		if dests, err := s.socialDB.ListDestinations(); err == nil {
			for _, d := range dests {
				if d.Platform == "facebook" && strings.TrimSpace(d.AccountIdentifier) != "" {
					existingByPageID[strings.TrimSpace(d.AccountIdentifier)] = d
				}
			}
		}
	}

	rawList, _ := data["data"].([]any)
	pages := make([]DiscoveredFacebookPage, 0, len(rawList))
	for _, raw := range rawList {
		m, _ := raw.(map[string]any)
		pid, _ := m["id"].(string)
		name, _ := m["name"].(string)
		tok, _ := m["access_token"].(string)
		if strings.TrimSpace(pid) == "" {
			continue
		}
		username, _ := m["username"].(string)
		category, _ := m["category"].(string)
		var fanCount int64
		if fc, ok := m["fan_count"].(float64); ok {
			fanCount = int64(fc)
		}
		var picURL string
		if pic, ok := m["picture"].(map[string]any); ok {
			if pd, ok := pic["data"].(map[string]any); ok {
				picURL, _ = pd["url"].(string)
			}
		}
		existing, already := existingByPageID[strings.TrimSpace(pid)]
		pages = append(pages, DiscoveredFacebookPage{
			ID:               strings.TrimSpace(pid),
			Name:             strings.TrimSpace(name),
			Username:         strings.TrimSpace(username),
			Category:         strings.TrimSpace(category),
			AccessToken:      strings.TrimSpace(tok),
			FanCount:         fanCount,
			PictureURL:       strings.TrimSpace(picURL),
			AlreadyConnected: already,
			DestinationID:    existing.ID,
		})
	}
	return pages, exchanged, expiresIn, exchangeWarning, nil
}

func (s *Server) handleFacebookDiscoverPages(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AppID           string `json:"appId"`
		AppSecret       string `json:"appSecret"`
		UserAccessToken string `json:"userAccessToken"`
	}
	if r.Body != nil {
		_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req)
	}

	pages, exchanged, expiresIn, warning, err := s.discoverFacebookPages(r.Context(), req.AppID, req.AppSecret, req.UserAccessToken)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":              true,
		"exchanged":       exchanged,
		"expiresIn":       expiresIn,
		"exchangeWarning": warning,
		"hasEnvConfig":    s.cfg.Facebook.AppID != "" && s.cfg.Facebook.AppSecret != "" && s.cfg.Facebook.UserAccessToken != "",
		"pages":           pages,
	})
}

func (s *Server) handleFacebookSyncPages(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AppID           string                   `json:"appId"`
		AppSecret       string                   `json:"appSecret"`
		UserAccessToken string                   `json:"userAccessToken"`
		Pages           []DiscoveredFacebookPage `json:"pages"`
	}
	if r.Body != nil {
		_ = json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req)
	}

	pages := req.Pages
	if len(pages) == 0 {
		discovered, _, _, _, err := s.discoverFacebookPages(r.Context(), req.AppID, req.AppSecret, req.UserAccessToken)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		pages = discovered
	}
	if len(pages) == 0 {
		writeError(w, http.StatusBadRequest, "No Facebook Pages found for this User Access Token. Check that your Page is selected in Graph API Explorer.")
		return
	}

	existingByPageID := map[string]SocialDestination{}
	if dests, err := s.socialDB.ListDestinations(); err == nil {
		for _, d := range dests {
			if d.Platform == "facebook" && strings.TrimSpace(d.AccountIdentifier) != "" {
				existingByPageID[strings.TrimSpace(d.AccountIdentifier)] = d
			}
		}
	}

	now := time.Now().UTC().Format(time.RFC3339)
	synced := make([]SocialDestination, 0, len(pages))
	for _, p := range pages {
		pid := strings.TrimSpace(p.ID)
		tok := strings.TrimSpace(p.AccessToken)
		if pid == "" || tok == "" {
			continue
		}
		creds := map[string]string{
			"pageId":      pid,
			"accessToken": tok,
		}
		enc, err := s.cipher.EncryptMap(creds)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to encrypt Page token: "+err.Error())
			return
		}

		destID := newShortID("dest")
		createdAt := now
		if ex, ok := existingByPageID[pid]; ok {
			destID = ex.ID
			if ex.CreatedAt != "" {
				createdAt = ex.CreatedAt
			}
		}
		handle := strings.TrimSpace(p.Username)
		if handle != "" && !strings.HasPrefix(handle, "@") {
			handle = "@" + handle
		}
		if handle == "" {
			handle = pid
		}
		name := strings.TrimSpace(p.Name)
		if name == "" {
			name = "Facebook Page " + pid
		}

		dest := SocialDestination{
			ID:                 destID,
			Platform:           "facebook",
			Name:               name,
			Handle:             handle,
			AccountIdentifier:  pid,
			EncryptedCreds:     enc,
			HasCredentials:     true,
			CredentialHint:     maskSecret(tok),
			Enabled:            true,
			Status:             "connected",
			PermissionsSummary: "Synced from Facebook Graph API (never-expiring Page token · AES-256-GCM encrypted)",
			LastCheckedAt:      now,
			LastError:          "",
			CreatedAt:          createdAt,
			UpdatedAt:          now,
		}
		if err := s.socialDB.UpsertDestination(dest); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		_ = s.socialDB.InsertLog(PublishLogEntry{
			Platform:        "facebook",
			DestinationID:   dest.ID,
			DestinationName: dest.Name,
			Action:          "account_sync",
			Status:          "ok",
			Detail:          fmt.Sprintf("Synced Facebook Page %s (%s) with encrypted never-expiring token", dest.Name, pid),
		})
		dest.Credentials = creds
		dest.EncryptionSource = s.cipher.Source()
		synced = append(synced, dest)
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           true,
		"syncedCount":  len(synced),
		"destinations": synced,
	})
}
