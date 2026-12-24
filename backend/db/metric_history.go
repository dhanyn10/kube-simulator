package db

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"

	"build-wails/backend/domain"

	"github.com/glebarez/sqlite"
	sqlbuilder "github.com/huandu/go-sqlbuilder"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"
)

const (
	metricDBDirName    = ".kube-simulator"
	metricDBFileName   = "metrics.db"
	metricWriteChunk   = 200
	metricQueryHardCap = 50000
)

// MetricHistoryManager persists simulation metric history in an embedded SQLite
// database configured for batched writes with WAL journaling.
type MetricHistoryManager struct {
	mu sync.RWMutex
	db *gorm.DB
}

// NewMetricHistoryManager creates an empty manager; Init opens the database.
func NewMetricHistoryManager() *MetricHistoryManager {
	return &MetricHistoryManager{}
}

// Init opens ~/.kube-simulator/metrics.db and migrates the metric table.
func (manager *MetricHistoryManager) Init() error {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	dbPath := filepath.Join(userHome, metricDBDirName, metricDBFileName)
	if err := os.MkdirAll(filepath.Dir(dbPath), os.ModePerm); err != nil {
		return err
	}

	database, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		return err
	}

	// WAL keeps readers non-blocking while the batch writer commits. NORMAL sync
	// avoids an fsync per commit, trading at most the final batch on a crash.
	_ = database.Exec("PRAGMA journal_mode=WAL").Error
	_ = database.Exec("PRAGMA synchronous=NORMAL").Error
	_ = database.Exec("PRAGMA busy_timeout=5000").Error

	if err := database.AutoMigrate(&domain.MetricHistoryPoint{}); err != nil {
		sqlDB, _ := database.DB()
		if sqlDB != nil {
			_ = sqlDB.Close()
		}
		return err
	}

	manager.mu.Lock()
	manager.db = database
	manager.mu.Unlock()
	return nil
}

// Close closes the underlying SQLite connection if initialized.
func (manager *MetricHistoryManager) Close() {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	if manager.db == nil {
		return
	}
	sqlDB, err := manager.db.DB()
	if err == nil && sqlDB != nil {
		_ = sqlDB.Close()
	}
	manager.db = nil
}

// WriteBatch inserts points in a single transaction, ignoring duplicate
// (run, workload, tick) rows so retried batches remain idempotent.
func (manager *MetricHistoryManager) WriteBatch(points []domain.MetricHistoryPoint) error {
	if len(points) == 0 {
		return nil
	}
	manager.mu.RLock()
	defer manager.mu.RUnlock()
	if manager.db == nil {
		return fmt.Errorf("metric history database not initialized")
	}
	return manager.db.Transaction(func(tx *gorm.DB) error {
		return tx.Clauses(clause.OnConflict{DoNothing: true}).
			CreateInBatches(&points, metricWriteChunk).Error
	})
}

// GetRunHistory returns persisted points for a run ordered by time and tick.
// When limit is positive it caps the result; hard cap prevents huge IPC payloads.
func (manager *MetricHistoryManager) GetRunHistory(runID string, limit int) ([]domain.MetricHistoryPoint, error) {
	result, err := manager.QueryHistory(domain.MetricHistoryQuery{RunID: runID, Limit: limit})
	if err != nil {
		return nil, err
	}
	return result.Points, nil
}

// ClearHistory deletes every persisted metric point across all runs.
func (manager *MetricHistoryManager) ClearHistory() error {
	manager.mu.RLock()
	defer manager.mu.RUnlock()
	if manager.db == nil {
		return fmt.Errorf("metric history database not initialized")
	}
	query, args := sqlbuilder.DeleteFrom(metricHistoryTable).Build()
	return manager.db.Exec(query, args...).Error
}

// PruneOldRuns keeps only the newest `keep` runs measured by last inserted row.
func (manager *MetricHistoryManager) PruneOldRuns(keep int) error {
	if keep < 1 {
		keep = 1
	}
	manager.mu.RLock()
	defer manager.mu.RUnlock()
	if manager.db == nil {
		return fmt.Errorf("metric history database not initialized")
	}
	var keepIDs []string
	err := manager.db.Model(&domain.MetricHistoryPoint{}).
		Select("run_id").
		Group("run_id").
		Order("MAX(id) desc").
		Limit(keep).
		Pluck("run_id", &keepIDs).Error
	if err != nil || len(keepIDs) == 0 {
		return err
	}
	return manager.db.Where("run_id NOT IN ?", keepIDs).
		Delete(&domain.MetricHistoryPoint{}).Error
}
