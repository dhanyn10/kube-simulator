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

// SystemInfo represents basic system information.
type SystemInfo struct {
	OS        string `json:"os"`
	Arch      string `json:"arch"`
	GoVersion string `json:"goVersion"`
	Version   string `json:"version"`
}
