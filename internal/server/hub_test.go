package server

import (
	"path/filepath"
	"testing"
	"time"
)

func TestHubCipherAndSQLite(t *testing.T) {
	tmp := t.TempDir()

	// 1. Verify AES-256-GCM encryption/decryption roundtrip
	cipher := newTokenCipher(tmp)
	orig := map[string]string{
		"pageId":      "1234567890",
		"accessToken": "EAAG_secret_test_token_value",
	}
	enc, err := cipher.EncryptMap(orig)
	if err != nil {
		t.Fatalf("EncryptMap failed: %v", err)
	}
	if enc == "" || enc == orig["accessToken"] {
		t.Fatalf("expected encrypted payload, got %q", enc)
	}
	dec, err := cipher.DecryptMap(enc)
	if err != nil {
		t.Fatalf("DecryptMap failed: %v", err)
	}
	if dec["pageId"] != orig["pageId"] || dec["accessToken"] != orig["accessToken"] {
		t.Fatalf("decrypted map mismatch: got %+v, want %+v", dec, orig)
	}

	// 2. Verify SQLite hub schema, destinations, groups, campaigns & independent jobs
	db := newSocialDB(filepath.Join(tmp, "studio.db"))
	if !db.ready {
		t.Skip("sqlite3 binary unavailable in test environment")
	}
	db.InitHubSchema()

	destA := SocialDestination{
		ID:                "dest_fb_a",
		Platform:          "facebook",
		Name:              "Khmer Tech Page A",
		AccountIdentifier: "111",
		EncryptedCreds:    enc,
		Enabled:           true,
		Status:            "connected",
	}
	destB := SocialDestination{
		ID:                "dest_tg_a",
		Platform:          "telegram",
		Name:              "Khmer Dev Channel",
		AccountIdentifier: "@khmerdev",
		EncryptedCreds:    enc,
		Enabled:           true,
		Status:            "connected",
	}
	if err := db.UpsertDestination(destA); err != nil {
		t.Fatalf("UpsertDestination A: %v", err)
	}
	if err := db.UpsertDestination(destB); err != nil {
		t.Fatalf("UpsertDestination B: %v", err)
	}

	dests, err := db.ListDestinations()
	if err != nil || len(dests) != 2 {
		t.Fatalf("expected 2 destinations, got %d (err=%v)", len(dests), err)
	}

	grp := DestinationGroup{
		ID:             "grp_all",
		Name:           "Cambodia Core",
		DestinationIDs: []string{destA.ID, destB.ID},
		IsFavorite:     true,
	}
	if err := db.UpsertDestinationGroup(grp); err != nil {
		t.Fatalf("UpsertDestinationGroup: %v", err)
	}
	groups, err := db.ListDestinationGroups()
	if err != nil || len(groups) != 1 || len(groups[0].DestinationIDs) != 2 {
		t.Fatalf("unexpected groups: %+v (err=%v)", groups, err)
	}

	camp := PublishCampaign{
		ID:             "cmp_test1",
		ProjectSlug:    "redis-caching-kh",
		Title:          "Redis Caching",
		BaseCaption:    "Caption",
		UseThumbnail:   true,
		Timezone:       "Asia/Phnom_Penh",
		ApprovalStatus: "approved",
		Status:         "pending",
	}
	jobs := []CampaignJob{
		{ID: "job_1", CampaignID: camp.ID, DestinationID: destA.ID, Platform: "facebook", DestinationName: destA.Name, IdempotencyKey: "cmp_test1:dest_fb_a", Status: "published", RemotePostID: "fb_999"},
		{ID: "job_2", CampaignID: camp.ID, DestinationID: destB.ID, Platform: "telegram", DestinationName: destB.Name, IdempotencyKey: "cmp_test1:dest_tg_a", Status: "failed", ErrorMessage: "timeout"},
	}
	if err := db.CreateCampaignWithJobs(camp, jobs); err != nil {
		t.Fatalf("CreateCampaignWithJobs: %v", err)
	}
	if err := db.RecomputeCampaignStatus(camp.ID); err != nil {
		t.Fatalf("RecomputeCampaignStatus: %v", err)
	}
	camps, err := db.ListCampaigns(10)
	if err != nil || len(camps) != 1 {
		t.Fatalf("expected 1 campaign, got %d (err=%v)", len(camps), err)
	}
	if camps[0].Status != "partial_failed" {
		t.Fatalf("expected partial_failed when 1 published & 1 failed, got %s", camps[0].Status)
	}

	// 3. Verify SQLite audit logs (InsertLog + SearchLogs filtering)
	db.InsertLog(PublishLogEntry{
		Platform:        "facebook",
		Action:          "publish_reel",
		ProjectSlug:     "redis-caching-kh",
		DestinationID:   destA.ID,
		DestinationName: destA.Name,
		RemoteID:        "fb_999",
		Title:           "Redis Caching",
		Status:          "ok",
		Detail:          "Published successfully",
	})
	db.InsertLog(PublishLogEntry{
		Platform:        "telegram",
		Action:          "publish_video",
		ProjectSlug:     "redis-caching-kh",
		DestinationID:   destB.ID,
		DestinationName: destB.Name,
		Title:           "Redis Caching",
		Status:          "error",
		ErrorMessage:    "timeout waiting for Telegram API",
	})

	allLogs, err := db.SearchLogs("", "", "", "", 50)
	if err != nil || len(allLogs) != 2 {
		t.Fatalf("expected 2 audit logs, got %d (err=%v)", len(allLogs), err)
	}
	errLogs, err := db.SearchLogs("timeout", "telegram", "publish", "error", 50)
	if err != nil || len(errLogs) != 1 || errLogs[0].DestinationName != destB.Name {
		t.Fatalf("expected 1 filtered error log, got %+v (err=%v)", errLogs, err)
	}

	// 4. Verify scheduled campaign edit & delete
	if err := db.UpdateCampaignContent(camp.ID, "Updated Title", "Updated Caption", "", "2026-12-30T12:30:00Z"); err != nil {
		t.Fatalf("UpdateCampaignContent: %v", err)
	}
	afterUpdate, err := db.ListCampaigns(10)
	if err != nil || len(afterUpdate) != 1 || afterUpdate[0].Title != "Updated Title" || afterUpdate[0].BaseCaption != "Updated Caption" {
		t.Fatalf("campaign update did not persist: %+v (err=%v)", afterUpdate, err)
	}
	if err := db.DeleteCampaign(camp.ID); err != nil {
		t.Fatalf("DeleteCampaign: %v", err)
	}
	afterDel, err := db.ListCampaigns(10)
	if err != nil || len(afterDel) != 0 {
		t.Fatalf("expected 0 campaigns after delete, got %d (err=%v)", len(afterDel), err)
	}

	// 5. Verify persistent Cambodia AI research_topics table
	db.InitResearchSchema()
	if err := db.InsertResearchTopics([]SavedResearchTopic{
		{
			ID:              "top_test1",
			Niche:           "Khmer Tech",
			TitleKhmer:      "តេស្តប្រធានបទ AI កម្ពុជា",
			Category:        "AI",
			HookKhmer:       "Hook ៣ វិនាទី",
			Summary:         "Grounded summary",
			RecommendedSlot: "19:30 ICT",
			SuggestedStyle:  "coding-tutorial",
			WhyCambodia:     "High relevance in Phnom Penh",
			SourceURLs:      []string{"https://developers.google.com"},
			RelevanceScore:  95,
			Status:          "new",
			SourceModel:     "gemini-3.5-flash-lite+google_search",
		},
	}); err != nil {
		t.Fatalf("InsertResearchTopics: %v", err)
	}
	savedTopics, err := db.ListResearchTopics(10)
	if err != nil || len(savedTopics) != 1 || savedTopics[0].RelevanceScore != 95 || len(savedTopics[0].SourceURLs) != 1 {
		t.Fatalf("unexpected saved topics: %+v (err=%v)", savedTopics, err)
	}
	if err := db.UpdateResearchTopicStatus("top_test1", "saved"); err != nil {
		t.Fatalf("UpdateResearchTopicStatus: %v", err)
	}
	afterTopicStatus, err := db.ListResearchTopics(10)
	if err != nil || len(afterTopicStatus) != 1 || afterTopicStatus[0].Status != "saved" {
		t.Fatalf("expected topic status 'saved', got %+v (err=%v)", afterTopicStatus, err)
	}
}

func TestMMOPostParserAndICTSlots(t *testing.T) {
	raw := "Title: C++ Arrays Part 10 #Shorts\nFirst Comment: Comment យល់ច្បាស់!\nLearn C++ arrays fast.\n#KhmerDev"
	title, cap, fc := parsePostTxtBackend(raw, "fallback")
	if title != "C++ Arrays Part 10 #Shorts" || fc != "Comment យល់ច្បាស់!" || cap == "" {
		t.Fatalf("unexpected parsePostTxtBackend result: title=%q cap=%q fc=%q", title, cap, fc)
	}

	ict := time.FixedZone("ICT", 7*3600)
	now := time.Date(2026, 12, 24, 10, 0, 0, 0, ict)
	occupied := []time.Time{time.Date(2026, 12, 24, 12, 0, 0, 0, ict).UTC()}
	slots := computeNextICTSlots(3, []string{"12:00", "19:30"}, occupied, now)
	if len(slots) != 3 {
		t.Fatalf("expected 3 slots, got %d", len(slots))
	}
	if slots[0].In(ict).Format("2006-01-02 15:04") != "2026-12-24 19:30" {
		t.Fatalf("expected first open slot to skip occupied 12:00 and pick 19:30, got %s", slots[0].In(ict).Format("2006-01-02 15:04"))
	}
	if slots[1].In(ict).Format("2006-01-02 15:04") != "2026-12-25 12:00" {
		t.Fatalf("expected second open slot on Dec 25 12:00, got %s", slots[1].In(ict).Format("2006-01-02 15:04"))
	}
}

func TestEnvKeyEncryptionAndLegacyMigration(t *testing.T) {
	tmp := t.TempDir()

	// 1. Encrypt with legacy studio/.secret.key (no STUDIO_ENCRYPTION_KEY in env)
	t.Setenv("STUDIO_ENCRYPTION_KEY", "")
	legacyCipher := newTokenCipher(tmp)
	if legacyCipher.Source() != "file" {
		t.Fatalf("expected file source when env key unset, got %q", legacyCipher.Source())
	}
	orig := map[string]string{
		"clientId":     "123.apps.googleusercontent.com",
		"clientSecret": "GOCSPX-super-secret",
		"refreshToken": "1//0g-refresh-token",
	}
	legacyEnc, err := legacyCipher.EncryptMap(orig)
	if err != nil {
		t.Fatalf("legacy EncryptMap failed: %v", err)
	}

	// 2. Switch to STUDIO_ENCRYPTION_KEY (.env): should decrypt legacy ciphertext and flag NeedsMigration
	t.Setenv("STUDIO_ENCRYPTION_KEY", "test-openssl-base64-key-32-bytes-long==")
	envCipher := newTokenCipher(tmp)
	if envCipher.Source() != "env" {
		t.Fatalf("expected env source when STUDIO_ENCRYPTION_KEY is set, got %q", envCipher.Source())
	}
	if !envCipher.NeedsMigration(legacyEnc) {
		t.Fatalf("expected legacy ciphertext to need migration to env key")
	}
	dec, err := envCipher.DecryptMap(legacyEnc)
	if err != nil {
		t.Fatalf("envCipher failed to decrypt legacy ciphertext: %v", err)
	}
	if dec["refreshToken"] != orig["refreshToken"] || dec["clientSecret"] != orig["clientSecret"] {
		t.Fatalf("migrated decrypt mismatch: got %+v", dec)
	}

	// 3. Re-encrypt with env key: NeedsMigration becomes false and decrypts cleanly
	reEnc, err := envCipher.EncryptMap(dec)
	if err != nil {
		t.Fatalf("re-encrypt failed: %v", err)
	}
	if envCipher.NeedsMigration(reEnc) {
		t.Fatalf("expected freshly encrypted ciphertext not to need migration")
	}
	dec2, err := envCipher.DecryptMap(reEnc)
	if err != nil || dec2["clientId"] != orig["clientId"] {
		t.Fatalf("envCipher roundtrip failed: %v %+v", err, dec2)
	}
}
