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
		{1080, 972},
		{800, 720},
		{900, 810},
		{0, 0},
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

	if !ws.OpenTerminalWindow() {
		t.Fatal("Expected OpenTerminalWindow to return true")
	}
	if !ws.OpenTerminalWindow() {
		t.Fatal("Expected OpenTerminalWindow focus branch to return true")
	}
	if !ws.CloseTerminalWindow() {
		t.Fatal("Expected CloseTerminalWindow to return true")
	}
	if ws.CloseTerminalWindow() {
		t.Fatal("Expected CloseTerminalWindow to return false when closed")
	}

	if !ws.OpenTrafficProfileWindow() {
		t.Fatal("Expected OpenTrafficProfileWindow to return true")
	}
	if !ws.OpenTrafficProfileWindow() {
		t.Fatal("Expected OpenTrafficProfileWindow focus branch to return true")
	}
	if !ws.CloseTrafficProfileWindow() {
		t.Fatal("Expected CloseTrafficProfileWindow to return true")
	}
	if ws.CloseTrafficProfileWindow() {
		t.Fatal("Expected CloseTrafficProfileWindow to return false when closed")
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

func TestCalculateTrafficProfileWindowHeight(t *testing.T) {
	tests := []struct {
		name    string
		screens []application.Screen
		want    int
	}{
		{name: "empty falls back to 540", screens: nil, want: 540},
		{
			name: "primary screen 1080 gives 540",
			screens: []application.Screen{
				{Size: application.Size{Height: 768}},
				{IsPrimary: true, Size: application.Size{Height: 1080}},
			},
			want: 540,
		},
		{
			name: "first screen 900 gives 450",
			screens: []application.Screen{
				{Size: application.Size{Height: 900}},
				{Size: application.Size{Height: 1080}},
			},
			want: 450,
		},
		{
			name: "bounds fallback 1440 gives 720",
			screens: []application.Screen{
				{IsPrimary: true, Bounds: application.Rect{Height: 1440}},
			},
			want: 720,
		},
		{
			name: "zero height falls back to 540",
			screens: []application.Screen{
				{IsPrimary: true},
			},
			want: 540,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := calculateTrafficProfileWindowHeight(tc.screens); got != tc.want {
				t.Errorf("calculateTrafficProfileWindowHeight() = %d, want %d", got, tc.want)
			}
		})
	}
}

func TestGetTrafficProfileWindowConfigDefaultsToHalfScreenHeight(t *testing.T) {
	cfg := getTrafficProfileWindowConfig()
	if cfg.Height != 540 {
		t.Errorf("Expected default traffic profile window height 540, got %d", cfg.Height)
	}
	if cfg.Width != 980 {
		t.Errorf("Expected traffic profile window width 980, got %d", cfg.Width)
	}
}

func TestFindMainWindowSkipsDetachedWindows(t *testing.T) {
	testApp := application.New(application.Options{})
	detached := &fakeWindow{id: 901, name: TrafficProfileWindowName}
	mainWin := &fakeWindow{id: 902, name: "window-1"}

	originalGetAll := windowGetAll
	defer func() { windowGetAll = originalGetAll }()
	windowGetAll = func(*application.App) []application.Window {
		return []application.Window{detached, mainWin}
	}

	if got := findMainWindow(testApp); got != mainWin {
		t.Errorf("Expected main window %v, got %v", mainWin, got)
	}
	if got := findMainWindow(nil); got != nil {
		t.Errorf("Expected nil main window for nil app, got %v", got)
	}
}

func TestResolveTrafficProfileScreenPrefersMainWindowMonitor(t *testing.T) {
	testApp := application.New(application.Options{})
	mainWin := &fakeWindow{id: 911, name: "window-1"}
	detached := &fakeWindow{id: 912, name: TrafficProfileWindowName}

	screens := []*application.Screen{
		{ID: "primary", IsPrimary: true, ScaleFactor: 1, Size: application.Size{Width: 1920, Height: 1080}},
		{ID: "secondary", ScaleFactor: 1, Size: application.Size{Width: 2560, Height: 1440}},
	}
	if err := testApp.Screen.LayoutScreens(screens); err != nil {
		t.Fatalf("LayoutScreens failed: %v", err)
	}

	originalGetAll := windowGetAll
	originalGetScreen := windowGetScreen
	defer func() {
		windowGetAll = originalGetAll
		windowGetScreen = originalGetScreen
	}()
	windowGetAll = func(*application.App) []application.Window {
		return []application.Window{detached, mainWin}
	}
	windowGetScreen = func(win application.Window) (*application.Screen, error) {
		if win != mainWin {
			t.Errorf("Expected GetScreen on main window, got %v", win)
		}
		return testApp.Screen.GetByID("secondary"), nil
	}

	cfg := buildTrafficProfileWindowConfig(testApp)
	if cfg.Height != 720 {
		t.Errorf("Expected height 720 for secondary 1440px monitor, got %d", cfg.Height)
	}
	if cfg.Screen == nil || cfg.Screen.ID != "secondary" {
		t.Errorf("Expected traffic profile window on secondary screen, got %+v", cfg.Screen)
	}

	// Unknown/unavailable preferred screen falls back to the primary screen.
	windowGetScreen = func(application.Window) (*application.Screen, error) {
		return &application.Screen{ID: "missing"}, nil
	}
	fallbackCfg := buildTrafficProfileWindowConfig(testApp)
	if fallbackCfg.Height != 540 {
		t.Errorf("Expected primary fallback height 540, got %d", fallbackCfg.Height)
	}
	if fallbackCfg.Screen == nil || fallbackCfg.Screen.ID != "primary" {
		t.Errorf("Expected primary fallback screen, got %+v", fallbackCfg.Screen)
	}
}

func TestTrafficProfileWindowHeightUsesDipSizeForHighDpi(t *testing.T) {
	highDpi := &application.Screen{
		ID:             "hidpi",
		IsPrimary:      true,
		ScaleFactor:    2,
		Size:           application.Size{Width: 1280, Height: 720},
		PhysicalBounds: application.Rect{Width: 2560, Height: 1440},
	}
	if got := trafficProfileWindowHeightForScreen(highDpi); got != 360 {
		t.Errorf("Expected DIP half height 360, got %d", got)
	}
	if got := selectTrafficProfileScreen([]*application.Screen{highDpi}, "hidpi"); got != highDpi {
		t.Errorf("Expected preferred screen pointer, got %+v", got)
	}
	if got := selectTrafficProfileScreen(nil, "hidpi"); got != nil {
		t.Errorf("Expected nil for empty screen list, got %+v", got)
	}
}

func TestCalculateTrafficProfilePlacementCentersWithinWorkArea(t *testing.T) {
	tests := []struct {
		name   string
		screen *application.Screen
		width  int
		height int
		wantX  int
		wantY  int
	}{
		{
			name: "primary work area excluding taskbar",
			screen: &application.Screen{
				ID:       "primary",
				WorkArea: application.Rect{X: 0, Y: 0, Width: 1920, Height: 1040},
			},
			width:  980,
			height: 540,
			wantX:  470,
			wantY:  250,
		},
		{
			name: "offset secondary monitor with left taskbar",
			screen: &application.Screen{
				ID:       "secondary",
				X:        1920,
				WorkArea: application.Rect{X: 1980, Y: 0, Width: 1860, Height: 1040},
			},
			width:  980,
			height: 540,
			wantX:  440,
			wantY:  250,
		},
		{
			name: "high dpi monitor uses dip work area",
			screen: &application.Screen{
				ID:          "hidpi",
				ScaleFactor: 2,
				Size:        application.Size{Width: 1280, Height: 720},
				WorkArea:    application.Rect{X: -1280, Y: 0, Width: 1280, Height: 680},
			},
			width:  980,
			height: 360,
			wantX:  150,
			wantY:  160,
		},
		{
			name: "work area smaller than window clamps to origin",
			screen: &application.Screen{
				WorkArea: application.Rect{X: 100, Y: 50, Width: 800, Height: 500},
			},
			width:  980,
			height: 540,
			wantX:  0,
			wantY:  0,
		},
		{
			name:   "nil screen has zero offsets",
			screen: nil,
			width:  980,
			height: 540,
			wantX:  0,
			wantY:  0,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			x, y := calculateTrafficProfilePlacement(tc.screen, tc.width, tc.height)
			if x != tc.wantX || y != tc.wantY {
				t.Errorf("calculateTrafficProfilePlacement() = (%d, %d), want (%d, %d)", x, y, tc.wantX, tc.wantY)
			}
		})
	}
}

func TestTrafficProfileWindowSizeFitsWorkAreaWithMinimums(t *testing.T) {
	tests := []struct {
		name       string
		screen     *application.Screen
		wantWidth  int
		wantHeight int
	}{
		{
			name: "taskbar reduces available height",
			screen: &application.Screen{
				Size:     application.Size{Width: 1920, Height: 1080},
				WorkArea: application.Rect{Width: 1920, Height: 480},
			},
			wantWidth:  980,
			wantHeight: 480,
		},
		{
			name: "narrow work area shrinks width above minimum",
			screen: &application.Screen{
				Size:     application.Size{Width: 800, Height: 1080},
				WorkArea: application.Rect{Width: 800, Height: 1000},
			},
			wantWidth:  800,
			wantHeight: 540,
		},
		{
			name: "work area below minimums respects min size",
			screen: &application.Screen{
				Size:     application.Size{Width: 500, Height: 600},
				WorkArea: application.Rect{Width: 500, Height: 500},
			},
			wantWidth:  640,
			wantHeight: 360,
		},
		{
			name:       "nil screen uses defaults",
			screen:     nil,
			wantWidth:  980,
			wantHeight: 540,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			width, height := trafficProfileWindowSizeForScreen(tc.screen)
			if width != tc.wantWidth || height != tc.wantHeight {
				t.Errorf("trafficProfileWindowSizeForScreen() = (%d, %d), want (%d, %d)", width, height, tc.wantWidth, tc.wantHeight)
			}
		})
	}
}

func TestBuildTrafficProfileWindowConfigPlacesWindowOnMainMonitor(t *testing.T) {
	testApp := application.New(application.Options{})
	mainWin := &fakeWindow{id: 921, name: "window-1"}

	primary := &application.Screen{
		ID:        "primary",
		IsPrimary: true,
		Size:      application.Size{Width: 1920, Height: 1080},
		WorkArea:  application.Rect{X: 0, Y: 0, Width: 1920, Height: 1040},
	}
	secondary := &application.Screen{
		ID:          "secondary",
		X:           1920,
		ScaleFactor: 1,
		Size:        application.Size{Width: 2560, Height: 1440},
		WorkArea:    application.Rect{X: 1920, Y: 0, Width: 2560, Height: 1400},
	}
	if err := testApp.Screen.LayoutScreens([]*application.Screen{primary, secondary}); err != nil {
		t.Fatalf("LayoutScreens failed: %v", err)
	}

	originalGetAll := windowGetAll
	originalGetScreen := windowGetScreen
	defer func() {
		windowGetAll = originalGetAll
		windowGetScreen = originalGetScreen
	}()
	windowGetAll = func(*application.App) []application.Window {
		return []application.Window{mainWin}
	}
	windowGetScreen = func(application.Window) (*application.Screen, error) {
		return testApp.Screen.GetByID("secondary"), nil
	}

	cfg := buildTrafficProfileWindowConfig(testApp)
	if cfg.InitialPosition != application.WindowXY {
		t.Errorf("Expected explicit WindowXY placement, got %v", cfg.InitialPosition)
	}
	if cfg.Width != 980 || cfg.Height != 720 {
		t.Errorf("Expected size 980x720 on secondary work area, got %dx%d", cfg.Width, cfg.Height)
	}
	// Offsets are relative to the secondary monitor's WorkArea origin.
	if cfg.X != 790 || cfg.Y != 340 {
		t.Errorf("Expected centered relative offsets (790, 340), got (%d, %d)", cfg.X, cfg.Y)
	}
	if cfg.Screen == nil || cfg.Screen.ID != "secondary" {
		t.Errorf("Expected secondary screen, got %+v", cfg.Screen)
	}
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
