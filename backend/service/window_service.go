package service

import (
	"build-wails/backend/domain"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// SimulationWindowName is the unique identifier for the detached simulation monitoring window.
const SimulationWindowName = "simulation-monitoring"

// SidebarLeftWindowName is the unique identifier for the detached left sidebar window.
const SidebarLeftWindowName = "sidebar-left"

// SidebarRightWindowName is the unique identifier for the detached right sidebar window.
const SidebarRightWindowName = "sidebar-right"

// TerminalWindowName is the unique identifier for the detached terminal window.
const TerminalWindowName = "terminal"

// Test seams for Wails runtime calls that cannot be exercised without a platform impl.
var (
	currentWindow = func(app *application.App) application.Window {
		return app.Window.Current()
	}
	newAppWindow = func(app *application.App, options application.WebviewWindowOptions) *application.WebviewWindow {
		return app.Window.NewWithOptions(options)
	}
)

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

// OpenSimulationWindow opens or focuses the standalone simulation monitoring window.
func (c *WailsWindowController) OpenSimulationWindow() bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	if win, exists := app.Window.GetByName(SimulationWindowName); exists && win != nil {
		win.Show()
		win.Focus()
		if app.Event != nil {
			app.Event.Emit("detached-open")
		}
		return true
	}

	win := newAppWindow(app, application.WebviewWindowOptions{
		Name:             SimulationWindowName,
		Title:            "Kube Simulator - System Monitor",
		Width:            900,
		Height:           650,
		MinWidth:         500,
		MinHeight:        400,
		Frameless:        true,
		URL:              "/?mode=monitoring",
		BackgroundColour: application.NewRGBA(15, 23, 42, 255),
	})
	if win == nil {
		return false
	}

	win.OnWindowEvent(events.Common.WindowClosing, simulationWindowClosingHandler(app, win))

	win.Show()
	win.Focus()

	if app.Event != nil {
		app.Event.Emit("detached-open")
	}
	return true
}

// CloseSimulationWindow closes the standalone simulation monitoring window if open.
func (c *WailsWindowController) CloseSimulationWindow() bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	if win, exists := app.Window.GetByName(SimulationWindowName); exists && win != nil {
		win.Close()
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("detached-closed")
		}
		return true
	}
	return false
}

// getSidebarWindowConfig returns the window name, title, dimensions, minimum
// dimensions, and URL for the detached sidebar. "left" selects the Components
// sidebar; any other value selects the Configuration (right) sidebar.
func getSidebarWindowConfig(side string) (name string, title string, width int, height int, minWidth int, minHeight int, url string) {
	if side == "left" {
		return SidebarLeftWindowName, "Kube Simulator - Components", 360, 720, 280, 400, "/?mode=sidebar-left"
	}
	return SidebarRightWindowName, "Kube Simulator - Configuration", 420, 720, 320, 400, "/?mode=sidebar-right"
}

// simulationWindowClosingHandler returns the WindowClosing event handler for the
// detached simulation window. The handler removes the window from the Wails
// window manager and emits "detached-closed" when an event bus is available.
func simulationWindowClosingHandler(app *application.App, win application.Window) func(*application.WindowEvent) {
	return func(_ *application.WindowEvent) {
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("detached-closed")
		}
	}
}

// sidebarWindowClosingHandler returns the WindowClosing event handler for a
// detached sidebar window. The handler removes the window from the Wails window
// manager and emits "sidebar-detached-closed" with the selected side.
func sidebarWindowClosingHandler(app *application.App, win application.Window, side string) func(*application.WindowEvent) {
	return func(_ *application.WindowEvent) {
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("sidebar-detached-closed", side)
		}
	}
}

// terminalWindowClosingHandler returns the WindowClosing event handler for the
// detached terminal window. The handler removes the window from the Wails window
// manager and emits "terminal-detached-closed" when an event bus is available.
func terminalWindowClosingHandler(app *application.App, win application.Window) func(*application.WindowEvent) {
	return func(_ *application.WindowEvent) {
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("terminal-detached-closed")
		}
	}
}

// OpenSidebarWindow opens or focuses a detached sidebar window ("left" or "right").
func (c *WailsWindowController) OpenSidebarWindow(side string) bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	winName, title, width, height, minW, minH, url := getSidebarWindowConfig(side)
	if win, exists := app.Window.GetByName(winName); exists && win != nil {
		win.Show()
		win.Focus()
		if app.Event != nil {
			app.Event.Emit("sidebar-detached-open", side)
		}
		return true
	}

	win := newAppWindow(app, application.WebviewWindowOptions{
		Name:             winName,
		Title:            title,
		Width:            width,
		Height:           height,
		MinWidth:         minW,
		MinHeight:        minH,
		Frameless:        true,
		URL:              url,
		BackgroundColour: application.NewRGBA(15, 23, 42, 255),
	})
	if win == nil {
		return false
	}

	win.OnWindowEvent(events.Common.WindowClosing, sidebarWindowClosingHandler(app, win, side))

	win.Show()
	win.Focus()

	if app.Event != nil {
		app.Event.Emit("sidebar-detached-open", side)
	}
	return true
}

// CloseSidebarWindow closes a detached sidebar window if open ("left" or "right").
func (c *WailsWindowController) CloseSidebarWindow(side string) bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	winName, _, _, _, _, _, _ := getSidebarWindowConfig(side)
	if win, exists := app.Window.GetByName(winName); exists && win != nil {
		win.Close()
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("sidebar-detached-closed", side)
		}
		return true
	}
	return false
}

// getTerminalWindowConfig returns the WebviewWindowOptions used to create the
// detached terminal window: a frameless 900x560 window with minimum size 520x320
// that loads "/?mode=terminal" using the application background colour.
func getTerminalWindowConfig() application.WebviewWindowOptions {
	return application.WebviewWindowOptions{
		Name:             TerminalWindowName,
		Title:            "Kube Simulator - Terminal",
		Width:            900,
		Height:           560,
		MinWidth:         520,
		MinHeight:        320,
		Frameless:        true,
		URL:              "/?mode=terminal",
		BackgroundColour: application.NewRGBA(15, 23, 42, 255),
	}
}

// OpenTerminalWindow opens or focuses the detached terminal window.
func (c *WailsWindowController) OpenTerminalWindow() bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	if win, exists := app.Window.GetByName(TerminalWindowName); exists && win != nil {
		win.Show()
		win.Focus()
		if app.Event != nil {
			app.Event.Emit("terminal-detached-open")
		}
		return true
	}

	win := newAppWindow(app, getTerminalWindowConfig())
	if win == nil {
		return false
	}

	win.OnWindowEvent(events.Common.WindowClosing, terminalWindowClosingHandler(app, win))

	win.Show()
	win.Focus()

	if app.Event != nil {
		app.Event.Emit("terminal-detached-open")
	}
	return true
}

// CloseTerminalWindow closes the detached terminal window if open.
func (c *WailsWindowController) CloseTerminalWindow() bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	if win, exists := app.Window.GetByName(TerminalWindowName); exists && win != nil {
		win.Close()
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("terminal-detached-closed")
		}
		return true
	}
	return false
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

// CalculateAppHeight returns 90% of the given screen height.
func (s *WindowService) CalculateAppHeight(screenHeight int) int {
	return int(float64(screenHeight) * 0.9)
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
