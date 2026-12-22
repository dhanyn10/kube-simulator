package logger

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	appDirName           = "kube-simulator"
	logFileExtension     = ".jsonl"
	appLogsFileName      = "app_logs" + logFileExtension
	envMaxLogSizeBytes   = "KUBE_SIM_LOG_MAX_SIZE_BYTES"
	envMaxLogBackups     = "KUBE_SIM_LOG_MAX_BACKUPS"
	envLogRetentionDays  = "KUBE_SIM_LOG_RETENTION_DAYS"
	envMaxLogTotalBytes  = "KUBE_SIM_LOG_MAX_TOTAL_BYTES"
	defaultMaxLogBackups = 3

	// MaxLogTotalBytesCeiling is the hard upper bound for the combined size of
	// all managed log files. User-configured retention values are clamped to it.
	MaxLogTotalBytesCeiling = int64(1024 * 1024 * 1024) // 1 GiB

	// MaxLogRetentionDaysCeiling is the hard upper bound for the retention
	// window. Configurations above it are clamped so logs cannot pile up
	// indefinitely, regardless of the UI or environment overrides.
	MaxLogRetentionDaysCeiling = 30
)

var (
	maxLogFileSizeBytes = int64(5 * 1024 * 1024)
	maxLogBackups       = defaultMaxLogBackups
	logRetentionMaxAge  = 14 * 24 * time.Hour
	logCleanupInterval  = 6 * time.Hour
	logCleanupNow       = time.Now

	// maxLogTotalBytes caps the combined size of every managed log file. It is
	// accessed atomically because it is read from writeLogLine, which may run
	// while the package mutex (mu) is already held by AppendCategorizedLog.
	maxLogTotalBytes atomic.Int64
)

// init seeds the combined log-size cap with its hard ceiling until settings override it.
func init() {
	maxLogTotalBytes.Store(MaxLogTotalBytesCeiling)
}

var (
	appCtx      context.Context
	mu          sync.Mutex
	isTest      bool
	logFilePath string

	logFileMutex      sync.Mutex
	logCleanupMutex   sync.Mutex
	logCleanupLastRun = make(map[string]time.Time)
	logFileSizes      = make(map[string]int64)

	renameLogFile    = os.Rename
	truncateLogFile  = os.Truncate
	logEntryFileInfo = func(entry os.DirEntry) (os.FileInfo, error) {
		return entry.Info()
	}
)

var resolveLogFileForAppend = GetLogFilePath

// envPositiveInt64 parses a base-10 environment variable as a positive int64.
// It returns (0, false) when the variable is unset, blank, invalid, or <= 0.
func envPositiveInt64(name string) (int64, bool) {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return 0, false
	}
	value, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || value <= 0 {
		return 0, false
	}
	return value, true
}

// envPositiveInt parses a base-10 environment variable as a positive int.
// It returns (0, false) when the variable is unset, blank, invalid, or <= 0.
func envPositiveInt(name string) (int, bool) {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return 0, false
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value <= 0 {
		return 0, false
	}
	return value, true
}

// configuredMaxLogFileSizeBytes returns the positive byte threshold from
// KUBE_SIM_LOG_MAX_SIZE_BYTES when valid, otherwise the package default.
func configuredMaxLogFileSizeBytes() int64 {
	if value, ok := envPositiveInt64(envMaxLogSizeBytes); ok {
		return value
	}
	return maxLogFileSizeBytes
}

// configuredMaxLogBackups returns the positive backup count from
// KUBE_SIM_LOG_MAX_BACKUPS when valid, otherwise the package default.
func configuredMaxLogBackups() int {
	if value, ok := envPositiveInt(envMaxLogBackups); ok {
		return value
	}
	return maxLogBackups
}

// configuredLogRetentionMaxAge returns the log retention duration derived from
// KUBE_SIM_LOG_RETENTION_DAYS when valid, otherwise the package default. The
// result is always clamped to MaxLogRetentionDaysCeiling.
func configuredLogRetentionMaxAge() time.Duration {
	if days, ok := envPositiveInt(envLogRetentionDays); ok {
		if days > MaxLogRetentionDaysCeiling {
			days = MaxLogRetentionDaysCeiling
		}
		return time.Duration(days) * 24 * time.Hour
	}
	return logRetentionMaxAge
}

// configuredMaxLogTotalBytes returns the combined-log-size cap from
// KUBE_SIM_LOG_MAX_TOTAL_BYTES when valid, otherwise the current runtime value.
// The result is always clamped to MaxLogTotalBytesCeiling.
func configuredMaxLogTotalBytes() int64 {
	if value, ok := envPositiveInt64(envMaxLogTotalBytes); ok {
		if value > MaxLogTotalBytesCeiling {
			return MaxLogTotalBytesCeiling
		}
		return value
	}
	return maxLogTotalBytes.Load()
}

// LogConfig is the mutable runtime retention configuration for managed logs.
// Values are expressed in the units exposed by the Settings > Logs UI.
type LogConfig struct {
	// RetentionDays is the maximum age of a managed log file in days.
	RetentionDays int `json:"retentionDays"`
	// MaxTotalBytes is the combined size cap across all managed logs, in bytes.
	MaxTotalBytes int64 `json:"maxTotalBytes"`
	// CeilingBytes is the hard maximum a user may configure for MaxTotalBytes.
	CeilingBytes int64 `json:"ceilingBytes"`
}

// GetLogConfig returns the currently effective retention configuration.
func GetLogConfig() LogConfig {
	mu.Lock()
	days := int(logRetentionMaxAge / (24 * time.Hour))
	mu.Unlock()
	if days < 1 {
		days = 1
	}
	return LogConfig{
		RetentionDays: days,
		MaxTotalBytes: configuredMaxLogTotalBytes(),
		CeilingBytes:  MaxLogTotalBytesCeiling,
	}
}

// SetLogRetentionDays updates the retention window at runtime. Non-positive
// values are ignored and values above MaxLogRetentionDaysCeiling are clamped, so
// a bad UI value can never disable or over-extend retention.
func SetLogRetentionDays(days int) {
	if days < 1 {
		return
	}
	if days > MaxLogRetentionDaysCeiling {
		days = MaxLogRetentionDaysCeiling
	}
	mu.Lock()
	defer mu.Unlock()
	logRetentionMaxAge = time.Duration(days) * 24 * time.Hour
}

// SetLogMaxTotalBytes updates the combined-size cap at runtime. The value is
// clamped to (0, MaxLogTotalBytesCeiling] and applies to subsequent writes.
func SetLogMaxTotalBytes(bytes int64) {
	if bytes <= 0 {
		return
	}
	if bytes > MaxLogTotalBytesCeiling {
		bytes = MaxLogTotalBytesCeiling
	}
	maxLogTotalBytes.Store(bytes)
}

// LogStorageInfo describes disk usage of the managed log directory for the UI.
type LogStorageInfo struct {
	// RetainedBytes is the current combined size of all managed log files.
	RetainedBytes int64 `json:"retainedBytes"`
	// MaxTotalBytes is the active combined-size cap, in bytes.
	MaxTotalBytes int64 `json:"maxTotalBytes"`
	// CeilingBytes is the hard maximum a user may configure, in bytes.
	CeilingBytes int64 `json:"ceilingBytes"`
	// RetentionDays is the active retention window, in days.
	RetentionDays int `json:"retentionDays"`
	// LogDirectory is the absolute directory holding the managed log files.
	LogDirectory string `json:"logDirectory"`
}

// GetLogFilePath returns the path to the physical app_logs.jsonl file
func GetLogFilePath() string {
	mu.Lock()
	defer mu.Unlock()
	if logFilePath != "" {
		return logFilePath
	}

	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		configDir = os.TempDir()
	}
	dir := filepath.Join(configDir, appDirName)
	_ = os.MkdirAll(dir, 0700)
	logFilePath = filepath.Join(dir, appLogsFileName)
	return logFilePath
}

// SetLogFilePath allows setting a custom log file path (useful in tests)
func SetLogFilePath(path string) {
	mu.Lock()
	defer mu.Unlock()
	logFilePath = path
}

// isBackupSuffix reports whether suffix is a rotation backup suffix: a dot
// followed by one or more ASCII digits (for example ".1" or ".12").
func isBackupSuffix(suffix string) bool {
	if len(suffix) < 2 || suffix[0] != '.' {
		return false
	}
	for _, char := range suffix[1:] {
		if char < '0' || char > '9' {
			return false
		}
	}
	return true
}

// isManagedLogFileName reports whether name is a log file managed by rotation
// and cleanup: app_logs.jsonl or an app-, history-, kubeconsole-, or report-
// categorized log, optionally followed by a numeric backup suffix.
func isManagedLogFileName(name string) bool {
	index := strings.LastIndex(name, logFileExtension)
	if index < 0 {
		return false
	}
	baseName := name[:index+len(logFileExtension)]
	suffix := name[index+len(logFileExtension):]
	if suffix != "" && !isBackupSuffix(suffix) {
		return false
	}
	if baseName == appLogsFileName {
		return true
	}
	for _, prefix := range []string{"app-", "history-", "kubeconsole-", "report-"} {
		if strings.HasPrefix(baseName, prefix) {
			return true
		}
	}
	return false
}

// cleanupExpiredLogFiles deletes managed log files in dir whose modification
// time is older than the configured retention age, and removes their cached
// sizes. Read and removal errors are ignored.
func cleanupExpiredLogFiles(dir string) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}

	cutoff := logCleanupNow().Add(-configuredLogRetentionMaxAge())
	for _, entry := range entries {
		if entry.IsDir() || !isManagedLogFileName(entry.Name()) {
			continue
		}
		info, errInfo := logEntryFileInfo(entry)
		if errInfo != nil {
			continue
		}
		if info.ModTime().Before(cutoff) {
			fullPath := filepath.Join(dir, entry.Name())
			_ = os.Remove(fullPath)
			delete(logFileSizes, fullPath)
		}
	}
}

// cleanupExpiredLogFilesIfDue runs cleanupExpiredLogFiles for dir at most once
// per logCleanupInterval, tracking the last run time per directory.
func cleanupExpiredLogFilesIfDue(dir string) {
	now := logCleanupNow()
	logCleanupMutex.Lock()
	lastRun, found := logCleanupLastRun[dir]
	if found && now.Sub(lastRun) < logCleanupInterval {
		logCleanupMutex.Unlock()
		return
	}
	logCleanupLastRun[dir] = now
	logCleanupMutex.Unlock()

	cleanupExpiredLogFiles(dir)
}

// shiftLogBackups shifts numbered backups of path upward (path.N to path.N+1) up
// to the configured backup limit and renames path to path.1. It returns the
// first rename or remove error encountered.
func shiftLogBackups(path string) error {
	for index := configuredMaxLogBackups() - 1; index >= 1; index-- {
		olderPath := fmt.Sprintf("%s.%d", path, index)
		if _, err := os.Stat(olderPath); err != nil {
			continue
		}
		newerPath := fmt.Sprintf("%s.%d", path, index+1)
		if err := os.Remove(newerPath); err != nil && !os.IsNotExist(err) {
			return err
		}
		if err := renameLogFile(olderPath, newerPath); err != nil {
			return err
		}
	}
	return renameLogFile(path, path+".1")
}

// rotateLogIfNeeded checks path and updates the cached file size. When path is a
// regular file at or above the configured size limit it shifts backups; if
// shifting fails it falls back to truncating the file, reporting failures to
// stderr.
func rotateLogIfNeeded(path string) {
	info, err := os.Stat(path)
	if err != nil {
		logFileSizes[path] = 0
		return
	}
	if info.IsDir() {
		delete(logFileSizes, path)
		return
	}
	if info.Size() < configuredMaxLogFileSizeBytes() {
		logFileSizes[path] = info.Size()
		return
	}

	if err := shiftLogBackups(path); err != nil {
		fmt.Fprintf(os.Stderr, "log rotation failed for %s: %v\n", path, err)
		if truncateErr := truncateLogFile(path, 0); truncateErr != nil {
			fmt.Fprintf(os.Stderr, "log truncate fallback failed for %s: %v\n", path, truncateErr)
			delete(logFileSizes, path)
		} else {
			logFileSizes[path] = 0
		}
		return
	}
	logFileSizes[path] = 0
}

// logDirUsage returns the combined size of every managed log file in dir.
func logDirUsage(dir string) int64 {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return 0
	}
	var total int64
	for _, entry := range entries {
		if entry.IsDir() || !isManagedLogFileName(entry.Name()) {
			continue
		}
		info, errInfo := logEntryFileInfo(entry)
		if errInfo != nil {
			continue
		}
		total += info.Size()
	}
	return total
}

// oldestManagedLogFile returns the managed log file in dir with the oldest
// modification time. Backups (".N") are always preferred over their live file
// so that an active log being written is evicted last.
func oldestManagedLogFile(dir string) (string, bool) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", false
	}
	var oldestName string
	var oldestTime time.Time
	for _, entry := range entries {
		if entry.IsDir() || !isManagedLogFileName(entry.Name()) {
			continue
		}
		info, errInfo := logEntryFileInfo(entry)
		if errInfo != nil {
			continue
		}
		if oldestName == "" || info.ModTime().Before(oldestTime) {
			oldestName = entry.Name()
			oldestTime = info.ModTime()
		}
	}
	if oldestName == "" {
		return "", false
	}
	return filepath.Join(dir, oldestName), true
}

// enforceLogTotalQuota evicts the oldest managed log files in dir until the
// combined size is at or below the configured total cap. It stops as soon as no
// further file can be removed, so a single oversized active log cannot loop.
func enforceLogTotalQuota(dir string) {
	limit := configuredMaxLogTotalBytes()
	if limit <= 0 {
		return
	}
	for logDirUsage(dir) > limit {
		victim, ok := oldestManagedLogFile(dir)
		if !ok {
			return
		}
		if err := os.Remove(victim); err != nil {
			return
		}
		delete(logFileSizes, victim)
	}
}

// GetLogStorageInfo reports current disk usage and the active retention limits.
func GetLogStorageInfo() LogStorageInfo {
	path := GetLogFilePath()
	dir := filepath.Dir(path)
	config := GetLogConfig()
	return LogStorageInfo{
		RetainedBytes: logDirUsage(dir),
		MaxTotalBytes: config.MaxTotalBytes,
		CeilingBytes:  config.CeilingBytes,
		RetentionDays: config.RetentionDays,
		LogDirectory:  dir,
	}
}

// PurgeAllLogs deletes every managed log file in the log directory and resets
// the cached size map, returning the number of files removed.
func PurgeAllLogs() int {
	dir := filepath.Dir(GetLogFilePath())
	entries, err := os.ReadDir(dir)
	if err != nil {
		return 0
	}
	removed := 0
	for _, entry := range entries {
		if entry.IsDir() || !isManagedLogFileName(entry.Name()) {
			continue
		}
		fullPath := filepath.Join(dir, entry.Name())
		if err := os.Remove(fullPath); err == nil {
			removed++
		}
		delete(logFileSizes, fullPath)
	}
	return removed
}

// writeLogLine serializes log writes and appends line plus a newline to path
// after triggering scheduled cleanup and rotation when needed. It maintains the
// cached size map and silently drops the entry when the file cannot be opened.
func writeLogLine(path, line string) {
	logFileMutex.Lock()
	defer logFileMutex.Unlock()

	cleanupExpiredLogFilesIfDue(filepath.Dir(path))
	if size, ok := logFileSizes[path]; !ok || size >= configuredMaxLogFileSizeBytes() {
		rotateLogIfNeeded(path)
	}

	logFile, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0600)
	if err != nil {
		delete(logFileSizes, path)
		return
	}
	defer logFile.Close()
	written, _ := logFile.WriteString(line + "\n")
	logFileSizes[path] += int64(written)

	// Enforce the combined-size cap after the write so the newest entry is
	// always persisted before the oldest files are evicted.
	enforceLogTotalQuota(filepath.Dir(path))
}

// appendToLogFile resolves the active log file path and appends line to it,
// returning immediately when no path is configured.
func appendToLogFile(line string) {
	path := resolveLogFileForAppend()
	if path == "" {
		return
	}
	writeLogLine(path, line)
}

// LogFields carries optional structured audit metadata. Zero-value fields are
// omitted from the JSONL entry, so existing four-field records are unchanged.
type LogFields struct {
	// ID is a stable unique identifier for the event (frontend-generated UUID).
	ID string
	// Actor is the identity that triggered the event (e.g. an IAM user).
	Actor string
	// ResourceID is the affected canvas node id.
	ResourceID string
	// Status is the outcome for command events (e.g. "success" or "failure").
	Status string
}

// AppendCategorizedLog writes a log entry into a category-specific log file (app-*, history-*, report-*)
func AppendCategorizedLog(category, level, message string) {
	AppendCategorizedLogWithFields(category, level, message, LogFields{})
}

// AppendCategorizedLogWithFields is AppendCategorizedLog with optional structured
// audit metadata appended to the JSONL entry.
func AppendCategorizedLogWithFields(category, level, message string, fields LogFields) {
	mu.Lock()
	defer mu.Unlock()

	message = strings.TrimRight(message, "\n")
	dateTime := time.Now().Format("2006-01-02 15:04:05.000")
	dateSuffix := time.Now().Format("20060102")

	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		configDir = os.TempDir()
	}
	dir := filepath.Join(configDir, appDirName)
	_ = os.MkdirAll(dir, 0700)

	cleanCat := strings.ToLower(strings.TrimSpace(category))
	var filename string
	switch cleanCat {
	case "canvas", "history":
		filename = fmt.Sprintf("history-%s%s", dateSuffix, logFileExtension)
	case "kubeconsole", "terminal", "console":
		filename = fmt.Sprintf("kubeconsole-%s%s", dateSuffix, logFileExtension)
	case "report", "simulation":
		filename = fmt.Sprintf("report-%s%s", dateSuffix, logFileExtension)
	default:
		filename = fmt.Sprintf("app-%s%s", dateSuffix, logFileExtension)
	}

	jsonEntry, err := json.Marshal(buildLogRecord(cleanCat, dateTime, level, message, fields))
	if err == nil {
		targetPath := filepath.Join(dir, filename)
		writeLogLine(targetPath, string(jsonEntry))

		path := logFilePath
		if path == "" {
			configDir, err := os.UserConfigDir()
			if err != nil || configDir == "" {
				configDir = os.TempDir()
			}
			path = filepath.Join(configDir, appDirName, appLogsFileName)
		}
		writeLogLine(path, string(jsonEntry))
	}
}

// buildLogRecord assembles the JSONL entry, adding optional structured fields
// only when present so the legacy four-field shape is preserved.
func buildLogRecord(category, dateTime, level, message string, fields LogFields) map[string]any {
	record := map[string]any{
		"category":  category,
		"timestamp": dateTime,
		"level":     strings.ToUpper(level),
		"message":   message,
	}
	if fields.ID != "" {
		record["id"] = fields.ID
	}
	if fields.Actor != "" {
		record["actor"] = fields.Actor
	}
	if fields.ResourceID != "" {
		record["resourceId"] = fields.ResourceID
	}
	if fields.Status != "" {
		record["status"] = fields.Status
	}
	return record
}

// Init initializes the logger with the application context
func Init(ctx context.Context) {
	mu.Lock()
	defer mu.Unlock()
	appCtx = ctx
}

// Info logs an informational message
func Info(format string, args ...interface{}) {
	emit("info", format, args...)
}

// Warn logs a warning message
func Warn(format string, args ...interface{}) {
	emit("warn", format, args...)
}

// Error logs an error message
func Error(format string, args ...interface{}) {
	emit("error", format, args...)
}

// Fatal logs a fatal message
func Fatal(format string, args ...interface{}) {
	emit("fatal", format, args...)
}

// emit formats a timestamped log message, writes it to stdout, appends a JSON
// record to the main app log file, and emits a "backend-log" Wails event unless
// the logger is in testing mode or no event bus is available.
func emit(level, format string, args ...interface{}) {
	mu.Lock()
	testingMode := isTest
	mu.Unlock()

	message := fmt.Sprintf(format, args...)
	// Trim trailing newlines to avoid double spacing in UI and stdout
	message = strings.TrimRight(message, "\n")

	dateTime := time.Now().Format("2006-01-02 15:04:05")
	logLine := fmt.Sprintf("[%s] [%s] %s", dateTime, strings.ToUpper(level), message)

	// Format entry as JSON object
	jsonEntry, err := json.Marshal(map[string]string{
		"timestamp": dateTime,
		"level":     strings.ToUpper(level),
		"message":   message,
	})

	// Print to stdout and append JSON entry to app_logs.json
	fmt.Println(logLine)
	if err == nil {
		appendToLogFile(string(jsonEntry))
	}

	if app := application.Get(); app != nil && app.Event != nil && !testingMode {
		app.Event.Emit("backend-log", map[string]string{
			"level":   level,
			"message": message,
		})
	}
}

// WailsWriter is an io.Writer that redirects to Wails events
type WailsWriter struct {
	Level string
}

// Write implements io.Writer by emitting each chunk as a log message at the
// writer's configured level. It always reports all bytes as written with a nil
// error.
func (w *WailsWriter) Write(data []byte) (bytesWritten int, err error) {
	emit(w.Level, "%s", string(data))
	return len(data), nil
}
