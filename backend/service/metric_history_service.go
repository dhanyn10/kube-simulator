package service

import (
	"encoding/json"
	"sync"
	"sync/atomic"
	"time"

	"build-wails/backend/db"
	"build-wails/backend/domain"
	"build-wails/backend/logger"
)

// Tunables kept as vars so tests can shrink timers or capacities.
var (
	metricHistoryQueueCapacity = 64
	metricHistoryFlushInterval = 1500 * time.Millisecond
	metricHistoryMaxPoints     = 500
	metricHistoryRetainRuns    = 10
)

// MetricHistoryService buffers metric batches in memory and writes them to the
// repository in a background batch transaction. IPC handlers only enqueue.
type MetricHistoryService struct {
	repo domain.MetricHistoryRepository

	mu       sync.Mutex
	closed   bool
	started  atomic.Bool
	queue    chan string
	stopCh   chan struct{}
	doneCh   chan struct{}
	flushReq chan chan error
	clearReq chan chan error
}

// NewMetricHistoryService constructs a service, defaulting to SQLite storage.
func NewMetricHistoryService(repo domain.MetricHistoryRepository) *MetricHistoryService {
	if repo == nil {
		repo = db.NewMetricHistoryManager()
	}
	return &MetricHistoryService{repo: repo}
}

// Init opens the repository and starts the background batch writer.
func (s *MetricHistoryService) Init() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.started.Load() {
		return nil
	}
	if err := s.repo.Init(); err != nil {
		return err
	}
	s.queue = make(chan string, metricHistoryQueueCapacity)
	s.stopCh = make(chan struct{})
	s.doneCh = make(chan struct{})
	s.flushReq = make(chan chan error)
	s.clearReq = make(chan chan error)
	s.started.Store(true)
	go s.runWorker(s.queue, s.stopCh, s.doneCh, s.flushReq, s.clearReq)
	return nil
}

// Enqueue accepts a JSON batch without blocking; false means queue full or closed.
func (s *MetricHistoryService) Enqueue(batchJSON string) bool {
	if batchJSON == "" || !s.started.Load() {
		return false
	}
	select {
	case s.queue <- batchJSON:
		return true
	default:
		logger.Warn("Metric history queue full; dropping batch")
		return false
	}
}

// Flush waits until queued batches and pending points are committed.
func (s *MetricHistoryService) Flush() error {
	if !s.started.Load() {
		return nil
	}
	reply := make(chan error, 1)
	select {
	case s.flushReq <- reply:
	case <-s.stopCh:
		return nil
	}
	select {
	case err := <-reply:
		return err
	case <-s.stopCh:
		return nil
	}
}

// ClearHistory discards queued batches and deletes all persisted history.
func (s *MetricHistoryService) ClearHistory() error {
	if !s.started.Load() {
		return nil
	}
	reply := make(chan error, 1)
	select {
	case s.clearReq <- reply:
	case <-s.stopCh:
		return nil
	}
	select {
	case err := <-reply:
		return err
	case <-s.stopCh:
		return nil
	}
}

// GetRunHistory returns persisted points for the given simulation run.
func (s *MetricHistoryService) GetRunHistory(runID string, limit int) ([]domain.MetricHistoryPoint, error) {
	if runID == "" {
		return []domain.MetricHistoryPoint{}, nil
	}
	return s.repo.GetRunHistory(runID, limit)
}

// QueryHistory returns paginated raw points or downsampled aggregates.
func (s *MetricHistoryService) QueryHistory(query domain.MetricHistoryQuery) (domain.MetricHistoryQueryResult, error) {
	return s.repo.QueryHistory(query)
}

// Close stops the worker, flushes buffered points, and closes the repository.
func (s *MetricHistoryService) Close() {
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		return
	}
	s.closed = true
	started := s.started.Swap(false)
	stopCh, doneCh := s.stopCh, s.doneCh
	s.mu.Unlock()

	if started && stopCh != nil {
		close(stopCh)
		if doneCh != nil {
			<-doneCh
		}
	}
	s.repo.Close()
}

func (s *MetricHistoryService) runWorker(
	queue <-chan string,
	stopCh <-chan struct{},
	doneCh chan struct{},
	flushReq <-chan chan error,
	clearReq <-chan chan error,
) {
	defer close(doneCh)
	timer := time.NewTimer(metricHistoryFlushInterval)
	defer timer.Stop()

	pending := make([]domain.MetricHistoryPoint, 0)
	lastPrunedRun := ""
	for {
		select {
		case raw := <-queue:
			pending = appendBatchPoints(pending, raw)
			if len(pending) >= metricHistoryMaxPoints {
				s.commitPending(&pending, &lastPrunedRun)
				resetTimer(timer, metricHistoryFlushInterval)
			}
		case <-timer.C:
			s.commitPending(&pending, &lastPrunedRun)
			resetTimer(timer, metricHistoryFlushInterval)
		case reply := <-flushReq:
			s.drainQueue(queue, &pending)
			reply <- s.commitPending(&pending, &lastPrunedRun)
			resetTimer(timer, metricHistoryFlushInterval)
		case reply := <-clearReq:
			s.drainQueue(queue, &pending)
			pending = pending[:0]
			err := s.repo.ClearHistory()
			if err != nil {
				logger.Error("Metric history clear failed: %v", err)
			}
			lastPrunedRun = ""
			reply <- err
			resetTimer(timer, metricHistoryFlushInterval)
		case <-stopCh:
			s.drainQueue(queue, &pending)
			s.commitPending(&pending, &lastPrunedRun)
			return
		}
	}
}

func (s *MetricHistoryService) drainQueue(queue <-chan string, pending *[]domain.MetricHistoryPoint) {
	for {
		select {
		case raw := <-queue:
			*pending = appendBatchPoints(*pending, raw)
		default:
			return
		}
	}
}

func (s *MetricHistoryService) commitPending(pending *[]domain.MetricHistoryPoint, lastPrunedRun *string) error {
	if len(*pending) == 0 {
		return nil
	}
	batch := *pending
	*pending = (*pending)[:0]
	err := s.repo.WriteBatch(batch)
	if err != nil {
		logger.Error("Metric history batch write failed: %v", err)
		return err
	}
	s.pruneIfRunChanged(batch, lastPrunedRun)
	return nil
}

func (s *MetricHistoryService) pruneIfRunChanged(batch []domain.MetricHistoryPoint, lastPrunedRun *string) {
	runID := batch[len(batch)-1].RunID
	if runID == "" || runID == *lastPrunedRun {
		return
	}
	*lastPrunedRun = runID
	if err := s.repo.PruneOldRuns(metricHistoryRetainRuns); err != nil {
		logger.Warn("Metric history prune failed: %v", err)
	}
}

func resetTimer(timer *time.Timer, interval time.Duration) {
	if !timer.Stop() {
		select {
		case <-timer.C:
		default:
		}
	}
	timer.Reset(interval)
}

func appendBatchPoints(pending []domain.MetricHistoryPoint, raw string) []domain.MetricHistoryPoint {
	points := parseMetricBatch(raw)
	if len(points) == 0 {
		return pending
	}
	return append(pending, points...)
}

func parseMetricBatch(raw string) []domain.MetricHistoryPoint {
	var batch domain.MetricHistoryBatch
	if err := json.Unmarshal([]byte(raw), &batch); err != nil {
		logger.Warn("Ignoring malformed metric history batch: %v", err)
		return nil
	}
	if batch.RunID == "" {
		return nil
	}
	points := make([]domain.MetricHistoryPoint, 0, len(batch.Points))
	for _, point := range batch.Points {
		if point.WorkloadID == "" || point.TickIndex < 0 {
			continue
		}
		point.ID = 0
		point.RunID = batch.RunID
		points = append(points, point)
	}
	return points
}
