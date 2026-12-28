package service

import (
	"os"
	"path/filepath"

	"build-wails/backend/domain"
)

// TrafficWeightProfileService persists workload traffic weight/mix profiles.
type TrafficWeightProfileService struct{}

// NewTrafficWeightProfileService constructs a new TrafficWeightProfileService.
//
// Returns a stateless service that resolves the weight-profiles directory on demand.
func NewTrafficWeightProfileService() *TrafficWeightProfileService {
	return &TrafficWeightProfileService{}
}

// GetProfilesDir returns the directory where traffic weight profiles are stored.
//
// Returns `<user home>/<KubeSimulatorDir>/traffic_weight_profiles`, or an error
// when the user home directory cannot be resolved.
func (s *TrafficWeightProfileService) GetProfilesDir() (string, error) {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(userHome, KubeSimulatorDir, "traffic_weight_profiles"), nil
}

// GetProfilePath returns the resolved file path for a profile by name.
//
// Parameters:
//   - dir: directory containing traffic weight profiles.
//   - name: profile name to sanitize and convert to a `.json` filename.
//
// Returns the profile file path inside dir.
func (s *TrafficWeightProfileService) GetProfilePath(dir, name string) string {
	return profileStoragePath(dir, name)
}

// GetProfiles loads all saved traffic weight profiles from disk.
//
// Returns a non-nil slice of profiles whose JSON decoded successfully and have a
// non-empty name; unreadable or invalid files are skipped.
func (s *TrafficWeightProfileService) GetProfiles() []domain.TrafficWeightProfile {
	return loadProfilesWithDir(s.GetProfilesDir, func(profile domain.TrafficWeightProfile) bool {
		return profile.Name != ""
	})
}

// SaveProfile writes a traffic weight profile JSON document to disk.
//
// Parameters:
//   - name: profile name used for the sanitized filename.
//   - profileJSON: serialized traffic-weight-profile payload.
//
// Returns true on success and false when inputs are empty or writing fails.
func (s *TrafficWeightProfileService) SaveProfile(name, profileJSON string) bool {
	return saveProfileWithDir(s.GetProfilesDir, name, profileJSON, "traffic weight profile")
}

// DeleteProfile removes a traffic weight profile document from disk.
//
// Parameters:
//   - name: profile name used for the sanitized filename.
//
// Returns true when the file was removed or already absent, and false otherwise.
func (s *TrafficWeightProfileService) DeleteProfile(name string) bool {
	return deleteProfileWithDir(s.GetProfilesDir, name, "traffic weight profile")
}
