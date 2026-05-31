package patch

type PreviewResult struct {
	File     string         `json:"file"`
	Branches []BranchResult `json:"branches"`
}

type BranchResult struct {
	Branch    string  `json:"branch"`
	Status    string  `json:"status"` // "clean", "fuzzy", "conflict"
	FuzzScore float64 `json:"fuzz_score,omitempty"`
	Patch     string  `json:"patch,omitempty"`
}

type ApplyResult struct {
	TransactionID string         `json:"transaction_id"`
	Results       []BranchResult `json:"results"`
	RolledBack    bool           `json:"rolled_back"`
}

// Preview generates per-branch patch previews. Stub for now.
func Preview(repoPath, file, anchorBranch, newContent string, targetBranches []string) (*PreviewResult, error) {
	return &PreviewResult{
		File:     file,
		Branches: []BranchResult{},
	}, nil
}

// Apply atomically applies patches to target branches. Stub for now.
func Apply(repoPath, file string, patches map[string]string) (*ApplyResult, error) {
	return &ApplyResult{
		TransactionID: "",
		Results:       []BranchResult{},
	}, nil
}
