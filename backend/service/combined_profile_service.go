package service

import (
	"os"
	"path/filepath"

	"build-wails/backend/domain"
)

// CombinedProfileService persists combined traffic + weight profiles.
type CombinedProfileService struct{}

// NewCombinedProfileService constructs a new CombinedProfileService.
//
// Returns a stateless service that resolves the combined-profiles directory on demand.
func NewCombinedProfileService() *CombinedProfileService {
	return &CombinedProfileService{}
}

// GetProfilesDir returns the directory where combined profiles are stored.
//
// Returns `<user home>/<KubeSimulatorDir>/combined_profiles`, or an error when
// the user home directory cannot be resolved.
func (s *CombinedProfileService) GetProfilesDir() (string, error) {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(userHome, KubeSimulatorDir, "combined_profiles"), nil
}

// GetProfilePath returns the resolved file path for a profile by name.
//
// Parameters:
//   - dir: directory containing combined profiles.
//   - name: profile name to sanitize and convert to a `.json` filename.
//
// Returns the profile file path inside dir.
func (s *CombinedProfileService) GetProfilePath(dir, name string) string {
	return profileStoragePath(dir, name)
}

// GetProfiles loads all saved combined profiles from disk.
//
// Returns a non-nil slice of profiles whose JSON decoded successfully and have a
// non-empty name; unreadable or invalid files are skipped.
func (s *CombinedProfileService) GetProfiles() []domain.CombinedProfile {
	return loadProfilesWithDir(s.GetProfilesDir, func(profile domain.CombinedProfile) bool {
		return profile.Name != ""
	})
}

// SaveProfile writes a combined profile JSON document to disk.
//
// Parameters:
//   - name: profile name used for the sanitized filename.
//   - profileJSON: serialized combined-profile payload.
//
// Returns true on success and false when inputs are empty or writing fails.
func (s *CombinedProfileService) SaveProfile(name, profileJSON string) bool {
	return saveProfileWithDir(s.GetProfilesDir, name, profileJSON, "combined profile")
}

// DeleteProfile removes a combined profile document from disk.
//
// Parameters:
//   - name: profile name used for the sanitized filename.
//
// Returns true when the file was removed or already absent, and false otherwise.
func (s *CombinedProfileService) DeleteProfile(name string) bool {
	return deleteProfileWithDir(s.GetProfilesDir, name, "combined profile")
}
