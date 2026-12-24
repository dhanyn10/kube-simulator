package service

import (
	"errors"
	"testing"

	"build-wails/backend/domain"
)

type mockMetricHistoryRepo struct {
	initErr     error
	initCalled  bool
	closeCalled bool
	clearCalled bool
	points      []domain.MetricHistoryPoint
	pruneKeeps  []int
}

func (m *mockMetricHistoryRepo) Init() error {
	m.initCalled = true
	return m.initErr
}

func (m *mockMetricHistoryRepo) Close() {
	m.closeCalled = true
}

func (m *mockMetricHistoryRepo) WriteBatch(points []domain.MetricHistoryPoint) error {
	m.points = append(m.points, points...)
	return nil
}

func (m *mockMetricHistoryRepo) GetRunHistory(runID string, limit int) ([]domain.MetricHistoryPoint, error) {
	result := make([]domain.MetricHistoryPoint, 0)
	for _, p := range m.points {
		if p.RunID == runID {
			result = append(result, p)
		}
	}
	if limit > 0 && len(result) > limit {
		result = result[:limit]
	}
	return result, nil
}

func (m *mockMetricHistoryRepo) QueryHistory(query domain.MetricHistoryQuery) (domain.MetricHistoryQueryResult, error) {
	result := domain.MetricHistoryQueryResult{
		RunID:   query.RunID,
		Mode:    "raw",
		Points:  []domain.MetricHistoryPoint{},
		Buckets: []domain.MetricHistoryAggregate{},
		Limit:   query.Limit,
		Offset:  query.Offset,
	}
	if query.BucketSize > 0 {
		result.Mode = "aggregated"
		return result, nil
	}
	for _, p := range m.points {
		if p.RunID == query.RunID && (query.WorkloadID == "" || p.WorkloadID == query.WorkloadID) {
			result.Points = append(result.Points, p)
		}
	}
	result.Total = int64(len(result.Points))
	return result, nil
}

func (m *mockMetricHistoryRepo) ClearHistory() error {
	m.clearCalled = true
	m.points = nil
	return nil
}

func (m *mockMetricHistoryRepo) PruneOldRuns(keep int) error {
	m.pruneKeeps = append(m.pruneKeeps, keep)
	return nil
}

func TestMetricHistoryService_QueueFlushValidateAndClose(t *testing.T) {
	oldQueueCap := metricHistoryQueueCapacity
	oldRetain := metricHistoryRetainRuns
	metricHistoryQueueCapacity = 4
	metricHistoryRetainRuns = 2
	defer func() {
		metricHistoryQueueCapacity = oldQueueCap
		metricHistoryRetainRuns = oldRetain
	}()

	repo := &mockMetricHistoryRepo{}
	svc := NewMetricHistoryService(repo)
	if err := svc.Init(); err != nil {
		t.Fatalf("Init failed: %v", err)
	}

	if !svc.Enqueue(`{"runId":"run-1","points":[
		{"workloadId":"dep-1","tickIndex":1,"cpuPercent":10},
		{"workloadId":"","tickIndex":2},
		{"workloadId":"dep-1","tickIndex":-1},
		{"workloadId":"dep-1","tickIndex":2,"cpuPercent":20}
	]}`) {
		t.Fatal("expected valid batch to enqueue")
	}
	if !svc.Enqueue(`not-json`) {
		t.Fatal("enqueue should accept raw payloads without parsing")
	}
	if err := svc.Flush(); err != nil {
		t.Fatalf("Flush failed: %v", err)
	}
	if len(repo.points) != 2 {
		t.Fatalf("expected 2 valid points, got %d: %+v", len(repo.points), repo.points)
	}
	if repo.points[0].RunID != "run-1" || repo.points[1].TickIndex != 2 {
		t.Fatalf("parse did not apply batch runId/fields: %+v", repo.points)
	}
	if len(repo.pruneKeeps) != 1 || repo.pruneKeeps[0] != 2 {
		t.Fatalf("expected prune with keep=2 once, got %v", repo.pruneKeeps)
	}
	if svc.Enqueue("") {
		t.Error("empty payload must be rejected")
	}

	history, err := svc.GetRunHistory("run-1", 0)
	if err != nil || len(history) != 2 {
		t.Fatalf("GetRunHistory failed: len=%d err=%v", len(history), err)
	}
	empty, err := svc.GetRunHistory("", 0)
	if err != nil || len(empty) != 0 {
		t.Fatalf("empty run id should return empty history: len=%d err=%v", len(empty), err)
	}

	svc.Close()
	if !repo.closeCalled {
		t.Error("Close should close repository")
	}
	if svc.Enqueue(`{"runId":"run-2","points":[]}`) {
		t.Error("Enqueue after Close must return false")
	}
	svc.Close()
}

func TestMetricHistoryService_InitErrorAndZeroCapacity(t *testing.T) {
	oldQueueCap := metricHistoryQueueCapacity
	oldRetain := metricHistoryRetainRuns
	metricHistoryQueueCapacity = 0
	metricHistoryRetainRuns = 10
	defer func() {
		metricHistoryQueueCapacity = oldQueueCap
		metricHistoryRetainRuns = oldRetain
	}()

	failing := NewMetricHistoryService(&mockMetricHistoryRepo{initErr: errors.New("boom")})
	if err := failing.Init(); err == nil {
		t.Fatal("expected Init error to propagate")
	}
	if failing.Enqueue(`{"runId":"r"}`) {
		t.Error("Enqueue before successful Init must return false")
	}
	failing.Close()

	repo := &mockMetricHistoryRepo{}
	svc := NewMetricHistoryService(repo)
	if err := svc.Init(); err != nil {
		t.Fatalf("Init failed: %v", err)
	}
	svc.Close()
	if len(repo.points) != 0 {
		t.Fatalf("expected no points, got %d", len(repo.points))
	}
}

func TestMetricHistoryService_QueryHistoryDelegates(t *testing.T) {
	repo := &mockMetricHistoryRepo{
		points: []domain.MetricHistoryPoint{
			{RunID: "run-q", WorkloadID: "dep-1", TickIndex: 1, CPUPercent: 10},
			{RunID: "run-q", WorkloadID: "dep-2", TickIndex: 2, CPUPercent: 20},
		},
	}
	svc := NewMetricHistoryService(repo)
	result, err := svc.QueryHistory(domain.MetricHistoryQuery{
		RunID: "run-q", WorkloadID: "dep-2", Limit: 10,
	})
	if err != nil {
		t.Fatalf("QueryHistory failed: %v", err)
	}
	if result.Mode != "raw" || result.Total != 1 || len(result.Points) != 1 || result.Points[0].WorkloadID != "dep-2" {
		t.Fatalf("unexpected raw query result: %+v", result)
	}
	agg, err := svc.QueryHistory(domain.MetricHistoryQuery{RunID: "run-q", BucketSize: 10})
	if err != nil || agg.Mode != "aggregated" {
		t.Fatalf("unexpected aggregate query result: %+v err=%v", agg, err)
	}
}

func TestMetricHistoryService_ClearDiscardsPendingAndDeletesPersistedRows(t *testing.T) {
	repo := &mockMetricHistoryRepo{}
	svc := NewMetricHistoryService(repo)
	if err := svc.Init(); err != nil {
		t.Fatalf("Init failed: %v", err)
	}
	defer svc.Close()

	if !svc.Enqueue(`{"runId":"run-old","points":[{"workloadId":"dep-1","tickIndex":1}]}`) {
		t.Fatal("expected batch to enqueue")
	}
	if err := svc.ClearHistory(); err != nil {
		t.Fatalf("ClearHistory failed: %v", err)
	}
	if !repo.clearCalled {
		t.Fatal("expected repository ClearHistory to be called")
	}
	if len(repo.points) != 0 {
		t.Fatalf("expected pending and persisted rows to be cleared, got %+v", repo.points)
	}
}

func TestMetricHistoryService_CloseDrainsBufferedBatch(t *testing.T) {
	oldQueueCap := metricHistoryQueueCapacity
	oldRetain := metricHistoryRetainRuns
	metricHistoryQueueCapacity = 8
	metricHistoryRetainRuns = 10
	defer func() {
		metricHistoryQueueCapacity = oldQueueCap
		metricHistoryRetainRuns = oldRetain
	}()

	repo := &mockMetricHistoryRepo{}
	svc := NewMetricHistoryService(repo)
	if err := svc.Init(); err != nil {
		t.Fatalf("Init failed: %v", err)
	}
	if !svc.Enqueue(`{"runId":"run-close","points":[{"workloadId":"dep-1","tickIndex":1}]}`) {
		t.Fatal("expected batch to enqueue")
	}
	svc.Close()
	if len(repo.points) != 1 || repo.points[0].RunID != "run-close" {
		t.Fatalf("Close did not drain queued batch: %+v", repo.points)
	}
}
