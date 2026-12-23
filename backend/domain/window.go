package domain

// WindowController defines the platform contract for controlling native GUI application windows.
type WindowController interface {
	Minimize()
	Maximize()
	Close()
	OpenSimulationWindow() bool
	CloseSimulationWindow() bool
	OpenSidebarWindow(side string) bool
	CloseSidebarWindow(side string) bool
	OpenTerminalWindow() bool
	CloseTerminalWindow() bool
	OpenTrafficProfileWindow() bool
	CloseTrafficProfileWindow() bool
}
