package service

import (
	"build-wails/backend/domain"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// SimulationWindowName is the unique identifier for the detached simulation monitoring window.
const SimulationWindowName = "simulation-monitoring"

// SidebarLeftWindowName is the unique identifier for the detached left sidebar window.
const SidebarLeftWindowName = "sidebar-left"

// SidebarRightWindowName is the unique identifier for the detached right sidebar window.
const SidebarRightWindowName = "sidebar-right"

// TerminalWindowName is the unique identifier for the detached terminal window.
const TerminalWindowName = "terminal"

// TrafficProfileWindowName is the unique identifier for the detached traffic profile window.
const TrafficProfileWindowName = "traffic-profile"

// Test seams for Wails runtime calls that cannot be exercised without a platform impl.
var (
	currentWindow = func(app *application.App) application.Window {
		return app.Window.Current()
	}
	newAppWindow = func(app *application.App, options application.WebviewWindowOptions) *application.WebviewWindow {
		return app.Window.NewWithOptions(options)
	}
	windowGetScreen = func(win application.Window) (*application.Screen, error) {
		return win.GetScreen()
	}
	windowGetAll = func(app *application.App) []application.Window {
		return app.Window.GetAll()
	}
)

// isDetachedWindowName reports whether name belongs to one of the auxiliary
// windows so main-window resolution can skip them.
func isDetachedWindowName(name string) bool {
	switch name {
	case SimulationWindowName, SidebarLeftWindowName, SidebarRightWindowName,
		TerminalWindowName, TrafficProfileWindowName:
		return true
	default:
		return false
	}
}

// findMainWindow returns the first non-detached window (the application main
// window), or nil when no windows are registered.
func findMainWindow(app *application.App) application.Window {
	if app == nil || app.Window == nil {
		return nil
	}
	for _, win := range windowGetAll(app) {
		if win == nil {
			continue
		}
		if !isDetachedWindowName(win.Name()) {
			return win
		}
	}
	return nil
}

// GetActiveWindow returns the current active window or the first available window.
func GetActiveWindow() application.Window {
	app := application.Get()
	if app == nil || app.Window == nil {
		return nil
	}
	if win := currentWindow(app); win != nil {
		return win
	}
	windows := app.Window.GetAll()
	if len(windows) > 0 {
		return windows[0]
	}
	return nil
}

// WailsWindowController implements domain.WindowController using the Wails v3 runtime API.
type WailsWindowController struct{}

// Minimize minimizes the application window.
func (c *WailsWindowController) Minimize() {
	if win := GetActiveWindow(); win != nil {
		win.Minimise()
	}
}

// Maximize toggles window maximize state.
func (c *WailsWindowController) Maximize() {
	if win := GetActiveWindow(); win != nil {
		win.ToggleMaximise()
	}
}

// Close quits or closes the application window.
func (c *WailsWindowController) Close() {
	if win := GetActiveWindow(); win != nil {
		win.Close()
		return
	}
	if app := application.Get(); app != nil {
		app.Quit()
	}
}

// WindowService handles window metrics, layout sizing, and window controls via an injected controller.
type WindowService struct {
	controller domain.WindowController
}

// NewWindowService constructs a new WindowService with an optional WindowController.
func NewWindowService(controller ...domain.WindowController) *WindowService {
	if len(controller) > 0 && controller[0] != nil {
		return &WindowService{controller: controller[0]}
	}
	return &WindowService{controller: &WailsWindowController{}}
}

// GetController returns the underlying WindowController.
func (s *WindowService) GetController() domain.WindowController {
	return s.controller
}

// AppHeightRatio is the fraction of the usable screen height the main window
// occupies on launch. 80% leaves room for taskbars, docks and window chrome so
// the window never opens taller than the user's screen.
const AppHeightRatio = 0.8

// CalculateAppHeight returns 80% of the given screen height.
func (s *WindowService) CalculateAppHeight(screenHeight int) int {
	if screenHeight <= 0 {
		return 0
	}
	return int(float64(screenHeight) * AppHeightRatio)
}

// GetTargetScreen selects the target screen: either the primary screen or the first fallback screen.
func (s *WindowService) GetTargetScreen(screens []application.Screen) (application.Screen, bool) {
	if len(screens) == 0 {
		return application.Screen{}, false
	}
	for _, screen := range screens {
		if screen.IsPrimary {
			return screen, true
		}
	}
	return screens[0], true
}

// GetTargetScreenHeight selects the target screen's height: either the primary screen or the first fallback screen.
func (s *WindowService) GetTargetScreenHeight(screens []application.Screen) (int, bool) {
	screen, ok := s.GetTargetScreen(screens)
	if !ok {
		return 0, false
	}
	screenHeight := screen.Size.Height
	if screenHeight == 0 {
		screenHeight = screen.Bounds.Height
	}
	return screenHeight, true
}

// Minimize delegates window minimize to the injected controller.
func (s *WindowService) Minimize() {
	s.controller.Minimize()
}

// Maximize delegates window maximize to the injected controller.
func (s *WindowService) Maximize() {
	s.controller.Maximize()
}

// Close delegates window close to the injected controller.
func (s *WindowService) Close() {
	s.controller.Close()
}

// OpenSimulationWindow delegates simulation window opening to the injected controller.
func (s *WindowService) OpenSimulationWindow() bool {
	return s.controller.OpenSimulationWindow()
}

// CloseSimulationWindow delegates simulation window closing to the injected controller.
func (s *WindowService) CloseSimulationWindow() bool {
	return s.controller.CloseSimulationWindow()
}

// OpenSidebarWindow delegates sidebar window opening to the injected controller.
func (s *WindowService) OpenSidebarWindow(side string) bool {
	return s.controller.OpenSidebarWindow(side)
}

// CloseSidebarWindow delegates sidebar window closing to the injected controller.
func (s *WindowService) CloseSidebarWindow(side string) bool {
	return s.controller.CloseSidebarWindow(side)
}

// OpenTerminalWindow delegates terminal window opening to the injected controller.
func (s *WindowService) OpenTerminalWindow() bool {
	return s.controller.OpenTerminalWindow()
}

// CloseTerminalWindow delegates terminal window closing to the injected controller.
func (s *WindowService) CloseTerminalWindow() bool {
	return s.controller.CloseTerminalWindow()
}

// OpenTrafficProfileWindow delegates traffic profile window opening to the injected controller.
func (s *WindowService) OpenTrafficProfileWindow() bool {
	return s.controller.OpenTrafficProfileWindow()
}

// CloseTrafficProfileWindow delegates traffic profile window closing to the injected controller.
func (s *WindowService) CloseTrafficProfileWindow() bool {
	return s.controller.CloseTrafficProfileWindow()
}
