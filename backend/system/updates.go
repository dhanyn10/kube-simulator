package system

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"build-wails/backend/logger"
)

const (
	RepoOwner = "dhanyn10"
	RepoName  = "kube-simulator"
)

var (
	// BaseURL for API calls, can be overridden in tests
	apiBaseURL = "https://api.github.com"

	releaseCacheMutex sync.Mutex
	releaseCache      = make(map[string]releaseCacheEntry)
	releaseCacheTTL   = 10 * time.Minute
	updateNow         = time.Now
)

type releaseCacheEntry struct {
	releases  []GitHubRelease
	fetchedAt time.Time
}

// cachedReleases returns the cached GitHub release list for baseURL. It reports
// a miss when no entry exists or, unless allowStale is true, when the entry is
// older than releaseCacheTTL.
func cachedReleases(baseURL string, allowStale bool) ([]GitHubRelease, bool) {
	releaseCacheMutex.Lock()
	defer releaseCacheMutex.Unlock()

	entry, ok := releaseCache[baseURL]
	if !ok {
		return nil, false
	}
	if !allowStale && updateNow().Sub(entry.fetchedAt) >= releaseCacheTTL {
		return nil, false
	}
	return entry.releases, true
}

// storeCachedReleases stores releases for baseURL stamped with the current
// update clock time.
func storeCachedReleases(baseURL string, releases []GitHubRelease) {
	releaseCacheMutex.Lock()
	defer releaseCacheMutex.Unlock()
	releaseCache[baseURL] = releaseCacheEntry{releases: releases, fetchedAt: updateNow()}
}

// SetAPIBaseURL sets the API base URL for update checks and returns a restore function.
func SetAPIBaseURL(url string) func() {
	prev := apiBaseURL
	apiBaseURL = url
	return func() { apiBaseURL = prev }
}

// GitHubRelease represents a release object returned by the GitHub REST API.
type GitHubRelease struct {
	TagName    string `json:"tag_name"`
	HTMLURL    string `json:"html_url"`
	Prerelease bool   `json:"prerelease"`
	Draft      bool   `json:"draft"`
}

// UpdateInfo contains update check results comparing current version against GitHub releases.
type UpdateInfo struct {
	CurrentVersion  string `json:"currentVersion"`
	LatestVersion   string `json:"latestVersion"`
	UpdateAvailable bool   `json:"updateAvailable"`
	ReleaseURL      string `json:"releaseUrl"`
	IsPrerelease    bool   `json:"isPrerelease"`
}

// fetchReleases queries GitHub API for repository release history.
func fetchReleases() ([]GitHubRelease, error) {
	client := &http.Client{Timeout: 10 * time.Second}
	url := fmt.Sprintf("%s/repos/%s/%s/releases", apiBaseURL, RepoOwner, RepoName)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "kube-simulator")
	req.Header.Set("Accept", "application/vnd.github.v3+json")

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("status %d", resp.StatusCode)
	}

	var releases []GitHubRelease
	if err := json.NewDecoder(resp.Body).Decode(&releases); err != nil {
		return nil, err
	}
	return releases, nil
}

// findLatestRelease locates the first non-draft release in the provided release list.
func findLatestRelease(releases []GitHubRelease) (GitHubRelease, bool) {
	for _, release := range releases {
		if !release.Draft {
			return release, true
		}
	}
	return GitHubRelease{}, false
}

// CheckForUpdates fetches repository releases from GitHub and determines if a newer version is available.
func CheckForUpdates(currentVersion string) (*UpdateInfo, error) {
	baseURL := apiBaseURL
	if releases, ok := cachedReleases(baseURL, false); ok {
		return buildUpdateInfo(currentVersion, releases), nil
	}

	releases, err := fetchReleases()
	if err != nil {
		if staleReleases, ok := cachedReleases(baseURL, true); ok {
			logger.Warn("Using cached releases after update check failed: %v", err)
			return buildUpdateInfo(currentVersion, staleReleases), nil
		}
		return &UpdateInfo{CurrentVersion: currentVersion}, fmt.Errorf("failed to fetch releases: %w", err)
	}

	storeCachedReleases(baseURL, releases)
	return buildUpdateInfo(currentVersion, releases), nil
}

// buildUpdateInfo builds an UpdateInfo from the first non-draft release in
// releases. It strips a leading "v" from version tags and reports an update when
// currentVersion is empty or older than the latest version; when no release is
// usable it returns only the current version with UpdateAvailable false.
func buildUpdateInfo(currentVersion string, releases []GitHubRelease) *UpdateInfo {
	latest, found := findLatestRelease(releases)
	if !found {
		return &UpdateInfo{CurrentVersion: currentVersion}
	}

	latestVersion := strings.TrimPrefix(latest.TagName, "v")
	cleanCurrent := strings.TrimPrefix(currentVersion, "v")
	updateAvailable := currentVersion == "" || isNewer(latestVersion, cleanCurrent)

	return &UpdateInfo{
		CurrentVersion:  currentVersion,
		LatestVersion:   latestVersion,
		UpdateAvailable: updateAvailable,
		ReleaseURL:      latest.HTMLURL,
		IsPrerelease:    latest.Prerelease,
	}
}

// compareNumericVersions compares two slice arrays of numeric version segment strings.
func compareNumericVersions(latestVersionParts, currentVersionParts []string) (int, bool) {
	for partIndex := 0; partIndex < len(latestVersionParts) || partIndex < len(currentVersionParts); partIndex++ {
		latestVal, currentVal := 0, 0
		if partIndex < len(latestVersionParts) {
			latestVal, _ = strconv.Atoi(latestVersionParts[partIndex])
		}
		if partIndex < len(currentVersionParts) {
			currentVal, _ = strconv.Atoi(currentVersionParts[partIndex])
		}

		if latestVal > currentVal {
			return 1, true
		}
		if latestVal < currentVal {
			return -1, true
		}
	}
	return 0, false
}

// isNewer evaluates semver-like version strings to determine whether latest is newer than current.
func isNewer(latest, current string) bool {
	if current == "" {
		return latest != ""
	}

	latestParts := strings.Split(latest, "-")
	currentParts := strings.Split(current, "-")

	if compResult, hasDifference := compareNumericVersions(strings.Split(latestParts[0], "."), strings.Split(currentParts[0], ".")); hasDifference {
		return compResult > 0
	}

	// If numeric segments are equal, a release without a suffix is newer than one with a suffix
	if len(latestParts) != len(currentParts) {
		return len(latestParts) < len(currentParts)
	}

	// If both have suffixes, compare them lexicographically
	if len(latestParts) > 1 && len(currentParts) > 1 {
		return latestParts[1] > currentParts[1]
	}

	return false
}
