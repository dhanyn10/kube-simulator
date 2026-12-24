package app

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"build-wails/backend/service"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func ensureTestApplication(t *testing.T) *application.App {
	t.Helper()
	return application.New(application.Options{})
}

func TestCoverage_SetAppWindowTitleLive(t *testing.T) {
	testApp := ensureTestApplication(t)
	win := testApp.Window.NewWithOptions(application.WebviewWindowOptions{Title: "coverage"})
	defer testApp.Window.Remove(win.ID())

	oldCtx := appCtx
	appCtx = context.Background()
	defer func() { appCtx = oldCtx }()

	setAppWindowTitle("Coverage Project")
}

func TestCoverage_StartupInitFailureBranches(t *testing.T) {
	t.Setenv("HOME", "")
	t.Setenv("USERPROFILE", "")
	t.Setenv("HOMEDRIVE", "")
	t.Setenv("HOMEPATH", "")

	oldCtx := appCtx
	defer func() { appCtx = oldCtx }()

	app := NewApp()
	ctx := context.WithValue(context.Background(), isTestKey, true)
	app.startup(ctx)
	app.shutdown(ctx)
}

func TestCoverage_StartupLiveWithWindowAndScreens(t *testing.T) {
	tmpHome := t.TempDir()
	t.Setenv("HOME", tmpHome)
	t.Setenv("USERPROFILE", tmpHome)
	t.Setenv("HOMEDRIVE", "")
	t.Setenv("HOMEPATH", "")

	testApp := ensureTestApplication(t)
	win := testApp.Window.NewWithOptions(application.WebviewWindowOptions{Title: "startup-live"})
	defer testApp.Window.Remove(win.ID())

	screens := []*application.Screen{
		{
			ID:          "primary",
			IsPrimary:   true,
			ScaleFactor: 1,
			Size:        application.Size{Width: 1920, Height: 1080},
		},
	}
	if err := testApp.Screen.LayoutScreens(screens); err != nil {
		t.Fatalf("LayoutScreens failed: %v", err)
	}

	oldCtx := appCtx
	defer func() { appCtx = oldCtx }()

	app := NewApp()
	ctx := context.Background()
	app.startup(ctx)
	app.shutdown(ctx)
}

func TestCoverage_HandleInitialFileOpenLiveEmit(t *testing.T) {
	_ = ensureTestApplication(t)

	tmpFile := filepath.Join(t.TempDir(), "initial-live.infra")
	if err := os.WriteFile(tmpFile, []byte(`{"name":"live"}`), 0644); err != nil {
		t.Fatal(err)
	}

	app := NewApp()
	app.SetInitialFile(tmpFile)

	oldCtx := appCtx
	defer func() { appCtx = oldCtx }()

	app.handleInitialFileOpen(context.Background())
	time.Sleep(1200 * time.Millisecond)
}

func TestCoverage_LoadFileContentAndOpenDevTools(t *testing.T) {
	_ = ensureTestApplication(t)

	tmpFile := filepath.Join(t.TempDir(), "load.infra")
	if err := os.WriteFile(tmpFile, []byte(`{"name":"load"}`), 0644); err != nil {
		t.Fatal(err)
	}

	app := NewApp()
	app.LoadFileContent(tmpFile)

	// Exercise default current-window lookup and then the non-nil window branch.
	app.OpenDevTools()

	original := getCurrentAppWindow
	getCurrentAppWindow = func(_ *application.App) application.Window {
		return &application.WebviewWindow{}
	}
	defer func() { getCurrentAppWindow = original }()

	app.OpenDevTools()
}

func TestCoverage_AppFacadeWindowMethods(t *testing.T) {
	testApp := ensureTestApplication(t)
	for _, name := range []string{
		service.SidebarLeftWindowName,
		service.SidebarRightWindowName,
		service.TerminalWindowName,
		service.TrafficProfileWindowName,
	} {
		testApp.Window.RemoveByName(name)
	}

	app := NewApp()
	for _, side := range []string{"left", "right"} {
		if !app.OpenSidebarWindow(side) {
			t.Fatalf("Expected OpenSidebarWindow(%s) to return true", side)
		}
		if !app.CloseSidebarWindow(side) {
			t.Fatalf("Expected CloseSidebarWindow(%s) to return true", side)
		}
	}
	if !app.OpenTerminalWindow() {
		t.Fatal("Expected OpenTerminalWindow to return true")
	}
	if !app.CloseTerminalWindow() {
		t.Fatal("Expected CloseTerminalWindow to return true")
	}
	if !app.OpenTrafficProfileWindow() {
		t.Fatal("Expected OpenTrafficProfileWindow to return true")
	}
	if !app.CloseTrafficProfileWindow() {
		t.Fatal("Expected CloseTrafficProfileWindow to return true")
	}
}

func TestCoverage_OpenLogFileEmptyPath(t *testing.T) {
	original := resolveLogFilePath
	resolveLogFilePath = func() string { return "" }
	defer func() { resolveLogFilePath = original }()

	oldCtx := appCtx
	appCtx = nil
	defer func() { appCtx = oldCtx }()

	app := NewApp()
	if app.OpenLogFile() {
		t.Error("Expected OpenLogFile to return false when log path is empty")
	}
}

func TestCoverage_SelectProjectFileDialogLiveBranches(t *testing.T) {
	_ = ensureTestApplication(t)

	oldCtx := appCtx
	appCtx = context.Background()
	defer func() { appCtx = oldCtx }()

	app := NewApp()
	callDialog := func(save bool) {
		defer func() { _ = recover() }()
		_, _ = app.selectProjectFileDialog(save, "project.infra", "Coverage Dialog")
	}
	callDialog(true)
	callDialog(false)
}

func TestCoverage_AboutClickHandler(t *testing.T) {
	testApp := ensureTestApplication(t)

	originalEvent := testApp.Event
	defer func() { testApp.Event = originalEvent }()

	handler := newAboutClickHandler(testApp)
	handler(nil)

	testApp.Event = nil
	handler(nil)
}

func TestCoverage_ApplicationOptionsCallbacks(t *testing.T) {
	_ = ensureTestApplication(t)

	tmpDir := t.TempDir()
	infraFile := filepath.Join(tmpDir, "project.infra")
	nonInfraFile := filepath.Join(tmpDir, "config.json")
	if err := os.WriteFile(infraFile, []byte(`{"name":"second-instance"}`), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(nonInfraFile, []byte(`{}`), 0644); err != nil {
		t.Fatal(err)
	}

	appInstance := NewApp()
	var win *application.WebviewWindow
	options := buildApplicationOptions(appInstance, &win)
	if options.SingleInstance == nil {
		t.Fatal("Expected SingleInstance options to be configured")
	}

	callback := options.SingleInstance.OnSecondInstanceLaunch
	callback(application.SecondInstanceData{Args: []string{"kube-simulator"}})
	callback(application.SecondInstanceData{Args: []string{"kube-simulator", nonInfraFile}})
	callback(application.SecondInstanceData{Args: []string{"kube-simulator", filepath.Join(tmpDir, "missing.infra")}})
	callback(application.SecondInstanceData{Args: []string{"kube-simulator", infraFile}})

	win = &application.WebviewWindow{}
	callback(application.SecondInstanceData{Args: []string{"kube-simulator"}})

	nilOptions := buildApplicationOptions(appInstance, nil)
	nilOptions.SingleInstance.OnSecondInstanceLaunch(application.SecondInstanceData{Args: []string{"kube-simulator"}})

	options.OnShutdown()
}

func TestCoverage_MainRunApplication(t *testing.T) {
	testApp := ensureTestApplication(t)

	existing := make(map[uint]bool)
	for _, w := range testApp.Window.GetAll() {
		existing[w.ID()] = true
	}
	defer func() {
		for _, w := range testApp.Window.GetAll() {
			if !existing[w.ID()] {
				testApp.Window.Remove(w.ID())
			}
		}
	}()

	oldArgs := os.Args
	os.Args = []string{"kube-simulator"}
	defer func() { os.Args = oldArgs }()

	oldCtx := appCtx
	defer func() { appCtx = oldCtx }()

	t.Setenv("HOME", "")
	t.Setenv("USERPROFILE", "")
	t.Setenv("HOMEDRIVE", "")
	t.Setenv("HOMEPATH", "")

	originalRun := runWailsApp
	runWailsApp = func(_ *application.App) error {
		return errors.New("run failure")
	}
	defer func() { runWailsApp = originalRun }()

	if err := RunApplication(); err == nil {
		t.Fatal("expected RunApplication to return the runtime error")
	}
}
