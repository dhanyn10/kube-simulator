package db

import (
	"os"
	"testing"

	"build-wails/backend/domain"
)

func TestMetricHistoryManager_BatchQueryAndPrune(t *testing.T) {
	tmpDir := t.TempDir()
	oldHome := os.Getenv("HOME")
	oldUserProfile := os.Getenv("USERPROFILE")
	os.Setenv("HOME", tmpDir)
	os.Setenv("USERPROFILE", tmpDir)
	defer func() {
		os.Setenv("HOME", oldHome)
		os.Setenv("USERPROFILE", oldUserProfile)
	}()

	manager := NewMetricHistoryManager()
	if err := manager.Init(); err != nil {
		t.Fatalf("Init failed: %v", err)
	}
	defer manager.Close()

	points := []domain.MetricHistoryPoint{
		{RunID: "run-1", WorkloadID: "dep-1", TickIndex: 2, Timestamp: 20, CPUPercent: 20},
		{RunID: "run-1", WorkloadID: "dep-1", TickIndex: 1, Timestamp: 10, CPUPercent: 10},
		{RunID: "run-1", WorkloadID: "dep-1", TickIndex: 1, Timestamp: 10, CPUPercent: 99},
		{RunID: "run-2", WorkloadID: "dep-1", TickIndex: 1, Timestamp: 30, CPUPercent: 30},
		{RunID: "run-3", WorkloadID: "dep-1", TickIndex: 1, Timestamp: 40, CPUPercent: 40},
	}
	if err := manager.WriteBatch(points); err != nil {
		t.Fatalf("WriteBatch failed: %v", err)
	}

	rows, err := manager.GetRunHistory("run-1", 0)
	if err != nil {
		t.Fatalf("GetRunHistory failed: %v", err)
	}
	if len(rows) != 2 {
		t.Fatalf("expected 2 deduplicated rows, got %d", len(rows))
	}
	if rows[0].TickIndex != 1 || rows[0].CPUPercent != 10 || rows[1].TickIndex != 2 {
		t.Fatalf("unexpected row order/content: %+v", rows)
	}

	limited, err := manager.GetRunHistory("run-1", 1)
	if err != nil || len(limited) != 1 {
		t.Fatalf("expected limited query to return 1 row, got %d (err=%v)", len(limited), err)
	}

	if err := manager.PruneOldRuns(2); err != nil {
		t.Fatalf("PruneOldRuns failed: %v", err)
	}
	pruned, err := manager.GetRunHistory("run-1", 0)
	if err != nil {
		t.Fatalf("query after prune failed: %v", err)
	}
	if len(pruned) != 0 {
		t.Fatalf("expected oldest run to be pruned, got %d rows", len(pruned))
	}
	kept, err := manager.GetRunHistory("run-3", 0)
	if err != nil || len(kept) != 1 {
		t.Fatalf("expected newest run to remain, got %d (err=%v)", len(kept), err)
	}
}

func TestMetricHistoryManager_Uninitialized(t *testing.T) {
	manager := NewMetricHistoryManager()
	if err := manager.WriteBatch([]domain.MetricHistoryPoint{{RunID: "r", WorkloadID: "d", TickIndex: 1}}); err == nil {
		t.Error("expected WriteBatch to fail before Init")
	}
	if _, err := manager.GetRunHistory("r", 0); err == nil {
		t.Error("expected GetRunHistory to fail before Init")
	}
	if err := manager.PruneOldRuns(2); err == nil {
		t.Error("expected PruneOldRuns to fail before Init")
	}
	manager.Close()
}
