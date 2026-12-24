package db

import (
	"os"
	"reflect"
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

func TestMetricHistoryManager_ClearHistoryRemovesAllRuns(t *testing.T) {
	manager := newQueryTestManager(t)
	seedQueryHistoryPoints(t, manager)

	if err := manager.ClearHistory(); err != nil {
		t.Fatalf("ClearHistory failed: %v", err)
	}
	result, err := manager.QueryHistory(domain.MetricHistoryQuery{RunID: "run-q", Limit: 10})
	if err != nil {
		t.Fatalf("QueryHistory failed: %v", err)
	}
	if result.Total != 0 || len(result.Points) != 0 {
		t.Fatalf("expected all rows cleared, got total=%d points=%d", result.Total, len(result.Points))
	}
}

func newQueryTestManager(t *testing.T) *MetricHistoryManager {
	t.Helper()
	tmpDir := t.TempDir()
	oldHome := os.Getenv("HOME")
	oldUserProfile := os.Getenv("USERPROFILE")
	os.Setenv("HOME", tmpDir)
	os.Setenv("USERPROFILE", tmpDir)
	t.Cleanup(func() {
		os.Setenv("HOME", oldHome)
		os.Setenv("USERPROFILE", oldUserProfile)
	})

	manager := NewMetricHistoryManager()
	if err := manager.Init(); err != nil {
		t.Fatalf("Init failed: %v", err)
	}
	t.Cleanup(manager.Close)
	return manager
}

func seedQueryHistoryPoints(t *testing.T, manager *MetricHistoryManager) {
	t.Helper()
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
}

func assertRawHistoryPages(t *testing.T, manager *MetricHistoryManager) {
	t.Helper()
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
}

func expectedMetricBuckets() []domain.MetricHistoryAggregate {
	return []domain.MetricHistoryAggregate{
		{
			RunID: "run-q", WorkloadID: "dep-1",
			BucketIndex: 0, BucketStartTick: 0, BucketEndTick: 1,
			FirstTick: 1, LastTick: 1, SampleCount: 1,
			CPUPercentAvg: 10, CPUPercentMin: 10, CPUPercentMax: 10,
			MemoryPercentAvg: 20, MemoryPercentMin: 20, MemoryPercentMax: 20,
			CPUValueAvg: 100, CPUValueMin: 100, CPUValueMax: 100,
			MemoryValueAvg: 200, MemoryValueMin: 200, MemoryValueMax: 200,
			TrafficRPMAvg: 100, TrafficRPMMin: 100, TrafficRPMMax: 100,
			LatencyMsAvg: 10, LatencyMsMin: 10, LatencyMsMax: 10,
			ReplicasAvg: 2, ReplicasMin: 2, ReplicasMax: 2,
		},
		{
			RunID: "run-q", WorkloadID: "dep-1",
			BucketIndex: 1, BucketStartTick: 2, BucketEndTick: 3,
			FirstTick: 2, LastTick: 3, SampleCount: 2,
			CPUPercentAvg: 25, CPUPercentMin: 20, CPUPercentMax: 30,
			MemoryPercentAvg: 35, MemoryPercentMin: 30, MemoryPercentMax: 40,
			CPUValueAvg: 250, CPUValueMin: 200, CPUValueMax: 300,
			MemoryValueAvg: 350, MemoryValueMin: 300, MemoryValueMax: 400,
			TrafficRPMAvg: 250, TrafficRPMMin: 200, TrafficRPMMax: 300,
			LatencyMsAvg: 25, LatencyMsMin: 20, LatencyMsMax: 30,
			ReplicasAvg: 3, ReplicasMin: 2, ReplicasMax: 4,
			IsThrottled: true,
		},
		{
			RunID: "run-q", WorkloadID: "dep-1",
			BucketIndex: 2, BucketStartTick: 4, BucketEndTick: 5,
			FirstTick: 4, LastTick: 4, SampleCount: 1,
			CPUPercentAvg: 40, CPUPercentMin: 40, CPUPercentMax: 40,
			MemoryPercentAvg: 50, MemoryPercentMin: 50, MemoryPercentMax: 50,
			CPUValueAvg: 400, CPUValueMin: 400, CPUValueMax: 400,
			MemoryValueAvg: 500, MemoryValueMin: 500, MemoryValueMax: 500,
			TrafficRPMAvg: 400, TrafficRPMMin: 400, TrafficRPMMax: 400,
			LatencyMsAvg: 40, LatencyMsMin: 40, LatencyMsMax: 40,
			ReplicasAvg: 6, ReplicasMin: 6, ReplicasMax: 6,
			IsOOM: true,
		},
	}
}

func assertAggregatedHistoryBuckets(t *testing.T, manager *MetricHistoryManager) {
	t.Helper()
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
	expected := expectedMetricBuckets()
	for i := range expected {
		if !reflect.DeepEqual(agg.Buckets[i], expected[i]) {
			t.Fatalf("bucket %d mismatch:\n got: %+v\nwant: %+v", i, agg.Buckets[i], expected[i])
		}
	}
}

func assertAggregatedPaginationAndEdges(t *testing.T, manager *MetricHistoryManager) {
	t.Helper()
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

func TestMetricHistoryManager_QueryRangeAndDownsample(t *testing.T) {
	manager := newQueryTestManager(t)
	seedQueryHistoryPoints(t, manager)
	assertRawHistoryPages(t, manager)
	assertAggregatedHistoryBuckets(t, manager)
	assertAggregatedPaginationAndEdges(t, manager)
}

func TestMetricHistoryManager_QueryLatestRun(t *testing.T) {
	manager := newQueryTestManager(t)
	empty, err := manager.QueryHistory(domain.MetricHistoryQuery{Latest: true})
	if err != nil || empty.RunID != "" || empty.Total != 0 || len(empty.Points) != 0 {
		t.Fatalf("expected empty latest result before writes: %+v err=%v", empty, err)
	}

	seedQueryHistoryPoints(t, manager)
	latest, err := manager.QueryHistory(domain.MetricHistoryQuery{Latest: true, Limit: 2})
	if err != nil {
		t.Fatalf("latest query failed: %v", err)
	}
	if latest.RunID != "run-q" || latest.Total != 5 || len(latest.Points) != 2 || !latest.HasMore {
		t.Fatalf("unexpected latest query result: %+v", latest)
	}
	if latest.Points[0].Timestamp != 100 || latest.Points[1].Timestamp != 200 {
		t.Fatalf("unexpected latest query page order: %+v", latest.Points)
	}

	latestAgg, err := manager.QueryHistory(domain.MetricHistoryQuery{Latest: true, BucketSize: 2})
	if err != nil || latestAgg.RunID != "run-q" || latestAgg.Mode != "aggregated" || latestAgg.Total != 4 {
		t.Fatalf("unexpected latest aggregate result: %+v err=%v", latestAgg, err)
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
