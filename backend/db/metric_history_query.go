package db

import (
	"fmt"
	"strings"

	"build-wails/backend/domain"
)

type metricAggregateRow struct {
	RunID            string  `gorm:"column:run_id"`
	WorkloadID       string  `gorm:"column:workload_id"`
	BucketIndex      int64   `gorm:"column:bucket_index"`
	SampleCount      int64   `gorm:"column:sample_count"`
	FirstTick        int64   `gorm:"column:first_tick"`
	LastTick         int64   `gorm:"column:last_tick"`
	CPUPercentAvg    float64 `gorm:"column:cpu_percent_avg"`
	CPUPercentMin    float64 `gorm:"column:cpu_percent_min"`
	CPUPercentMax    float64 `gorm:"column:cpu_percent_max"`
	MemoryPercentAvg float64 `gorm:"column:memory_percent_avg"`
	MemoryPercentMin float64 `gorm:"column:memory_percent_min"`
	MemoryPercentMax float64 `gorm:"column:memory_percent_max"`
	CPUValueAvg      float64 `gorm:"column:cpu_value_avg"`
	CPUValueMin      float64 `gorm:"column:cpu_value_min"`
	CPUValueMax      float64 `gorm:"column:cpu_value_max"`
	MemoryValueAvg   float64 `gorm:"column:memory_value_avg"`
	MemoryValueMin   float64 `gorm:"column:memory_value_min"`
	MemoryValueMax   float64 `gorm:"column:memory_value_max"`
	TrafficRPMAvg    float64 `gorm:"column:traffic_rpm_avg"`
	TrafficRPMMin    float64 `gorm:"column:traffic_rpm_min"`
	TrafficRPMMax    float64 `gorm:"column:traffic_rpm_max"`
	LatencyMsAvg     float64 `gorm:"column:latency_ms_avg"`
	LatencyMsMin     float64 `gorm:"column:latency_ms_min"`
	LatencyMsMax     float64 `gorm:"column:latency_ms_max"`
	ReplicasAvg      float64 `gorm:"column:replicas_avg"`
	ReplicasMin      float64 `gorm:"column:replicas_min"`
	ReplicasMax      float64 `gorm:"column:replicas_max"`
	ThrottledAny     int     `gorm:"column:throttled_any"`
	OOMAny           int     `gorm:"column:oom_any"`
}

func normalizeMetricHistoryQuery(query *domain.MetricHistoryQuery) error {
	if query.BucketSize < 0 {
		return fmt.Errorf("bucketSize must be non-negative")
	}
	if query.Limit <= 0 || query.Limit > metricQueryHardCap {
		query.Limit = metricQueryHardCap
	}
	if query.Offset < 0 {
		query.Offset = 0
	}
	return nil
}

func buildMetricHistoryWhere(query domain.MetricHistoryQuery) (string, []interface{}) {
	clauses := []string{"run_id = ?"}
	args := []interface{}{query.RunID}
	if query.WorkloadID != "" {
		clauses = append(clauses, "workload_id = ?")
		args = append(args, query.WorkloadID)
	}
	if query.FromTick != nil {
		clauses = append(clauses, "tick_index >= ?")
		args = append(args, *query.FromTick)
	}
	if query.ToTick != nil {
		clauses = append(clauses, "tick_index <= ?")
		args = append(args, *query.ToTick)
	}
	return strings.Join(clauses, " AND "), args
}

// QueryHistory returns paginated raw points or downsampled bucket aggregates.
func (manager *MetricHistoryManager) QueryHistory(query domain.MetricHistoryQuery) (domain.MetricHistoryQueryResult, error) {
	if err := normalizeMetricHistoryQuery(&query); err != nil {
		return domain.MetricHistoryQueryResult{}, err
	}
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
	}
	if query.RunID == "" {
		return result, nil
	}
	if query.FromTick != nil && query.ToTick != nil && *query.FromTick > *query.ToTick {
		return result, nil
	}

	manager.mu.RLock()
	defer manager.mu.RUnlock()
	if manager.db == nil {
		return result, fmt.Errorf("metric history database not initialized")
	}
	where, whereArgs := buildMetricHistoryWhere(query)
	if query.BucketSize > 0 {
		return manager.queryAggregatesLocked(query, where, whereArgs, result)
	}
	return manager.queryPointsLocked(query, where, whereArgs, result)
}

func (manager *MetricHistoryManager) queryPointsLocked(
	query domain.MetricHistoryQuery,
	where string,
	whereArgs []interface{},
	result domain.MetricHistoryQueryResult,
) (domain.MetricHistoryQueryResult, error) {
	var total int64
	if err := manager.db.Model(&domain.MetricHistoryPoint{}).
		Where(where, whereArgs...).
		Count(&total).Error; err != nil {
		return result, err
	}
	points := make([]domain.MetricHistoryPoint, 0)
	listArgs := append(append([]interface{}{}, whereArgs...), query.Limit, query.Offset)
	err := manager.db.Raw(
		"SELECT * FROM metric_history_points WHERE "+where+
			" ORDER BY timestamp asc, tick_index asc, workload_id asc, id asc LIMIT ? OFFSET ?",
		listArgs...,
	).Scan(&points).Error
	if err != nil {
		return result, err
	}
	result.Total = total
	result.Points = points
	result.HasMore = int64(query.Offset+len(points)) < total
	return result, nil
}

func (manager *MetricHistoryManager) queryAggregatesLocked(
	query domain.MetricHistoryQuery,
	where string,
	whereArgs []interface{},
	result domain.MetricHistoryQueryResult,
) (domain.MetricHistoryQueryResult, error) {
	var total int64
	countArgs := append(append([]interface{}{}, whereArgs...), query.BucketSize)
	countSQL := "SELECT COUNT(*) FROM (SELECT 1 FROM metric_history_points WHERE " + where +
		" GROUP BY run_id, workload_id, tick_index / ?) AS metric_groups"
	if err := manager.db.Raw(countSQL, countArgs...).Scan(&total).Error; err != nil {
		return result, err
	}

	aggSQL := `SELECT
		run_id,
		workload_id,
		tick_index / ? AS bucket_index,
		COUNT(*) AS sample_count,
		MIN(tick_index) AS first_tick,
		MAX(tick_index) AS last_tick,
		AVG(cpu_percent) AS cpu_percent_avg,
		MIN(cpu_percent) AS cpu_percent_min,
		MAX(cpu_percent) AS cpu_percent_max,
		AVG(memory_percent) AS memory_percent_avg,
		MIN(memory_percent) AS memory_percent_min,
		MAX(memory_percent) AS memory_percent_max,
		AVG(cpu_value) AS cpu_value_avg,
		MIN(cpu_value) AS cpu_value_min,
		MAX(cpu_value) AS cpu_value_max,
		AVG(memory_value) AS memory_value_avg,
		MIN(memory_value) AS memory_value_min,
		MAX(memory_value) AS memory_value_max,
		AVG(traffic_rpm) AS traffic_rpm_avg,
		MIN(traffic_rpm) AS traffic_rpm_min,
		MAX(traffic_rpm) AS traffic_rpm_max,
		AVG(latency_ms) AS latency_ms_avg,
		MIN(latency_ms) AS latency_ms_min,
		MAX(latency_ms) AS latency_ms_max,
		AVG(replicas) AS replicas_avg,
		MIN(replicas) AS replicas_min,
		MAX(replicas) AS replicas_max,
		MAX(CASE WHEN is_throttled THEN 1 ELSE 0 END) AS throttled_any,
		MAX(CASE WHEN is_oom THEN 1 ELSE 0 END) AS oom_any
	FROM metric_history_points
	WHERE ` + where + `
	GROUP BY run_id, workload_id, tick_index / ?
	ORDER BY workload_id ASC, bucket_index ASC
	LIMIT ? OFFSET ?`

	listArgs := make([]interface{}, 0, len(whereArgs)+4)
	listArgs = append(listArgs, query.BucketSize)
	listArgs = append(listArgs, whereArgs...)
	listArgs = append(listArgs, query.BucketSize, query.Limit, query.Offset)

	rows := make([]metricAggregateRow, 0)
	if err := manager.db.Raw(aggSQL, listArgs...).Scan(&rows).Error; err != nil {
		return result, err
	}
	buckets := make([]domain.MetricHistoryAggregate, 0, len(rows))
	for _, row := range rows {
		buckets = append(buckets, toMetricAggregate(row, query.BucketSize))
	}
	result.Total = total
	result.Buckets = buckets
	result.HasMore = int64(query.Offset+len(buckets)) < total
	return result, nil
}

func toMetricAggregate(row metricAggregateRow, bucketSize int) domain.MetricHistoryAggregate {
	startTick := row.BucketIndex * int64(bucketSize)
	return domain.MetricHistoryAggregate{
		RunID:            row.RunID,
		WorkloadID:       row.WorkloadID,
		BucketIndex:      row.BucketIndex,
		BucketStartTick:  startTick,
		BucketEndTick:    startTick + int64(bucketSize) - 1,
		FirstTick:        row.FirstTick,
		LastTick:         row.LastTick,
		SampleCount:      row.SampleCount,
		CPUPercentAvg:    row.CPUPercentAvg,
		CPUPercentMin:    row.CPUPercentMin,
		CPUPercentMax:    row.CPUPercentMax,
		MemoryPercentAvg: row.MemoryPercentAvg,
		MemoryPercentMin: row.MemoryPercentMin,
		MemoryPercentMax: row.MemoryPercentMax,
		CPUValueAvg:      row.CPUValueAvg,
		CPUValueMin:      row.CPUValueMin,
		CPUValueMax:      row.CPUValueMax,
		MemoryValueAvg:   row.MemoryValueAvg,
		MemoryValueMin:   row.MemoryValueMin,
		MemoryValueMax:   row.MemoryValueMax,
		TrafficRPMAvg:    row.TrafficRPMAvg,
		TrafficRPMMin:    row.TrafficRPMMin,
		TrafficRPMMax:    row.TrafficRPMMax,
		LatencyMsAvg:     row.LatencyMsAvg,
		LatencyMsMin:     row.LatencyMsMin,
		LatencyMsMax:     row.LatencyMsMax,
		ReplicasAvg:      row.ReplicasAvg,
		ReplicasMin:      row.ReplicasMin,
		ReplicasMax:      row.ReplicasMax,
		IsThrottled:      row.ThrottledAny != 0,
		IsOOM:            row.OOMAny != 0,
	}
}
