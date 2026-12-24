package db

import (
	"context"
	"database/sql"
	"fmt"

	"build-wails/backend/domain"

	sqlbuilder "github.com/huandu/go-sqlbuilder"
)

const metricHistoryTable = "metric_history_points"

var metricPointColumns = []string{
	"id",
	"run_id",
	"workload_id",
	"tick_index",
	"minute_index",
	"timestamp",
	"cpu_percent",
	"memory_percent",
	"cpu_value",
	"memory_value",
	"cpu_request",
	"memory_request",
	"cpu_limit",
	"memory_limit",
	"is_throttled",
	"is_oom",
	"traffic_rpm",
	"latency_ms",
	"replicas",
}

var metricAggregateColumns = []string{
	"COUNT(*) AS sample_count",
	"MIN(tick_index) AS first_tick",
	"MAX(tick_index) AS last_tick",
	"AVG(cpu_percent) AS cpu_percent_avg",
	"MIN(cpu_percent) AS cpu_percent_min",
	"MAX(cpu_percent) AS cpu_percent_max",
	"AVG(memory_percent) AS memory_percent_avg",
	"MIN(memory_percent) AS memory_percent_min",
	"MAX(memory_percent) AS memory_percent_max",
	"AVG(cpu_value) AS cpu_value_avg",
	"MIN(cpu_value) AS cpu_value_min",
	"MAX(cpu_value) AS cpu_value_max",
	"AVG(memory_value) AS memory_value_avg",
	"MIN(memory_value) AS memory_value_min",
	"MAX(memory_value) AS memory_value_max",
	"AVG(traffic_rpm) AS traffic_rpm_avg",
	"MIN(traffic_rpm) AS traffic_rpm_min",
	"MAX(traffic_rpm) AS traffic_rpm_max",
	"AVG(latency_ms) AS latency_ms_avg",
	"MIN(latency_ms) AS latency_ms_min",
	"MAX(latency_ms) AS latency_ms_max",
	"AVG(replicas) AS replicas_avg",
	"MIN(replicas) AS replicas_min",
	"MAX(replicas) AS replicas_max",
	"MAX(CASE WHEN is_throttled THEN 1 ELSE 0 END) AS throttled_any",
	"MAX(CASE WHEN is_oom THEN 1 ELSE 0 END) AS oom_any",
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

func applyMetricHistoryFilters(
	sb *sqlbuilder.SelectBuilder,
	query domain.MetricHistoryQuery,
) *sqlbuilder.SelectBuilder {
	sb.Where(sb.Equal("run_id", query.RunID))
	if query.WorkloadID != "" {
		sb.Where(sb.Equal("workload_id", query.WorkloadID))
	}
	if query.FromTick != nil {
		sb.Where(sb.GreaterEqualThan("tick_index", *query.FromTick))
	}
	if query.ToTick != nil {
		sb.Where(sb.LessEqualThan("tick_index", *query.ToTick))
	}
	return sb
}

func metricBucketExpression(bucketSize int) string {
	// bucketSize is a validated non-negative integer, safe to inline as a
	// division constant while keeping all filters parameterized.
	return fmt.Sprintf("tick_index / %d", bucketSize)
}

func newFilteredMetricSelect(
	columns []string,
	query domain.MetricHistoryQuery,
) *sqlbuilder.SelectBuilder {
	sb := sqlbuilder.Select(columns...).From(metricHistoryTable)
	return applyMetricHistoryFilters(sb, query)
}

func buildMetricPointListQuery(query domain.MetricHistoryQuery) (string, []interface{}) {
	sb := newFilteredMetricSelect(metricPointColumns, query)
	sb.OrderByAsc("timestamp").
		OrderByAsc("tick_index").
		OrderByAsc("workload_id").
		OrderByAsc("id").
		Limit(query.Limit).
		Offset(query.Offset)
	return sb.Build()
}

func buildMetricPointCountQuery(query domain.MetricHistoryQuery) (string, []interface{}) {
	return newFilteredMetricSelect([]string{"COUNT(*)"}, query).Build()
}

func buildMetricAggregateListQuery(query domain.MetricHistoryQuery) (string, []interface{}) {
	columns := make([]string, 0, len(metricAggregateColumns)+3)
	columns = append(columns, "run_id", "workload_id")
	columns = append(columns, metricBucketExpression(query.BucketSize)+" AS bucket_index")
	columns = append(columns, metricAggregateColumns...)
	sb := newFilteredMetricSelect(columns, query)
	sb.GroupBy("run_id", "workload_id", metricBucketExpression(query.BucketSize)).
		OrderByAsc("workload_id").
		OrderByAsc("bucket_index").
		Limit(query.Limit).
		Offset(query.Offset)
	return sb.Build()
}

func buildMetricAggregateCountQuery(query domain.MetricHistoryQuery) (string, []interface{}) {
	grouped := newFilteredMetricSelect([]string{"1"}, query)
	grouped.GroupBy("run_id", "workload_id", metricBucketExpression(query.BucketSize))
	countBuilder := sqlbuilder.Select("COUNT(*)")
	countBuilder.From(countBuilder.BuilderAs(grouped, "metric_groups"))
	return countBuilder.Build()
}

func resolveLatestMetricRunID(ctx context.Context, sqlDB *sql.DB) (string, error) {
	sb := sqlbuilder.Select("run_id").
		From(metricHistoryTable).
		OrderByDesc("timestamp").
		OrderByDesc("id").
		Limit(1)
	query, args := sb.Build()
	var runID string
	err := sqlDB.QueryRowContext(ctx, query, args...).Scan(&runID)
	if err != nil {
		if err == sql.ErrNoRows {
			return "", nil
		}
		return "", err
	}
	return runID, nil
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
	if query.RunID == "" && !query.Latest {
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
	sqlDB, err := manager.db.DB()
	if err != nil {
		return result, err
	}
	if query.RunID == "" && query.Latest {
		runID, err := resolveLatestMetricRunID(context.Background(), sqlDB)
		if err != nil {
			return result, err
		}
		query.RunID = runID
		result.RunID = runID
		if runID == "" {
			return result, nil
		}
	}
	if query.BucketSize > 0 {
		return queryMetricAggregates(sqlDB, query, result)
	}
	return queryMetricPoints(sqlDB, query, result)
}
