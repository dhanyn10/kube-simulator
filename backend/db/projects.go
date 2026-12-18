package db

import (
	"build-wails/backend/domain"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Project is a type alias to domain.Project for backward compatibility.
type Project = domain.Project

const appDirName = ".kube-simulator"

// Setting represents a key-value application setting entry stored in the SQLite database.
type Setting struct {
	Key   string `gorm:"primaryKey" json:"key"`
	Value string `gorm:"not null" json:"value"`
}

// ProjectManager manages local SQLite storage for infrastructure projects and settings using GORM.
type ProjectManager struct {
	db *gorm.DB
}

// NewProjectManager creates a new ProjectManager instance.
func NewProjectManager() *ProjectManager {
	return &ProjectManager{}
}

// Init initializes the local SQLite database at ~/.kube-simulator/app_data.db and performs auto-migrations.
func (manager *ProjectManager) Init() error {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	dbPath := filepath.Join(userHome, appDirName, "app_data.db")
	if err := os.MkdirAll(filepath.Dir(dbPath), os.ModePerm); err != nil {
		return err
	}

	// Use pure-Go SQLite driver with GORM
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		return err
	}

	manager.db = db

	// Auto Migration (Like Laravel migrations)
	return manager.db.AutoMigrate(&Project{}, &Setting{})
}

// Close safely closes the underlying GORM SQLite connection if open.
func (manager *ProjectManager) Close() {
	if manager.db != nil {
		sqlDB, _ := manager.db.DB()
		if sqlDB != nil {
			sqlDB.Close()
		}
	}
}

// writePhysicalProjectFile exports a project snapshot file (.infra) to ~/.kube-simulator/projects/.
func writePhysicalProjectFile(id int64, content string) {
	userHome, err := os.UserHomeDir()
	if err != nil {
		return
	}
	dir := filepath.Join(userHome, appDirName, "projects")
	_ = os.MkdirAll(dir, 0755)
	filePath := filepath.Join(dir, fmt.Sprintf("project_%d.infra", id))
	_ = os.WriteFile(filePath, []byte(content), 0644)
}

const maxAutosaveFiles = 5

var entryFileInfo = func(entry os.DirEntry) (os.FileInfo, error) {
	return entry.Info()
}

type autosaveFileInfo struct {
	name    string
	modTime time.Time
}

// pruneAutosaveFiles deletes the oldest .infra autosave files in dir so that at
// most maxToKeep remain, ordering files by modification time. Missing or
// unreadable entries are skipped.
func pruneAutosaveFiles(dir string, maxToKeep int) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}

	var autosaves []autosaveFileInfo
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".infra") {
			continue
		}
		info, err := entryFileInfo(entry)
		if err != nil {
			continue
		}
		autosaves = append(autosaves, autosaveFileInfo{
			name:    entry.Name(),
			modTime: info.ModTime(),
		})
	}

	if len(autosaves) <= maxToKeep {
		return
	}

	sort.Slice(autosaves, func(i, j int) bool {
		return autosaves[i].modTime.Before(autosaves[j].modTime)
	})

	excess := len(autosaves) - maxToKeep
	for i := 0; i < excess; i++ {
		_ = os.Remove(filepath.Join(dir, autosaves[i].name))
	}
}

// writePhysicalAutosaveFile writes or deletes an autosave snapshot file (.infra) in ~/.kube-simulator/autosaves/.
func writePhysicalAutosaveFile(key, content string) {
	if !strings.HasPrefix(key, "autosave-") {
		return
	}
	userHome, err := os.UserHomeDir()
	if err != nil {
		return
	}
	dir := filepath.Join(userHome, appDirName, "autosaves")
	_ = os.MkdirAll(dir, 0755)
	filePath := filepath.Join(dir, fmt.Sprintf("%s.infra", key))
	if content == "" {
		_ = os.Remove(filePath)
	} else {
		_ = os.WriteFile(filePath, []byte(content), 0644)
		pruneAutosaveFiles(dir, maxAutosaveFiles)
	}
}

// SaveProject inserts a new Project record into SQLite and writes the corresponding physical project file.
func (manager *ProjectManager) SaveProject(name, content string) (int64, error) {
	if manager.db == nil {
		return 0, gorm.ErrInvalidDB
	}
	project := Project{
		Name:    name,
		Content: content,
	}
	result := manager.db.Create(&project)
	if result.Error == nil {
		writePhysicalProjectFile(project.ID, content)
	}
	return project.ID, result.Error
}

// UpdateProject updates the content and timestamp of an existing project record and writes the updated physical file.
func (manager *ProjectManager) UpdateProject(id int64, content string) error {
	if manager.db == nil {
		return gorm.ErrInvalidDB
	}
	err := manager.db.Model(&Project{}).Where("id = ?", id).Updates(map[string]interface{}{
		"content":    content,
		"updated_at": time.Now().Unix(),
	}).Error
	if err == nil {
		writePhysicalProjectFile(id, content)
	}
	return err
}

// GetProjects retrieves all stored projects ordered by updated_at descending.
func (manager *ProjectManager) GetProjects() ([]Project, error) {
	if manager.db == nil {
		return nil, gorm.ErrInvalidDB
	}
	var projects []Project
	result := manager.db.Order("updated_at desc").Find(&projects)
	return projects, result.Error
}

// LoadProject retrieves a single project by its primary key ID.
func (manager *ProjectManager) LoadProject(id int64) (*Project, error) {
	if manager.db == nil {
		return nil, gorm.ErrInvalidDB
	}
	var project Project
	result := manager.db.First(&project, id)
	if result.Error != nil {
		return nil, result.Error
	}
	return &project, nil
}

// DeleteProject removes a project record from SQLite and deletes its corresponding physical file.
func (manager *ProjectManager) DeleteProject(id int64) error {
	if manager.db == nil {
		return gorm.ErrInvalidDB
	}
	err := manager.db.Delete(&Project{}, id).Error
	if err == nil {
		userHome, errHome := os.UserHomeDir()
		if errHome == nil {
			filePath := filepath.Join(userHome, appDirName, "projects", fmt.Sprintf("project_%d.infra", id))
			_ = os.Remove(filePath)
		}
	}
	return err
}

// SaveSetting stores or updates a key-value setting in SQLite and triggers physical autosave syncing when applicable.
func (manager *ProjectManager) SaveSetting(key, value string) error {
	if manager.db == nil {
		return gorm.ErrInvalidDB
	}
	setting := Setting{Key: key, Value: value}
	err := manager.db.Save(&setting).Error
	if err == nil {
		writePhysicalAutosaveFile(key, value)
	}
	return err
}

// GetSetting retrieves the setting value corresponding to the specified key from SQLite.
func (manager *ProjectManager) GetSetting(key string) (string, error) {
	if manager.db == nil {
		return "", gorm.ErrInvalidDB
	}
	var setting Setting
	result := manager.db.First(&setting, "key = ?", key)
	if result.Error != nil {
		return "", result.Error
	}
	return setting.Value, nil
}
