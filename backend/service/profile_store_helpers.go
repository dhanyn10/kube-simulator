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
//
// The profile name is passed through SanitizeProfileFilename before the .json
// extension is appended, preventing path traversal and keeping writes inside dir.
//
// Parameters:
//   - dir: directory that stores profile JSON documents.
//   - name: display name of the profile.
//
// Returns the absolute or relative path inside dir for the sanitized name.
func profileStoragePath(dir, name string) string {
	return filepath.Join(dir, fmt.Sprintf("%s.json", SanitizeProfileFilename(name)))
}

// loadProfilesWithDir reads and unmarshals all valid profile JSON files in the
// directory returned by getDir. Invalid or unreadable files are skipped.
//
// Parameters:
//   - getDir: resolves the storage directory, returning an error when home cannot be found.
//   - isValid: validates an unmarshaled profile before it is included.
//
// Returns a non-nil slice of valid profiles; errors resolving or reading the
// directory produce an empty slice rather than an error.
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
//
// Parameters:
//   - getDir: resolves the storage directory for the profile type.
//   - name: profile name; empty names are rejected.
//   - profileJSON: serialized profile payload; empty payloads are rejected.
//   - kind: human-readable profile type used in error logs.
//
// Returns true when the profile was written successfully, or false when input
// validation, directory creation, or the file write fails.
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
//
// A missing file is treated as a successful deletion so repeated deletes stay
// idempotent.
//
// Parameters:
//   - getDir: resolves the storage directory for the profile type.
//   - name: profile name; empty names are rejected.
//   - kind: human-readable profile type used in error logs.
//
// Returns true when the file was removed or did not exist, and false when the
// name is empty, the directory cannot be resolved, or removal fails.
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
