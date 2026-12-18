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
	defaultMaxLogBackups = 3
)

var (
	maxLogFileSizeBytes = int64(5 * 1024 * 1024)
	maxLogBackups       = defaultMaxLogBackups
	logRetentionMaxAge  = 14 * 24 * time.Hour
	logCleanupInterval  = 6 * time.Hour
	logCleanupNow       = time.Now
)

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

func configuredMaxLogFileSizeBytes() int64 {
	if value, ok := envPositiveInt64(envMaxLogSizeBytes); ok {
		return value
	}
	return maxLogFileSizeBytes
}

func configuredMaxLogBackups() int {
	if value, ok := envPositiveInt(envMaxLogBackups); ok {
		return value
	}
	return maxLogBackups
}

func configuredLogRetentionMaxAge() time.Duration {
	if days, ok := envPositiveInt(envLogRetentionDays); ok {
		return time.Duration(days) * 24 * time.Hour
	}
	return logRetentionMaxAge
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
}

func appendToLogFile(line string) {
	path := resolveLogFileForAppend()
	if path == "" {
		return
	}
	writeLogLine(path, line)
}

// AppendCategorizedLog writes a log entry into a category-specific log file (app-*, history-*, report-*)
func AppendCategorizedLog(category, level, message string) {
	mu.Lock()
	defer mu.Unlock()

	message = strings.TrimRight(message, "\n")
	dateTime := time.Now().Format("2006-01-02 15:04:05")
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

	jsonEntry, err := json.Marshal(map[string]string{
		"category":  cleanCat,
		"timestamp": dateTime,
		"level":     strings.ToUpper(level),
		"message":   message,
	})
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

func (w *WailsWriter) Write(data []byte) (bytesWritten int, err error) {
	emit(w.Level, "%s", string(data))
	return len(data), nil
}
