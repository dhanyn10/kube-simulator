package main

import (
	"context"
	"encoding/json"
	"os"
	"testing"
)

func TestApp_MetricHistoryBatchWiring(t *testing.T) {
	tmpDir := t.TempDir()
	oldHome := os.Getenv("HOME")
	oldUserProfile := os.Getenv("USERPROFILE")
	os.Setenv("HOME", tmpDir)
	os.Setenv("USERPROFILE", tmpDir)
	defer func() {
		os.Setenv("HOME", oldHome)
		os.Setenv("USERPROFILE", oldUserProfile)
	}()

	app := NewApp()
	if err := app.metricsHistory.Init(); err != nil {
		t.Fatalf("metric history Init failed: %v", err)
	}
	defer app.shutdown(context.Background())

	batch := `{"runId":"run-app","points":[
		{"workloadId":"dep-1","tickIndex":1,"cpuPercent":25},
		{"workloadId":"dep-1","tickIndex":2,"cpuPercent":50}
	]}`
	if !app.RecordSimulationMetricBatch(batch) {
		t.Fatal("expected RecordSimulationMetricBatch to enqueue")
	}
	if !app.FlushSimulationMetricHistory() {
		t.Fatal("expected FlushSimulationMetricHistory to succeed")
	}

	raw := app.GetSimulationMetricHistory("run-app", 0)
	var rows []map[string]any
	if err := json.Unmarshal([]byte(raw), &rows); err != nil {
		t.Fatalf("history JSON invalid: %v (%s)", err, raw)
	}
	if len(rows) != 2 {
		t.Fatalf("expected 2 persisted rows, got %d", len(rows))
	}
}
