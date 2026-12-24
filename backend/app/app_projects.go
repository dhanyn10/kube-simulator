package app

import (
	"fmt"
	"os"

	"build-wails/backend/db"
	"build-wails/backend/logger"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Project actions

// SaveProject persists a project with the given name and content, updates the
// window title to the project name, and returns the new project ID. It logs the
// error and returns -1 when persistence fails.
func (a *App) SaveProject(name, content string) int64 {
	id, err := a.projects.SaveProject(name, content)
	if err != nil {
		logger.Error("Error saving project: %v", err)
		return -1
	}
	setAppWindowTitle(name)
	return id
}

// SetInitialFile records the project file path that handleInitialFileOpen should
// load after startup.
func (a *App) SetInitialFile(path string) {
	a.initialFilePath = path
}

// LoadFileContent reads and emits the contents of a .infra project file to the frontend.
func (a *App) LoadFileContent(filePath string) {
	fileData, err := os.ReadFile(filePath)
	if err == nil {
		if app := application.Get(); app != nil && app.Event != nil {
			app.Event.Emit("open-infra-file", string(fileData))
		}
	}
}

// UpdateProject replaces the content of the project with the given ID. It logs
// and returns false on failure, or true when the update succeeds.
func (a *App) UpdateProject(id int64, content string) bool {
	err := a.projects.UpdateProject(id, content)
	if err != nil {
		logger.Error("Error updating project: %v", err)
		return false
	}
	return true
}

// FileExists reports whether the given path exists, delegating to the project
// service.
func (a *App) FileExists(location string) bool {
	return a.projects.FileExists(location)
}

// OpenFileFolder reveals the file location in the OS file explorer when explorer
// integration is enabled, delegating to the project service.
func (a *App) OpenFileFolder(location string) bool {
	return a.projects.OpenFileFolder(location, shouldOpenInExplorer())
}

// selectProjectFileDialog returns a file path chosen through the Wails save or
// open dialog filtered to .infra project files. In test mode it returns the test
// path override, and when the Wails dialog manager is unavailable it returns an
// error.
func (a *App) selectProjectFileDialog(saveDialog bool, defaultFilename, title string) (string, error) {
	if testPath, isTest := getTestFilePath(); isTest {
		return testPath, nil
	}
	app := application.Get()
	if app == nil || app.Dialog == nil {
		return "", fmt.Errorf("dialog manager unavailable")
	}
	if saveDialog {
		dialog := app.Dialog.SaveFileWithOptions(&application.SaveFileDialogOptions{
			Filename: defaultFilename,
			Title:    title,
			Filters:  infraProjectFilters,
		})
		return dialog.PromptForSingleSelection()
	}
	dialog := app.Dialog.OpenFileWithOptions(&application.OpenFileDialogOptions{
		Title:   title,
		Filters: infraProjectFilters,
	})
	return dialog.PromptForSingleSelection()
}

// ExportProjectFile prompts for a destination .infra path and exports the project
// name, canvas content, and YAML content through the project service. It returns
// false when appCtx is nil, the dialog is cancelled or fails, or writing fails.
func (a *App) ExportProjectFile(name, canvasContent, yamlContent string) bool {
	if appCtx == nil {
		return false
	}
	filePath, err := a.selectProjectFileDialog(true, fmt.Sprintf("%s%s", name, infraExtension), "Export Infrastructure Project")
	if err != nil || filePath == "" {
		return false
	}

	err = a.projects.ExportProjectFile(filePath, name, canvasContent, yamlContent)
	if err != nil {
		logger.Error("Error writing file: %v", err)
		return false
	}

	return true
}

// ImportProjectFile prompts for a .infra file and returns its contents through
// the project service. It returns an empty string when appCtx is nil, the dialog
// is cancelled or fails, or reading fails.
func (a *App) ImportProjectFile() string {
	if appCtx == nil {
		return ""
	}
	filePath, err := a.selectProjectFileDialog(false, "", "Import Infrastructure Project")
	if err != nil || filePath == "" {
		return ""
	}

	fileData, err := a.projects.ImportProjectFile(filePath)
	if err != nil {
		logger.Error("Error reading file: %v", err)
		return ""
	}

	return fileData
}

// GetProjects returns all stored projects, or an empty slice when the project
// service reports an error.
func (a *App) GetProjects() []db.Project {
	projects, err := a.projects.GetProjects()
	if err != nil {
		logger.Error("Error getting projects: %v", err)
		return []db.Project{}
	}
	return projects
}

// LoadProject loads the project with the given ID and updates the window title
// to its name. It returns nil and logs the error when loading fails.
func (a *App) LoadProject(id int64) *db.Project {
	proj, err := a.projects.LoadProject(id)
	if err != nil {
		logger.Error("Error loading project: %v", err)
		return nil
	}
	setAppWindowTitle(proj.Name)
	return proj
}

// DeleteProject deletes the project with the given ID, returning true on success
// or false after logging an error.
func (a *App) DeleteProject(id int64) bool {
	err := a.projects.DeleteProject(id)
	if err != nil {
		logger.Error("Error deleting project: %v", err)
		return false
	}
	return true
}

// SaveSetting persists a key/value setting, returning true on success or false
// after logging an error.
func (a *App) SaveSetting(key, value string) bool {
	err := a.projects.SaveSetting(key, value)
	if err != nil {
		logger.Error("Error saving setting: %v", err)
		return false
	}
	return true
}

// GetSetting returns the stored value for the given key, or an empty string when
// the key is missing or cannot be read.
func (a *App) GetSetting(key string) string {
	val, err := a.projects.GetSetting(key)
	if err != nil {
		return ""
	}
	return val
}

// GetAutosaveProfiles returns the available autosave profiles from the autosave
// service.
func (a *App) GetAutosaveProfiles() []AutosaveProfileItem {
	return a.autosave.GetAutosaveProfiles()
}

// ClearAllAutosaves removes all autosave snapshots and clears their related
// settings through the autosave service, returning its success result.
func (a *App) ClearAllAutosaves() bool {
	return a.autosave.ClearAllAutosaves(func(k, v string) error {
		return a.projects.SaveSetting(k, v)
	})
}

// getInternetProfilesDir returns the directory where internet profiles are stored.
func (a *App) getInternetProfilesDir() (string, error) {
	return a.internetProfile.GetProfilesDir()
}

// getInternetProfilePath returns the file path for the named internet profile
// inside dir.
func (a *App) getInternetProfilePath(dir, name string) string {
	return a.internetProfile.GetProfilePath(dir, name)
}

// GetInternetProfiles returns all stored internet profiles from the internet
// profile service.
func (a *App) GetInternetProfiles() []InternetProfile {
	return a.internetProfile.GetProfiles()
}

// SaveInternetProfile stores the given profile JSON under name through the
// internet profile service and returns whether the save succeeded.
func (a *App) SaveInternetProfile(name, profileJson string) bool {
	return a.internetProfile.SaveProfile(name, profileJson)
}

// DeleteInternetProfile deletes the named internet profile through the service
// and returns whether the deletion succeeded.
func (a *App) DeleteInternetProfile(name string) bool {
	return a.internetProfile.DeleteProfile(name)
}
