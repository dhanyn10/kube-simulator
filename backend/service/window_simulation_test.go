package service

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestCoverage_SimulationService_EmitWithApplication(t *testing.T) {
	app := application.New(application.Options{})
	if app == nil || app.Event == nil {
		t.Fatal("Expected initialized Wails application with event manager")
	}

	svc := NewSimulationService()
	if !svc.StartSimulation(2) {
		t.Error("Expected StartSimulation to return true")
	}
}

func TestCoverage_SimulationService_EmptySnapshotFallback(t *testing.T) {
	svc := &SimulationService{}
	if snapshot := svc.GetSimulationSnapshot(); snapshot != "{}" {
		t.Errorf("Expected empty snapshot fallback '{}', got %q", snapshot)
	}
}
