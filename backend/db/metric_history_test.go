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

func TestMetricHistoryManager_QueryRangeAndDownsample(t *testing.T) {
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
		{RunID: "run-q", WorkloadID: "dep-1", TickIndex: 1, Timestamp: 100, CPUPercent: 10, MemoryPercent: 20, CPUValue: 100, MemoryValue: 200, TrafficRPM: 100, LatencyMs: 10, Replicas: 2},
		{RunID: "run-q", WorkloadID: "dep-1", TickIndex: 2, Timestamp: 200, CPUPercent: 30, MemoryPercent: 40, CPUValue: 300, MemoryValue: 400, TrafficRPM: 300, LatencyMs: 30, Replicas: 2, IsThrottled: true},
		{RunID: "run-q", WorkloadID: "dep-1", TickIndex: 3, Timestamp: 300, CPUPercent: 20, MemoryPercent: 30, CPUValue: 200, MemoryValue: 300, TrafficRPM: 200, LatencyMs: 20, Replicas: 4},
		{RunID: "run-q", WorkloadID: "dep-1", TickIndex: 4, Timestamp: 400, CPUPercent: 40, MemoryPercent: 50, CPUValue: 400, MemoryValue: 500, TrafficRPM: 400, LatencyMs: 40, Replicas: 6, IsOOM: true},
		{RunID: "run-q", WorkloadID: "dep-2", TickIndex: 2, Timestamp: 210, CPUPercent: 5, MemoryPercent: 10, CPUValue: 50, MemoryValue: 100, TrafficRPM: 50, LatencyMs: 5, Replicas: 1},
		{RunID: "run-other", WorkloadID: "dep-1", TickIndex: 2, Timestamp: 200, CPUPercent: 99},
	}
	if err := manager.WriteBatch(points); err != nil {
		t.Fatalf("WriteBatch failed: %v", err)
	}

	from, to := 2, 3
	raw, err := manager.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", WorkloadID: "dep-1", FromTick: &from, ToTick: &to, Limit: 1,
	})
	if err != nil {
		t.Fatalf("raw query failed: %v", err)
	}
	if raw.Mode != "raw" || raw.Total != 2 || len(raw.Points) != 1 || !raw.HasMore {
		t.Fatalf("unexpected raw page: %+v", raw)
	}
	if raw.Points[0].TickIndex != 2 || raw.Points[0].CPUPercent != 30 {
		t.Fatalf("unexpected raw point: %+v", raw.Points[0])
	}

	rawNext, err := manager.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", WorkloadID: "dep-1", FromTick: &from, ToTick: &to, Limit: 1, Offset: 1,
	})
	if err != nil {
		t.Fatalf("raw offset query failed: %v", err)
	}
	if len(rawNext.Points) != 1 || rawNext.Points[0].TickIndex != 3 || rawNext.HasMore {
		t.Fatalf("unexpected raw offset page: %+v", rawNext)
	}

	from1, to4 := 1, 4
	agg, err := manager.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", WorkloadID: "dep-1", FromTick: &from1, ToTick: &to4, BucketSize: 2,
	})
	if err != nil {
		t.Fatalf("aggregate query failed: %v", err)
	}
	if agg.Mode != "aggregated" || agg.Total != 3 || len(agg.Buckets) != 3 {
		t.Fatalf("unexpected aggregate result: %+v", agg)
	}
	first := agg.Buckets[0]
	if first.BucketIndex != 0 || first.BucketStartTick != 0 || first.BucketEndTick != 1 ||
		first.FirstTick != 1 || first.LastTick != 1 || first.SampleCount != 1 ||
		first.CPUPercentAvg != 10 || first.CPUPercentMin != 10 || first.CPUPercentMax != 10 ||
		first.MemoryPercentAvg != 20 || first.CPUValueAvg != 100 || first.MemoryValueAvg != 200 ||
		first.TrafficRPMAvg != 100 || first.LatencyMsAvg != 10 || first.ReplicasAvg != 2 ||
		first.IsThrottled || first.IsOOM {
		t.Fatalf("unexpected first bucket: %+v", first)
	}
	second := agg.Buckets[1]
	if second.BucketIndex != 1 || second.BucketStartTick != 2 || second.BucketEndTick != 3 ||
		second.FirstTick != 2 || second.LastTick != 3 || second.SampleCount != 2 ||
		second.CPUPercentAvg != 25 || second.CPUPercentMin != 20 || second.CPUPercentMax != 30 ||
		second.MemoryPercentAvg != 35 || second.CPUValueAvg != 250 || second.MemoryValueAvg != 350 ||
		second.TrafficRPMAvg != 250 || second.TrafficRPMMin != 200 || second.TrafficRPMMax != 300 ||
		second.LatencyMsAvg != 25 || second.ReplicasAvg != 3 ||
		second.ReplicasMin != 2 || second.ReplicasMax != 4 ||
		!second.IsThrottled || second.IsOOM {
		t.Fatalf("unexpected second bucket: %+v", second)
	}
	third := agg.Buckets[2]
	if third.BucketIndex != 2 || third.FirstTick != 4 || third.LastTick != 4 ||
		third.SampleCount != 1 || third.CPUPercentAvg != 40 || third.ReplicasAvg != 6 ||
		third.IsThrottled || !third.IsOOM {
		t.Fatalf("unexpected third bucket: %+v", third)
	}

	allWorkloads, err := manager.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", BucketSize: 2, Limit: 1, Offset: 1,
	})
	if err != nil {
		t.Fatalf("all-workloads aggregate query failed: %v", err)
	}
	if allWorkloads.Total != 4 || len(allWorkloads.Buckets) != 1 || !allWorkloads.HasMore {
		t.Fatalf("unexpected paginated aggregate result: %+v", allWorkloads)
	}
	if allWorkloads.Buckets[0].WorkloadID != "dep-1" || allWorkloads.Buckets[0].BucketIndex != 1 {
		t.Fatalf("unexpected ordered aggregate bucket: %+v", allWorkloads.Buckets[0])
	}

	from3, to3 := 3, 3
	single, err := manager.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", WorkloadID: "dep-1", FromTick: &from3, ToTick: &to3, BucketSize: 2,
	})
	if err != nil || len(single.Buckets) != 1 || single.Buckets[0].SampleCount != 1 {
		t.Fatalf("single-point bucket mismatch: %+v err=%v", single, err)
	}

	from5, to2 := 5, 2
	empty, err := manager.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", FromTick: &from5, ToTick: &to2, BucketSize: 2,
	})
	if err != nil || empty.Total != 0 || len(empty.Buckets) != 0 || empty.HasMore {
		t.Fatalf("expected empty result for inverted range: %+v err=%v", empty, err)
	}
	if _, err := manager.QueryHistory(domain.MetricHistoryQuery{RunID: "run-q", BucketSize: -1}); err == nil {
		t.Error("expected negative bucketSize to fail")
	}
	emptyRun, err := manager.QueryHistory(domain.MetricHistoryQuery{RunID: ""})
	if err != nil || emptyRun.Total != 0 || len(emptyRun.Points) != 0 {
		t.Fatalf("expected empty result for missing run id: %+v err=%v", emptyRun, err)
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
