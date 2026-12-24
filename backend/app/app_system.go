package app

import (
	"encoding/json"
	"fmt"
	"runtime"

	"build-wails/backend/logger"
	"build-wails/backend/system"
)

// Greet returns a greeting for the given name
func (a *App) Greet(name string) string {
	return fmt.Sprintf("Hello %s, It's show time!", name)
}

// GetSystemInfo returns basic system information
func (a *App) GetSystemInfo() map[string]string {
	version := "0.0.0"
	var config struct {
		Info struct {
			ProductVersion string `json:"productVersion"`
		} `json:"info"`
	}
	if err := json.Unmarshal(wailsConfigBytes, &config); err == nil && config.Info.ProductVersion != "" {
		version = config.Info.ProductVersion
	}

	return map[string]string{
		"os":        runtime.GOOS,
		"arch":      runtime.GOARCH,
		"goVersion": runtime.Version(),
		"version":   version,
	}
}

// GetSystemResources returns the host CPU core count and total/available memory
// reported by the system package.
func (a *App) GetSystemResources() map[string]interface{} {
	return system.GetSystemResources()
}

// FetchDockerHubPopular returns popular Docker Hub repository data via the
// backend Docker Hub client.
func (a *App) FetchDockerHubPopular() string {
	return a.dockerHub.FetchPopular()
}

// FetchDockerHubTags returns available tags for imageName from Docker Hub via the
// backend client.
func (a *App) FetchDockerHubTags(imageName string) string {
	return a.dockerHub.FetchTags(imageName)
}

// SearchDockerHub searches Docker Hub repositories matching query via the backend
// client.
func (a *App) SearchDockerHub(query string) string {
	return a.dockerHub.Search(query)
}

// CheckForUpdates compares currentVersion against the latest GitHub release. It
// logs the error and returns nil when the update check fails.
func (a *App) CheckForUpdates(currentVersion string) *system.UpdateInfo {
	info, err := system.CheckForUpdates(currentVersion)
	if err != nil {
		logger.Error("Failed to check for updates: %v", err)
		return nil
	}
	return info
}
