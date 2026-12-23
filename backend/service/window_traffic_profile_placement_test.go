package service

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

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
