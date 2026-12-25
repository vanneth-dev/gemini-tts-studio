package hub

import (
	"gemini-tts-studio/go/internal/crypto"
	"gemini-tts-studio/go/internal/db"
	"log"
	"time"
)

func (h *Handler) SeedEnvDestinations() {
	if h.socialDB == nil || !h.socialDB.Ready() {
		return
	}
	existing, err := h.socialDB.ListDestinations()
	if err != nil || len(existing) > 0 {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if h.cfg.Facebook.PageID != "" && h.cfg.Facebook.PageAccessToken != "" {
		enc, err := h.cipher.EncryptMap(map[string]string{
			"pageId":      h.cfg.Facebook.PageID,
			"accessToken": h.cfg.Facebook.PageAccessToken,
		})
		if err == nil {
			_ = h.socialDB.UpsertDestination(db.SocialDestination{
				ID:                 "dest_fb_env",
				Platform:           "facebook",
				Name:               "Facebook Page (.env)",
				Handle:             h.cfg.Facebook.PageID,
				AccountIdentifier:  h.cfg.Facebook.PageID,
				EncryptedCreds:     enc,
				HasCredentials:     true,
				CredentialHint:     crypto.MaskSecret(h.cfg.Facebook.PageAccessToken),
				Enabled:            true,
				Status:             "unverified",
				PermissionsSummary: "Loaded from .env (click Check to verify)",
				CreatedAt:          now,
				UpdatedAt:          now,
			})
		}
	}
	if h.cfg.YouTube.ClientID != "" && h.cfg.YouTube.ClientSecret != "" && h.cfg.YouTube.RefreshToken != "" {
		enc, err := h.cipher.EncryptMap(map[string]string{
			"clientId":     h.cfg.YouTube.ClientID,
			"clientSecret": h.cfg.YouTube.ClientSecret,
			"refreshToken": h.cfg.YouTube.RefreshToken,
		})
		if err == nil {
			_ = h.socialDB.UpsertDestination(db.SocialDestination{
				ID:                 "dest_yt_env",
				Platform:           "youtube",
				Name:               "YouTube Channel (.env)",
				Handle:             "mine",
				AccountIdentifier:  "mine",
				EncryptedCreds:     enc,
				HasCredentials:     true,
				CredentialHint:     crypto.MaskSecret(h.cfg.YouTube.RefreshToken),
				Enabled:            true,
				Status:             "unverified",
				PermissionsSummary: "Loaded from .env (click Check to verify)",
				CreatedAt:          now,
				UpdatedAt:          now,
			})
		}
	}
}

// reencryptLegacyDestinations automatically re-encrypts any SQLite destination rows
// that were encrypted with the legacy studio/.secret.key using the active STUDIO_ENCRYPTION_KEY.
func (h *Handler) ReencryptLegacyDestinations() {
	if h.socialDB == nil || !h.socialDB.Ready() || h.cipher == nil {
		return
	}
	dests, err := h.socialDB.ListDestinations()
	if err != nil {
		return
	}
	migrated := 0
	for _, d := range dests {
		if !h.cipher.NeedsMigration(d.EncryptedCreds) {
			continue
		}
		creds, err := h.cipher.DecryptMap(d.EncryptedCreds)
		if err != nil {
			continue
		}
		newEnc, err := h.cipher.EncryptMap(creds)
		if err != nil {
			continue
		}
		d.EncryptedCreds = newEnc
		if err := h.socialDB.UpsertDestination(d); err == nil {
			migrated++
		}
	}
	if migrated > 0 {
		log.Printf("Re-encrypted %d destination credential record(s) in studio/studio.db with STUDIO_ENCRYPTION_KEY (.env)", migrated)
	}
}

// --- Destinations CRUD ---
