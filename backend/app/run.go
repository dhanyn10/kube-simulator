package app

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// handleFileAssociation inspects the process command-line arguments and, when
// the first argument is an existing .infra project file, records its absolute
// path as the initial file to load after startup. Non-.infra, missing, or
// unreadable arguments are ignored.
func handleFileAssociation(app *App) {
	if len(os.Args) > 1 {
		arg := os.Args[1]
		if strings.HasSuffix(strings.ToLower(arg), ".infra") {
			if _, err := os.Stat(arg); err == nil {
				if absPath, err := filepath.Abs(arg); err == nil {
					app.SetInitialFile(absPath)
				}
			}
		}
	}
}

// Test seam for the Wails runtime loop.
var runWailsApp = (*application.App).Run

// newAboutClickHandler returns the Help > About menu click handler. When the
// Wails application exposes an event bus, the handler emits the
// "openAboutDialog" frontend event.
func newAboutClickHandler(app *application.App) func(*application.Context) {
	return func(_ *application.Context) {
		if app.Event != nil {
			app.Event.Emit("openAboutDialog")
		}
	}
}

// setupApplicationMenu builds the application menu bar with a Help submenu and
// an About item (CmdOrCtrl+A) wired to newAboutClickHandler, then returns the
// root menu.
func setupApplicationMenu(app *application.App) *application.Menu {
	appMenu := app.NewMenu()
	helpMenu := appMenu.AddSubmenu("Help")
	helpMenu.AddSeparator()
	helpMenu.Add("About").SetAccelerator("CmdOrCtrl+A").OnClick(newAboutClickHandler(app))
	return appMenu
}

// handleSecondInstanceLaunch is Wails' single-instance coordinator. When the
// first argument is a readable .infra file it loads that file into
// appInstance, and when mainWindow is available it restores and focuses the
// existing window.
func handleSecondInstanceLaunch(appInstance *App, mainWindow *application.WebviewWindow, data application.SecondInstanceData) {
	if len(data.Args) > 1 {
		arg := data.Args[1]
		if strings.HasSuffix(strings.ToLower(arg), ".infra") {
			if _, err := os.Stat(arg); err == nil {
				if absPath, err := filepath.Abs(arg); err == nil {
					appInstance.LoadFileContent(absPath)
				}
			}
		}
	}
	if mainWindow != nil {
		mainWindow.Restore()
		mainWindow.Focus()
	}
}

// buildApplicationOptions constructs the Wails application options: the app
// name, bound services, embedded asset handler, single-instance callback, and
// shutdown hook. The mainWindow pointer is dereferenced lazily inside
// OnSecondInstanceLaunch so it can be populated after application creation.
func buildApplicationOptions(appInstance *App, mainWindow **application.WebviewWindow) application.Options {
	return application.Options{
		Name: "Kube Simulator",
		Services: []application.Service{
			application.NewService(appInstance),
		},
		Assets: application.AssetOptions{
			Handler: application.BundledAssetFileServer(appAssets),
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.dhanyn.kubesimulator",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				var win *application.WebviewWindow
				if mainWindow != nil {
					win = *mainWindow
				}
				handleSecondInstanceLaunch(appInstance, win, data)
			},
		},
		OnShutdown: func() {
			appInstance.shutdown(context.Background())
		},
	}
}

// mainWindowOptions returns the launch options for the main window: a frameless
// window that starts hidden with placeholder 1024x768 dimensions. The real size
// is derived from the user's screen once the runtime loop reports the screen
// list, then the window is shown (see showStartupWindow).
func mainWindowOptions() application.WebviewWindowOptions {
	return application.WebviewWindowOptions{
		Title:            "Kube Simulator",
		Width:            defaultStartupWidth,
		Height:           768,
		Frameless:        true,
		Hidden:           true,
		URL:              "/",
		BackgroundColour: application.NewRGBA(27, 38, 54, 255),
		Windows: application.WindowsWindow{
			DisableFramelessWindowDecorations: false,
		},
	}
}

// createMainWindow creates the primary frameless application window that loads
// the frontend root URL.
func createMainWindow(wailsApp *application.App) *application.WebviewWindow {
	return wailsApp.Window.NewWithOptions(mainWindowOptions())
}

// registerStartupWindowListener hooks the application-started event so the main
// window is sized against the real screen work area (80% height, clamped) before
// it is ever shown. The screen cache is only populated once the runtime loop
// starts, so this is the earliest reliable moment to measure the display.
func registerStartupWindowListener(wailsApp *application.App, appInstance *App) {
	if wailsApp == nil || wailsApp.Event == nil {
		return
	}
	wailsApp.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		go appInstance.showStartupWindow(context.Background())
	})
}

// startupWindowShowTimeout bounds how long the safety net waits for the
// application-started event before revealing the window anyway.
const startupWindowShowTimeout = 3 * time.Second

// startupWindowShowPollInterval is how often the safety net checks whether the
// window already became visible.
const startupWindowShowPollInterval = 100 * time.Millisecond

// ensureStartupWindowVisible reveals the main window as soon as it is visible or
// once wait elapses, whichever happens first. It guarantees the hidden window is
// never left invisible when the application-started event arrives late or not at
// all.
func ensureStartupWindowVisible(wait time.Duration, isVisible func() bool, show func()) {
	deadline := time.Now().Add(wait)
	for time.Now().Before(deadline) {
		if isVisible != nil && isVisible() {
			return
		}
		time.Sleep(startupWindowShowPollInterval)
	}
	if show != nil {
		show()
	}
}

// watchStartupWindow runs ensureStartupWindowVisible in the background for the
// main window so a missed application-started event cannot leave the app hidden.
func watchStartupWindow(mainWindow *application.WebviewWindow, appInstance *App) {
	if mainWindow == nil {
		return
	}
	go ensureStartupWindowVisible(
		startupWindowShowTimeout,
		mainWindow.IsVisible,
		func() { appInstance.showStartupWindow(context.Background()) },
	)
}

// runApplication wires the application together (App instance, CLI file
// association handling, Wails app, menu, main window, and startup hooks) and
// runs the Wails runtime loop, returning any runtime error.
func runApplication() error {
	appInstance := NewApp()
	handleFileAssociation(appInstance)

	var mainWindow *application.WebviewWindow

	wailsApp := application.New(buildApplicationOptions(appInstance, &mainWindow))

	appMenu := setupApplicationMenu(wailsApp)
	wailsApp.Menu.SetApplicationMenu(appMenu)

	mainWindow = createMainWindow(wailsApp)

	appInstance.startup(context.Background())
	registerStartupWindowListener(wailsApp, appInstance)
	watchStartupWindow(mainWindow, appInstance)

	return runWailsApp(wailsApp)
}

// RunApplication starts the desktop application and blocks on the Wails runtime
// loop. It is the package entrypoint called by the root main package.
func RunApplication() error {
	return runApplication()
}
