package domain

// Project represents a saved infrastructure project entry.
type Project struct {
	ID        int64  `gorm:"primaryKey" json:"id"`
	Name      string `gorm:"not null" json:"name"`
	Content   string `gorm:"type:text;not null" json:"content"`
	CreatedAt int64  `gorm:"autoCreateTime" json:"createdAt"`
	UpdatedAt int64  `gorm:"autoUpdateTime" json:"updatedAt"`
}

// HistoryLog represents a single recorded history action entry for display in history panels.
type HistoryLog struct {
	Index      int    `json:"index"`
	ActionName string `json:"actionName"`
	Timestamp  int64  `json:"timestamp"`
}

// AutosaveProfileItem represents an autosaved session profile.
type AutosaveProfileItem struct {
	Key       string `json:"key"`
	Timestamp int64  `json:"timestamp"`
	Location  string `json:"location"`
}

// InternetProfile represents an internet traffic simulation profile.
type InternetProfile struct {
	Name      string         `json:"name"`
	Hourly    map[string]int `json:"hourly,omitempty"`
	Daily     map[string]int `json:"daily,omitempty"`
	Timestamp int64          `json:"timestamp,omitempty"`
}

// TrafficWeightEntry represents one request mix in a traffic weight profile.
type TrafficWeightEntry struct {
	ID          string  `json:"id,omitempty"`
	Label       string  `json:"label"`
	Probability float64 `json:"probability"`
	Weight      float64 `json:"weight"`
}

// TrafficWeightProfile maps request mix probabilities to weight multipliers.
type TrafficWeightProfile struct {
	Name      string               `json:"name"`
	Entries   []TrafficWeightEntry `json:"entries,omitempty"`
	Timestamp int64                `json:"timestamp,omitempty"`
}

// CombinedProfile snapshots a traffic profile paired with a traffic weight profile.
type CombinedProfile struct {
	Name           string               `json:"name"`
	TrafficProfile InternetProfile      `json:"trafficProfile"`
	WeightProfile  TrafficWeightProfile `json:"weightProfile"`
	Timestamp      int64                `json:"timestamp,omitempty"`
}

// MetricHistoryPoint is a persisted per-workload simulation metric sample.
// Points are deduplicated by (run, workload, tick) using a composite unique index.
type MetricHistoryPoint struct {
	ID            uint    `gorm:"primaryKey" json:"-"`
	RunID         string  `gorm:"not null;uniqueIndex:idx_metric_run_workload_tick,priority:1" json:"runId"`
	WorkloadID    string  `gorm:"not null;uniqueIndex:idx_metric_run_workload_tick,priority:2" json:"workloadId"`
	TickIndex     int     `gorm:"not null;uniqueIndex:idx_metric_run_workload_tick,priority:3" json:"tickIndex"`
	MinuteIndex   int     `json:"minuteIndex"`
	Timestamp     int64   `json:"timestamp"`
	CPUPercent    float64 `json:"cpuPercent"`
	MemoryPercent float64 `json:"memoryPercent"`
	CPUValue      float64 `json:"cpuValue"`
	MemoryValue   float64 `json:"memoryValue"`
	CPURequest    float64 `json:"cpuRequest"`
	MemoryRequest float64 `json:"memoryRequest"`
	CPULimit      float64 `json:"cpuLimit"`
	MemoryLimit   float64 `json:"memoryLimit"`
	IsThrottled   bool    `json:"isThrottled"`
	IsOOM         bool    `json:"isOOM"`
	TrafficRPM    float64 `json:"trafficRpm"`
	LatencyMs     float64 `json:"latencyMs"`
	Replicas      int     `json:"replicas"`
}

// MetricHistoryBatch is the compact queue payload sent by the frontend.
type MetricHistoryBatch struct {
	RunID  string               `json:"runId"`
	Points []MetricHistoryPoint `json:"points"`
}

// MetricHistoryQuery selects a run's points or downsampled buckets.
// BucketSize <= 0 returns raw points; a positive value returns bucket aggregates.
type MetricHistoryQuery struct {
	RunID      string `json:"runId"`
	Latest     bool   `json:"latest,omitempty"`
	WorkloadID string `json:"workloadId,omitempty"`
	FromTick   *int   `json:"fromTick,omitempty"`
	ToTick     *int   `json:"toTick,omitempty"`
	Limit      int    `json:"limit,omitempty"`
	Offset     int    `json:"offset,omitempty"`
	BucketSize int    `json:"bucketSize,omitempty"`
}

// MetricHistoryAggregate is a downsampled window of points for one workload.
type MetricHistoryAggregate struct {
	RunID            string  `json:"runId"`
	WorkloadID       string  `json:"workloadId"`
	BucketIndex      int64   `json:"bucketIndex"`
	BucketStartTick  int64   `json:"bucketStartTick"`
	BucketEndTick    int64   `json:"bucketEndTick"`
	FirstTick        int64   `json:"firstTick"`
	LastTick         int64   `json:"lastTick"`
	SampleCount      int64   `json:"sampleCount"`
	CPUPercentAvg    float64 `json:"cpuPercentAvg"`
	CPUPercentMin    float64 `json:"cpuPercentMin"`
	CPUPercentMax    float64 `json:"cpuPercentMax"`
	MemoryPercentAvg float64 `json:"memoryPercentAvg"`
	MemoryPercentMin float64 `json:"memoryPercentMin"`
	MemoryPercentMax float64 `json:"memoryPercentMax"`
	CPUValueAvg      float64 `json:"cpuValueAvg"`
	CPUValueMin      float64 `json:"cpuValueMin"`
	CPUValueMax      float64 `json:"cpuValueMax"`
	MemoryValueAvg   float64 `json:"memoryValueAvg"`
	MemoryValueMin   float64 `json:"memoryValueMin"`
	MemoryValueMax   float64 `json:"memoryValueMax"`
	TrafficRPMAvg    float64 `json:"trafficRpmAvg"`
	TrafficRPMMin    float64 `json:"trafficRpmMin"`
	TrafficRPMMax    float64 `json:"trafficRpmMax"`
	LatencyMsAvg     float64 `json:"latencyMsAvg"`
	LatencyMsMin     float64 `json:"latencyMsMin"`
	LatencyMsMax     float64 `json:"latencyMsMax"`
	ReplicasAvg      float64 `json:"replicasAvg"`
	ReplicasMin      float64 `json:"replicasMin"`
	ReplicasMax      float64 `json:"replicasMax"`
	IsThrottled      bool    `json:"isThrottled"`
	IsOOM            bool    `json:"isOOM"`
}

// MetricHistoryQueryResult is the JSON response for a history query.
type MetricHistoryQueryResult struct {
	RunID   string                   `json:"runId"`
	Mode    string                   `json:"mode"`
	Points  []MetricHistoryPoint     `json:"points"`
	Buckets []MetricHistoryAggregate `json:"buckets"`
	Total   int64                    `json:"total"`
	Limit   int                      `json:"limit"`
	Offset  int                      `json:"offset"`
	HasMore bool                     `json:"hasMore"`
}

// SystemInfo represents basic system information.
type SystemInfo struct {
	OS        string `json:"os"`
	Arch      string `json:"arch"`
	GoVersion string `json:"goVersion"`
	Version   string `json:"version"`
}
