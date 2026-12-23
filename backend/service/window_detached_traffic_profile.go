package service

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// trafficProfileWindowClosingHandler removes the detached traffic profile window
// and notifies the main window so its modal state stays in sync.
func trafficProfileWindowClosingHandler(app *application.App, win application.Window) func(*application.WindowEvent) {
	return func(_ *application.WindowEvent) {
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("traffic-profile-detached-closed")
		}
	}
}

// OpenTrafficProfileWindow opens or focuses the detached traffic profile window.
func (c *WailsWindowController) OpenTrafficProfileWindow() bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	if win, exists := app.Window.GetByName(TrafficProfileWindowName); exists && win != nil {
		win.Show()
		win.Focus()
		if app.Event != nil {
			app.Event.Emit("traffic-profile-detached-open")
		}
		return true
	}

	win := newAppWindow(app, buildTrafficProfileWindowConfig(app))
	if win == nil {
		return false
	}

	win.OnWindowEvent(events.Common.WindowClosing, trafficProfileWindowClosingHandler(app, win))

	win.Show()
	win.Focus()

	if app.Event != nil {
		app.Event.Emit("traffic-profile-detached-open")
	}
	return true
}

// CloseTrafficProfileWindow closes the detached traffic profile window if open.
func (c *WailsWindowController) CloseTrafficProfileWindow() bool {
	app := application.Get()
	if app == nil || app.Window == nil {
		return false
	}

	if win, exists := app.Window.GetByName(TrafficProfileWindowName); exists && win != nil {
		win.Close()
		app.Window.Remove(win.ID())
		if app.Event != nil {
			app.Event.Emit("traffic-profile-detached-closed")
		}
		return true
	}
	return false
}
