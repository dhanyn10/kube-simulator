package app

import (
	"os"
	"path/filepath"

	"build-wails/backend/explorer"
	"build-wails/backend/logger"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// WriteLog receives frontend logs and persists them into category-specific log files on disk.
func (a *App) WriteLog(category, level, message string) bool {
	logger.AppendCategorizedLog(category, level, message)
	return true
}

// WriteLogFields persists a log entry with optional structured audit metadata
// (id, actor, resourceId, status). Empty fields are omitted, so the on-disk
// record keeps its legacy shape when no metadata is supplied.
func (a *App) WriteLogFields(category, level, message, id, actor, resourceID, status string) bool {
	logger.AppendCategorizedLogWithFields(category, level, message, logger.LogFields{
		ID:         id,
		Actor:      actor,
		ResourceID: resourceID,
		Status:     status,
	})
	return true
}

// GetLogStorageInfo returns the current disk usage of managed log files together
// with the active retention limits, for the Settings > Logs UI.
func (a *App) GetLogStorageInfo() logger.LogStorageInfo {
	return logger.GetLogStorageInfo()
}

// SetLogRetentionDays updates the maximum age (in days) of managed log files.
// The value is sanitized by the logger; non-positive values are rejected.
func (a *App) SetLogRetentionDays(days int) bool {
	logger.SetLogRetentionDays(days)
	return true
}

// SetLogMaxTotalBytes updates the combined-size cap for managed log files. The
// logger clamps the value to its hard ceiling (1 GiB) and rejects non-positives.
func (a *App) SetLogMaxTotalBytes(bytes int64) bool {
	logger.SetLogMaxTotalBytes(bytes)
	return true
}

// PurgeAllLogs deletes every managed log file and returns the number removed.
func (a *App) PurgeAllLogs() int {
	return logger.PurgeAllLogs()
}

// OpenDevTools opens the Wails WebView developer tools; Edge shows them in a new window.
func (a *App) OpenDevTools() {
	if app := application.Get(); app != nil && app.Window != nil {
		if win := getCurrentAppWindow(app); win != nil {
			win.OpenDevTools()
		}
	}
}

// OpenLogFile resolves the active log file path (using a test override when
// present), ensures its directory and file exist, and reveals it in the OS file
// explorer when explorer integration is enabled. It returns false and logs the
// failure when the path is empty, the directory cannot be created, or explorer
// opening fails.
func (a *App) OpenLogFile() bool {
	var logFilePath string
	if testPath, isTest := getTestFilePath(); isTest && testPath != "" {
		logFilePath = testPath
	} else {
		logFilePath = resolveLogFilePath()
	}

	if logFilePath == "" {
		logger.Error("Failed to open log file directory: path is empty")
		return false
	}

	dir := filepath.Dir(logFilePath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Error("Failed to create log directory %s: %v", dir, err)
		return false
	}

	// Ensure the log file exists before revealing in File Explorer
	if _, err := os.Stat(logFilePath); os.IsNotExist(err) {
		_ = os.WriteFile(logFilePath, []byte("{}\n"), 0644)
	}

	if shouldOpenInExplorer() {
		if err := explorer.OpenInExplorer(logFilePath); err != nil {
			logger.Error("Failed to open log directory %s: %v", dir, err)
			return false
		}
	}

	return true
}
