package app

import (
	"encoding/json"

	"build-wails/backend/domain"
	"build-wails/backend/logger"
)

// StartSimulation starts the cluster simulation with given speed.
func (a *App) StartSimulation(speed int) bool {
	return a.simulation.StartSimulation(speed)
}

// PauseSimulation pauses the cluster simulation.
func (a *App) PauseSimulation() bool {
	return a.simulation.PauseSimulation()
}

// ResumeSimulation resumes the cluster simulation.
func (a *App) ResumeSimulation() bool {
	return a.simulation.ResumeSimulation()
}

// StopSimulation terminates the cluster simulation.
func (a *App) StopSimulation() bool {
	return a.simulation.StopSimulation()
}

// SetSimulationSpeed updates the cluster simulation speed.
func (a *App) SetSimulationSpeed(speed int) bool {
	return a.simulation.SetSimulationSpeed(speed)
}

// BroadcastSimulationSnapshot updates cached metrics snapshot and broadcasts it.
func (a *App) BroadcastSimulationSnapshot(snapshotJson string) bool {
	return a.simulation.BroadcastSnapshot(snapshotJson)
}

// GetSimulationSnapshot returns the last cached snapshot and state.
func (a *App) GetSimulationSnapshot() string {
	return a.simulation.GetSimulationSnapshot()
}

// RecordSimulationMetricBatch enqueues a compact metrics batch from the frontend.
func (a *App) RecordSimulationMetricBatch(batchJson string) bool {
	return a.metricsHistory.Enqueue(batchJson)
}

// FlushSimulationMetricHistory waits for queued metric batches to be committed.
func (a *App) FlushSimulationMetricHistory() bool {
	return a.metricsHistory.Flush() == nil
}

// GetSimulationMetricHistory returns persisted metric points for a run as JSON.
func (a *App) GetSimulationMetricHistory(runId string, limit int) string {
	points, err := a.metricsHistory.GetRunHistory(runId, limit)
	if err != nil {
		logger.Error("Error reading simulation metric history: %v", err)
		return "[]"
	}
	data, err := json.Marshal(points)
	if err != nil {
		logger.Error("Error encoding simulation metric history: %v", err)
		return "[]"
	}
	return string(data)
}

// ClearSimulationMetricHistory discards queued batches and deletes persisted metric history.
func (a *App) ClearSimulationMetricHistory() bool {
	return a.metricsHistory.ClearHistory() == nil
}

// QuerySimulationMetricHistory returns a paginated raw or downsampled metric
// history result for the JSON query payload.
func (a *App) QuerySimulationMetricHistory(queryJson string) string {
	var query domain.MetricHistoryQuery
	if err := json.Unmarshal([]byte(queryJson), &query); err != nil {
		logger.Error("Invalid simulation metric history query: %v", err)
		return `{"error":"invalid metric history query"}`
	}
	result, err := a.metricsHistory.QueryHistory(query)
	if err != nil {
		logger.Error("Error querying simulation metric history: %v", err)
		errorData, _ := json.Marshal(map[string]string{"error": err.Error()})
		return string(errorData)
	}
	data, err := json.Marshal(result)
	if err != nil {
		logger.Error("Error encoding simulation metric history query: %v", err)
		return `{"error":"failed to encode metric history query"}`
	}
	return string(data)
}
