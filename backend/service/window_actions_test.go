package service

import "testing"

// TestWindowService_Actions_NilContext must run before any test initializes the
// Wails global application via application.New.
func TestWindowService_Actions_NilContext(t *testing.T) {
	ws := NewWindowService()
	// Should safely no-op when application.Get() is nil
	ws.Minimize()
	ws.Maximize()
	ws.Close()

	if ws.OpenSimulationWindow() {
		t.Error("Expected OpenSimulationWindow to return false when application.Get() is nil")
	}
	if ws.CloseSimulationWindow() {
		t.Error("Expected CloseSimulationWindow to return false when application.Get() is nil")
	}
	if ws.OpenSidebarWindow("left") {
		t.Error("Expected OpenSidebarWindow to return false when application.Get() is nil")
	}
	if ws.CloseSidebarWindow("left") {
		t.Error("Expected CloseSidebarWindow to return false when application.Get() is nil")
	}
	if ws.OpenTerminalWindow() {
		t.Error("Expected OpenTerminalWindow to return false when application.Get() is nil")
	}
	if ws.CloseTerminalWindow() {
		t.Error("Expected CloseTerminalWindow to return false when application.Get() is nil")
	}
	if ws.OpenTrafficProfileWindow() {
		t.Error("Expected OpenTrafficProfileWindow to return false when application.Get() is nil")
	}
	if ws.CloseTrafficProfileWindow() {
		t.Error("Expected CloseTrafficProfileWindow to return false when application.Get() is nil")
	}
}
