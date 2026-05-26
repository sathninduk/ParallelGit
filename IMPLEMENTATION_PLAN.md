# ParallelGit Desktop — Complete Implementation Plan
The Electron app is **not** a port of the CLI. It's a workbench built on top of the CLI's diff engine, with capabilities the terminal can't deliver: multi-pane editing, drag-to-reconcile conflict resolution, live drift dashboards, and the full N-view that needs real screen estate to breathe.
This plan assumes the v0.1 CLI is shipped, dogfooded, and proven. The desktop app is your Phase 2 — months, not weeks.
---
## Part 1: Strategy first
### 1.1 The honest reframe
The Electron app is a much bigger commitment than the CLI. Let me be direct about what changes:
| Dimension | CLI v0.1 | Desktop |
|---|---|---|
| Effort | 2-3 weeks evenings | 3-4 months evenings |
| Code surface | ~3,000 LOC Go | ~15,000-25,000 LOC TS + Go |
| Surfaces to maintain | 1 (binary) | 3 (UI, backend, packaged installers) |
| Update cadence | tag → release in 3min | electron-builder → code-sign → notarize → auto-update channel |
| User trust required | "run this binary" | "give this app access to my repo and let it write files" |
| Failure cost | wrong diff output | corrupted Git state on someone's real repo |
I'm not trying to discourage you — I'm trying to make sure you know what you're signing up for. Three things follow from this:
1. **The diff engine must come from the CLI.** Don't reimplement it in TypeScript. Ship the Go binary inside the Electron app and call it as a subprocess. Same architecture as `gh`, `glab`, and most modern hybrid tools.
2. **Write actions must be opt-in and reversible.** Multi-branch editing is the killer feature *and* the highest-risk feature. Every write goes through a stash-first, preview-second, apply-third flow. Never let the user destroy work.
3. **Ship in three releases, not one.** v1.0 Read-only (N-view, drift dashboard, history scrubber). v1.1 Conflict prediction. v1.2 Multi-branch editing with safety rails. Most desktop dev tools die because they try to ship everything at once.
### 1.2 What we're building
The app has **four primary surfaces**:
1. **Lineage View** — the N-pane code view of a single file across selected branches, with shared regions collapsed and divergent regions stacked or laid out side-by-side. The hero feature.
2. **Drift Dashboard** — repo-level view of every file's divergence state across long-lived branches. Sorted by rot risk.
3. **History Scrubber** — a timeline slider that rewinds the Lineage View through commits, showing how divergence evolved.
4. **Conflict Atlas** — pre-merge analysis showing every file and line where conflicts will occur, ranked by complexity.
And **two power features** layered on top:
5. **Multi-Branch Edit** — write a change once, generate per-branch patches with conflict preview, apply atomically with stash-rollback.
6. **Reconciliation Workflow** — drag-to-merge UI for resolving divergence by pulling lines from any variant into a unified version.
---
## Part 2: Architecture
### 2.1 The three-process model
```
+---------------------------------------------+
|             Electron Main                   |
|  - Window lifecycle                         |
|  - IPC router                               |
|  - Spawns/manages parallelgit-core binary   |
|  - File watcher (chokidar)                  |
|  - Auto-updater                             |
+----------------+----------------------------+
                 |
                 | IPC (typed via electron-trpc or contextBridge)
                 |
+----------------v----------------------------+
|             Renderer (React)                |
|  - All UI                                   |
|  - Monaco editors                           |
|  - State management (Zustand)               |
|  - WebView is sandboxed; no Node access     |
+---------------------------------------------+
                 spawned subprocess
+---------------------------------------------+
|       parallelgit-core (Go binary)          |
|  - All Git I/O                              |
|  - N-way diff engine                        |
|  - Drift detection                          |
|  - Patch generation                         |
|  - Long-running server mode (JSON-RPC over  |
|    stdio) for the desktop app               |
+---------------------------------------------+
```
**Why this split:**
- **The Go binary stays the source of truth for Git operations.** The CLI you already shipped is reused. When the binary improves, the desktop app improves for free.
- **Electron Main never touches Git directly.** It just spawns the binary, sends JSON-RPC requests, parses responses. This makes Main lightweight and testable.
- **The Renderer never touches Git or the filesystem directly.** All state flows through IPC → Main → Go binary. This is critical for security and prevents the classic Electron mistake of giving the renderer Node access.
### 2.2 The CLI gets a new mode
Add a long-running server mode to `parallelgit`:
```bash
parallelgit serve --stdio
```
This starts the binary in JSON-RPC mode reading from stdin, writing to stdout. The desktop app spawns one of these per open repo and reuses it for the session. No 200ms startup penalty per request, no repeated repo opens, no cold caches.
We'll add this to the CLI repo as Phase 6 work. It's a thin layer over the existing `Load` function and a few new ones.
### 2.3 Tech stack
| Layer | Choice | Why |
|---|---|---|
| Shell | Electron 30+ | Mature, signs and notarizes cleanly on all OSes |
| UI framework | React 18 + TypeScript | What you know, biggest editor component ecosystem |
| Build/dev | Vite + electron-vite | Fast HMR, modern, Electron-aware |
| State | Zustand | Lightweight, no boilerplate, works well with IPC |
| IPC | electron-trpc | Type-safe RPC between Main and Renderer |
| Editor | Monaco | The VS Code editor, perfect for code panes |
| Diff visualization | Monaco's built-in diff editor (for 2-way panes) + custom React layer (for N-way) | |
| Styling | Tailwind CSS | Fast, no opinion overhead |
| Icons | Lucide React | Clean, consistent |
| Charts | Recharts | For drift dashboard |
| Packaging | electron-builder | Cross-platform installers, auto-update, code-signing |
| Auto-update | electron-updater | Talks to GitHub releases |
| Backend protocol | JSON-RPC 2.0 over stdio | Simple, language-agnostic, debuggable |
| Backend language | Go (extends existing CLI) | Reuses CLI code |
### 2.4 Repository structure
You have two options. I'd push for **monorepo**:
```
parallelgit/
├── cmd/
│   ├── parallelgit/          # CLI (existing)
│   └── parallelgit-core/     # NEW: server-mode binary
├── internal/
│   ├── core/                 # diff engine (existing)
│   ├── git/                  # go-git wrapper (existing)
│   ├── render/               # CLI renderers (existing)
│   ├── server/               # NEW: JSON-RPC server
│   ├── drift/                # NEW: drift detection
│   ├── conflict/             # NEW: predictive conflict analysis
│   └── patch/                # NEW: patch generation, stash management
├── desktop/                  # NEW: Electron app
│   ├── src/
│   │   ├── main/             # Electron main process
│   │   ├── preload/          # contextBridge bridge
│   │   ├── renderer/         # React app
│   │   └── shared/           # shared TS types (mirrored from Go)
│   ├── resources/
│   ├── electron.vite.config.ts
│   ├── electron-builder.yml
│   └── package.json
├── docs/
├── go.mod
└── README.md
```
The Go binary and the Electron app live together. Single repo, single source of truth, releases coordinated. When you eventually ship VS Code/JetBrains extensions, they go here too. The TypeScript types in `desktop/src/shared/` mirror the Go types in `internal/core/types.go` — keep them in sync manually for now (it's <500 lines of types) or generate them later via a small Go→TS codegen.
---
## Part 3: The Go backend extensions
Before any Electron code, ship the new Go capabilities. This is your foundation.
### 3.1 Server mode (`parallelgit serve --stdio`)
`internal/server/server.go`:
```go
package server
import (
    "bufio"
    "encoding/json"
    "fmt"
    "io"
    "os"
    "sync"
    "github.com/sathnindu/parallelgit/internal/core"
    pgit "github.com/sathnindu/parallelgit/internal/git"
)
type Request struct {
    JSONRPC string          `json:"jsonrpc"`
    ID      any             `json:"id"`
    Method  string          `json:"method"`
    Params  json.RawMessage `json:"params"`
}
type Response struct {
    JSONRPC string `json:"jsonrpc"`
    ID      any    `json:"id"`
    Result  any    `json:"result,omitempty"`
    Error   *Error `json:"error,omitempty"`
}
type Error struct {
    Code    int    `json:"code"`
    Message string `json:"message"`
    Data    any    `json:"data,omitempty"`
}
type Server struct {
    mu    sync.Mutex
    repos map[string]*pgit.Repo // path → opened repo
}
func New() *Server {
    return &Server{repos: make(map[string]*pgit.Repo)}
}
// Run reads JSON-RPC requests line-delimited from stdin and writes responses
// line-delimited to stdout. Designed for spawning as a subprocess.
func (s *Server) Run(in io.Reader, out io.Writer) error {
    scanner := bufio.NewScanner(in)
    scanner.Buffer(make([]byte, 1024*1024), 16*1024*1024) // 16MB max line
    enc := json.NewEncoder(out)
    for scanner.Scan() {
        var req Request
        if err := json.Unmarshal(scanner.Bytes(), &req); err != nil {
            s.writeErr(enc, nil, -32700, "parse error", err.Error())
            continue
        }
        resp := s.dispatch(&req)
        if err := enc.Encode(resp); err != nil {
            fmt.Fprintln(os.Stderr, "encode error:", err)
        }
    }
    return scanner.Err()
}
func (s *Server) dispatch(req *Request) Response {
    switch req.Method {
    case "repo.open":
        return s.handleRepoOpen(req)
    case "diff.compute":
        return s.handleDiffCompute(req)
    case "branches.list":
        return s.handleBranchesList(req)
    case "drift.scan":
        return s.handleDriftScan(req)
    case "conflict.predict":
        return s.handleConflictPredict(req)
    case "patch.preview":
        return s.handlePatchPreview(req)
    case "patch.apply":
        return s.handlePatchApply(req)
    case "history.scrub":
        return s.handleHistoryScrub(req)
    default:
        return Response{
            JSONRPC: "2.0",
            ID:      req.ID,
            Error:   &Error{Code: -32601, Message: "method not found"},
        }
    }
}
// ... handlers ...
```
`cmd/parallelgit-core/main.go`:
```go
package main
import (
    "os"
    "github.com/sathnindu/parallelgit/internal/server"
)
func main() {
    srv := server.New()
    if err := srv.Run(os.Stdin, os.Stdout); err != nil {
        os.Exit(1)
    }
}
```
The CLI gets a new subcommand `parallelgit serve --stdio` that imports and runs this. Same binary, two modes.
### 3.2 The RPC method catalog
These are the methods the desktop app calls. Each gets its own handler in `internal/server/`:
| Method | Purpose | Approx complexity |
|---|---|---|
| `repo.open` | Open a repo path, return repo ID + branch list | Easy |
| `repo.close` | Free resources | Easy |
| `repo.branches` | List all branches with last-modified, ahead/behind counts | Easy |
| `diff.compute` | The N-way diff (existing) | Done |
| `diff.streamFile` | Stream large file diff in chunks for big files | Medium |
| `branches.list` | List branches that have touched a specific file | Easy |
| `drift.scan` | Scan whole repo, return per-file divergence summary | Medium |
| `drift.fileDetail` | Drill into one file's drift over time | Medium |
| `conflict.predict` | Simulate merge X into Y, return per-file conflict map | Hard |
| `conflict.semantic` | Run AST-aware conflict detection (later) | Hard |
| `patch.preview` | Show what applying an edit to N branches would do | Hard |
| `patch.apply` | Atomically apply patches to N branches with stash rollback | Hard, dangerous |
| `history.scrub` | Return diff state at a specific historical commit | Medium |
| `blame.multiBranch` | Per-line authorship across N branches | Medium |
### 3.3 Drift detection (`internal/drift/`)
The core algorithm for the dashboard. For each file in the repo (or each file in a given subdirectory), and a chosen base branch:
1. Compute the merge-base with each non-base branch.
2. For each non-base branch, get the diff against base, count diverging lines and earliest divergence commit date.
3. Compute a "rot score": `(diverging_lines × days_since_first_divergence) / total_lines`. Higher = riskier.
4. Return sorted list of files with per-branch breakdown.
`internal/drift/scan.go`:
```go
package drift
import (
    "time"
    pgit "github.com/sathnindu/parallelgit/internal/git"
)
type RepoReport struct {
    BaseBranch string         `json:"base_branch"`
    Branches   []string       `json:"branches"`
    Files      []FileReport   `json:"files"`
    GeneratedAt time.Time     `json:"generated_at"`
}
type FileReport struct {
    Path        string                       `json:"path"`
    RotScore    float64                      `json:"rot_score"`
    PerBranch   map[string]BranchDriftDetail `json:"per_branch"`
}
type BranchDriftDetail struct {
    DivergingLines       int       `json:"diverging_lines"`
    FirstDivergenceDate  time.Time `json:"first_divergence_date"`
    DaysSinceDivergence  int       `json:"days_since_divergence"`
}
func Scan(repo *pgit.Repo, base string, branches []string, pathFilter []string) (RepoReport, error) {
    // 1. Enumerate files touched by any of the branches relative to base
    // 2. For each file, compute per-branch drift detail
    // 3. Compute rot score
    // 4. Sort by score desc
    // ...
}
```
Cache aggressively — drift scans are expensive (think: 5000 files × 5 branches × git operations). Memoize per repo+commit-SHA tuple.
### 3.4 Conflict prediction (`internal/conflict/`)
For a given merge of `source` into `target`:
1. Compute merge-base.
2. For each file changed in either branch:
   - Run a 3-way merge in memory (don't write to working tree).
   - If conflict markers appear, record file, line ranges, and content from all three sides.
3. Compute a complexity score per file: number of conflict hunks × max hunk size.
4. Optionally (v1.2+) do semantic analysis: detect same-function-different-changes patterns that textual diff misses.
go-git supports in-memory merges. The trick is doing it without touching the working tree. Library: use `go-git/v5/plumbing/merge` or fall back to `git2go` if needed.
### 3.5 Patch generation and apply (`internal/patch/`)
The most dangerous code in the project. The flow:
```
User edits a hunk in the Lineage View.
   ↓
Desktop sends patch.preview RPC with: file, anchor branch, new content for the hunk, target branches.
   ↓
Go server, for each target branch:
   1. Load file at branch HEAD
   2. Find the equivalent hunk location (using surrounding context lines)
   3. Generate a patch in unified diff format
   4. Try to apply it cleanly in memory
   5. Return: { branch, status: "clean" | "fuzzy" | "conflict", patchContent, fuzzScore }
   ↓
Desktop renders preview. User confirms.
   ↓
Desktop sends patch.apply RPC.
   ↓
Go server:
   1. Stash any uncommitted changes on current branch (record stash ref)
   2. For each target branch:
      a. Check out branch in a worktree (NOT main working tree)
      b. Apply patch
      c. Commit with auto-generated message
      d. Record success/failure
   3. If any failed: roll back all successes, pop stash, return error
   4. If all succeeded: pop stash, return success report
```
Use `git worktree add` rather than checking out branches in the main working tree — this lets the user keep their main checkout untouched. go-git supports worktrees.
Every `patch.apply` operation:
- Records a transaction ID
- Logs full pre-state SHAs for rollback
- Supports `patch.rollback <transactionID>` to undo
This is the kind of feature where one bad day burns user trust forever. Belt and suspenders.
---
## Part 4: The Electron app
### 4.1 Day 0 setup
```bash
cd parallelgit
mkdir desktop && cd desktop
# Use electron-vite template
npm create @quick-start/electron@latest .
# Choose: TypeScript + React
# Additional deps
npm i electron-trpc @trpc/server @trpc/client zustand
npm i monaco-editor @monaco-editor/react
npm i tailwindcss postcss autoprefixer
npm i lucide-react recharts
npm i electron-updater electron-store
npm i -D @types/node tailwindcss-animate
```
`desktop/package.json` essentials:
```json
{
  "name": "parallelgit-desktop",
  "version": "0.0.0",
  "main": "out/main/index.js",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build && electron-builder",
    "build:mac": "electron-vite build && electron-builder --mac",
    "build:win": "electron-vite build && electron-builder --win",
    "build:linux": "electron-vite build && electron-builder --linux"
  }
}
```
### 4.2 Bundling the Go binary
The Go binary ships *inside* the Electron app. `electron-builder.yml`:
```yaml
appId: dev.parallelgit.desktop
productName: ParallelGit
directories:
  output: dist
files:
  - out/**/*
  - resources/**/*
extraResources:
  - from: "../dist/parallelgit-core-${os}-${arch}"
    to: "bin/parallelgit-core${ext}"
mac:
  category: public.app-category.developer-tools
  hardenedRuntime: true
  gatekeeperAssess: false
  entitlements: build/entitlements.mac.plist
  notarize:
    teamId: YOUR_TEAM_ID
win:
  target: nsis
  publisherName: Sathnindu
linux:
  target:
    - AppImage
    - deb
    - rpm
publish:
  provider: github
  owner: sathnindu
  repo: parallelgit
```
The trick: GoReleaser builds `parallelgit-core` for all platforms into `dist/`, and electron-builder picks up the right one per target via `${os}-${arch}` substitution. The two release pipelines coordinate via a single tag.
### 4.3 Spawning the Go server
`desktop/src/main/coreServer.ts`:
```ts
import { spawn, ChildProcess } from 'child_process'
import { app } from 'electron'
import path from 'path'
export class CoreServer {
  private proc: ChildProcess | null = null
  private nextId = 1
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()
  private buffer = ''
  start() {
    const binaryName = process.platform === 'win32' ? 'parallelgit-core.exe' : 'parallelgit-core'
    const binaryPath = app.isPackaged
      ? path.join(process.resourcesPath, 'bin', binaryName)
      : path.join(__dirname, '../../../dist', binaryName) // dev mode
    this.proc = spawn(binaryPath, [], { stdio: ['pipe', 'pipe', 'pipe'] })
    this.proc.stdout!.on('data', (data: Buffer) => this.onData(data))
    this.proc.stderr!.on('data', (data: Buffer) => {
      console.error('[core]', data.toString())
    })
    this.proc.on('exit', (code) => {
      console.warn('[core] exited with', code)
      this.proc = null
      // TODO: auto-restart with exponential backoff
    })
  }
  async call<T>(method: string, params: any): Promise<T> {
    if (!this.proc) throw new Error('core server not running')
    const id = this.nextId++
    const req = { jsonrpc: '2.0', id, method, params }
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.proc!.stdin!.write(JSON.stringify(req) + '\n')
    })
  }
  private onData(data: Buffer) {
    this.buffer += data.toString()
    let newlineIdx: number
    while ((newlineIdx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newlineIdx)
      this.buffer = this.buffer.slice(newlineIdx + 1)
      if (!line.trim()) continue
      try {
        const resp = JSON.parse(line)
        const pending = this.pending.get(resp.id)
        if (!pending) continue
        this.pending.delete(resp.id)
        if (resp.error) pending.reject(new Error(resp.error.message))
        else pending.resolve(resp.result)
      } catch (e) {
        console.error('[core] bad response:', line, e)
      }
    }
  }
  stop() {
    this.proc?.kill()
    this.proc = null
  }
}
```
This is the foundation. Every Git operation goes through this single class.
### 4.4 IPC layer (Main ↔ Renderer)
Use **electron-trpc** for type-safe RPC. Define routes in Main, call them from Renderer with full type inference.
`desktop/src/main/router.ts`:
```ts
import { initTRPC } from '@trpc/server'
import { z } from 'zod'
import { CoreServer } from './coreServer'
const t = initTRPC.create()
const core = new CoreServer()
core.start()
export const router = t.router({
  openRepo: t.procedure
    .input(z.object({ path: z.string() }))
    .mutation(async ({ input }) => {
      return core.call('repo.open', input)
    }),
  computeDiff: t.procedure
    .input(z.object({
      repoPath: z.string(),
      file: z.string(),
      branches: z.array(z.string()),
    }))
    .query(async ({ input }) => {
      return core.call('diff.compute', input)
    }),
  scanDrift: t.procedure
    .input(z.object({
      repoPath: z.string(),
      base: z.string(),
      branches: z.array(z.string()),
    }))
    .query(async ({ input }) => {
      return core.call('drift.scan', input)
    }),
  predictConflict: t.procedure
    .input(z.object({
      repoPath: z.string(),
      source: z.string(),
      target: z.string(),
    }))
    .query(async ({ input }) => {
      return core.call('conflict.predict', input)
    }),
  previewPatch: t.procedure
    .input(z.object({ /* ... */ }))
    .mutation(async ({ input }) => {
      return core.call('patch.preview', input)
    }),
  applyPatch: t.procedure
    .input(z.object({ /* ... */ }))
    .mutation(async ({ input }) => {
      return core.call('patch.apply', input)
    }),
})
export type AppRouter = typeof router
```
Renderer uses it with full types:
```ts
const report = await trpc.computeDiff.query({
  repoPath: '/path/to/repo',
  file: 'src/UserService.java',
  branches: ['master', 'uat', 'dev'],
})
// `report` is fully typed as LineageReport
```
---
## Part 5: The four primary surfaces
### 5.1 Lineage View (the hero)
The N-pane code view. Three layout modes:
**Mode A: Vertical stack** (default, works at any width).
Like the CLI's compact view but pretty: shared regions as collapsed dim bars (clickable to expand), divergent regions as side-by-side Monaco editors, one per branch, synced scrolling within each divergent block. Branches above 4 get tabs.
**Mode B: Horizontal lanes** (for wide screens, 3+ branches).
The "wave function collapsed" view from the original idea. Each branch is a column, all columns scroll in lockstep, shared lines render once spanning all columns, divergent lines render per-column with the column highlighted.
**Mode C: Focus pair** (2 branches only).
Falls back to Monaco's built-in diff editor with header bar showing all available branches and quick-pick to swap. For users who just want classic 2-way and stumbled into the app.
Components:
```
desktop/src/renderer/views/LineageView/
├── LineageView.tsx              # top-level, layout mode switching
├── LayoutVertical.tsx
├── LayoutHorizontal.tsx
├── LayoutFocusPair.tsx
├── SharedSegment.tsx            # collapsed dim bar
├── DivergentSegment.tsx         # rendered per-layout
├── BranchPane.tsx               # wraps Monaco for one branch's variant
├── BranchHeader.tsx             # name, SHA, last-mod, author
├── BranchPicker.tsx             # multi-select with search
└── store.ts                     # Zustand store for view state
```
The Monaco integration is the meat. Each `BranchPane` is a Monaco editor configured read-only (in v1.0). Synced scrolling between panes uses Monaco's `onDidScrollChange` event, propagated through the store with debouncing to avoid feedback loops.
Critical UX details:
- **Click-to-expand collapsed regions.** Default state is collapsed; user clicks to see the shared lines inline.
- **Hover on a divergent line shows the other variants in a popover.** Don't make people scan three panes; surface the comparison at point.
- **Branch color is consistent across the entire app.** `master` is always cyan, `dev` is always magenta — set on first encounter per session, persisted.
- **Performance budget: under 500ms to render a 2000-line file across 5 branches.** Monaco handles big files fine; the trick is virtualizing the segment list, not rendering all variants eagerly.
### 5.2 Drift Dashboard
The repo-level overview. Layout:
```
+--------------------------------------------------------------+
|  Drift Dashboard                          Base: [master ▾]   |
|  Last scanned 2 min ago                   [Rescan]           |
+--------------------------------------------------------------+
|                                                              |
|  +-----------------+  +-----------------+  +---------------+ |
|  | Files at risk   |  | Most-changed   |  | Stalest       | |
|  |       127       |  | files (top 10) |  | branches      | |
|  +-----------------+  | UserService.j…|  | release/1.4   | |
|                       | OrderRepo.java|  | client-acme   | |
|                       | ...            |  | ...            | |
|                       +----------------+  +---------------+ |
|                                                              |
|  +-------------------- File-by-file --------------------+   |
|  | Path               | uat | dev | rel/1.4 | rot ↓     |   |
|  | UserService.java   | 14L | 32L |   8L    |  ████████ |   |
|  | OrderRepository    |  0  |  6L |  44L    |  ██████   |   |
|  | PayServiceImpl     |  3L |  3L |   0     |  ██       |   |
|  | ...                                                  |   |
|  +-------------------- (virtualized list) -------------+   |
|                                                              |
+--------------------------------------------------------------+
```
Implementation notes:
- The scan kicks off on repo open with low priority. Cached in `electron-store`. Background refresh on file watcher events.
- The file list is virtualized (TanStack Virtual) — repos can have 10k+ files.
- Clicking a row opens the Lineage View for that file with the relevant branches preselected.
- The rot bar is a recharts mini-chart per row; or just CSS bars if recharts is too heavy.
### 5.3 History Scrubber
A timeline slider at the bottom of the Lineage View. Default position: HEAD. Drag left to rewind.
```
+--------------------------------------------------------------+
|  [Lineage View renders here]                                  |
|                                                               |
|                                                               |
+--------------------------------------------------------------+
| ◄ now  ●━━━━━━━━━━●━━━━━━━━━━━━━━━━━●━━━━━━━━━━━━●━━ 6mo ago |
|         |          |                  |               |       |
|         Mar 12     Apr 22              May 18         today   |
+--------------------------------------------------------------+
```
Each dot is a commit that touched the current file on any selected branch. Hovering shows commit info. Clicking jumps to that point in time and re-renders the Lineage View as it was at that commit on each branch.
This is technically one new RPC method (`history.scrub`) and a UI component. The complex part is fast scrubbing — pre-fetch the next/prev commit states so dragging feels instant. Cache aggressively.
### 5.4 Conflict Atlas
Triggered from a "Preview merge" button at the top of any view, or from a global command palette.
```
Merge: dev → master
+-----------------------------------------------+
|  ✓ 142 files merge cleanly                    |
|  ⚠  8 files have conflicts                    |
|  ⨯ 1 file has semantic conflict (v1.2)        |
+-----------------------------------------------+
Conflicts (sorted by complexity):
  ▸ src/main/java/UserService.java   3 hunks   complex
  ▸ pom.xml                          1 hunk    trivial
  ▸ src/.../PaymentValidator.java    7 hunks   very complex
  ...
[Open in Lineage View]  [Generate merge plan]  [Cancel]
```
Click a file → opens Lineage View pinned to source/target/merge-base, with conflict hunks highlighted in red.
Implementation: the `conflict.predict` RPC does the heavy lifting in Go. The UI is mostly a virtualized list + the same Lineage View component reused with conflict highlights.
---
## Part 6: The two power features (v1.2)
### 6.1 Multi-Branch Edit
This is the killer feature *and* where things can go wrong. Treat with paranoid care.
Flow:
1. User opens Lineage View on a file across `master`, `release/1.4`, `release/1.5`, `dev`.
2. They notice a bug in a function present on all four branches (it's in a shared region).
3. They click "Edit" on the shared region. The collapsed bar expands into an editable Monaco editor.
4. They make their fix.
5. Top bar shows: **"Apply to: [✓] master  [✓] release/1.4  [✓] release/1.5  [✓] dev"** with all selected by default.
6. They click "Preview". A modal shows per-branch outcomes:
   - `master`: ✓ Clean — will create commit `Fix null check in findById`
   - `release/1.4`: ⚠ Fuzzy match — 87% confidence — needs review
   - `release/1.5`: ⨯ Conflict — context lines differ, manual merge needed
   - `dev`: ✓ Clean
7. They uncheck `release/1.5`, click "Apply".
8. Backend stashes current work, creates worktrees per target branch, applies patches, commits, returns transaction ID.
9. UI shows success with a "Rollback" button that stays available for 5 minutes.
**Hard rules:**
- Never apply to a branch with uncommitted changes without stashing first.
- Never apply if any worktree write would fail — abort the whole transaction.
- Every transaction is logged to `~/.parallelgit/transactions.jsonl` with rollback metadata.
- Commit messages include `[parallelgit-multibranch tx:abc123]` for traceability.
### 6.2 Reconciliation Workflow
When branches have legitimately diverged and you want to *create* a unified version:
The Lineage View grows a "Reconcile" mode. In reconcile mode, each divergent variant gets a "Take this" button. The reconciled file builds up in a fifth (or N+1) pane on the right. User can mix and match: take `master`'s logic for lines 41-50, `dev`'s for lines 51-60. Save as a new commit on a target branch (with the multi-branch apply machinery).
Think of it as a more powerful Git mergetool, but operating across N branches at once instead of 3-way.
---
## Part 7: Distribution and updates
### 7.1 The release pipeline
Single tag triggers both releases:
```
git tag v1.0.0
git push origin v1.0.0
   ↓
GitHub Actions matrix:
   ├── job: goreleaser-cli       → builds CLI binaries, publishes to brew/scoop/etc
   ├── job: goreleaser-core      → builds parallelgit-core for all platforms → uploads to artifact
   └── job: electron-builder     → downloads artifact, bundles into Electron app, signs, notarizes, publishes to GitHub Releases
```
`.github/workflows/release.yml` becomes a multi-job pipeline. The Electron build needs:
- macOS code-signing cert + notarization credentials (Apple Developer account, $99/year)
- Windows code-signing cert (~$200-400/year from a CA, or use Azure Trusted Signing — newer, cheaper)
- Linux: no signing required, but produce both `.AppImage` and `.deb` and `.rpm`
### 7.2 Code signing reality check
This is the biggest non-code cost. Without it:
- macOS: users see scary "unidentified developer" warnings, must right-click → Open
- Windows: SmartScreen flags the installer as untrusted until enough downloads happen
Budget $300-500/year for certs once you're past v0.x. For v0.x betas, you can skip signing and tell users to right-click to open — friction is fine for early adopters.
### 7.3 Auto-update
`electron-updater` reads from GitHub Releases. App checks for updates on launch and every 4 hours. User gets a small notification when a new version is ready, can choose to install on next restart.
Sign your releases properly so auto-update doesn't break trust.
### 7.4 Telemetry — minimal and opt-in
Track only:
- App version, OS, opens per day (anonymous, aggregated)
- Feature usage counts (Lineage View opened, Drift scan run, Multi-branch apply attempted/succeeded/failed)
- Crash reports (Sentry, opt-in)
Never track: repo names, file paths, code content, branch names. Be explicit about this in the privacy doc.
---
## Part 8: Phased release plan
### v1.0 — Read-only (3 months from start)
**Goal:** prove the visualization at full power. No write operations.
- [ ] Go server mode + IPC plumbing
- [ ] Lineage View (all three layout modes)
- [ ] Branch picker, repo opener
- [ ] Drift Dashboard
- [ ] History Scrubber
- [ ] Cross-platform installers, signed, auto-updating
- [ ] Settings, theme, keyboard shortcuts
Launch publicly. Free for individuals. Use feedback to decide whether to build v1.1.
### v1.1 — Conflict Atlas (4-5 months from start)
**Goal:** the pre-merge analysis nobody else offers.
- [ ] Conflict prediction backend
- [ ] Conflict Atlas UI
- [ ] Integration with Lineage View (open file from atlas with conflict highlights)
- [ ] Optional: semantic conflict detection for Java first (other languages later)
### v1.2 — Multi-Branch Edit (6-8 months from start)
**Goal:** the killer feature, but only after read-only earns trust.
- [ ] Patch generation + preview backend
- [ ] Atomic apply with stash/rollback
- [ ] Edit mode in Lineage View
- [ ] Transaction log + rollback UI
- [ ] Heavy testing on test repos
- [ ] Beta channel before stable
- [ ] Reconciliation Workflow
This is where you start charging — Pro tier for individuals ($10-15/mo), Team tier later.
### Honest reality check on timeline
Evening/weekend work: **6-10 months to v1.2.** If you go full-time on it: 3-4 months. The single biggest risk to this timeline is not the code — it's burnout from carrying it alongside Arimac work and final semester. Plan for at least 2 weeks of zero progress somewhere in there. Don't beat yourself up about it; the plan should absorb that.
---
## Part 9: What to do this week if you're starting
Concrete next steps:
1. **Don't start the Electron app yet.** Finish the CLI v0.1 first. Use it for two weeks at Arimac on `payment-orchestrator`. Confirm the diff engine works on real code.
2. **Add `parallelgit serve --stdio` to the CLI** as part of v0.2. This is the bridge between CLI and Desktop, and it's much smaller than the desktop app itself.
3. **Build a tiny Electron prototype that does ONE thing**: opens a repo, picks a file, picks branches, shows the Lineage View. ~1000 LOC. Two weekends. This is your proof that the architecture works before you commit to 6 months.
4. **Only then** start the full app. The prototype either validates the approach or kills it before you've sunk months in.
And the same advice as before: keep a `notes.md` for the desktop work too. Every "I wish this could…" goes in there. Trust the dogfooding over the planning.
