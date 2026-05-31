package conflict

type PredictionReport struct {
	Source        string         `json:"source"`
	Target        string         `json:"target"`
	CleanFiles    int            `json:"clean_files"`
	ConflictFiles []FileConflict `json:"conflict_files"`
}

type FileConflict struct {
	Path       string `json:"path"`
	HunkCount  int    `json:"hunk_count"`
	Complexity string `json:"complexity"` // "trivial", "moderate", "complex", "very complex"
}

// Predict simulates merging source into target and returns conflict predictions.
// Stub implementation for now.
func Predict(repoPath, source, target string) (*PredictionReport, error) {
	return &PredictionReport{
		Source:        source,
		Target:        target,
		CleanFiles:    0,
		ConflictFiles: []FileConflict{},
	}, nil
}
