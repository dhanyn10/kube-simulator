package service

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// getSidebarWindowConfig returns the window name, title, dimensions, minimum
// dimensions, and URL for the detached sidebar. "left" selects the Components
// sidebar; any other value selects the Configuration (right) sidebar.
func getSidebarWindowConfig(side string) (name string, title string, width int, height int, minWidth int, minHeight int, url string) {
	if side == "left" {
		return SidebarLeftWindowName, "Kube Simulator - Components", 360, 720, 280, 400, "/?mode=sidebar-left"
	}
	return SidebarRightWindowName, "Kube Simulator - Configuration", 420, 720, 320, 400, "/?mode=sidebar-right"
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
