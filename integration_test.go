package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

// setupIntegrationEnvironment configures an isolated filesystem environment
// for end-to-end integration testing of App with real SQLite and BadgerDB instances.
func setupIntegrationEnvironment(t *testing.T) (*App, string, func()) {
	oldHome := os.Getenv("HOME")
	oldUserProfile := os.Getenv("USERPROFILE")

	tmpDir, err := os.MkdirTemp("", "kube-sim-integration-*")
	if err != nil {
		t.Fatalf("Failed to create temporary integration directory: %v", err)
	}

	os.Setenv("HOME", tmpDir)
	os.Setenv("USERPROFILE", tmpDir)

	app := NewApp()
	ctx := context.WithValue(context.Background(), isTestKey, true)
	app.startup(ctx)

	cleanup := func() {
		app.shutdown(context.Background())
		os.Setenv("HOME", oldHome)
		os.Setenv("USERPROFILE", oldUserProfile)
		_ = os.RemoveAll(tmpDir)
	}

	return app, tmpDir, cleanup
}

func verifySavedProject(t *testing.T, app *App, tmpDir string, projID int64, sampleCanvas string) {
	expectedPhysicalFile := filepath.Join(tmpDir, ".kube-simulator", "projects", fmt.Sprintf("project_%d.infra", projID))
	fileBytes, err := os.ReadFile(expectedPhysicalFile)
	if err != nil {
		t.Fatalf("Physical project file was not written to disk: %v", err)
	}
	if string(fileBytes) != sampleCanvas {
		t.Errorf("Physical file content mismatch: expected %s, got %s", sampleCanvas, string(fileBytes))
	}

	loaded := app.LoadProject(projID)
	if loaded == nil {
		t.Fatal("Loaded project is nil")
	}
	if loaded.Name != "Production Architecture" || loaded.Content != sampleCanvas {
		t.Fatalf("Loaded project does not match saved data: %+v", loaded)
	}
}

func verifyUpdatedProject(t *testing.T, app *App, tmpDir string, projID int64, updatedCanvas string) {
	time.Sleep(10 * time.Millisecond)
	if !app.UpdateProject(projID, updatedCanvas) {
		t.Fatal("Failed to update project")
	}

	updatedLoaded := app.LoadProject(projID)
	if updatedLoaded == nil || updatedLoaded.Content != updatedCanvas {
		t.Fatalf("Updated project content mismatch: %+v", updatedLoaded)
	}

	expectedPhysicalFile := filepath.Join(tmpDir, ".kube-simulator", "projects", fmt.Sprintf("project_%d.infra", projID))
	updatedFileBytes, err := os.ReadFile(expectedPhysicalFile)
	if err != nil || string(updatedFileBytes) != updatedCanvas {
		t.Fatalf("Physical file did not reflect update: %v, content=%s", err, string(updatedFileBytes))
	}

	projects := app.GetProjects()
	if len(projects) != 1 || projects[0].ID != projID {
		t.Fatalf("Expected exactly 1 project in list, got %+v", projects)
	}
}

func verifyExportImportBundle(t *testing.T, app *App, tmpDir, updatedCanvas string) {
	exportPath := filepath.Join(tmpDir, "exported-arch.infra")
	exportCtx := context.WithValue(context.WithValue(context.Background(), isTestKey, true), testFilePathKey, exportPath)
	appCtx = exportCtx
	defer func() { appCtx = nil }()

	if !app.ExportProjectFile("Production Architecture", updatedCanvas, "kind: Pod\n---") {
		t.Fatal("ExportProjectFile failed")
	}

	bundleBytes, err := os.ReadFile(exportPath)
	if err != nil {
		t.Fatalf("Failed to read exported bundle: %v", err)
	}
	var bundleData map[string]any
	if err := json.Unmarshal(bundleBytes, &bundleData); err != nil {
		t.Fatalf("Exported bundle is not valid JSON: %v", err)
	}
	if bundleData["schemaVersion"] != float64(1) {
		t.Errorf("Expected schemaVersion 1, got %v", bundleData["schemaVersion"])
	}
	if bundleData["name"] != "Production Architecture" || bundleData["canvas"] != updatedCanvas {
		t.Errorf("Exported bundle content mismatch: %+v", bundleData)
	}

	importedStr := app.ImportProjectFile()
	if importedStr != string(bundleBytes) {
		t.Errorf("ImportProjectFile output does not match exported file")
	}
}

func verifyDeletedProject(t *testing.T, app *App, projID int64) {
	if !app.DeleteProject(projID) {
		t.Fatal("DeleteProject returned false")
	}
	if app.LoadProject(projID) != nil {
		t.Error("Expected project to be nil after deletion")
	}
	if len(app.GetProjects()) != 0 {
		t.Errorf("Expected 0 projects after deletion, got %d", len(app.GetProjects()))
	}
}

func TestIntegration_ProjectLifecycleAndPersistence(t *testing.T) {
	app, tmpDir, cleanup := setupIntegrationEnvironment(t)
	defer cleanup()

	sampleCanvas := `{"nodes":[{"id":"node-1","type":"Pod"}],"edges":[]}`
	updatedCanvas := `{"nodes":[{"id":"node-1","type":"Pod"},{"id":"node-2","type":"Service"}],"edges":[{"id":"e1-2","source":"node-2","target":"node-1"}]}`

	// Step 1: Save new project
	projID := app.SaveProject("Production Architecture", sampleCanvas)
	if projID <= 0 {
		t.Fatalf("Expected positive project ID, got %d", projID)
	}

	// Step 2 & 3: Verify physical file and SQLite load
	verifySavedProject(t, app, tmpDir, projID, sampleCanvas)

	// Step 4, 5 & 6: Update project and verify persistence
	verifyUpdatedProject(t, app, tmpDir, projID, updatedCanvas)

	// Step 7, 8 & 9: Export and import bundle
	verifyExportImportBundle(t, app, tmpDir, updatedCanvas)

	// Step 10: Delete project and verify cleanup
	verifyDeletedProject(t, app, projID)
}

func TestIntegration_UndoRedoBranchingHistory(t *testing.T) {
	app, _, cleanup := setupIntegrationEnvironment(t)
	defer cleanup()

	state0 := `{"actionName": "Initialize Canvas", "timestamp": 1000, "data": "empty"}`
	state1 := `{"actionName": "Add Namespace", "timestamp": 2000, "data": "ns-prod"}`
	state2 := `{"actionName": "Add Deployment", "timestamp": 3000, "data": "deploy-api"}`
	state3 := `{"actionName": "Add Service", "timestamp": 4000, "data": "svc-api"}`

	// 1. Push incremental actions
	app.PushHistory(state0)
	app.PushHistory(state1)
	app.PushHistory(state2)
	app.PushHistory(state3)

	if app.GetCurrentHistoryIndex() != 3 {
		t.Errorf("Expected history index 3, got %d", app.GetCurrentHistoryIndex())
	}

	logs := app.GetHistoryLogs()
	if len(logs) != 4 {
		t.Fatalf("Expected 4 history logs, got %d", len(logs))
	}
	if logs[3].ActionName != "Add Service" {
		t.Errorf("Expected last log to be 'Add Service', got '%s'", logs[3].ActionName)
	}

	// 2. Perform step-by-step undo
	undone3 := app.Undo()
	if undone3 != state2 {
		t.Errorf("Undo 1 expected state2, got '%s'", undone3)
	}
	undone2 := app.Undo()
	if undone2 != state1 {
		t.Errorf("Undo 2 expected state1, got '%s'", undone2)
	}

	// 3. Jump to history index 0
	jumped := app.JumpToHistory(0)
	if jumped != state0 {
		t.Errorf("JumpToHistory(0) expected state0, got '%s'", jumped)
	}
	if app.GetCurrentHistoryIndex() != 0 {
		t.Errorf("Expected current history index 0 after jump, got %d", app.GetCurrentHistoryIndex())
	}

	// 4. Redo back to state 1
	redone1 := app.Redo()
	if redone1 != state1 {
		t.Errorf("Redo expected state1, got '%s'", redone1)
	}

	// 5. Branching history: push state2b while at index 1
	state2b := `{"actionName": "Add StatefulSet", "timestamp": 5000, "data": "statefulset-db"}`
	app.PushHistory(state2b)

	branchLogs := app.GetHistoryLogs()
	if len(branchLogs) != 3 {
		t.Fatalf("Expected 3 logs after branching history, got %d", len(branchLogs))
	}
	if branchLogs[2].ActionName != "Add StatefulSet" {
		t.Errorf("Expected branch head to be 'Add StatefulSet', got '%s'", branchLogs[2].ActionName)
	}
}

func runConcurrentWorker(t *testing.T, app *App, workerID int) {
	key := fmt.Sprintf("setting-%d", workerID)
	val := fmt.Sprintf("val-%d", workerID)
	if !app.SaveSetting(key, val) {
		t.Errorf("Worker %d failed to save setting", workerID)
	}
	if app.GetSetting(key) != val {
		t.Errorf("Worker %d setting mismatch", workerID)
	}

	projName := fmt.Sprintf("Concurrent Project %d", workerID)
	id := app.SaveProject(projName, fmt.Sprintf(`{"id": %d}`, workerID))
	if id <= 0 {
		t.Errorf("Worker %d failed to save project", workerID)
	}
	loaded := app.LoadProject(id)
	if loaded == nil || loaded.Name != projName {
		t.Errorf("Worker %d loaded project mismatch", workerID)
	}

	app.PushHistory(fmt.Sprintf(`{"actionName": "Action-%d", "timestamp": %d}`, workerID, time.Now().UnixNano()))
}

func TestIntegration_ConcurrentOperationsUnderLoad(t *testing.T) {
	app, _, cleanup := setupIntegrationEnvironment(t)
	defer cleanup()

	const workerCount = 10
	var wg sync.WaitGroup

	for i := 0; i < workerCount; i++ {
		wg.Add(1)
		go func(workerID int) {
			defer wg.Done()
			runConcurrentWorker(t, app, workerID)
		}(i)
	}

	wg.Wait()

	if len(app.GetProjects()) != workerCount {
		t.Errorf("Expected %d projects after concurrent writes, got %d", workerCount, len(app.GetProjects()))
	}

	historyLogs := app.GetHistoryLogs()
	if len(historyLogs) != workerCount {
		t.Errorf("Expected %d history logs after concurrent writes, got %d", workerCount, len(historyLogs))
	}
}
