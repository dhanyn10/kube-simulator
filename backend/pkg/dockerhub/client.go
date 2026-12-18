package dockerhub

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"build-wails/backend/logger"
)

const defaultCacheTTL = 10 * time.Minute

type cacheEntry struct {
	body      string
	fetchedAt time.Time
}

// Client handles communication with the Docker Hub API.
type Client struct {
	httpClient *http.Client
	baseURL    string

	cacheMutex sync.Mutex
	cache      map[string]cacheEntry
	cacheTTL   time.Duration
	now        func() time.Time
}

// NewClient initializes and returns a new DockerHub Client with a default timeout and base URL.
func NewClient() *Client {
	return &Client{
		httpClient: &http.Client{Timeout: 10 * time.Second},
		baseURL:    "https://hub.docker.com",
		cache:      make(map[string]cacheEntry),
		cacheTTL:   defaultCacheTTL,
		now:        time.Now,
	}
}

// SetBaseURL overrides the API base URL (useful for testing).
func (c *Client) SetBaseURL(baseURL string) {
	c.baseURL = strings.TrimSuffix(baseURL, "/")
}

// currentTime returns the client's injectable clock result, falling back to
// time.Now when no clock function is configured.
func (c *Client) currentTime() time.Time {
	if c.now != nil {
		return c.now()
	}
	return time.Now()
}

// configuredCacheTTL returns the positive cache TTL configured on the client, or
// defaultCacheTTL when cacheTTL is zero or negative.
func (c *Client) configuredCacheTTL() time.Duration {
	if c.cacheTTL > 0 {
		return c.cacheTTL
	}
	return defaultCacheTTL
}

// cachedBody returns the cached response body for targetURL. It misses when no
// non-empty entry exists, and also misses expired entries unless allowStale is
// true.
func (c *Client) cachedBody(targetURL string, allowStale bool) (string, bool) {
	c.cacheMutex.Lock()
	defer c.cacheMutex.Unlock()

	entry, ok := c.cache[targetURL]
	if !ok || entry.body == "" {
		return "", false
	}
	if !allowStale && c.currentTime().Sub(entry.fetchedAt) >= c.configuredCacheTTL() {
		return "", false
	}
	return entry.body, true
}

// storeCachedBody stores body for targetURL stamped with the client's current
// time, initializing the cache map when needed.
func (c *Client) storeCachedBody(targetURL, body string) {
	c.cacheMutex.Lock()
	defer c.cacheMutex.Unlock()

	if c.cache == nil {
		c.cache = make(map[string]cacheEntry)
	}
	c.cache[targetURL] = cacheEntry{body: body, fetchedAt: c.currentTime()}
}

// fetchWithCache returns a fresh cached response for targetURL when available,
// otherwise performs an HTTP GET. Successful responses are cached and returned;
// on network or body-read failures it falls back to a stale cached response when
// present, logging a warning, or returns an empty string after logging an error.
func (c *Client) fetchWithCache(targetURL, description string) string {
	if body, ok := c.cachedBody(targetURL, false); ok {
		return body
	}

	resp, err := c.httpClient.Get(targetURL)
	if err != nil {
		if body, ok := c.cachedBody(targetURL, true); ok {
			logger.Warn("Using cached %s after request failed: %v", description, err)
			return body
		}
		logger.Error("Failed to fetch %s: %v", description, err)
		return ""
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		if cached, ok := c.cachedBody(targetURL, true); ok {
			logger.Warn("Using cached %s after read failed: %v", description, err)
			return cached
		}
		logger.Error("Failed to read %s response body: %v", description, err)
		return ""
	}

	result := string(body)
	c.storeCachedBody(targetURL, result)
	return result
}

// FetchPopular retrieves popular library repositories from Docker Hub.
func (c *Client) FetchPopular() string {
	targetURL := fmt.Sprintf("%s/v2/repositories/library/?page_size=20", c.baseURL)
	return c.fetchWithCache(targetURL, "popular Docker Hub repositories")
}

// FetchTags retrieves available tags for a given Docker image name.
func (c *Client) FetchTags(imageName string) string {
	path := imageName
	if !strings.Contains(imageName, "/") {
		path = "library/" + imageName
	}

	targetURL := fmt.Sprintf("%s/v2/repositories/%s/tags/?page_size=20", c.baseURL, path)
	return c.fetchWithCache(targetURL, fmt.Sprintf("Docker Hub tags for %s", imageName))
}

// Search searches for repositories on Docker Hub matching the query string.
func (c *Client) Search(query string) string {
	targetURL := fmt.Sprintf("%s/v2/search/repositories/?query=%s&page_size=20", c.baseURL, url.QueryEscape(query))
	return c.fetchWithCache(targetURL, fmt.Sprintf("Docker Hub search results for %s", query))
}
