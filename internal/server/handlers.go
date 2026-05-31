package server

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strings"

	"github.com/sathninduk/parallelgit/internal/conflict"
	"github.com/sathninduk/parallelgit/internal/drift"
	"github.com/sathninduk/parallelgit/internal/patch"
)

// ---------- repo.open ----------

type repoOpenParams struct {
	Path string `json:"path"`
}

type repoOpenResult struct {
	ID       string   `json:"id"`
	Path     string   `json:"path"`
	Branches []string `json:"branches"`
}

func (s *Server) handleRepoOpen(params json.RawMessage) (any, *RPCError) {
	var p repoOpenParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.Path == "" {
		return nil, writeErr(-32602, "path is required")
	}

	info, err := os.Stat(p.Path)
	if err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("path does not exist: %v", err))
	}
	if !info.IsDir() {
		return nil, writeErr(-32602, "path is not a directory")
	}

	id := generateID()

	s.mu.Lock()
	s.repos[id] = repoState{ID: id, Path: p.Path}
	s.mu.Unlock()

	return repoOpenResult{
		ID:       id,
		Path:     p.Path,
		Branches: []string{},
	}, nil
}

// ---------- branches.list ----------

type branchesListParams struct {
	RepoPath string `json:"repoPath"`
}

type branchesListResult struct {
	Branches []string `json:"branches"`
}

func (s *Server) handleBranchesList(params json.RawMessage) (any, *RPCError) {
	var p branchesListParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}

	cmd := exec.Command("git", "branch", "--format=%(refname:short)")
	cmd.Dir = p.RepoPath
	out, err := cmd.Output()
	if err != nil {
		return nil, writeErr(-32000, fmt.Sprintf("git branch failed: %v", err))
	}

	lines := strings.Split(strings.TrimSpace(string(out)), "\n")
	branches := make([]string, 0, len(lines))
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line != "" {
			branches = append(branches, line)
		}
	}

	return branchesListResult{Branches: branches}, nil
}

// ---------- diff.compute ----------

type diffComputeParams struct {
	RepoPath string   `json:"repoPath"`
	File     string   `json:"file"`
	Branches []string `json:"branches"`
}

type diffComputeResult struct {
	File     string              `json:"file"`
	Branches []branchDiffSummary `json:"branches"`
}

type branchDiffSummary struct {
	Branch    string `json:"branch"`
	Additions int    `json:"additions"`
	Deletions int    `json:"deletions"`
	Status    string `json:"status"` // "identical", "modified", "missing"
}

func (s *Server) handleDiffCompute(params json.RawMessage) (any, *RPCError) {
	var p diffComputeParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}
	if p.File == "" {
		return nil, writeErr(-32602, "file is required")
	}

	summaries := make([]branchDiffSummary, 0, len(p.Branches))
	for _, b := range p.Branches {
		summaries = append(summaries, branchDiffSummary{
			Branch:    b,
			Additions: 0,
			Deletions: 0,
			Status:    "identical",
		})
	}

	return diffComputeResult{
		File:     p.File,
		Branches: summaries,
	}, nil
}

// ---------- drift.scan ----------

type driftScanParams struct {
	RepoPath string   `json:"repoPath"`
	Base     string   `json:"base"`
	Branches []string `json:"branches"`
}

func (s *Server) handleDriftScan(params json.RawMessage) (any, *RPCError) {
	var p driftScanParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}
	if p.Base == "" {
		return nil, writeErr(-32602, "base is required")
	}

	report, err := drift.Scan(p.RepoPath, p.Base, p.Branches)
	if err != nil {
		return nil, writeErr(-32000, fmt.Sprintf("drift scan failed: %v", err))
	}
	return report, nil
}

// ---------- conflict.predict ----------

type conflictPredictParams struct {
	RepoPath string `json:"repoPath"`
	Source   string `json:"source"`
	Target   string `json:"target"`
}

func (s *Server) handleConflictPredict(params json.RawMessage) (any, *RPCError) {
	var p conflictPredictParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}
	if p.Source == "" {
		return nil, writeErr(-32602, "source is required")
	}
	if p.Target == "" {
		return nil, writeErr(-32602, "target is required")
	}

	report, err := conflict.Predict(p.RepoPath, p.Source, p.Target)
	if err != nil {
		return nil, writeErr(-32000, fmt.Sprintf("conflict prediction failed: %v", err))
	}
	return report, nil
}

// ---------- patch.preview ----------

type patchPreviewParams struct {
	RepoPath       string   `json:"repoPath"`
	File           string   `json:"file"`
	AnchorBranch   string   `json:"anchorBranch"`
	NewContent     string   `json:"newContent"`
	TargetBranches []string `json:"targetBranches"`
}

func (s *Server) handlePatchPreview(params json.RawMessage) (any, *RPCError) {
	var p patchPreviewParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}
	if p.File == "" {
		return nil, writeErr(-32602, "file is required")
	}

	result, err := patch.Preview(p.RepoPath, p.File, p.AnchorBranch, p.NewContent, p.TargetBranches)
	if err != nil {
		return nil, writeErr(-32000, fmt.Sprintf("patch preview failed: %v", err))
	}
	return result, nil
}

// ---------- patch.apply ----------

type patchApplyParams struct {
	RepoPath string            `json:"repoPath"`
	File     string            `json:"file"`
	Patches  map[string]string `json:"patches"`
}

func (s *Server) handlePatchApply(params json.RawMessage) (any, *RPCError) {
	var p patchApplyParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}
	if p.File == "" {
		return nil, writeErr(-32602, "file is required")
	}

	result, err := patch.Apply(p.RepoPath, p.File, p.Patches)
	if err != nil {
		return nil, writeErr(-32000, fmt.Sprintf("patch apply failed: %v", err))
	}
	return result, nil
}

// ---------- history.scrub ----------

type historyScrubParams struct {
	RepoPath string   `json:"repoPath"`
	File     string   `json:"file"`
	Branches []string `json:"branches"`
}

type historyScrubResult struct {
	File     string               `json:"file"`
	Branches []branchHistoryEntry `json:"branches"`
}

type branchHistoryEntry struct {
	Branch     string `json:"branch"`
	CommitCount int   `json:"commit_count"`
	LastAuthor  string `json:"last_author"`
	LastDate    string `json:"last_date"`
}

func (s *Server) handleHistoryScrub(params json.RawMessage) (any, *RPCError) {
	var p historyScrubParams
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, writeErr(-32602, fmt.Sprintf("invalid params: %v", err))
	}
	if p.RepoPath == "" {
		return nil, writeErr(-32602, "repoPath is required")
	}
	if p.File == "" {
		return nil, writeErr(-32602, "file is required")
	}

	entries := make([]branchHistoryEntry, 0, len(p.Branches))
	for _, b := range p.Branches {
		entries = append(entries, branchHistoryEntry{
			Branch:      b,
			CommitCount: 0,
			LastAuthor:  "",
			LastDate:    "",
		})
	}

	return historyScrubResult{
		File:     p.File,
		Branches: entries,
	}, nil
}

// ---------- helpers ----------

func generateID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
