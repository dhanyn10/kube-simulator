package service

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestWindowService_WithActiveWindowBranches(t *testing.T) {
	testApp := application.New(application.Options{})
	ws := NewWindowService()

	// Calling GetActiveWindow when application exists with no windows
	win := GetActiveWindow()
	if win != nil {
		t.Errorf("Expected nil active window when application has no windows")
	}

	ws.Minimize()
	ws.Maximize()
	ws.Close()

	if testApp != nil && testApp.Window != nil {
		w := testApp.Window.NewWithOptions(application.WebviewWindowOptions{
			Title: "Test Window",
		})
		if w != nil {
			_ = GetActiveWindow()
			ws.Minimize()
			ws.Maximize()
			ws.Close()
		}

		// Test opening simulation window
		opened := ws.OpenSimulationWindow()
		if !opened {
			t.Error("Expected OpenSimulationWindow to return true")
		}

		// Test opening existing simulation window (focus branch)
		refocused := ws.OpenSimulationWindow()
		if !refocused {
			t.Error("Expected OpenSimulationWindow to return true when window already exists")
		}

		// Test closing simulation window
		closed := ws.CloseSimulationWindow()
		if !closed {
			t.Error("Expected CloseSimulationWindow to return true")
		}

		// Test closing again when already closed
		closedAgain := ws.CloseSimulationWindow()
		if closedAgain {
			t.Error("Expected CloseSimulationWindow to return false when window does not exist")
		}
	}
}

func TestWindowService_SidebarAndTerminalWindows(t *testing.T) {
	testApp := application.New(application.Options{})
	ws := NewWindowService()

	for _, name := range []string{SidebarLeftWindowName, SidebarRightWindowName, TerminalWindowName, TrafficProfileWindowName} {
		testApp.Window.RemoveByName(name)
	}

	for _, side := range []string{"left", "right"} {
		assertSidebarWindowLifecycle(t, ws, side)
	}
	assertDetachedWindowLifecycle(t, "OpenTerminalWindow", ws.OpenTerminalWindow, ws.CloseTerminalWindow)
	assertDetachedWindowLifecycle(t, "OpenTrafficProfileWindow", ws.OpenTrafficProfileWindow, ws.CloseTrafficProfileWindow)
}

func assertSidebarWindowLifecycle(t *testing.T, ws *WindowService, side string) {
	t.Helper()
	if !ws.OpenSidebarWindow(side) {
		t.Fatalf("Expected OpenSidebarWindow(%s) to return true", side)
	}
	if !ws.OpenSidebarWindow(side) {
		t.Fatalf("Expected OpenSidebarWindow(%s) focus branch to return true", side)
	}
	if !ws.CloseSidebarWindow(side) {
		t.Fatalf("Expected CloseSidebarWindow(%s) to return true", side)
	}
	if ws.CloseSidebarWindow(side) {
		t.Fatalf("Expected CloseSidebarWindow(%s) to return false when closed", side)
	}
}

func assertDetachedWindowLifecycle(t *testing.T, name string, open, closeWindow func() bool) {
	t.Helper()
	if !open() {
		t.Fatalf("Expected %s to return true", name)
	}
	if !open() {
		t.Fatalf("Expected %s focus branch to return true", name)
	}
	if !closeWindow() {
		t.Fatalf("Expected %s close to return true", name)
	}
	if closeWindow() {
		t.Fatalf("Expected %s close to return false when closed", name)
	}
}

func TestWindowService_NewWindowReturnsNil(t *testing.T) {
	testApp := application.New(application.Options{})
	for _, name := range []string{SimulationWindowName, SidebarLeftWindowName, TerminalWindowName, TrafficProfileWindowName} {
		testApp.Window.RemoveByName(name)
	}

	original := newAppWindow
	newAppWindow = func(_ *application.App, _ application.WebviewWindowOptions) *application.WebviewWindow {
		return nil
	}
	defer func() { newAppWindow = original }()

	ws := NewWindowService()
	if ws.OpenSimulationWindow() {
		t.Error("Expected OpenSimulationWindow to return false when window creation returns nil")
	}
	if ws.OpenSidebarWindow("left") {
		t.Error("Expected OpenSidebarWindow to return false when window creation returns nil")
	}
	if ws.OpenTerminalWindow() {
		t.Error("Expected OpenTerminalWindow to return false when window creation returns nil")
	}
	if ws.OpenTrafficProfileWindow() {
		t.Error("Expected OpenTrafficProfileWindow to return false when window creation returns nil")
	}
}

func TestWindowService_GetActiveWindowUsesCurrentWindow(t *testing.T) {
	testApp := application.New(application.Options{})
	target := &fakeWindow{id: 4242, name: "current-window"}

	original := currentWindow
	currentWindow = func(_ *application.App) application.Window {
		return target
	}
	defer func() { currentWindow = original }()

	if got := GetActiveWindow(); got != target {
		t.Errorf("Expected current window %v, got %v", target, got)
	}
	_ = testApp
}

func TestWindowService_ClosingHandlers(t *testing.T) {
	testApp := application.New(application.Options{})
	originalEvent := testApp.Event
	defer func() { testApp.Event = originalEvent }()

	simWindow := &fakeWindow{id: 101, name: SimulationWindowName}
	sidebarWindow := &fakeWindow{id: 102, name: SidebarLeftWindowName}
	terminalWindow := &fakeWindow{id: 103, name: TerminalWindowName}
	trafficWindow := &fakeWindow{id: 104, name: TrafficProfileWindowName}

	simulationWindowClosingHandler(testApp, simWindow)(nil)
	sidebarWindowClosingHandler(testApp, sidebarWindow, "left")(nil)
	terminalWindowClosingHandler(testApp, terminalWindow)(nil)
	trafficProfileWindowClosingHandler(testApp, trafficWindow)(nil)

	testApp.Event = nil
	simulationWindowClosingHandler(testApp, simWindow)(nil)
	sidebarWindowClosingHandler(testApp, sidebarWindow, "left")(nil)
	terminalWindowClosingHandler(testApp, terminalWindow)(nil)
	trafficProfileWindowClosingHandler(testApp, trafficWindow)(nil)
}
