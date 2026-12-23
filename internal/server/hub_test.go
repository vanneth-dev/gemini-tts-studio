package server

import (
	"path/filepath"
	"testing"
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
}
