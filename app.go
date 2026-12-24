package main

import (
	"context"
	_ "embed" // Required for embedding wails.json via go:embed
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"time"

	"build-wails/backend/db"
	"build-wails/backend/domain"
	"build-wails/backend/explorer"
	"build-wails/backend/logger"
	"build-wails/backend/pkg/dockerhub"
	"build-wails/backend/service"
	"build-wails/backend/system"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed wails.json
var wailsConfigBytes []byte

type contextKey string

const (
	isTestKey        contextKey = "is_test"
	testFilePathKey  contextKey = "test_file_path"
	testMaximisedKey contextKey = "test_maximised"
	kubeSimulatorDir            = service.KubeSimulatorDir
	infraExtension              = service.InfraExtension
)

// Type aliases to preserve complete backward compatibility for main package and callers.
type AutosaveProfileItem = domain.AutosaveProfileItem
type InternetProfile = domain.InternetProfile

var infraProjectFilters = []application.FileFilter{
	{DisplayName: "Kube Simulator Project (*.infra)", Pattern: "*.infra"},
}

// getTestFilePath returns the file path override stored in the test context and
// whether the app is running in test mode. It returns ("", true) when test
// mode is active without an override, and ("", false) outside tests.
func getTestFilePath() (string, bool) {
	if appCtx != nil && appCtx.Value(isTestKey) != nil {
		if testPath, ok := appCtx.Value(testFilePathKey).(string); ok {
			return testPath, true
		}
		return "", true
	}
	return "", false
}

var (
	resolveLogFilePath  = logger.GetLogFilePath
	getCurrentAppWindow = func(app *application.App) application.Window {
		return app.Window.Current()
	}
)

// isLiveRuntime reports whether the application context represents a real
// desktop runtime (a non-nil context that is not marked with isTestKey).
func isLiveRuntime() bool {
	return appCtx != nil && appCtx.Value(isTestKey) == nil
}

// shouldOpenInExplorer reports whether OS file-explorer integration should run.
// It returns true outside tests, including when appCtx has not been initialized.
func shouldOpenInExplorer() bool {
	return appCtx == nil || appCtx.Value(isTestKey) == nil
}

// setAppWindowTitle updates the active Wails window title to
// "Kube Simulator - <title>" in the live runtime. It is a no-op in tests or
// when no active window is available.
func setAppWindowTitle(title string) {
	if isLiveRuntime() {
		if win := service.GetActiveWindow(); win != nil {
			win.SetTitle(fmt.Sprintf("Kube Simulator - %s", title))
		}
	}
}

// expandHomePath expands a leading "~" in targetPath using homeDir, delegating
// to service.ExpandHomePath.
func expandHomePath(targetPath, homeDir string) string {
	return service.ExpandHomePath(targetPath, homeDir)
}

// sanitizeProfileFilename converts a user-provided profile name into a safe
// filename, delegating to service.SanitizeProfileFilename.
func sanitizeProfileFilename(name string) string {
	return service.SanitizeProfileFilename(name)
}

// App acts as the primary Wails application facade and IPC controller.
type App struct {
	history         *service.HistoryService
	projects        *service.ProjectService
	autosave        *service.AutosaveService
	internetProfile *service.InternetProfileService
	window          *service.WindowService
	simulation      *service.SimulationService
	metricsHistory  *service.MetricHistoryService
	dockerHub       *dockerhub.Client
	initialFilePath string
}

// NewApp creates a new App application struct with domain services initialized.
func NewApp() *App {
	return &App{
		history:         service.NewHistoryService(nil),
		projects:        service.NewProjectService(nil),
		autosave:        service.NewAutosaveService(),
		internetProfile: service.NewInternetProfileService(),
		window:          service.NewWindowService(),
		simulation:      service.NewSimulationService(),
		metricsHistory:  service.NewMetricHistoryService(nil),
		dockerHub:       dockerhub.NewClient(),
	}
}

// startup is called when the app starts. The context is saved so we can call the runtime methods.
func (a *App) startup(ctx context.Context) {
	if ctx.Value(isTestKey) == nil {
		appCtx = ctx
		logger.Init(ctx)
	}

	log.SetOutput(&logger.WailsWriter{Level: "info"})
	log.SetFlags(0)

	if err := a.history.Init(); err != nil {
		logger.Fatal("Failed to initialize history manager: %v", err)
	}

	if err := a.projects.Init(); err != nil {
		logger.Fatal("Failed to initialize project manager: %v", err)
	}

	if err := a.metricsHistory.Init(); err != nil {
		logger.Warn("Metric history persistence unavailable: %v", err)
	}

	a.configureStartupWindow(ctx)

	if ctx.Value(isTestKey) == nil {
		if win := service.GetActiveWindow(); win != nil {
			win.Show()
		}
	}

	a.handleInitialFileOpen(ctx)
}

// resolveStartupScreens returns the screens used to position the startup window.
// In tests it returns a synthetic 1920x1080 primary screen; in the live runtime
// it collects screens from the Wails application, returning nil when the
// application or screen manager is unavailable.
func resolveStartupScreens(ctx context.Context) []application.Screen {
	if ctx.Value(isTestKey) != nil {
		return []application.Screen{
			{IsPrimary: true, Size: application.Size{Width: 1920, Height: 1080}},
		}
	}
	app := application.Get()
	if app == nil || app.Screen == nil {
		return nil
	}
	var screens []application.Screen
	for _, scr := range app.Screen.GetAll() {
		if scr != nil {
			screens = append(screens, *scr)
		}
	}
	return screens
}

// getScreenDimensions returns the screen width and height from Size, falling
// back to Bounds for either dimension when Size reports zero.
func getScreenDimensions(screen application.Screen) (int, int) {
	screenW := screen.Size.Width
	if screenW == 0 {
		screenW = screen.Bounds.Width
	}
	screenH := screen.Size.Height
	if screenH == 0 {
		screenH = screen.Bounds.Height
	}
	return screenW, screenH
}

// getActiveWindowWidth returns the width of the active Wails window in the live
// runtime, or the fallback width of 1024 in tests or when no window exists.
func getActiveWindowWidth(ctx context.Context) int {
	if ctx.Value(isTestKey) == nil {
		if win := service.GetActiveWindow(); win != nil {
			currWidth, _ := win.Size()
			return currWidth
		}
	}
	return 1024
}

// calculateWindowPosition returns the horizontal offset that centers a window of
// currWidth on a screen of screenWidth, clamping negative offsets to 0.
func calculateWindowPosition(screenWidth, currWidth int) int {
	posX := (screenWidth - currWidth) / 2
	if posX < 0 {
		return 0
	}
	return posX
}

// applyWindowBounds applies the given size and horizontal position to the active
// window and shows it. It is a no-op in tests or when no active window exists.
func applyWindowBounds(ctx context.Context, width, height, posX int) {
	if ctx.Value(isTestKey) == nil {
		if win := service.GetActiveWindow(); win != nil {
			win.SetSize(width, height)
			win.SetPosition(posX, 0)
			win.Show()
		}
	}
}

// configureStartupWindow computes the target screen, desired window height,
// current width, and centered position, then applies those bounds to the active
// window. It returns without changes when no target screen is available.
func (a *App) configureStartupWindow(ctx context.Context) {
	screens := resolveStartupScreens(ctx)
	targetScreen, ok := a.GetTargetScreen(screens)
	if !ok {
		return
	}

	screenWidth, screenHeight := getScreenDimensions(targetScreen)
	newHeight := a.CalculateAppHeight(screenHeight)
	currWidth := getActiveWindowWidth(ctx)
	posX := calculateWindowPosition(screenWidth, currWidth)

	applyWindowBounds(ctx, currWidth, newHeight, posX)
}

// handleInitialFileOpen asynchronously reads the initial project file, when one
// was set, after a startup delay (5ms in tests, 1s in the live runtime). In the
// live runtime it emits "open-infra-file" with the file contents so the
// frontend can load the project.
func (a *App) handleInitialFileOpen(ctx context.Context) {
	if a.initialFilePath == "" {
		return
	}
	go func() {
		sleepDuration := 1 * time.Second
		if ctx.Value(isTestKey) != nil {
			sleepDuration = 5 * time.Millisecond
		}
		time.Sleep(sleepDuration)
		fileData, err := os.ReadFile(a.initialFilePath)
		if err == nil && ctx.Value(isTestKey) == nil {
			if app := application.Get(); app != nil && app.Event != nil {
				app.Event.Emit("open-infra-file", string(fileData))
			}
		}
	}()
}

// GetTargetScreen selects the target screen: either the primary screen or the first fallback screen.
func (a *App) GetTargetScreen(screens []application.Screen) (application.Screen, bool) {
	return a.window.GetTargetScreen(screens)
}

// GetTargetScreenHeight selects the target screen's height: either the primary screen or the first fallback screen.
func (a *App) GetTargetScreenHeight(screens []application.Screen) (int, bool) {
	return a.window.GetTargetScreenHeight(screens)
}

// CalculateAppHeight returns 90% of the given screen height.
func (a *App) CalculateAppHeight(screenHeight int) int {
	return a.window.CalculateAppHeight(screenHeight)
}

// shutdown closes the history and project services, releasing their database
// resources during application exit.
func (a *App) shutdown(ctx context.Context) {
	a.metricsHistory.Close()
	a.history.Close()
	a.projects.Close()
}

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

// Project actions

// SaveProject persists a project with the given name and content, updates the
// window title to the project name, and returns the new project ID. It logs the
// error and returns -1 when persistence fails.
func (a *App) SaveProject(name, content string) int64 {
	id, err := a.projects.SaveProject(name, content)
	if err != nil {
		logger.Error("Error saving project: %v", err)
		return -1
	}
	setAppWindowTitle(name)
	return id
}

// SetInitialFile records the project file path that handleInitialFileOpen should
// load after startup.
func (a *App) SetInitialFile(path string) {
	a.initialFilePath = path
}

// LoadFileContent reads and emits the contents of a .infra project file to the frontend.
func (a *App) LoadFileContent(filePath string) {
	fileData, err := os.ReadFile(filePath)
	if err == nil {
		if app := application.Get(); app != nil && app.Event != nil {
			app.Event.Emit("open-infra-file", string(fileData))
		}
	}
}

// UpdateProject replaces the content of the project with the given ID. It logs
// and returns false on failure, or true when the update succeeds.
func (a *App) UpdateProject(id int64, content string) bool {
	err := a.projects.UpdateProject(id, content)
	if err != nil {
		logger.Error("Error updating project: %v", err)
		return false
	}
	return true
}

// WriteLog receives frontend logs and persists them into category-specific log files on disk.
func (a *App) WriteLog(category, level, message string) bool {
	logger.AppendCategorizedLog(category, level, message)
	return true
}

// WriteLogFields persists a log entry with optional structured audit metadata
// (id, actor, resourceId, status). Empty fields are omitted, so the on-disk
// record keeps its legacy shape when no metadata is supplied.
func (a *App) WriteLogFields(category, level, message, id, actor, resourceID, status string) bool {
	logger.AppendCategorizedLogWithFields(category, level, message, logger.LogFields{
		ID:         id,
		Actor:      actor,
		ResourceID: resourceID,
		Status:     status,
	})
	return true
}

// GetLogStorageInfo returns the current disk usage of managed log files together
// with the active retention limits, for the Settings > Logs UI.
func (a *App) GetLogStorageInfo() logger.LogStorageInfo {
	return logger.GetLogStorageInfo()
}

// SetLogRetentionDays updates the maximum age (in days) of managed log files.
// The value is sanitized by the logger; non-positive values are rejected.
func (a *App) SetLogRetentionDays(days int) bool {
	logger.SetLogRetentionDays(days)
	return true
}

// SetLogMaxTotalBytes updates the combined-size cap for managed log files. The
// logger clamps the value to its hard ceiling (1 GiB) and rejects non-positives.
func (a *App) SetLogMaxTotalBytes(bytes int64) bool {
	logger.SetLogMaxTotalBytes(bytes)
	return true
}

// PurgeAllLogs deletes every managed log file and returns the number removed.
func (a *App) PurgeAllLogs() int {
	return logger.PurgeAllLogs()
}

// OpenDevTools opens the Wails WebView developer tools; Edge shows them in a new window.
func (a *App) OpenDevTools() {
	if app := application.Get(); app != nil && app.Window != nil {
		if win := getCurrentAppWindow(app); win != nil {
			win.OpenDevTools()
		}
	}
}

// OpenLogFile resolves the active log file path (using a test override when
// present), ensures its directory and file exist, and reveals it in the OS file
// explorer when explorer integration is enabled. It returns false and logs the
// failure when the path is empty, the directory cannot be created, or explorer
// opening fails.
func (a *App) OpenLogFile() bool {
	var logFilePath string
	if testPath, isTest := getTestFilePath(); isTest && testPath != "" {
		logFilePath = testPath
	} else {
		logFilePath = resolveLogFilePath()
	}

	if logFilePath == "" {
		logger.Error("Failed to open log file directory: path is empty")
		return false
	}

	dir := filepath.Dir(logFilePath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Error("Failed to create log directory %s: %v", dir, err)
		return false
	}

	// Ensure the log file exists before revealing in File Explorer
	if _, err := os.Stat(logFilePath); os.IsNotExist(err) {
		_ = os.WriteFile(logFilePath, []byte("{}\n"), 0644)
	}

	if shouldOpenInExplorer() {
		if err := explorer.OpenInExplorer(logFilePath); err != nil {
			logger.Error("Failed to open log directory %s: %v", dir, err)
			return false
		}
	}

	return true
}

// FileExists reports whether the given path exists, delegating to the project
// service.
func (a *App) FileExists(location string) bool {
	return a.projects.FileExists(location)
}

// OpenFileFolder reveals the file location in the OS file explorer when explorer
// integration is enabled, delegating to the project service.
func (a *App) OpenFileFolder(location string) bool {
	return a.projects.OpenFileFolder(location, shouldOpenInExplorer())
}

// selectProjectFileDialog returns a file path chosen through the Wails save or
// open dialog filtered to .infra project files. In test mode it returns the test
// path override, and when the Wails dialog manager is unavailable it returns an
// error.
func (a *App) selectProjectFileDialog(saveDialog bool, defaultFilename, title string) (string, error) {
	if testPath, isTest := getTestFilePath(); isTest {
		return testPath, nil
	}
	app := application.Get()
	if app == nil || app.Dialog == nil {
		return "", fmt.Errorf("dialog manager unavailable")
	}
	if saveDialog {
		dialog := app.Dialog.SaveFileWithOptions(&application.SaveFileDialogOptions{
			Filename: defaultFilename,
			Title:    title,
			Filters:  infraProjectFilters,
		})
		return dialog.PromptForSingleSelection()
	}
	dialog := app.Dialog.OpenFileWithOptions(&application.OpenFileDialogOptions{
		Title:   title,
		Filters: infraProjectFilters,
	})
	return dialog.PromptForSingleSelection()
}

// ExportProjectFile prompts for a destination .infra path and exports the project
// name, canvas content, and YAML content through the project service. It returns
// false when appCtx is nil, the dialog is cancelled or fails, or writing fails.
func (a *App) ExportProjectFile(name, canvasContent, yamlContent string) bool {
	if appCtx == nil {
		return false
	}
	filePath, err := a.selectProjectFileDialog(true, fmt.Sprintf("%s%s", name, infraExtension), "Export Infrastructure Project")
	if err != nil || filePath == "" {
		return false
	}

	err = a.projects.ExportProjectFile(filePath, name, canvasContent, yamlContent)
	if err != nil {
		logger.Error("Error writing file: %v", err)
		return false
	}

	return true
}

// ImportProjectFile prompts for a .infra file and returns its contents through
// the project service. It returns an empty string when appCtx is nil, the dialog
// is cancelled or fails, or reading fails.
func (a *App) ImportProjectFile() string {
	if appCtx == nil {
		return ""
	}
	filePath, err := a.selectProjectFileDialog(false, "", "Import Infrastructure Project")
	if err != nil || filePath == "" {
		return ""
	}

	fileData, err := a.projects.ImportProjectFile(filePath)
	if err != nil {
		logger.Error("Error reading file: %v", err)
		return ""
	}

	return fileData
}

// GetProjects returns all stored projects, or an empty slice when the project
// service reports an error.
func (a *App) GetProjects() []db.Project {
	projects, err := a.projects.GetProjects()
	if err != nil {
		logger.Error("Error getting projects: %v", err)
		return []db.Project{}
	}
	return projects
}

// LoadProject loads the project with the given ID and updates the window title
// to its name. It returns nil and logs the error when loading fails.
func (a *App) LoadProject(id int64) *db.Project {
	proj, err := a.projects.LoadProject(id)
	if err != nil {
		logger.Error("Error loading project: %v", err)
		return nil
	}
	setAppWindowTitle(proj.Name)
	return proj
}

// DeleteProject deletes the project with the given ID, returning true on success
// or false after logging an error.
func (a *App) DeleteProject(id int64) bool {
	err := a.projects.DeleteProject(id)
	if err != nil {
		logger.Error("Error deleting project: %v", err)
		return false
	}
	return true
}

// SaveSetting persists a key/value setting, returning true on success or false
// after logging an error.
func (a *App) SaveSetting(key, value string) bool {
	err := a.projects.SaveSetting(key, value)
	if err != nil {
		logger.Error("Error saving setting: %v", err)
		return false
	}
	return true
}

// GetSetting returns the stored value for the given key, or an empty string when
// the key is missing or cannot be read.
func (a *App) GetSetting(key string) string {
	val, err := a.projects.GetSetting(key)
	if err != nil {
		return ""
	}
	return val
}

// GetAutosaveProfiles returns the available autosave profiles from the autosave
// service.
func (a *App) GetAutosaveProfiles() []AutosaveProfileItem {
	return a.autosave.GetAutosaveProfiles()
}

// ClearAllAutosaves removes all autosave snapshots and clears their related
// settings through the autosave service, returning its success result.
func (a *App) ClearAllAutosaves() bool {
	return a.autosave.ClearAllAutosaves(func(k, v string) error {
		return a.projects.SaveSetting(k, v)
	})
}

// getInternetProfilesDir returns the directory where internet profiles are stored.
func (a *App) getInternetProfilesDir() (string, error) {
	return a.internetProfile.GetProfilesDir()
}

// getInternetProfilePath returns the file path for the named internet profile
// inside dir.
func (a *App) getInternetProfilePath(dir, name string) string {
	return a.internetProfile.GetProfilePath(dir, name)
}

// GetInternetProfiles returns all stored internet profiles from the internet
// profile service.
func (a *App) GetInternetProfiles() []InternetProfile {
	return a.internetProfile.GetProfiles()
}

// SaveInternetProfile stores the given profile JSON under name through the
// internet profile service and returns whether the save succeeded.
func (a *App) SaveInternetProfile(name, profileJson string) bool {
	return a.internetProfile.SaveProfile(name, profileJson)
}

// DeleteInternetProfile deletes the named internet profile through the service
// and returns whether the deletion succeeded.
func (a *App) DeleteInternetProfile(name string) bool {
	return a.internetProfile.DeleteProfile(name)
}

// Window Control Actions

// MinimizeWindow minimizes the active application window in the live runtime. It
// is a no-op in tests.
func (a *App) MinimizeWindow() {
	if appCtx != nil && appCtx.Value(isTestKey) != nil {
		return
	}
	a.window.Minimize()
}

// MaximizeWindow toggles the maximize state of the active window in the live
// runtime. In tests it only logs the simulated maximize/unmaximize branch.
func (a *App) MaximizeWindow() {
	if appCtx != nil && appCtx.Value(isTestKey) != nil {
		// In tests, simulate branch coverage by reading from the test context
		if val, ok := appCtx.Value(testMaximisedKey).(bool); ok && val {
			logger.Info("Simulated window unmaximise in test")
		} else {
			logger.Info("Simulated window maximise in test")
		}
		return
	}
	a.window.Maximize()
}

// CloseWindow closes the active application window in the live runtime. It is a
// no-op in tests.
func (a *App) CloseWindow() {
	if appCtx != nil && appCtx.Value(isTestKey) != nil {
		return
	}
	a.window.Close()
}

// OpenSimulationWindow opens or focuses the standalone simulation monitoring window.
func (a *App) OpenSimulationWindow() bool {
	return a.window.OpenSimulationWindow()
}

// CloseSimulationWindow closes the standalone simulation monitoring window if open.
func (a *App) CloseSimulationWindow() bool {
	return a.window.CloseSimulationWindow()
}

// OpenSidebarWindow opens or focuses a detached sidebar window ("left" or "right").
func (a *App) OpenSidebarWindow(side string) bool {
	return a.window.OpenSidebarWindow(side)
}

// CloseSidebarWindow closes a detached sidebar window if open ("left" or "right").
func (a *App) CloseSidebarWindow(side string) bool {
	return a.window.CloseSidebarWindow(side)
}

// OpenTerminalWindow opens or focuses the detached terminal window.
func (a *App) OpenTerminalWindow() bool {
	return a.window.OpenTerminalWindow()
}

// CloseTerminalWindow closes the detached terminal window if open.
func (a *App) CloseTerminalWindow() bool {
	return a.window.CloseTerminalWindow()
}

// OpenTrafficProfileWindow opens or focuses the detached traffic profile window.
func (a *App) OpenTrafficProfileWindow() bool {
	return a.window.OpenTrafficProfileWindow()
}

// CloseTrafficProfileWindow closes the detached traffic profile window if open.
func (a *App) CloseTrafficProfileWindow() bool {
	return a.window.CloseTrafficProfileWindow()
}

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

// Greet returns a greeting for the given name
func (a *App) Greet(name string) string {
	return fmt.Sprintf("Hello %s, It's show time!", name)
}

// GetSystemInfo returns basic system information
func (a *App) GetSystemInfo() map[string]string {
	version := "0.0.0"
	var config struct {
		Info struct {
			ProductVersion string `json:"productVersion"`
		} `json:"info"`
	}
	if err := json.Unmarshal(wailsConfigBytes, &config); err == nil && config.Info.ProductVersion != "" {
		version = config.Info.ProductVersion
	}

	return map[string]string{
		"os":        runtime.GOOS,
		"arch":      runtime.GOARCH,
		"goVersion": runtime.Version(),
		"version":   version,
	}
}

// GetSystemResources returns the host CPU core count and total/available memory
// reported by the system package.
func (a *App) GetSystemResources() map[string]interface{} {
	return system.GetSystemResources()
}

// FetchDockerHubPopular returns popular Docker Hub repository data via the
// backend Docker Hub client.
func (a *App) FetchDockerHubPopular() string {
	return a.dockerHub.FetchPopular()
}

// FetchDockerHubTags returns available tags for imageName from Docker Hub via the
// backend client.
func (a *App) FetchDockerHubTags(imageName string) string {
	return a.dockerHub.FetchTags(imageName)
}

// SearchDockerHub searches Docker Hub repositories matching query via the backend
// client.
func (a *App) SearchDockerHub(query string) string {
	return a.dockerHub.Search(query)
}

// CheckForUpdates compares currentVersion against the latest GitHub release. It
// logs the error and returns nil when the update check fails.
func (a *App) CheckForUpdates(currentVersion string) *system.UpdateInfo {
	info, err := system.CheckForUpdates(currentVersion)
	if err != nil {
		logger.Error("Failed to check for updates: %v", err)
		return nil
	}
	return info
}
