package facebook

import (
	"context"
	"encoding/json"
	"fmt"
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"gemini-tts-studio/go/internal/httpjson"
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

func (h *Handler) exchangeFacebookUserToken(ctx context.Context, appID, appSecret, userToken string) (string, int64, bool, string) {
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

	endpoint := fmt.Sprintf("%s/oauth/access_token?%s", h.fbGraphRoot(), params.Encode())
	data, _, err := h.fbDoJSON(ctx, http.MethodGet, endpoint, nil)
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

func (h *Handler) discoverFacebookPages(ctx context.Context, appID, appSecret, userToken string) ([]DiscoveredFacebookPage, bool, int64, string, error) {
	appID = db.FirstNonEmpty(appID, h.cfg.Facebook.AppID)
	appSecret = db.FirstNonEmpty(appSecret, h.cfg.Facebook.AppSecret)
	userToken = db.FirstNonEmpty(userToken, h.cfg.Facebook.UserAccessToken)

	if userToken == "" {
		return nil, false, 0, "", fmt.Errorf("Set FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, and FACEBOOK_USER_ACCESS_TOKEN in .env (or paste a User Access Token)")
	}

	effectiveToken, expiresIn, exchanged, exchangeWarning := h.exchangeFacebookUserToken(ctx, appID, appSecret, userToken)

	params := url.Values{}
	params.Set("fields", "id,name,username,category,access_token,fan_count,picture{url}")
	params.Set("limit", "100")
	params.Set("access_token", effectiveToken)

	endpoint := fmt.Sprintf("%s/me/accounts?%s", h.fbGraphRoot(), params.Encode())
	data, _, err := h.fbDoJSON(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, exchanged, expiresIn, exchangeWarning, err
	}

	existingByPageID := map[string]db.SocialDestination{}
	if h.socialDB != nil {
		if dests, err := h.socialDB.ListDestinations(); err == nil {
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

func (h *Handler) handleFacebookDiscoverPages(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AppID           string `json:"appId"`
		AppSecret       string `json:"appSecret"`
		UserAccessToken string `json:"userAccessToken"`
	}
	if r.Body != nil {
		_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req)
	}

	pages, exchanged, expiresIn, warning, err := h.discoverFacebookPages(r.Context(), req.AppID, req.AppSecret, req.UserAccessToken)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":              true,
		"exchanged":       exchanged,
		"expiresIn":       expiresIn,
		"exchangeWarning": warning,
		"hasEnvConfig":    h.cfg.Facebook.AppID != "" && h.cfg.Facebook.AppSecret != "" && h.cfg.Facebook.UserAccessToken != "",
		"pages":           pages,
	})
}

func (h *Handler) handleFacebookSyncPages(w http.ResponseWriter, r *http.Request) {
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
		discovered, _, _, _, err := h.discoverFacebookPages(r.Context(), req.AppID, req.AppSecret, req.UserAccessToken)
		if err != nil {
			httpjson.Error(w, http.StatusBadRequest, err.Error())
			return
		}
		pages = discovered
	}
	if len(pages) == 0 {
		httpjson.Error(w, http.StatusBadRequest, "No Facebook Pages found for this User Access Token. Check that your Page is selected in Graph API Explorer.")
		return
	}

	existingByPageID := map[string]db.SocialDestination{}
	if dests, err := h.socialDB.ListDestinations(); err == nil {
		for _, d := range dests {
			if d.Platform == "facebook" && strings.TrimSpace(d.AccountIdentifier) != "" {
				existingByPageID[strings.TrimSpace(d.AccountIdentifier)] = d
			}
		}
	}

	now := time.Now().UTC().Format(time.RFC3339)
	synced := make([]db.SocialDestination, 0, len(pages))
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
		enc, err := h.cipher.EncryptMap(creds)
		if err != nil {
			httpjson.Error(w, http.StatusInternalServerError, "Failed to encrypt Page token: "+err.Error())
			return
		}

		destID := db.NewShortID("dest")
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

		dest := db.SocialDestination{
			ID:                 destID,
			Platform:           "facebook",
			Name:               name,
			Handle:             handle,
			AccountIdentifier:  pid,
			EncryptedCreds:     enc,
			HasCredentials:     true,
			CredentialHint:     crypto.MaskSecret(tok),
			Enabled:            true,
			Status:             "connected",
			PermissionsSummary: "Synced from Facebook Graph API (never-expiring Page token · AES-256-GCM encrypted)",
			LastCheckedAt:      now,
			LastError:          "",
			CreatedAt:          createdAt,
			UpdatedAt:          now,
		}
		if err := h.socialDB.UpsertDestination(dest); err != nil {
			httpjson.Error(w, http.StatusInternalServerError, err.Error())
			return
		}
		_ = h.socialDB.InsertLog(db.PublishLogEntry{
			Platform:        "facebook",
			DestinationID:   dest.ID,
			DestinationName: dest.Name,
			Action:          "account_sync",
			Status:          "ok",
			Detail:          fmt.Sprintf("Synced Facebook Page %s (%s) with encrypted never-expiring token", dest.Name, pid),
		})
		dest.Credentials = creds
		dest.EncryptionSource = h.cipher.Source()
		synced = append(synced, dest)
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"ok":           true,
		"syncedCount":  len(synced),
		"destinations": synced,
	})
}
