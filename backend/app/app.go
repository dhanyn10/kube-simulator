package app

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	"build-wails/backend/domain"
	"build-wails/backend/logger"
	"build-wails/backend/pkg/dockerhub"
	"build-wails/backend/service"

	"github.com/wailsapp/wails/v3/pkg/application"
)

var appCtx context.Context

type contextKey string

const (
	isTestKey        contextKey = "is_test"
	testFilePathKey  contextKey = "test_file_path"
	testMaximisedKey contextKey = "test_maximised"
	kubeSimulatorDir            = service.KubeSimulatorDir
	infraExtension              = service.InfraExtension

	// defaultStartupWidth is the main window width used when the active window
	// reports no measurable width yet.
	defaultStartupWidth = 1024
	// minStartupWindowHeight keeps the main window usable on very short work
	// areas instead of collapsing to an unusable strip.
	minStartupWindowHeight = 480
)

// Type aliases to preserve complete backward compatibility for main package and callers.
type AutosaveProfileItem = domain.AutosaveProfileItem
type InternetProfile = domain.InternetProfile
type TrafficWeightProfile = domain.TrafficWeightProfile
type CombinedProfile = domain.CombinedProfile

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
	history              *service.HistoryService
	projects             *service.ProjectService
	autosave             *service.AutosaveService
	internetProfile      *service.InternetProfileService
	trafficWeightProfile *service.TrafficWeightProfileService
	combinedProfile      *service.CombinedProfileService
	window               *service.WindowService
	simulation           *service.SimulationService
	metricsHistory       *service.MetricHistoryService
	dockerHub            *dockerhub.Client
	initialFilePath      string
}

// NewApp creates a new App application struct with domain services initialized.
func NewApp() *App {
	return &App{
		history:              service.NewHistoryService(nil),
		projects:             service.NewProjectService(nil),
		autosave:             service.NewAutosaveService(),
		internetProfile:      service.NewInternetProfileService(),
		trafficWeightProfile: service.NewTrafficWeightProfileService(),
		combinedProfile:      service.NewCombinedProfileService(),
		window:               service.NewWindowService(),
		simulation:           service.NewSimulationService(),
		metricsHistory:       service.NewMetricHistoryService(nil),
		dockerHub:            dockerhub.NewClient(),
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

	// The window stays hidden until the runtime loop reports the application as
	// started, so it is measured, sized and positioned before it ever becomes
	// visible. This sizing pass is a best-effort preview: the screen cache is
	// usually still empty at this point.
	a.configureStartupWindow(ctx)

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
	return liveScreens()
}

// liveScreens collects the screens reported by Wails. The screen cache is
// populated once the runtime loop starts, so it can legitimately be empty.
func liveScreens() []application.Screen {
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

// getWorkArea returns the usable screen area (taskbar/dock excluded). Wails
// reports WorkArea in DIP, so it stays comparable with window sizes. It falls
// back to Bounds and then Size when WorkArea is unavailable.
func getWorkArea(screen application.Screen) (width, height int) {
	if screen.WorkArea.Width > 0 && screen.WorkArea.Height > 0 {
		return screen.WorkArea.Width, screen.WorkArea.Height
	}
	return getScreenDimensions(screen)
}

// calculateStartupDimensions resolves the launch window size: the preferred
// height (a percentage of the usable work area) clamped to the minimum usable
// height, and the current width clamped to the work area width.
func (a *App) calculateStartupDimensions(screen application.Screen, preferredWidth int) (width, height int) {
	workWidth, workHeight := getWorkArea(screen)

	height = a.CalculateAppHeight(workHeight)
	if height < minStartupWindowHeight {
		height = minStartupWindowHeight
	}
	if workHeight > 0 && height > workHeight {
		height = workHeight
	}

	width = preferredWidth
	if width <= 0 {
		width = defaultStartupWidth
	}
	if workWidth > 0 && width > workWidth {
		width = workWidth
	}
	return width, height
}

// getActiveWindowWidth returns the width of the active Wails window in the live
// runtime, or the fallback width of defaultStartupWidth in tests or when no
// window exists.
func getActiveWindowWidth(ctx context.Context) int {
	if ctx.Value(isTestKey) == nil {
		if win := service.GetActiveWindow(); win != nil {
			if currWidth, _ := win.Size(); currWidth > 0 {
				return currWidth
			}
		}
	}
	return defaultStartupWidth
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
// window without showing it. It is a no-op in tests or when no active window
// exists.
func applyWindowBounds(ctx context.Context, width, height, posX int) {
	if ctx.Value(isTestKey) == nil {
		if win := service.GetActiveWindow(); win != nil {
			if width > 0 && height > 0 {
				win.SetSize(width, height)
			}
			win.SetPosition(posX, 0)
		}
	}
}

// startupScreenProbeAttempts and startupScreenProbeInterval bound how long the
// startup flow waits for the screen list to be populated before it gives up and
// shows the window with whatever size it has.
const (
	startupScreenProbeAttempts = 20
	startupScreenProbeInterval = 50 * time.Millisecond
)

// configureStartupWindow sizes and centers the main window on the target screen
// without revealing it: the usable work area is measured first, the height is
// capped at a percentage of it, and the window is centered horizontally. It
// reports whether a target screen was available.
func (a *App) configureStartupWindow(ctx context.Context) bool {
	targetScreen, ok := a.GetTargetScreen(resolveStartupScreens(ctx))
	if !ok {
		return false
	}

	width, height := a.calculateStartupDimensions(targetScreen, getActiveWindowWidth(ctx))
	workWidth, _ := getWorkArea(targetScreen)
	applyWindowBounds(ctx, width, height, calculateWindowPosition(workWidth, width))
	return true
}

// showStartupWindow sizes the main window against the freshly cached screens and
// then shows it. It runs once the runtime loop has started, because that is the
// only moment the screen list is guaranteed to be populated. When the list is
// still empty it retries briefly before showing the window anyway.
func (a *App) showStartupWindow(ctx context.Context) {
	configured := false
	for attempt := 0; attempt < startupScreenProbeAttempts; attempt++ {
		if a.configureStartupWindow(ctx) {
			configured = true
			break
		}
		time.Sleep(startupScreenProbeInterval)
	}
	if !configured {
		logger.Warn("Startup screen list unavailable; showing window with default size")
	}
	if win := service.GetActiveWindow(); win != nil {
		win.Show()
	}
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

// CalculateAppHeight returns 80% of the given screen height.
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
