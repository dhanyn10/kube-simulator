package app

import "build-wails/backend/db"

// History actions

// PushHistory appends a serialized canvas state to the undo/redo history through
// the history service.
func (a *App) PushHistory(state string) {
	a.history.Push(state)
}

// Undo moves the history cursor back one step and returns the restored state
// string, or an empty string when there is nothing to undo.
func (a *App) Undo() string {
	return a.history.Undo()
}

// Redo moves the history cursor forward one step and returns the restored state
// string, or an empty string when there is nothing to redo.
func (a *App) Redo() string {
	return a.history.Redo()
}

// JumpToHistory jumps to the given history index and returns the recorded state
// string, or an empty string for an invalid or unavailable index.
func (a *App) JumpToHistory(index int) string {
	return a.history.JumpTo(index)
}

// GetCurrentHistoryIndex returns the active position in the history stack.
func (a *App) GetCurrentHistoryIndex() int {
	return a.history.GetCurrentIndex()
}

// GetHistoryLogs returns the metadata entries for all recorded history snapshots.
func (a *App) GetHistoryLogs() []db.HistoryLog {
	return a.history.GetHistoryLogs()
}
