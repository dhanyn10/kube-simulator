package service

import (
	"testing"

	"build-wails/backend/domain"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

type fakeWindow struct {
	*application.WebviewWindow
	id        uint
	name      string
	shows     int
	focuses   int
	closes    int
	onClosing func(*application.WindowEvent)
}

func (f *fakeWindow) ID() uint {
	return f.id
}

func (f *fakeWindow) Name() string {
	return f.name
}

func (f *fakeWindow) Show() application.Window {
	f.shows++
	return f
}

func (f *fakeWindow) Focus() {
	f.focuses++
}

func (f *fakeWindow) Close() {
	f.closes++
}

func (f *fakeWindow) OnWindowEvent(_ events.WindowEventType, callback func(*application.WindowEvent)) func() {
	f.onClosing = callback
	return func() {}
}

type mockWindowCtrl struct {
	minimized    bool
	maximized    bool
	closed       bool
	simOpenState bool
	sidebars     map[string]bool
	terminalOpen bool
	trafficOpen  bool
}

var _ domain.WindowController = (*mockWindowCtrl)(nil)

func (m *mockWindowCtrl) Minimize() {
	m.minimized = true
}

func (m *mockWindowCtrl) Maximize() {
	m.maximized = true
}

func (m *mockWindowCtrl) Close() {
	m.closed = true
}

func (m *mockWindowCtrl) OpenSimulationWindow() bool {
	m.simOpenState = true
	return true
}

func (m *mockWindowCtrl) CloseSimulationWindow() bool {
	m.simOpenState = false
	return true
}

func (m *mockWindowCtrl) OpenSidebarWindow(side string) bool {
	if m.sidebars == nil {
		m.sidebars = make(map[string]bool)
	}
	m.sidebars[side] = true
	return true
}

func (m *mockWindowCtrl) CloseSidebarWindow(side string) bool {
	if m.sidebars == nil {
		m.sidebars = make(map[string]bool)
	}
	m.sidebars[side] = false
	return true
}

func (m *mockWindowCtrl) OpenTerminalWindow() bool {
	m.terminalOpen = true
	return true
}

func (m *mockWindowCtrl) CloseTerminalWindow() bool {
	m.terminalOpen = false
	return true
}

func (m *mockWindowCtrl) OpenTrafficProfileWindow() bool {
	m.trafficOpen = true
	return true
}

func (m *mockWindowCtrl) CloseTrafficProfileWindow() bool {
	m.trafficOpen = false
	return true
}

func TestWindowService_WithMockController(t *testing.T) {
	mock := &mockWindowCtrl{}
	ws := NewWindowService(mock)

	if ws.GetController() != mock {
		t.Error("Expected GetController to return the injected mock controller")
	}

	ws.Minimize()
	if !mock.minimized {
		t.Error("Expected Minimize to be forwarded to mock controller")
	}

	ws.Maximize()
	if !mock.maximized {
		t.Error("Expected Maximize to be forwarded to mock controller")
	}

	assertSimulationWindowForwards(t, ws, mock)
	assertSidebarWindowForwards(t, ws, mock)
	assertTerminalWindowForwards(t, ws, mock)
	assertTrafficProfileWindowForwards(t, ws, mock)

	ws.Close()
	if !mock.closed {
		t.Error("Expected Close to be forwarded to mock controller")
	}
}

func assertSimulationWindowForwards(t *testing.T, ws *WindowService, mock *mockWindowCtrl) {
	t.Helper()

	if !ws.OpenSimulationWindow() || !mock.simOpenState {
		t.Error("Expected OpenSimulationWindow to be forwarded to mock controller")
	}

	if !ws.CloseSimulationWindow() || mock.simOpenState {
		t.Error("Expected CloseSimulationWindow to be forwarded to mock controller")
	}
}

func assertSidebarWindowForwards(t *testing.T, ws *WindowService, mock *mockWindowCtrl) {
	t.Helper()

	checks := []struct {
		name   string
		open   bool
		side   string
		expect bool
	}{
		{"OpenSidebarWindow(left)", true, "left", true},
		{"CloseSidebarWindow(left)", false, "left", false},
		{"OpenSidebarWindow(right)", true, "right", true},
		{"CloseSidebarWindow(right)", false, "right", false},
	}

	for _, tc := range checks {
		var got bool
		if tc.open {
			got = ws.OpenSidebarWindow(tc.side)
		} else {
			got = ws.CloseSidebarWindow(tc.side)
		}
		if !got || mock.sidebars[tc.side] != tc.expect {
			t.Errorf("%s not forwarded to mock controller as expected", tc.name)
		}
	}
}

func assertTerminalWindowForwards(t *testing.T, ws *WindowService, mock *mockWindowCtrl) {
	t.Helper()

	if !ws.OpenTerminalWindow() || !mock.terminalOpen {
		t.Error("Expected OpenTerminalWindow to be forwarded to mock controller")
	}

	if !ws.CloseTerminalWindow() || mock.terminalOpen {
		t.Error("Expected CloseTerminalWindow to be forwarded to mock controller")
	}
}

func assertTrafficProfileWindowForwards(t *testing.T, ws *WindowService, mock *mockWindowCtrl) {
	t.Helper()

	if !ws.OpenTrafficProfileWindow() || !mock.trafficOpen {
		t.Error("Expected OpenTrafficProfileWindow to be forwarded to mock controller")
	}

	if !ws.CloseTrafficProfileWindow() || mock.trafficOpen {
		t.Error("Expected CloseTrafficProfileWindow to be forwarded to mock controller")
	}
}

func TestWindowService_CalculateAppHeight(t *testing.T) {
	ws := NewWindowService()

	tests := []struct {
		screenHeight int
		expected     int
	}{
		{1080, 864},
		{800, 640},
		{900, 720},
		{0, 0},
		{-50, 0},
	}

	for _, tc := range tests {
		actual := ws.CalculateAppHeight(tc.screenHeight)
		if actual != tc.expected {
			t.Errorf("CalculateAppHeight(%d) = %d, expected %d", tc.screenHeight, actual, tc.expected)
		}
	}
}

func TestWindowService_GetTargetScreen(t *testing.T) {
	ws := NewWindowService()

	t.Run("empty screen list", func(t *testing.T) {
		_, ok := ws.GetTargetScreen([]application.Screen{})
		if ok {
			t.Error("Expected false for empty screen list")
		}
	})

	t.Run("primary screen present", func(t *testing.T) {
		screens := []application.Screen{
			{IsPrimary: false, Size: application.Size{Height: 768}},
			{IsPrimary: true, Size: application.Size{Height: 1080}},
		}
		s, ok := ws.GetTargetScreen(screens)
		if !ok || s.Size.Height != 1080 {
			t.Errorf("Expected primary screen height 1080, got %+v", s)
		}
	})

	t.Run("fallback to first screen when no primary", func(t *testing.T) {
		screens := []application.Screen{
			{IsPrimary: false, Size: application.Size{Height: 900}},
			{IsPrimary: false, Size: application.Size{Height: 1080}},
		}
		s, ok := ws.GetTargetScreen(screens)
		if !ok || s.Size.Height != 900 {
			t.Errorf("Expected first screen height 900, got %+v", s)
		}
	})
}

func TestWindowService_GetTargetScreenHeight(t *testing.T) {
	ws := NewWindowService()
	screens := []application.Screen{
		{IsPrimary: true, Size: application.Size{Height: 1080}},
	}
	h, ok := ws.GetTargetScreenHeight(screens)
	if !ok || h != 1080 {
		t.Errorf("Expected height 1080, got %d", h)
	}

	// Fallback to Bounds.Height if Size.Height is 0
	screensBounds := []application.Screen{
		{IsPrimary: true, Bounds: application.Rect{Height: 1440}},
	}
	hBounds, okBounds := ws.GetTargetScreenHeight(screensBounds)
	if !okBounds || hBounds != 1440 {
		t.Errorf("Expected height 1440 from bounds, got %d", hBounds)
	}

	// Empty screens
	_, okEmpty := ws.GetTargetScreenHeight([]application.Screen{})
	if okEmpty {
		t.Error("Expected false for empty screen list in GetTargetScreenHeight")
	}
}
