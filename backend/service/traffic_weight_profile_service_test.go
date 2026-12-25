package service

import (
	"encoding/json"
	"os"
	"testing"

	"build-wails/backend/domain"
)

func TestTrafficWeightProfileService_CRUD(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("HOME", tmpDir)
	t.Setenv("USERPROFILE", tmpDir)

	svc := NewTrafficWeightProfileService()

	if profiles := svc.GetProfiles(); len(profiles) != 0 {
		t.Fatalf("expected no profiles initially, got %d", len(profiles))
	}

	if svc.SaveProfile("", "{}") {
		t.Error("expected false for empty profile name")
	}
	if svc.SaveProfile("Web Mixed", "") {
		t.Error("expected false for empty profile JSON")
	}

	profile := domain.TrafficWeightProfile{
		Name: "Web Mixed",
		Entries: []domain.TrafficWeightEntry{
			{ID: "read", Label: "Read / Login", Probability: 0.7, Weight: 1},
			{ID: "upload", Label: "Upload / KTP", Probability: 0.1, Weight: 6},
		},
	}
	payload, err := json.Marshal(profile)
	if err != nil {
		t.Fatal(err)
	}

	if !svc.SaveProfile(profile.Name, string(payload)) {
		t.Fatal("failed to save traffic weight profile")
	}

	profiles := svc.GetProfiles()
	if len(profiles) != 1 {
		t.Fatalf("expected 1 profile, got %d", len(profiles))
	}
	if profiles[0].Name != profile.Name || len(profiles[0].Entries) != 2 {
		t.Fatalf("unexpected profile round-trip: %+v", profiles[0])
	}
	if profiles[0].Entries[1].Probability != 0.1 || profiles[0].Entries[1].Weight != 6 {
		t.Fatalf("unexpected entry values: %+v", profiles[0].Entries[1])
	}

	// Saving under the same name overwrites the profile.
	profile.Entries = profile.Entries[:1]
	updated, err := json.Marshal(profile)
	if err != nil {
		t.Fatal(err)
	}
	if !svc.SaveProfile(profile.Name, string(updated)) {
		t.Fatal("failed to overwrite traffic weight profile")
	}
	profiles = svc.GetProfiles()
	if len(profiles) != 1 || len(profiles[0].Entries) != 1 {
		t.Fatalf("expected overwritten profile with 1 entry, got %+v", profiles)
	}

	if !svc.DeleteProfile(profile.Name) {
		t.Fatal("failed to delete traffic weight profile")
	}
	if profiles = svc.GetProfiles(); len(profiles) != 0 {
		t.Fatalf("expected 0 profiles after delete, got %d", len(profiles))
	}
	if !svc.DeleteProfile(profile.Name) {
		t.Error("expected deleting a missing profile to succeed")
	}
}

func TestTrafficWeightProfileService_IgnoresInvalidFiles(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("HOME", tmpDir)
	t.Setenv("USERPROFILE", tmpDir)

	svc := NewTrafficWeightProfileService()
	dir, err := svc.GetProfilesDir()
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(svc.GetProfilePath(dir, "broken"), []byte("{invalid"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(svc.GetProfilePath(dir, "empty"), []byte(`{"entries":[]}`), 0644); err != nil {
		t.Fatal(err)
	}

	if profiles := svc.GetProfiles(); len(profiles) != 0 {
		t.Fatalf("expected invalid files to be skipped, got %+v", profiles)
	}
}
