package app

import "embed"

var (
	appAssets        embed.FS
	wailsConfigBytes []byte
)

// Configure stores the embedded frontend assets and wails.json bytes supplied
// by the root entrypoint. Keeping the embeds in the root package preserves the
// required relative asset paths while the desktop adapter stays in backend/app.
func Configure(assets embed.FS, wailsConfig []byte) {
	appAssets = assets
	wailsConfigBytes = wailsConfig
}
