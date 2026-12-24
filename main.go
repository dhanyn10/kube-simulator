package main

import (
	"embed"

	"build-wails/backend/app"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed wails.json
var wailsConfig []byte

// main is the primary entry point for the Wails application. It supplies the
// embedded assets and wails.json to the desktop adapter in backend/app, which
// owns the App facade, menu, window setup, and Wails runtime loop.
func main() {
	app.Configure(assets, wailsConfig)
	if err := app.RunApplication(); err != nil {
		println("Error:", err.Error())
	}
}
