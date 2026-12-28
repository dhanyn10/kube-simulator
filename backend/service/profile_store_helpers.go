package service

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"build-wails/backend/logger"
)

// profileStoragePath resolves the JSON file path for a profile name in dir.
func profileStoragePath(dir, name string) string {
	return filepath.Join(dir, fmt.Sprintf("%s.json", SanitizeProfileFilename(name)))
}

// loadProfilesWithDir reads and unmarshals all valid profile JSON files in the
// directory returned by getDir. Invalid or unreadable files are skipped.
func loadProfilesWithDir[T any](getDir func() (string, error), isValid func(T) bool) []T {
	profiles := make([]T, 0)
	dir, err := getDir()
	if err != nil {
		return profiles
	}
	_ = os.MkdirAll(dir, 0755)

	entries, err := os.ReadDir(dir)
	if err != nil {
		return profiles
	}

	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		contentBytes, errRead := os.ReadFile(filepath.Join(dir, entry.Name()))
		if errRead != nil {
			continue
		}
		var profile T
		if errJSON := json.Unmarshal(contentBytes, &profile); errJSON == nil && isValid(profile) {
			profiles = append(profiles, profile)
		}
	}
	return profiles
}

// saveProfileWithDir validates and writes a profile JSON document to disk.
func saveProfileWithDir(getDir func() (string, error), name, profileJSON, kind string) bool {
	if name == "" || profileJSON == "" {
		return false
	}
	dir, err := getDir()
	if err != nil {
		logger.Error("Failed to resolve user home dir: %v", err)
		return false
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Error("Failed to create %s dir: %v", kind, err)
		return false
	}

	filePath := profileStoragePath(dir, name)
	if err := os.WriteFile(filePath, []byte(profileJSON), 0644); err != nil {
		logger.Error("Error writing %s file: %v", kind, err)
		return false
	}
	return true
}

// deleteProfileWithDir removes a profile JSON document from disk.
func deleteProfileWithDir(getDir func() (string, error), name, kind string) bool {
	if name == "" {
		return false
	}
	dir, err := getDir()
	if err != nil {
		return false
	}

	filePath := profileStoragePath(dir, name)
	if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
		logger.Error("Error deleting %s file: %v", kind, err)
		return false
	}
	return true
}
