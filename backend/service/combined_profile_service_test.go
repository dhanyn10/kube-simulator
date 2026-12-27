package service

import (
	"encoding/json"
	"os"
	"testing"

	"build-wails/backend/domain"
)

func TestCombinedProfileService_CRUD(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("HOME", tmpDir)
	t.Setenv("USERPROFILE", tmpDir)

	svc := NewCombinedProfileService()

	if profiles := svc.GetProfiles(); len(profiles) != 0 {
		t.Fatalf("expected no profiles initially, got %d", len(profiles))
	}

	if svc.SaveProfile("", "{}") {
		t.Error("expected false for empty profile name")
	}
	if svc.SaveProfile("Night Upload", "") {
		t.Error("expected false for empty profile JSON")
	}

	profile := domain.CombinedProfile{
		Name: "Night Upload",
		TrafficProfile: domain.InternetProfile{
			Name:   "E-Commerce Simulation",
			Hourly: map[string]int{"00:00": 1200},
		},
		WeightProfile: domain.TrafficWeightProfile{
			Name: "Upload Heavy",
			Entries: []domain.TrafficWeightEntry{
				{ID: "upload", Label: "Bulk Upload", Probability: 0.1, Weight: 10},
			},
		},
	}
	payload, err := json.Marshal(profile)
	if err != nil {
		t.Fatal(err)
	}

	if !svc.SaveProfile(profile.Name, string(payload)) {
		t.Fatal("failed to save combined profile")
	}

	profiles := svc.GetProfiles()
	if len(profiles) != 1 {
		t.Fatalf("expected 1 profile, got %d", len(profiles))
	}
	if profiles[0].Name != profile.Name {
		t.Fatalf("unexpected profile name: %+v", profiles[0])
	}
	if profiles[0].TrafficProfile.Hourly["00:00"] != 1200 {
		t.Fatalf("unexpected traffic snapshot: %+v", profiles[0].TrafficProfile)
	}
	if profiles[0].WeightProfile.Name != "Upload Heavy" || len(profiles[0].WeightProfile.Entries) != 1 {
		t.Fatalf("unexpected weight snapshot: %+v", profiles[0].WeightProfile)
	}

	if !svc.DeleteProfile(profile.Name) {
		t.Fatal("failed to delete combined profile")
	}
	if profiles = svc.GetProfiles(); len(profiles) != 0 {
		t.Fatalf("expected 0 profiles after delete, got %d", len(profiles))
	}
	if !svc.DeleteProfile(profile.Name) {
		t.Error("expected deleting a missing profile to succeed")
	}
}

func TestCombinedProfileService_IgnoresInvalidFiles(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("HOME", tmpDir)
	t.Setenv("USERPROFILE", tmpDir)

	svc := NewCombinedProfileService()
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
	if err := os.WriteFile(svc.GetProfilePath(dir, "empty"), []byte(`{"trafficProfile":{}}`), 0644); err != nil {
		t.Fatal(err)
	}

	if profiles := svc.GetProfiles(); len(profiles) != 0 {
		t.Fatalf("expected invalid files to be skipped, got %+v", profiles)
	}
}
