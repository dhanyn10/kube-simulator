package service

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"build-wails/backend/db"
	"build-wails/backend/domain"
	"build-wails/backend/explorer"
	"build-wails/backend/logger"
)

// InfraSchemaVersion is the current schema version for exported .infra project files.
const InfraSchemaVersion = 1

var (
	marshalProjectExport    = json.MarshalIndent
	maxProjectFileSizeBytes = int64(10 * 1024 * 1024)
	maxProjectNodes         = 5000
	maxProjectEdges         = 10000
	statProjectImportFile   = func(file *os.File) (os.FileInfo, error) { return file.Stat() }
	readProjectImportFile   = func(file *os.File) ([]byte, error) {
		return io.ReadAll(io.LimitReader(file, maxProjectFileSizeBytes+1))
	}
)

type infraProjectFile struct {
	SchemaVersion int    `json:"schemaVersion"`
	Name          string `json:"name"`
	Canvas        string `json:"canvas"`
	YAML          string `json:"yaml"`
}

// validateProjectName checks that a project name is at most 120 characters long
// and contains no ASCII control characters.
func validateProjectName(name string) error {
	if len(name) > 120 {
		return fmt.Errorf("project name exceeds maximum length of 120 characters")
	}
	for _, char := range name {
		if char < 0x20 || char == 0x7f {
			return errors.New("project name contains invalid control characters")
		}
	}
	return nil
}

// validateInfraProjectData validates an exported .infra project payload: it must
// be a JSON object with a supported schema version, non-empty canvas data, and
// node/edge counts within the configured limits.
func validateInfraProjectData(data []byte) error {
	if len(data) == 0 {
		return errors.New("project file is empty")
	}

	var root map[string]json.RawMessage
	if err := json.Unmarshal(data, &root); err != nil {
		return fmt.Errorf("invalid project file JSON: %w", err)
	}
	if root == nil {
		return errors.New("project file root must be an object")
	}

	version := 0
	if rawVersion, exists := root["schemaVersion"]; exists {
		if err := json.Unmarshal(rawVersion, &version); err != nil {
			return fmt.Errorf("invalid project schema version: %w", err)
		}
	}
	if version < 0 || version > InfraSchemaVersion {
		return fmt.Errorf("unsupported project schema version %d (supported up to %d)", version, InfraSchemaVersion)
	}

	canvasRaw, exists := root["canvas"]
	if !exists || len(canvasRaw) == 0 || string(canvasRaw) == "null" {
		return errors.New("missing canvas data")
	}

	canvasBytes := []byte(canvasRaw)
	var canvasString string
	if err := json.Unmarshal(canvasRaw, &canvasString); err == nil {
		canvasBytes = []byte(canvasString)
	}
	if len(canvasBytes) == 0 || string(canvasBytes) == "null" {
		return errors.New("missing canvas data")
	}

	var canvas struct {
		Nodes json.RawMessage `json:"nodes"`
		Edges json.RawMessage `json:"edges"`
	}
	if err := json.Unmarshal(canvasBytes, &canvas); err != nil {
		return fmt.Errorf("invalid canvas data: %w", err)
	}

	if canvas.Nodes != nil {
		var nodes []json.RawMessage
		if err := json.Unmarshal(canvas.Nodes, &nodes); err != nil {
			return errors.New("canvas nodes must be an array")
		}
		if len(nodes) > maxProjectNodes {
			return fmt.Errorf("canvas has too many nodes: %d (max %d)", len(nodes), maxProjectNodes)
		}
	}
	if canvas.Edges != nil {
		var edges []json.RawMessage
		if err := json.Unmarshal(canvas.Edges, &edges); err != nil {
			return errors.New("canvas edges must be an array")
		}
		if len(edges) > maxProjectEdges {
			return fmt.Errorf("canvas has too many edges: %d (max %d)", len(edges), maxProjectEdges)
		}
	}
	return nil
}

// ProjectService manages persistence, storage querying, file exports, and directory exploration.
type ProjectService struct {
	repo domain.ProjectRepository
}

// NewProjectService constructs a new ProjectService with an injected ProjectRepository.
func NewProjectService(repo domain.ProjectRepository) *ProjectService {
	if repo == nil {
		repo = db.NewProjectManager()
	}
	return &ProjectService{repo: repo}
}

// Init initializes the project manager database.
func (s *ProjectService) Init() error {
	return s.repo.Init()
}

// Close releases the project manager database connection.
func (s *ProjectService) Close() {
	s.repo.Close()
}

// GetRepository returns the underlying ProjectRepository.
func (s *ProjectService) GetRepository() domain.ProjectRepository {
	return s.repo
}

// GetManager returns the underlying repository as *db.ProjectManager when applicable.
func (s *ProjectService) GetManager() *db.ProjectManager {
	if mgr, ok := s.repo.(*db.ProjectManager); ok {
		return mgr
	}
	return nil
}

// SaveProject persists a new project record.
func (s *ProjectService) SaveProject(name, content string) (int64, error) {
	return s.repo.SaveProject(name, content)
}

// UpdateProject updates an existing project snapshot by ID.
func (s *ProjectService) UpdateProject(id int64, content string) error {
	return s.repo.UpdateProject(id, content)
}

// GetProjects returns all saved projects.
func (s *ProjectService) GetProjects() ([]domain.Project, error) {
	return s.repo.GetProjects()
}

// LoadProject retrieves a specific project by ID.
func (s *ProjectService) LoadProject(id int64) (*domain.Project, error) {
	return s.repo.LoadProject(id)
}

// DeleteProject deletes a project record by ID.
func (s *ProjectService) DeleteProject(id int64) error {
	return s.repo.DeleteProject(id)
}

// SaveSetting stores an application configuration key-value pair.
func (s *ProjectService) SaveSetting(key, value string) error {
	return s.repo.SaveSetting(key, value)
}

// GetSetting reads an application configuration value by key.
func (s *ProjectService) GetSetting(key string) (string, error) {
	return s.repo.GetSetting(key)
}

// FileExists checks whether a physical file exists at the given relative or home-expanded path.
func (s *ProjectService) FileExists(location string) bool {
	if location == "" {
		return false
	}
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return false
	}
	targetPath := ExpandHomePath(location, homeDir)
	stat, err := os.Stat(targetPath)
	if err != nil || stat.IsDir() {
		return false
	}
	return true
}

// OpenFileFolder resolves a folder location and reveals it in the operating system's file explorer.
func (s *ProjectService) OpenFileFolder(location string, shouldOpenInExplorer bool) bool {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		logger.Error("Failed to resolve user home dir: %v", err)
		return false
	}

	var targetPath string
	if location == "" {
		targetPath = filepath.Join(homeDir, KubeSimulatorDir)
	} else {
		targetPath = ExpandHomePath(location, homeDir)
		if !filepath.IsAbs(targetPath) {
			targetPath = filepath.Join(homeDir, targetPath)
		}
	}

	folderPath := targetPath
	if stat, err := os.Stat(targetPath); err == nil && !stat.IsDir() {
		folderPath = filepath.Dir(targetPath)
	} else if err != nil && os.IsNotExist(err) {
		folderPath = filepath.Dir(targetPath)
		_ = os.MkdirAll(folderPath, 0755)
	}

	if shouldOpenInExplorer {
		if err := explorer.OpenInExplorer(folderPath); err != nil {
			logger.Error("Failed to open folder %s: %v", folderPath, err)
			return false
		}
	}
	return true
}

// ExportProjectFile writes a versioned infrastructure project JSON document to the given file path.
func (s *ProjectService) ExportProjectFile(filePath, name, canvasContent, yamlContent string) error {
	if strings.TrimSpace(filePath) == "" {
		return errors.New("project file path is required")
	}
	if err := validateProjectName(name); err != nil {
		return err
	}

	data := infraProjectFile{
		SchemaVersion: InfraSchemaVersion,
		Name:          name,
		Canvas:        canvasContent,
		YAML:          yamlContent,
	}

	fileData, err := marshalProjectExport(data, "", "  ")
	if err != nil {
		return err
	}
	if int64(len(fileData)) > maxProjectFileSizeBytes {
		return fmt.Errorf("exported project size %d exceeds maximum of %d bytes", len(fileData), maxProjectFileSizeBytes)
	}
	return os.WriteFile(filePath, fileData, 0600)
}

// ImportProjectFile reads, validates, and returns the contents of an imported infrastructure file.
func (s *ProjectService) ImportProjectFile(filePath string) (string, error) {
	if strings.TrimSpace(filePath) == "" {
		return "", errors.New("project file path is required")
	}

	file, err := os.Open(filePath)
	if err != nil {
		return "", err
	}
	defer file.Close()

	info, err := statProjectImportFile(file)
	if err != nil {
		return "", err
	}
	if info.IsDir() {
		return "", fmt.Errorf("%s is a directory", filePath)
	}

	fileData, err := readProjectImportFile(file)
	if err != nil {
		return "", err
	}
	if int64(len(fileData)) > maxProjectFileSizeBytes {
		return "", fmt.Errorf("project file too large: exceeds maximum of %d bytes", maxProjectFileSizeBytes)
	}
	if err := validateInfraProjectData(fileData); err != nil {
		return "", err
	}
	return string(fileData), nil
}
