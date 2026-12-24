package db

import (
	"context"
	"database/sql"

	"build-wails/backend/domain"
)

type metricAggregateRow struct {
	RunID            string
	WorkloadID       string
	BucketIndex      int64
	SampleCount      int64
	FirstTick        int64
	LastTick         int64
	CPUPercentAvg    float64
	CPUPercentMin    float64
	CPUPercentMax    float64
	MemoryPercentAvg float64
	MemoryPercentMin float64
	MemoryPercentMax float64
	CPUValueAvg      float64
	CPUValueMin      float64
	CPUValueMax      float64
	MemoryValueAvg   float64
	MemoryValueMin   float64
	MemoryValueMax   float64
	TrafficRPMAvg    float64
	TrafficRPMMin    float64
	TrafficRPMMax    float64
	LatencyMsAvg     float64
	LatencyMsMin     float64
	LatencyMsMax     float64
	ReplicasAvg      float64
	ReplicasMin      float64
	ReplicasMax      float64
	ThrottledAny     int64
	OOMAny           int64
}

type metricRowScanner interface {
	Scan(dest ...any) error
}

func scanMetricPoint(row metricRowScanner) (domain.MetricHistoryPoint, error) {
	var point domain.MetricHistoryPoint
	var id int64
	var throttled int64
	var oom int64
	err := row.Scan(
		&id,
		&point.RunID,
		&point.WorkloadID,
		&point.TickIndex,
		&point.MinuteIndex,
		&point.Timestamp,
		&point.CPUPercent,
		&point.MemoryPercent,
		&point.CPUValue,
		&point.MemoryValue,
		&point.CPURequest,
		&point.MemoryRequest,
		&point.CPULimit,
		&point.MemoryLimit,
		&throttled,
		&oom,
		&point.TrafficRPM,
		&point.LatencyMs,
		&point.Replicas,
	)
	if err != nil {
		return point, err
	}
	point.ID = uint(id)
	point.IsThrottled = throttled != 0
	point.IsOOM = oom != 0
	return point, nil
}

func queryMetricPoints(
	sqlDB *sql.DB,
	query domain.MetricHistoryQuery,
	result domain.MetricHistoryQueryResult,
) (domain.MetricHistoryQueryResult, error) {
	ctx := context.Background()
	countSQL, countArgs := buildMetricPointCountQuery(query)
	var total int64
	if err := sqlDB.QueryRowContext(ctx, countSQL, countArgs...).Scan(&total); err != nil {
		return result, err
	}

	listSQL, listArgs := buildMetricPointListQuery(query)
	rows, err := sqlDB.QueryContext(ctx, listSQL, listArgs...)
	if err != nil {
		return result, err
	}
	defer rows.Close()

	points := make([]domain.MetricHistoryPoint, 0)
	for rows.Next() {
		point, err := scanMetricPoint(rows)
		if err != nil {
			return result, err
		}
		points = append(points, point)
	}
	if err := rows.Err(); err != nil {
		return result, err
	}
	result.Total = total
	result.Points = points
	result.HasMore = int64(query.Offset+len(points)) < total
	return result, nil
}

func scanMetricAggregate(row metricRowScanner) (metricAggregateRow, error) {
	var item metricAggregateRow
	err := row.Scan(
		&item.RunID,
		&item.WorkloadID,
		&item.BucketIndex,
		&item.SampleCount,
		&item.FirstTick,
		&item.LastTick,
		&item.CPUPercentAvg,
		&item.CPUPercentMin,
		&item.CPUPercentMax,
		&item.MemoryPercentAvg,
		&item.MemoryPercentMin,
		&item.MemoryPercentMax,
		&item.CPUValueAvg,
		&item.CPUValueMin,
		&item.CPUValueMax,
		&item.MemoryValueAvg,
		&item.MemoryValueMin,
		&item.MemoryValueMax,
		&item.TrafficRPMAvg,
		&item.TrafficRPMMin,
		&item.TrafficRPMMax,
		&item.LatencyMsAvg,
		&item.LatencyMsMin,
		&item.LatencyMsMax,
		&item.ReplicasAvg,
		&item.ReplicasMin,
		&item.ReplicasMax,
		&item.ThrottledAny,
		&item.OOMAny,
	)
	return item, err
}

func queryMetricAggregates(
	sqlDB *sql.DB,
	query domain.MetricHistoryQuery,
	result domain.MetricHistoryQueryResult,
) (domain.MetricHistoryQueryResult, error) {
	ctx := context.Background()
	countSQL, countArgs := buildMetricAggregateCountQuery(query)
	var total int64
	if err := sqlDB.QueryRowContext(ctx, countSQL, countArgs...).Scan(&total); err != nil {
		return result, err
	}

	listSQL, listArgs := buildMetricAggregateListQuery(query)
	rows, err := sqlDB.QueryContext(ctx, listSQL, listArgs...)
	if err != nil {
		return result, err
	}
	defer rows.Close()

	buckets := make([]domain.MetricHistoryAggregate, 0)
	for rows.Next() {
		row, err := scanMetricAggregate(rows)
		if err != nil {
			return result, err
		}
		buckets = append(buckets, toMetricAggregate(row, query.BucketSize))
	}
	if err := rows.Err(); err != nil {
		return result, err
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
