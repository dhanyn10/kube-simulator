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

// TrafficWeightProfileService persists workload traffic weight/mix profiles.
type TrafficWeightProfileService struct{}

var readTrafficWeightProfileFile = os.ReadFile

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
	return filepath.Join(dir, fmt.Sprintf("%s.json", SanitizeProfileFilename(name)))
}

// GetProfiles loads all saved traffic weight profiles from disk.
func (s *TrafficWeightProfileService) GetProfiles() []domain.TrafficWeightProfile {
	dir, err := s.GetProfilesDir()
	if err != nil {
		return []domain.TrafficWeightProfile{}
	}
	_ = os.MkdirAll(dir, 0755)

	entries, err := os.ReadDir(dir)
	if err != nil {
		return []domain.TrafficWeightProfile{}
	}

	profiles := make([]domain.TrafficWeightProfile, 0)
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		filePath := filepath.Join(dir, entry.Name())
		contentBytes, errRead := readTrafficWeightProfileFile(filePath)
		if errRead != nil {
			continue
		}
		var profile domain.TrafficWeightProfile
		if errJSON := json.Unmarshal(contentBytes, &profile); errJSON == nil && profile.Name != "" {
			profiles = append(profiles, profile)
		}
	}
	return profiles
}

// SaveProfile writes a traffic weight profile JSON document to disk.
func (s *TrafficWeightProfileService) SaveProfile(name, profileJSON string) bool {
	if name == "" || profileJSON == "" {
		return false
	}
	dir, err := s.GetProfilesDir()
	if err != nil {
		logger.Error("Failed to resolve user home dir: %v", err)
		return false
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Error("Failed to create traffic weight profiles dir: %v", err)
		return false
	}

	filePath := s.GetProfilePath(dir, name)
	if err := os.WriteFile(filePath, []byte(profileJSON), 0644); err != nil {
		logger.Error("Error writing traffic weight profile file: %v", err)
		return false
	}
	return true
}

// DeleteProfile removes a traffic weight profile document from disk.
func (s *TrafficWeightProfileService) DeleteProfile(name string) bool {
	if name == "" {
		return false
	}
	dir, err := s.GetProfilesDir()
	if err != nil {
		return false
	}

	filePath := s.GetProfilePath(dir, name)
	if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
		logger.Error("Error deleting traffic weight profile file: %v", err)
		return false
	}
	return true
}
