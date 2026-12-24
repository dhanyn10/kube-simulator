package app

import (
	"context"
	"encoding/json"
	"os"
	"strings"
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

	rawQuery := app.QuerySimulationMetricHistory(`{"runId":"run-app","workloadId":"dep-1","fromTick":1,"toTick":2,"limit":1}`)
	var rawResult map[string]any
	if err := json.Unmarshal([]byte(rawQuery), &rawResult); err != nil {
		t.Fatalf("raw query JSON invalid: %v (%s)", err, rawQuery)
	}
	if rawResult["mode"] != "raw" || rawResult["total"].(float64) != 2 || rawResult["hasMore"] != true {
		t.Fatalf("unexpected raw query result: %s", rawQuery)
	}

	aggQuery := app.QuerySimulationMetricHistory(`{"runId":"run-app","fromTick":0,"toTick":10,"bucketSize":10}`)
	var agg map[string]any
	if err := json.Unmarshal([]byte(aggQuery), &agg); err != nil {
		t.Fatalf("aggregate query JSON invalid: %v (%s)", err, aggQuery)
	}
	if agg["mode"] != "aggregated" || agg["total"].(float64) != 1 {
		t.Fatalf("unexpected aggregate query result: %s", aggQuery)
	}
	buckets := agg["buckets"].([]any)
	bucket := buckets[0].(map[string]any)
	if bucket["sampleCount"].(float64) != 2 || bucket["cpuPercentAvg"].(float64) != 37.5 {
		t.Fatalf("unexpected aggregate bucket: %s", aggQuery)
	}

	invalid := app.QuerySimulationMetricHistory(`not-json`)
	if !strings.Contains(invalid, `"error"`) {
		t.Fatalf("expected error JSON for malformed query, got %s", invalid)
	}

	if !app.ClearSimulationMetricHistory() {
		t.Fatal("expected ClearSimulationMetricHistory to succeed")
	}
	cleared := app.GetSimulationMetricHistory("run-app", 0)
	if cleared != "[]" {
		t.Fatalf("expected cleared history to return [], got %s", cleared)
	}
	clearedQuery := app.QuerySimulationMetricHistory(`{"runId":"run-app","limit":10}`)
	var clearedResult map[string]any
	if err := json.Unmarshal([]byte(clearedQuery), &clearedResult); err != nil {
		t.Fatalf("cleared query JSON invalid: %v (%s)", err, clearedQuery)
	}
	if clearedResult["total"].(float64) != 0 {
		t.Fatalf("expected cleared persisted history, got %s", clearedQuery)
	}
}
