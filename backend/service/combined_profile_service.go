package service

import (
	"os"
	"path/filepath"

	"build-wails/backend/domain"
)

// CombinedProfileService persists combined traffic + weight profiles.
type CombinedProfileService struct{}

// NewCombinedProfileService constructs a new CombinedProfileService.
func NewCombinedProfileService() *CombinedProfileService {
	return &CombinedProfileService{}
}

// GetProfilesDir returns the directory where combined profiles are stored.
func (s *CombinedProfileService) GetProfilesDir() (string, error) {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(userHome, KubeSimulatorDir, "combined_profiles"), nil
}

// GetProfilePath returns the resolved file path for a profile by name.
func (s *CombinedProfileService) GetProfilePath(dir, name string) string {
	return profileStoragePath(dir, name)
}

// GetProfiles loads all saved combined profiles from disk.
func (s *CombinedProfileService) GetProfiles() []domain.CombinedProfile {
	return loadProfilesWithDir(s.GetProfilesDir, func(profile domain.CombinedProfile) bool {
		return profile.Name != ""
	})
}

// SaveProfile writes a combined profile JSON document to disk.
func (s *CombinedProfileService) SaveProfile(name, profileJSON string) bool {
	return saveProfileWithDir(s.GetProfilesDir, name, profileJSON, "combined profile")
}

// DeleteProfile removes a combined profile document from disk.
func (s *CombinedProfileService) DeleteProfile(name string) bool {
	return deleteProfileWithDir(s.GetProfilesDir, name, "combined profile")
}
