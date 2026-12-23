package service

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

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
