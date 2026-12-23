package service

import (
	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	trafficProfileFallbackHeight = 540
	trafficProfileWindowWidth    = 980
	trafficProfileMinWidth       = 640
	trafficProfileMinHeight      = 360
)

// collectScreens returns the live screen pointers reported by Wails.
func collectScreens(app *application.App) []*application.Screen {
	if app == nil || app.Screen == nil {
		return nil
	}
	var screens []*application.Screen
	for _, scr := range app.Screen.GetAll() {
		if scr != nil {
			screens = append(screens, scr)
		}
	}
	return screens
}

// selectTrafficProfileScreen prefers the screen with preferredID (the monitor
// hosting the main window), then the primary screen, then the first screen.
func selectTrafficProfileScreen(screens []*application.Screen, preferredID string) *application.Screen {
	if len(screens) == 0 {
		return nil
	}
	if preferredID != "" {
		for _, candidate := range screens {
			if candidate != nil && candidate.ID == preferredID {
				return candidate
			}
		}
	}
	for _, candidate := range screens {
		if candidate != nil && candidate.IsPrimary {
			return candidate
		}
	}
	return screens[0]
}

// trafficProfileWindowHeightForScreen returns half the screen height in DIP.
// Wails exposes Screen.Size already DPI-scaled, which matches the DIP units
// expected by WebviewWindowOptions.Height.
func trafficProfileWindowHeightForScreen(screen *application.Screen) int {
	if screen == nil {
		return trafficProfileFallbackHeight
	}
	screenHeight := screen.Size.Height
	if screenHeight == 0 {
		screenHeight = screen.Bounds.Height
	}
	if screenHeight <= 0 {
		return trafficProfileFallbackHeight
	}
	return screenHeight / 2
}

// trafficProfileWorkArea returns the usable area of screen in DIP, excluding
// taskbars/docks. It falls back to Bounds and then Size when Wails has not
// populated WorkArea (e.g. minimal test screens).
func trafficProfileWorkArea(screen *application.Screen) application.Rect {
	if screen == nil {
		return application.Rect{}
	}
	if screen.WorkArea.Width > 0 && screen.WorkArea.Height > 0 {
		return screen.WorkArea
	}
	if screen.Bounds.Width > 0 && screen.Bounds.Height > 0 {
		return screen.Bounds
	}
	return application.Rect{
		X:      screen.X,
		Y:      screen.Y,
		Width:  screen.Size.Width,
		Height: screen.Size.Height,
	}
}

// centeredClampedOffset centers size within available pixels while keeping the
// result inside [0, available-size]. Oversized windows start at the origin.
func centeredClampedOffset(available, size int) int {
	if available <= 0 || size >= available {
		return 0
	}
	offset := (available - size) / 2
	if offset < 0 {
		return 0
	}
	if maxOffset := available - size; offset > maxOffset {
		return maxOffset
	}
	return offset
}

// trafficProfileWindowSizeForScreen returns the initial window size in DIP,
// shrinking to fit the monitor work area while respecting minimum dimensions.
func trafficProfileWindowSizeForScreen(screen *application.Screen) (width int, height int) {
	width = trafficProfileWindowWidth
	height = trafficProfileWindowHeightForScreen(screen)
	if height < trafficProfileMinHeight {
		height = trafficProfileMinHeight
	}

	workArea := trafficProfileWorkArea(screen)
	if workArea.Width > 0 && width > workArea.Width {
		width = max(trafficProfileMinWidth, workArea.Width)
	}
	if workArea.Height > 0 && height > workArea.Height {
		height = max(trafficProfileMinHeight, workArea.Height)
	}
	return width, height
}

// calculateTrafficProfilePlacement returns X/Y offsets relative to the screen's
// WorkArea origin (as expected by Wails with InitialPosition WindowXY), centered
// and clamped within the usable area so taskbars never overlap the window.
func calculateTrafficProfilePlacement(screen *application.Screen, width, height int) (x int, y int) {
	workArea := trafficProfileWorkArea(screen)
	return centeredClampedOffset(workArea.Width, width), centeredClampedOffset(workArea.Height, height)
}

// calculateTrafficProfileWindowHeight returns half of the target device screen
// height for the detached traffic profile window's initial size.
func calculateTrafficProfileWindowHeight(screens []application.Screen) int {
	if len(screens) == 0 {
		return trafficProfileFallbackHeight
	}
	pointers := make([]*application.Screen, 0, len(screens))
	for i := range screens {
		pointers = append(pointers, &screens[i])
	}
	return trafficProfileWindowHeightForScreen(selectTrafficProfileScreen(pointers, ""))
}

// resolveTrafficProfileScreen selects the screen hosting the main window so
// the detached window opens on the same monitor with a DPI-aware size.
func resolveTrafficProfileScreen(app *application.App) *application.Screen {
	screens := collectScreens(app)
	preferredID := ""
	if mainWin := findMainWindow(app); mainWin != nil {
		if screen, err := windowGetScreen(mainWin); err == nil && screen != nil {
			preferredID = screen.ID
		}
	}
	return selectTrafficProfileScreen(screens, preferredID)
}

// buildTrafficProfileWindowConfig returns the WebviewWindowOptions used to
// create the detached traffic profile modal window for the given app.
func buildTrafficProfileWindowConfig(app *application.App) application.WebviewWindowOptions {
	screen := resolveTrafficProfileScreen(app)
	width, height := trafficProfileWindowSizeForScreen(screen)
	x, y := calculateTrafficProfilePlacement(screen, width, height)
	return application.WebviewWindowOptions{
		Name:             TrafficProfileWindowName,
		Title:            "Kube Simulator - Traffic Profile",
		Width:            width,
		Height:           height,
		MinWidth:         trafficProfileMinWidth,
		MinHeight:        trafficProfileMinHeight,
		Frameless:        true,
		URL:              "/?mode=traffic-profile",
		Screen:           screen,
		InitialPosition:  application.WindowXY,
		X:                x,
		Y:                y,
		BackgroundColour: application.NewRGBA(15, 23, 42, 255),
	}
}

// getTrafficProfileWindowConfig returns the WebviewWindowOptions used to create
// the detached traffic profile modal window.
func getTrafficProfileWindowConfig() application.WebviewWindowOptions {
	return buildTrafficProfileWindowConfig(application.Get())
}
