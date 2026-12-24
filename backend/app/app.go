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
