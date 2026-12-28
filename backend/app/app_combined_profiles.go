package app

// GetCombinedProfiles returns all stored combined traffic + weight profiles.
func (a *App) GetCombinedProfiles() []CombinedProfile {
	return a.combinedProfile.GetProfiles()
}

// SaveCombinedProfile stores the given combined profile JSON under name.
func (a *App) SaveCombinedProfile(name, profileJSON string) bool {
	return a.combinedProfile.SaveProfile(name, profileJSON)
}

// DeleteCombinedProfile deletes the named combined profile.
func (a *App) DeleteCombinedProfile(name string) bool {
	return a.combinedProfile.DeleteProfile(name)
}
