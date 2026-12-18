package logger

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestLogger(t *testing.T) {
	isTest = true
	// Test without context
	Init(nil)
	Info("info message no ctx")

	// Test with context
	Init(context.Background())

	// Test different log levels
	Info("info message")
	Warn("warn message")
	Error("error message")
	Fatal("fatal message")

	// Test WailsWriter
	writer := &WailsWriter{Level: "info"}
	n, err := writer.Write([]byte("writer message"))
	if err != nil {
		t.Errorf("WailsWriter.Write returned error: %v", err)
	}
	if n != len("writer message") {
		t.Errorf("WailsWriter.Write returned %d, want %d", n, len("writer message"))
	}
}

func TestAppendCategorizedLog(t *testing.T) {
	tmpDir, err := os.MkdirTemp("", "kube-logger-test-*")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(tmpDir)

	SetLogFilePath(filepath.Join(tmpDir, "app_logs.jsonl"))

	AppendCategorizedLog("canvas", "info", "Canvas placed card")
	AppendCategorizedLog("kubeconsole", "info", "kubectl get pods")
	AppendCategorizedLog("report", "info", "Simulation metric report")
	AppendCategorizedLog("app", "error", "Backend error occurred")

	data, err := os.ReadFile(GetLogFilePath())
	if err != nil {
		t.Fatalf("Failed to read log file: %v", err)
	}
	content := string(data)
	if !strings.Contains(content, "Canvas placed card") {
		t.Errorf("Expected content to contain canvas log message, got: %s", content)
	}
	if !strings.Contains(content, `"category":"canvas"`) {
		t.Errorf("Expected content to contain canvas category, got: %s", content)
	}
	if !strings.Contains(content, `"category":"kubeconsole"`) {
		t.Errorf("Expected content to contain kubeconsole category, got: %s", content)
	}
}

func TestLoggerCategoriesAndPaths(t *testing.T) {
	tmpDir, err := os.MkdirTemp("", "kube-logger-categories-*")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(tmpDir)

	// Test clearing custom log file path
	SetLogFilePath("")
	path := GetLogFilePath()
	if path == "" {
		t.Error("GetLogFilePath returned empty string")
	}

	SetLogFilePath(filepath.Join(tmpDir, "custom_app.jsonl"))

	AppendCategorizedLog("history", "info", "History step")
	AppendCategorizedLog("terminal", "warn", "Terminal warn")
	AppendCategorizedLog("console", "error", "Console error")
	AppendCategorizedLog("simulation", "info", "Simulation tick")
	AppendCategorizedLog("unknown_cat", "info", "Default category")

	content, err := os.ReadFile(GetLogFilePath())
	if err != nil {
		t.Fatalf("Failed to read log file: %v", err)
	}
	contentStr := string(content)

	if !strings.Contains(contentStr, `"category":"history"`) {
		t.Error("Missing history category in log file")
	}
	if !strings.Contains(contentStr, `"category":"terminal"`) {
		t.Error("Missing terminal category in log file")
	}
	if !strings.Contains(contentStr, `"category":"simulation"`) {
		t.Error("Missing simulation category in log file")
	}
}

func TestAppendToLogFile_InvalidPath(t *testing.T) {
	// Point to an invalid file path (e.g., a directory)
	tmpDir, err := os.MkdirTemp("", "kube-logger-invalid-*")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(tmpDir)

	SetLogFilePath(tmpDir)       // directory instead of file
	appendToLogFile("test line") // Should not panic or fail ungracefully
}

func TestAppendCategorizedLog_DefaultPath(t *testing.T) {
	oldPath := GetLogFilePath()
	defer SetLogFilePath(oldPath)

	SetLogFilePath("")
	AppendCategorizedLog("report", "info", "Report message to default path")
}

func TestAppendToLogFile_EmptyPath(t *testing.T) {
	appendToLogFile("test append direct")
}

func TestEmit_LiveMode(t *testing.T) {
	isTest = false
	defer func() { isTest = true }()

	tmpDir := t.TempDir()
	logFile := filepath.Join(tmpDir, "emit_test.log")
	SetLogFilePath(logFile)
	defer SetLogFilePath("")

	emit("INFO", "Live mode emit test message")

	content, err := os.ReadFile(logFile)
	if err != nil {
		t.Fatalf("Failed to read log file: %v", err)
	}
	if !strings.Contains(string(content), "Live mode emit test message") {
		t.Errorf("Expected log file to contain emit message")
	}
}

func TestCoverage_UserConfigDirFallback(t *testing.T) {
	originalPath := logFilePath
	defer func() { logFilePath = originalPath }()

	t.Setenv("AppData", "")
	t.Setenv("HOME", "")
	t.Setenv("XDG_CONFIG_HOME", "")

	logFilePath = ""
	AppendCategorizedLog("app", "info", "fallback config dir")

	logFilePath = ""
	path := GetLogFilePath()
	if path == "" {
		t.Fatal("Expected GetLogFilePath to fall back to the temp directory")
	}
}

func TestCoverage_AppendToLogFileEmptyPath(t *testing.T) {
	original := resolveLogFileForAppend
	resolveLogFileForAppend = func() string { return "" }
	defer func() { resolveLogFileForAppend = original }()

	appendToLogFile("should be ignored")
}

func TestCoverage_EmitLiveWithApplication(t *testing.T) {
	originalTest := isTest
	isTest = false
	defer func() { isTest = originalTest }()

	originalPath := logFilePath
	logFilePath = filepath.Join(t.TempDir(), "app_logs.jsonl")
	defer func() { logFilePath = originalPath }()

	app := application.New(application.Options{})
	if app == nil {
		t.Fatal("Expected application instance")
	}
	emit("info", "live application emit")
}

func setSmallLogLimit(t *testing.T, limit int64) {
	t.Helper()
	original := maxLogFileSizeBytes
	maxLogFileSizeBytes = limit
	t.Cleanup(func() { maxLogFileSizeBytes = original })
}

func TestCoverage_LogRotation_DirectAppend(t *testing.T) {
	tmpDir := t.TempDir()
	originalPath := logFilePath
	defer func() { logFilePath = originalPath }()
	setSmallLogLimit(t, 16)

	logPath := filepath.Join(tmpDir, "app_logs.jsonl")
	logFilePath = logPath
	if err := os.WriteFile(logPath, []byte("old-content-that-exceeds-limit"), 0644); err != nil {
		t.Fatal(err)
	}

	appendToLogFile("rotated-entry")

	base, err := os.ReadFile(logPath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(base), "rotated-entry") {
		t.Errorf("Expected active log to contain new entry, got %q", string(base))
	}
	backup, err := os.ReadFile(logPath + ".1")
	if err != nil {
		t.Fatalf("Expected backup log file: %v", err)
	}
	if !strings.Contains(string(backup), "old-content-that-exceeds-limit") {
		t.Errorf("Expected backup to contain old content, got %q", string(backup))
	}
}

func TestCoverage_LogRotation_KeepsLimitedBackups(t *testing.T) {
	tmpDir := t.TempDir()
	originalPath := logFilePath
	defer func() { logFilePath = originalPath }()
	setSmallLogLimit(t, 16)

	logPath := filepath.Join(tmpDir, "app_logs.jsonl")
	logFilePath = logPath
	files := map[string]string{
		logPath:        "current-large-content",
		logPath + ".1": "backup-one",
		logPath + ".2": "backup-two",
		logPath + ".3": "backup-three",
	}
	for path, content := range files {
		if err := os.WriteFile(path, []byte(content), 0644); err != nil {
			t.Fatal(err)
		}
	}

	appendToLogFile("new-entry")

	checks := map[string]string{
		logPath + ".1": "current-large-content",
		logPath + ".2": "backup-one",
		logPath + ".3": "backup-two",
	}
	for path, want := range checks {
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("Expected rotated file %s: %v", path, err)
		}
		if string(data) != want {
			t.Errorf("Expected %s to contain %q, got %q", path, want, string(data))
		}
	}
	if _, err := os.Stat(logPath + fmt.Sprintf(".%d", maxLogBackups+1)); !os.IsNotExist(err) {
		t.Error("Expected no backup beyond maxLogBackups")
	}
}

func TestCoverage_LogRotation_CategorizedLogs(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("AppData", tmpDir)
	t.Setenv("HOME", tmpDir)
	t.Setenv("XDG_CONFIG_HOME", tmpDir)

	originalPath := logFilePath
	defer func() { logFilePath = originalPath }()
	setSmallLogLimit(t, 16)

	configDir, err := os.UserConfigDir()
	if err != nil {
		t.Fatal(err)
	}
	dateSuffix := time.Now().Format("20060102")
	categoryPath := filepath.Join(configDir, appDirName, fmt.Sprintf("history-%s.jsonl", dateSuffix))
	appLogPath := filepath.Join(tmpDir, "app_logs.jsonl")
	logFilePath = appLogPath

	if err := os.MkdirAll(filepath.Dir(categoryPath), 0755); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{categoryPath, appLogPath} {
		if err := os.WriteFile(path, []byte("old-content-that-exceeds-limit"), 0644); err != nil {
			t.Fatal(err)
		}
	}

	AppendCategorizedLog("history", "info", "categorized entry")

	for _, path := range []string{categoryPath, appLogPath} {
		if _, err := os.Stat(path + ".1"); err != nil {
			t.Errorf("Expected rotated backup for %s: %v", path, err)
		}
	}
}

func TestCoverage_LogFileNameHelpers(t *testing.T) {
	backupCases := []struct {
		input string
		want  bool
	}{
		{"", false},
		{".", false},
		{".1", true},
		{".12", true},
		{"1", false},
		{".a", false},
		{".1a", false},
	}
	for _, tc := range backupCases {
		if got := isBackupSuffix(tc.input); got != tc.want {
			t.Errorf("isBackupSuffix(%q) = %v, want %v", tc.input, got, tc.want)
		}
	}

	managedCases := []struct {
		name string
		want bool
	}{
		{"app_logs.jsonl", true},
		{"app_logs.jsonl.1", true},
		{"app-20250101.jsonl", true},
		{"app-20250101.jsonl.2", true},
		{"history-20250101.jsonl.1", true},
		{"kubeconsole-20250101.jsonl", true},
		{"report-20250101.jsonl", true},
		{"notes.txt", false},
		{"data.jsonl", false},
		{"app-20250101.jsonl.bad", false},
		{"history-20250101.log", false},
	}
	for _, tc := range managedCases {
		if got := isManagedLogFileName(tc.name); got != tc.want {
			t.Errorf("isManagedLogFileName(%q) = %v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestCoverage_CleanupExpiredLogFiles(t *testing.T) {
	cleanupExpiredLogFiles(filepath.Join(t.TempDir(), "missing"))

	tmpDir := t.TempDir()
	oldTime := time.Now().Add(-(logRetentionMaxAge + 24*time.Hour))
	recentTime := time.Now()

	oldLog := filepath.Join(tmpDir, "app-20240101.jsonl")
	recentLog := filepath.Join(tmpDir, "history-20250101.jsonl")
	oldNonLog := filepath.Join(tmpDir, "readme.txt")
	subDir := filepath.Join(tmpDir, "app-dir.jsonl")

	for _, path := range []string{oldLog, recentLog, oldNonLog} {
		if err := os.WriteFile(path, []byte("{}"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.MkdirAll(subDir, 0755); err != nil {
		t.Fatal(err)
	}
	_ = os.Chtimes(oldLog, oldTime, oldTime)
	_ = os.Chtimes(oldNonLog, oldTime, oldTime)
	_ = os.Chtimes(recentLog, recentTime, recentTime)

	cleanupExpiredLogFiles(tmpDir)

	if _, err := os.Stat(oldLog); !os.IsNotExist(err) {
		t.Error("Expected expired managed log to be removed")
	}
	if _, err := os.Stat(recentLog); err != nil {
		t.Errorf("Expected recent managed log to remain: %v", err)
	}
	if _, err := os.Stat(oldNonLog); err != nil {
		t.Errorf("Expected non-log file to remain: %v", err)
	}
	if _, err := os.Stat(subDir); err != nil {
		t.Errorf("Expected directory to remain: %v", err)
	}
}

func TestCoverage_CleanupExpiredLogFiles_EntryInfoError(t *testing.T) {
	tmpDir := t.TempDir()
	logPath := filepath.Join(tmpDir, "app-20240101.jsonl")
	if err := os.WriteFile(logPath, []byte("{}"), 0644); err != nil {
		t.Fatal(err)
	}

	original := logEntryFileInfo
	logEntryFileInfo = func(_ os.DirEntry) (os.FileInfo, error) {
		return nil, errors.New("info failed")
	}
	defer func() { logEntryFileInfo = original }()

	cleanupExpiredLogFiles(tmpDir)

	if _, err := os.Stat(logPath); err != nil {
		t.Errorf("Expected log file to remain when entry info fails: %v", err)
	}
}

func TestCoverage_CleanupExpiredLogFilesIfDue(t *testing.T) {
	tmpDir := t.TempDir()
	now := time.Now()
	originalNow := logCleanupNow
	logCleanupNow = func() time.Time { return now }
	defer func() { logCleanupNow = originalNow }()

	cleanupExpiredLogFilesIfDue(tmpDir)

	oldLog := filepath.Join(tmpDir, "app-20240101.jsonl")
	if err := os.WriteFile(oldLog, []byte("{}"), 0644); err != nil {
		t.Fatal(err)
	}
	oldTime := now.Add(-(logRetentionMaxAge + time.Hour))
	_ = os.Chtimes(oldLog, oldTime, oldTime)

	cleanupExpiredLogFilesIfDue(tmpDir)
	if _, err := os.Stat(oldLog); err != nil {
		t.Errorf("Expected cleanup to be skipped before interval elapsed: %v", err)
	}

	now = now.Add(logCleanupInterval + time.Minute)
	cleanupExpiredLogFilesIfDue(tmpDir)
	if _, err := os.Stat(oldLog); !os.IsNotExist(err) {
		t.Error("Expected expired log to be removed after cleanup interval elapsed")
	}
}

func TestCoverage_RotationFailure_RemoveBackupError(t *testing.T) {
	tmpDir := t.TempDir()
	logPath := filepath.Join(tmpDir, "app_logs.jsonl")
	if err := os.WriteFile(logPath, []byte(strings.Repeat("x", 32)), 0644); err != nil {
		t.Fatal(err)
	}
	for _, suffix := range []string{".1", ".2"} {
		if err := os.WriteFile(logPath+suffix, []byte("backup"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	blockingDir := logPath + ".3"
	if err := os.MkdirAll(blockingDir, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(blockingDir, "nested.txt"), []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}

	setSmallLogLimit(t, 16)
	rotateLogIfNeeded(logPath)

	info, err := os.Stat(logPath)
	if err != nil {
		t.Fatal(err)
	}
	if info.Size() != 0 {
		t.Errorf("Expected fallback truncate to reset active log, got size %d", info.Size())
	}
}

func TestCoverage_RotationFailure_RenameErrors(t *testing.T) {
	originalRename := renameLogFile
	renameLogFile = func(_, _ string) error {
		return errors.New("rename failed")
	}
	defer func() { renameLogFile = originalRename }()
	setSmallLogLimit(t, 16)

	t.Run("rename existing backup fails and active log truncates", func(t *testing.T) {
		tmpDir := t.TempDir()
		logPath := filepath.Join(tmpDir, "app_logs.jsonl")
		if err := os.WriteFile(logPath, []byte(strings.Repeat("x", 32)), 0644); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(logPath+".1", []byte("backup"), 0644); err != nil {
			t.Fatal(err)
		}

		rotateLogIfNeeded(logPath)

		info, err := os.Stat(logPath)
		if err != nil {
			t.Fatal(err)
		}
		if info.Size() != 0 {
			t.Errorf("Expected truncated active log, got size %d", info.Size())
		}
	})

	t.Run("rename active log fails and truncate fallback fails", func(t *testing.T) {
		tmpDir := t.TempDir()
		logPath := filepath.Join(tmpDir, "app_logs.jsonl")
		content := strings.Repeat("x", 32)
		if err := os.WriteFile(logPath, []byte(content), 0644); err != nil {
			t.Fatal(err)
		}

		originalTruncate := truncateLogFile
		truncateLogFile = func(_ string, _ int64) error {
			return errors.New("truncate failed")
		}
		defer func() { truncateLogFile = originalTruncate }()

		rotateLogIfNeeded(logPath)

		info, err := os.Stat(logPath)
		if err != nil {
			t.Fatal(err)
		}
		if info.Size() != int64(len(content)) {
			t.Errorf("Expected active log unchanged after failed truncate, got size %d", info.Size())
		}
	})
}

func TestCoverage_LogConfigFromEnv(t *testing.T) {
	t.Run("empty values use defaults", func(t *testing.T) {
		t.Setenv(envMaxLogSizeBytes, "")
		t.Setenv(envMaxLogBackups, "")
		t.Setenv(envLogRetentionDays, "")
		if got := configuredMaxLogFileSizeBytes(); got != maxLogFileSizeBytes {
			t.Errorf("unexpected max size: %d", got)
		}
		if got := configuredMaxLogBackups(); got != maxLogBackups {
			t.Errorf("unexpected max backups: %d", got)
		}
		if got := configuredLogRetentionMaxAge(); got != logRetentionMaxAge {
			t.Errorf("unexpected retention: %v", got)
		}
	})

	t.Run("valid values override defaults", func(t *testing.T) {
		t.Setenv(envMaxLogSizeBytes, "1024")
		t.Setenv(envMaxLogBackups, "5")
		t.Setenv(envLogRetentionDays, "3")
		if got := configuredMaxLogFileSizeBytes(); got != 1024 {
			t.Errorf("expected max size 1024, got %d", got)
		}
		if got := configuredMaxLogBackups(); got != 5 {
			t.Errorf("expected max backups 5, got %d", got)
		}
		if got := configuredLogRetentionMaxAge(); got != 3*24*time.Hour {
			t.Errorf("expected retention 72h, got %v", got)
		}
	})

	t.Run("invalid values use defaults", func(t *testing.T) {
		t.Setenv(envMaxLogSizeBytes, "invalid")
		t.Setenv(envMaxLogBackups, "0")
		t.Setenv(envLogRetentionDays, "-2")
		if got := configuredMaxLogFileSizeBytes(); got != maxLogFileSizeBytes {
			t.Errorf("expected default max size, got %d", got)
		}
		if got := configuredMaxLogBackups(); got != maxLogBackups {
			t.Errorf("expected default max backups, got %d", got)
		}
		if got := configuredLogRetentionMaxAge(); got != logRetentionMaxAge {
			t.Errorf("expected default retention, got %v", got)
		}
	})
}

func TestCoverage_EnvOverrideRotation(t *testing.T) {
	t.Setenv(envMaxLogSizeBytes, "16")
	t.Setenv(envMaxLogBackups, "2")

	tmpDir := t.TempDir()
	logPath := filepath.Join(tmpDir, "app_logs.jsonl")
	if err := os.WriteFile(logPath, []byte("current-large-content"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(logPath+".1", []byte("backup-one"), 0644); err != nil {
		t.Fatal(err)
	}

	rotateLogIfNeeded(logPath)

	if data, err := os.ReadFile(logPath + ".1"); err != nil || string(data) != "current-large-content" {
		t.Fatalf("unexpected .1 content: %q (err: %v)", string(data), err)
	}
	if data, err := os.ReadFile(logPath + ".2"); err != nil || string(data) != "backup-one" {
		t.Fatalf("unexpected .2 content: %q (err: %v)", string(data), err)
	}
	if _, err := os.Stat(logPath + ".3"); !os.IsNotExist(err) {
		t.Error("Expected only 2 backups configured by env")
	}
}

func TestCoverage_RotateLogIfNeeded_BelowLimit(t *testing.T) {
	tmpDir := t.TempDir()
	logPath := filepath.Join(tmpDir, "app_logs.jsonl")
	if err := os.WriteFile(logPath, []byte("small"), 0644); err != nil {
		t.Fatal(err)
	}
	setSmallLogLimit(t, 1024)

	rotateLogIfNeeded(logPath)

	if _, err := os.Stat(logPath + ".1"); !os.IsNotExist(err) {
		t.Error("Expected no rotation when file size is below limit")
	}
	if size, ok := logFileSizes[logPath]; !ok || size != 5 {
		t.Errorf("Expected cached file size 5, got %d (ok: %v)", size, ok)
	}
}
