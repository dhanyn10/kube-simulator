package logger

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	appDirName    = "kube-simulator"
	maxLogBackups = 3
)

var maxLogFileSizeBytes int64 = 5 * 1024 * 1024

var (
	appCtx      context.Context
	mu          sync.Mutex
	isTest      bool
	logFilePath string
)

var resolveLogFileForAppend = GetLogFilePath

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
	_ = os.MkdirAll(dir, 0755)
	logFilePath = filepath.Join(dir, "app_logs.jsonl")
	return logFilePath
}

// SetLogFilePath allows setting a custom log file path (useful in tests)
func SetLogFilePath(path string) {
	mu.Lock()
	defer mu.Unlock()
	logFilePath = path
}

func rotateLogIfNeeded(path string) {
	info, err := os.Stat(path)
	if err != nil || info.IsDir() || info.Size() < maxLogFileSizeBytes {
		return
	}

	for index := maxLogBackups - 1; index >= 1; index-- {
		olderPath := fmt.Sprintf("%s.%d", path, index)
		newerPath := fmt.Sprintf("%s.%d", path, index+1)
		_ = os.Remove(newerPath)
		_ = os.Rename(olderPath, newerPath)
	}

	_ = os.Remove(path + ".1")
	_ = os.Rename(path, path+".1")
}

func openLogFileForAppend(path string) (*os.File, error) {
	rotateLogIfNeeded(path)
	return os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
}

func appendToLogFile(line string) {
	path := resolveLogFileForAppend()
	if path == "" {
		return
	}
	logFile, err := openLogFileForAppend(path)
	if err != nil {
		return
	}
	defer logFile.Close()
	_, _ = logFile.WriteString(line + "\n")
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
	_ = os.MkdirAll(dir, 0755)

	cleanCat := strings.ToLower(strings.TrimSpace(category))
	var filename string
	switch cleanCat {
	case "canvas", "history":
		filename = fmt.Sprintf("history-%s.jsonl", dateSuffix)
	case "kubeconsole", "terminal", "console":
		filename = fmt.Sprintf("kubeconsole-%s.jsonl", dateSuffix)
	case "report", "simulation":
		filename = fmt.Sprintf("report-%s.jsonl", dateSuffix)
	default:
		filename = fmt.Sprintf("app-%s.jsonl", dateSuffix)
	}

	jsonEntry, err := json.Marshal(map[string]string{
		"category":  cleanCat,
		"timestamp": dateTime,
		"level":     strings.ToUpper(level),
		"message":   message,
	})
	if err == nil {
		jsonLine := string(jsonEntry) + "\n"

		targetPath := filepath.Join(dir, filename)
		catFile, err := openLogFileForAppend(targetPath)
		if err == nil {
			_, _ = catFile.WriteString(jsonLine)
			catFile.Close()
		}

		path := logFilePath
		if path == "" {
			configDir, err := os.UserConfigDir()
			if err != nil || configDir == "" {
				configDir = os.TempDir()
			}
			path = filepath.Join(configDir, appDirName, "app_logs.jsonl")
		}
		appFile, err := openLogFileForAppend(path)
		if err == nil {
			_, _ = appFile.WriteString(jsonLine)
			appFile.Close()
		}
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
