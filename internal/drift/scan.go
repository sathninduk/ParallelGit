package drift

import "time"

type RepoReport struct {
	BaseBranch  string       `json:"base_branch"`
	Branches    []string     `json:"branches"`
	Files       []FileReport `json:"files"`
	GeneratedAt time.Time    `json:"generated_at"`
}

type FileReport struct {
	Path      string                       `json:"path"`
	RotScore  float64                      `json:"rot_score"`
	PerBranch map[string]BranchDriftDetail `json:"per_branch"`
}

type BranchDriftDetail struct {
	DivergingLines      int       `json:"diverging_lines"`
	FirstDivergenceDate time.Time `json:"first_divergence_date"`
	DaysSinceDivergence int       `json:"days_since_divergence"`
}

// Scan computes drift for all files in a repo relative to a base branch.
// For now this is a stub that will be filled in when go-git integration is added.
func Scan(repoPath string, base string, branches []string) (*RepoReport, error) {
	return &RepoReport{
		BaseBranch:  base,
		Branches:    branches,
		Files:       []FileReport{},
		GeneratedAt: time.Now(),
	}, nil
}
