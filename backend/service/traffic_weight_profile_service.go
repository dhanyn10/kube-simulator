package service

import (
	"os"
	"path/filepath"

	"build-wails/backend/domain"
)

// TrafficWeightProfileService persists workload traffic weight/mix profiles.
type TrafficWeightProfileService struct{}

// NewTrafficWeightProfileService constructs a new TrafficWeightProfileService.
func NewTrafficWeightProfileService() *TrafficWeightProfileService {
	return &TrafficWeightProfileService{}
}

// GetProfilesDir returns the directory where traffic weight profiles are stored.
func (s *TrafficWeightProfileService) GetProfilesDir() (string, error) {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(userHome, KubeSimulatorDir, "traffic_weight_profiles"), nil
}

// GetProfilePath returns the resolved file path for a profile by name.
func (s *TrafficWeightProfileService) GetProfilePath(dir, name string) string {
	return profileStoragePath(dir, name)
}

// GetProfiles loads all saved traffic weight profiles from disk.
func (s *TrafficWeightProfileService) GetProfiles() []domain.TrafficWeightProfile {
	return loadProfilesWithDir(s.GetProfilesDir, func(profile domain.TrafficWeightProfile) bool {
		return profile.Name != ""
	})
}

// SaveProfile writes a traffic weight profile JSON document to disk.
func (s *TrafficWeightProfileService) SaveProfile(name, profileJSON string) bool {
	return saveProfileWithDir(s.GetProfilesDir, name, profileJSON, "traffic weight profile")
}

// DeleteProfile removes a traffic weight profile document from disk.
func (s *TrafficWeightProfileService) DeleteProfile(name string) bool {
	return deleteProfileWithDir(s.GetProfilesDir, name, "traffic weight profile")
}
