package logger

import (
	"os"
	"path/filepath"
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
