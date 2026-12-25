package app

// getTrafficWeightProfilesDir returns the directory where traffic weight
// profiles are stored.
func (a *App) getTrafficWeightProfilesDir() (string, error) {
	return a.trafficWeightProfile.GetProfilesDir()
}

// getTrafficWeightProfilePath returns the file path for the named traffic
// weight profile inside dir.
func (a *App) getTrafficWeightProfilePath(dir, name string) string {
	return a.trafficWeightProfile.GetProfilePath(dir, name)
}

// GetTrafficWeightProfiles returns all stored traffic weight profiles.
func (a *App) GetTrafficWeightProfiles() []TrafficWeightProfile {
	return a.trafficWeightProfile.GetProfiles()
}

// SaveTrafficWeightProfile stores the given profile JSON under name.
func (a *App) SaveTrafficWeightProfile(name, profileJSON string) bool {
	return a.trafficWeightProfile.SaveProfile(name, profileJSON)
}

// DeleteTrafficWeightProfile deletes the named traffic weight profile.
func (a *App) DeleteTrafficWeightProfile(name string) bool {
	return a.trafficWeightProfile.DeleteProfile(name)
}
