package main

import (
	"context"
	"embed"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

var appCtx context.Context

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

// handleSecondInstanceLaunch handles a second instance launch reported by the
// Wails single-instance coordinator. When the first argument is a readable
// .infra file it loads that file into appInstance, and when mainWindow is
// available it restores and focuses the existing window.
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
			Handler: application.BundledAssetFileServer(assets),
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

// createMainWindow creates the primary frameless 1024x768 application window
// that loads the frontend root URL and returns the created window.
func createMainWindow(wailsApp *application.App) *application.WebviewWindow {
	return wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Kube Simulator",
		Width:            1024,
		Height:           768,
		Frameless:        true,
		URL:              "/",
		BackgroundColour: application.NewRGBA(27, 38, 54, 255),
		Windows: application.WindowsWindow{
			DisableFramelessWindowDecorations: false,
		},
	})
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

	return runWailsApp(wailsApp)
}

// main is the primary entry point for the Wails application.
// It initializes the application state, parses command-line file parameters,
// configures system menus, and executes the Wails application runtime loop.
func main() {
	if err := runApplication(); err != nil {
		println("Error:", err.Error())
	}
}
