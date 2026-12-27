package service

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"build-wails/backend/domain"
	"build-wails/backend/logger"
)

// CombinedProfileService persists combined traffic + weight profiles.
type CombinedProfileService struct{}

var readCombinedProfileFile = os.ReadFile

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
	return filepath.Join(dir, fmt.Sprintf("%s.json", SanitizeProfileFilename(name)))
}

// GetProfiles loads all saved combined profiles from disk.
func (s *CombinedProfileService) GetProfiles() []domain.CombinedProfile {
	dir, err := s.GetProfilesDir()
	if err != nil {
		return []domain.CombinedProfile{}
	}
	_ = os.MkdirAll(dir, 0755)

	entries, err := os.ReadDir(dir)
	if err != nil {
		return []domain.CombinedProfile{}
	}

	profiles := make([]domain.CombinedProfile, 0)
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		filePath := filepath.Join(dir, entry.Name())
		contentBytes, errRead := readCombinedProfileFile(filePath)
		if errRead != nil {
			continue
		}
		var profile domain.CombinedProfile
		if errJSON := json.Unmarshal(contentBytes, &profile); errJSON == nil && profile.Name != "" {
			profiles = append(profiles, profile)
		}
	}
	return profiles
}

// SaveProfile writes a combined profile JSON document to disk.
func (s *CombinedProfileService) SaveProfile(name, profileJSON string) bool {
	if name == "" || profileJSON == "" {
		return false
	}
	dir, err := s.GetProfilesDir()
	if err != nil {
		logger.Error("Failed to resolve user home dir: %v", err)
		return false
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Error("Failed to create combined profiles dir: %v", err)
		return false
	}

	filePath := s.GetProfilePath(dir, name)
	if err := os.WriteFile(filePath, []byte(profileJSON), 0644); err != nil {
		logger.Error("Error writing combined profile file: %v", err)
		return false
	}
	return true
}

// DeleteProfile removes a combined profile document from disk.
func (s *CombinedProfileService) DeleteProfile(name string) bool {
	if name == "" {
		return false
	}
	dir, err := s.GetProfilesDir()
	if err != nil {
		return false
	}

	filePath := s.GetProfilePath(dir, name)
	if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
		logger.Error("Error deleting combined profile file: %v", err)
		return false
	}
	return true
}
