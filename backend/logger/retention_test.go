package logger

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// restoreRetentionState snapshots and restores mutable retention globals.
func restoreRetentionState(t *testing.T) {
	t.Helper()
	prevPath := logFilePath
	prevRetention := logRetentionMaxAge
	prevTotal := maxLogTotalBytes.Load()
	t.Cleanup(func() {
		logFilePath = prevPath
		logRetentionMaxAge = prevRetention
		maxLogTotalBytes.Store(prevTotal)
	})
}

func TestSetLogRetentionDays_ClampsAndRejects(t *testing.T) {
	restoreRetentionState(t)

	SetLogRetentionDays(20)
	if got := GetLogConfig().RetentionDays; got != 20 {
		t.Fatalf("expected 20 days, got %d", got)
	}

	// Above the ceiling is clamped down to the 30-day maximum.
	SetLogRetentionDays(99)
	if got := GetLogConfig().RetentionDays; got != MaxLogRetentionDaysCeiling {
		t.Fatalf("expected clamp to %d days, got %d", MaxLogRetentionDaysCeiling, got)
	}

	// Non-positive values are ignored, keeping the previous value.
	SetLogRetentionDays(0)
	SetLogRetentionDays(-5)
	if got := GetLogConfig().RetentionDays; got != MaxLogRetentionDaysCeiling {
		t.Fatalf("expected %d days after invalid input, got %d", MaxLogRetentionDaysCeiling, got)
	}
}

func TestConfiguredLogRetentionMaxAge_EnvOverrideClampedTo30Days(t *testing.T) {
	restoreRetentionState(t)

	t.Setenv(envLogRetentionDays, "10")
	if got := configuredLogRetentionMaxAge(); got != 10*24*time.Hour {
		t.Fatalf("expected 10 days, got %v", got)
	}

	t.Setenv(envLogRetentionDays, "365")
	if got := configuredLogRetentionMaxAge(); got != time.Duration(MaxLogRetentionDaysCeiling)*24*time.Hour {
		t.Fatalf("expected env override clamped to %d days, got %v", MaxLogRetentionDaysCeiling, got)
	}
}

func TestSetLogMaxTotalBytes_ClampsToCeilingAndRejects(t *testing.T) {
	restoreRetentionState(t)

	SetLogMaxTotalBytes(256 * 1024 * 1024)
	if got := GetLogConfig().MaxTotalBytes; got != 256*1024*1024 {
		t.Fatalf("expected 256MiB, got %d", got)
	}

	// Above the ceiling is clamped down to 1 GiB.
	SetLogMaxTotalBytes(MaxLogTotalBytesCeiling + 999)
	if got := GetLogConfig().MaxTotalBytes; got != MaxLogTotalBytesCeiling {
		t.Fatalf("expected ceiling clamp, got %d", got)
	}

	// Non-positive values are ignored.
	SetLogMaxTotalBytes(0)
	if got := GetLogConfig().MaxTotalBytes; got != MaxLogTotalBytesCeiling {
		t.Fatalf("expected value to be unchanged after invalid input, got %d", got)
	}

	if GetLogConfig().CeilingBytes != MaxLogTotalBytesCeiling {
		t.Fatalf("ceiling should always be %d", MaxLogTotalBytesCeiling)
	}
}

func TestConfiguredMaxLogTotalBytes_EnvOverrideClamped(t *testing.T) {
	restoreRetentionState(t)

	t.Setenv(envMaxLogTotalBytes, "2048")
	if got := configuredMaxLogTotalBytes(); got != 2048 {
		t.Fatalf("expected env override 2048, got %d", got)
	}

	t.Setenv(envMaxLogTotalBytes, "999999999999")
	if got := configuredMaxLogTotalBytes(); got != MaxLogTotalBytesCeiling {
		t.Fatalf("expected env override clamped to ceiling, got %d", got)
	}
}

func TestEnforceLogTotalQuota_EvictsOldestFirst(t *testing.T) {
	restoreRetentionState(t)
	dir := t.TempDir()
	logFilePath = filepath.Join(dir, "app_logs.jsonl")

	// Two managed files plus one unrelated file. 10 bytes each pair.
	oldLog := filepath.Join(dir, "app-20240101.jsonl.1")
	newLog := filepath.Join(dir, "app-20240102.jsonl")
	keep := filepath.Join(dir, "notes.txt")
	payload := make([]byte, 10)
	for _, p := range []string{oldLog, newLog, keep} {
		if err := os.WriteFile(p, payload, 0644); err != nil {
			t.Fatal(err)
		}
	}
	oldTime := time.Now().Add(-72 * time.Hour)
	_ = os.Chtimes(oldLog, oldTime, oldTime)

	// Cap of 15 bytes forces removal of the oldest file (10 bytes) to reach <= 15.
	maxLogTotalBytes.Store(15)
	enforceLogTotalQuota(dir)

	if _, err := os.Stat(oldLog); !os.IsNotExist(err) {
		t.Error("expected oldest managed log to be evicted")
	}
	if _, err := os.Stat(newLog); err != nil {
		t.Errorf("expected newer managed log to remain: %v", err)
	}
	if _, err := os.Stat(keep); err != nil {
		t.Errorf("expected unrelated file to remain: %v", err)
	}
}

func TestGetLogStorageInfoAndPurge(t *testing.T) {
	restoreRetentionState(t)
	dir := t.TempDir()
	logFilePath = filepath.Join(dir, "app_logs.jsonl")

	if err := os.WriteFile(filepath.Join(dir, "app-20240101.jsonl"), make([]byte, 12), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "history-20240101.jsonl"), make([]byte, 8), 0644); err != nil {
		t.Fatal(err)
	}
	keep := filepath.Join(dir, "readme.txt")
	if err := os.WriteFile(keep, []byte("keep"), 0644); err != nil {
		t.Fatal(err)
	}

	info := GetLogStorageInfo()
	if info.RetainedBytes != 20 {
		t.Errorf("expected retained 20 bytes, got %d", info.RetainedBytes)
	}
	if info.LogDirectory != dir {
		t.Errorf("expected log dir %s, got %s", dir, info.LogDirectory)
	}

	removed := PurgeAllLogs()
	if removed != 2 {
		t.Errorf("expected 2 files purged, got %d", removed)
	}
	if _, err := os.Stat(keep); err != nil {
		t.Errorf("expected unrelated file to remain after purge: %v", err)
	}
	if after := logDirUsage(dir); after != 0 {
		t.Errorf("expected zero managed bytes after purge, got %d", after)
	}
}

func TestEnforceLogTotalQuota_NonPositiveLimitIsNoop(t *testing.T) {
	restoreRetentionState(t)
	dir := t.TempDir()
	logFilePath = filepath.Join(dir, "app_logs.jsonl")

	logPath := filepath.Join(dir, "app-20240101.jsonl")
	if err := os.WriteFile(logPath, make([]byte, 64), 0644); err != nil {
		t.Fatal(err)
	}

	// A zero limit disables enforcement entirely.
	maxLogTotalBytes.Store(0)
	enforceLogTotalQuota(dir)

	if _, err := os.Stat(logPath); err != nil {
		t.Errorf("expected log file to survive a disabled quota: %v", err)
	}
}

func TestEnforceLogTotalQuota_MissingDirectoryIsNoop(t *testing.T) {
	restoreRetentionState(t)
	maxLogTotalBytes.Store(1)
	// Must not panic or loop when the directory does not exist.
	enforceLogTotalQuota(filepath.Join(t.TempDir(), "does-not-exist"))
}

func TestLogDirUsage_MissingDirectoryReturnsZero(t *testing.T) {
	if got := logDirUsage(filepath.Join(t.TempDir(), "nope")); got != 0 {
		t.Errorf("expected 0 for a missing directory, got %d", got)
	}
}

func TestOldestManagedLogFile_MissingDirectory(t *testing.T) {
	if _, ok := oldestManagedLogFile(filepath.Join(t.TempDir(), "nope")); ok {
		t.Error("expected no result for a missing directory")
	}
}

func TestOldestManagedLogFile_IgnoresUnmanagedFiles(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "readme.txt"), []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}
	if _, ok := oldestManagedLogFile(dir); ok {
		t.Error("expected no managed file to be found")
	}
}

func TestPurgeAllLogs_MissingDirectory(t *testing.T) {
	restoreRetentionState(t)
	logFilePath = filepath.Join(t.TempDir(), "missing", "app_logs.jsonl")
	if removed := PurgeAllLogs(); removed != 0 {
		t.Errorf("expected 0 removals for a missing directory, got %d", removed)
	}
}

func TestLogDirUsage_SkipsUnreadableEntries(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "app-20240101.jsonl"), []byte("x"), 0644); err != nil {
		t.Fatal(err)
	}

	original := logEntryFileInfo
	logEntryFileInfo = func(_ os.DirEntry) (os.FileInfo, error) {
		return nil, errors.New("stat failed")
	}
	defer func() { logEntryFileInfo = original }()

	if got := logDirUsage(dir); got != 0 {
		t.Errorf("expected unreadable entries to be skipped, got %d", got)
	}
	if _, ok := oldestManagedLogFile(dir); ok {
		t.Error("expected unreadable entries to be skipped by oldestManagedLogFile")
	}
}

func TestEnforceLogTotalQuota_EvictsSingleOversizedLogWithoutLooping(t *testing.T) {
	restoreRetentionState(t)
	dir := t.TempDir()
	logFilePath = filepath.Join(dir, "app_logs.jsonl")
	logPath := filepath.Join(dir, "app-20240101.jsonl")
	if err := os.WriteFile(logPath, make([]byte, 64), 0644); err != nil {
		t.Fatal(err)
	}

	maxLogTotalBytes.Store(1)
	// A single oversized log must be evicted once and the loop must terminate
	// (no infinite loop when nothing else can be removed).
	enforceLogTotalQuota(dir)

	if _, err := os.Stat(logPath); !os.IsNotExist(err) {
		t.Error("expected the oversized log to be evicted")
	}
	if after := logDirUsage(dir); after != 0 {
		t.Errorf("expected zero managed bytes after eviction, got %d", after)
	}
}

func TestAppendCategorizedLogWithFields_EmitsStructuredMetadata(t *testing.T) {
	restoreRetentionState(t)
	dir := t.TempDir()
	logFilePath = filepath.Join(dir, "app_logs.jsonl")

	AppendCategorizedLogWithFields("kubeconsole", "info", "$ kubectl get pods", LogFields{
		ID:         "evt-1",
		Actor:      "budi",
		ResourceID: "pod-1",
		Status:     "success",
	})

	data, err := os.ReadFile(logFilePath)
	if err != nil {
		t.Fatalf("failed to read log file: %v", err)
	}
	var record map[string]any
	if err := json.Unmarshal([]byte(strings.TrimSpace(string(data))), &record); err != nil {
		t.Fatalf("entry is not valid JSON: %v", err)
	}

	for key, want := range map[string]string{
		"id":         "evt-1",
		"actor":      "budi",
		"resourceId": "pod-1",
		"status":     "success",
		"category":   "kubeconsole",
		"level":      "INFO",
		"message":    "$ kubectl get pods",
	} {
		if got := record[key]; got != want {
			t.Errorf("expected %s=%q, got %v", key, want, got)
		}
	}
	if _, ok := record["timestamp"].(string); !ok {
		t.Error("expected a string timestamp field")
	}
}

func TestAppendCategorizedLog_KeepsLegacyShapeWithoutFields(t *testing.T) {
	restoreRetentionState(t)
	dir := t.TempDir()
	logFilePath = filepath.Join(dir, "app_logs.jsonl")

	AppendCategorizedLog("app", "warn", "plain message")

	data, err := os.ReadFile(logFilePath)
	if err != nil {
		t.Fatalf("failed to read log file: %v", err)
	}
	var record map[string]any
	if err := json.Unmarshal([]byte(strings.TrimSpace(string(data))), &record); err != nil {
		t.Fatalf("entry is not valid JSON: %v", err)
	}

	// The legacy four-field schema must be preserved exactly.
	if len(record) != 4 {
		t.Errorf("expected 4 fields, got %d: %v", len(record), record)
	}
	for _, absent := range []string{"id", "actor", "resourceId", "status"} {
		if _, ok := record[absent]; ok {
			t.Errorf("expected %q to be omitted", absent)
		}
	}
}

func TestBuildLogRecord_OmitsEmptyFieldsIndividually(t *testing.T) {
	record := buildLogRecord("app", "2025-01-01 00:00:00.000", "info", "msg", LogFields{
		ID:     "only-id",
		Status: "failure",
	})

	if record["id"] != "only-id" {
		t.Errorf("expected id to be set, got %v", record["id"])
	}
	if record["status"] != "failure" {
		t.Errorf("expected status to be set, got %v", record["status"])
	}
	if _, ok := record["actor"]; ok {
		t.Error("expected empty actor to be omitted")
	}
	if _, ok := record["resourceId"]; ok {
		t.Error("expected empty resourceId to be omitted")
	}
}
