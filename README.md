# ParallelGit

See divergence across branches at a glance. ParallelGit is a multi-branch Git diff tool that shows you how the same file has evolved on different branches — shared regions collapsed, divergent regions side-by-side.

---

## What it does

Most Git diff tools compare two things. ParallelGit compares N things at once.

Pick a file. Pick your branches. See every variant stacked in a single view, with shared code collapsed and divergent hunks surfaced. No more switching between tabs or mentally reconciling what changed where.

**Primary use case:** long-lived branch workflows — release trains, tenant forks, multi-environment deployments — where the same code drifts apart over time and you need to understand the shape of that drift.

---

## Architecture

ParallelGit is a monorepo with two layers:

```
parallelgit/
├── cmd/parallelgit-core/       # Go server binary (JSON-RPC over stdio)
├── internal/
│   ├── server/                 # JSON-RPC request dispatch & handlers
│   ├── drift/                  # Drift detection & rot scoring
│   ├── conflict/               # Predictive conflict analysis
│   └── patch/                  # Patch generation & atomic apply
├── desktop/                    # Electron + React desktop app
│   ├── src/main/               # Main process (spawns Go binary, IPC)
│   ├── src/preload/            # contextBridge (typed window.api)
│   ├── src/renderer/           # React UI (views, components, store)
│   └── src/shared/             # Shared TypeScript types
└── go.mod
```

**Three-process model:**
1. **Electron Main** — window lifecycle, IPC router, spawns/manages the Go binary
2. **Renderer (React)** — all UI, sandboxed, no Node access
3. **parallelgit-core (Go)** — all Git I/O, N-way diff, drift detection, conflict prediction, patch generation via JSON-RPC over stdio

---

## Features

### Lineage View
N-pane code view of a single file across selected branches. Three layout modes: vertical stack, horizontal lanes, and focus pair (2-way). Shared regions collapsed, divergent regions side-by-side with synced scrolling.

### Drift Dashboard
Repo-level overview of every file's divergence state across long-lived branches. Files sorted by rot score — a composite of diverging lines, age of divergence, and file size.

### Conflict Atlas
Pre-merge analysis showing every file and line where conflicts will occur, ranked by complexity. Select source and target branches, preview the merge before you run it.

### Multi-Branch Edit *(v1.2)*
Fix a bug once, generate per-branch patches with conflict preview, apply atomically with stash-rollback safety. Every operation logged with a transaction ID for rollback.

### Reconciliation Workflow *(v1.2)*
Drag-to-merge UI for resolving divergence by pulling lines from any variant into a unified version across N branches.

---

## Getting started

### Prerequisites

- [Go 1.22+](https://go.dev/dl/)
- [Node.js 20+](https://nodejs.org/)
- [npm](https://www.npmjs.com/)

### Build the Go backend

```bash
go build -o dist/parallelgit-core ./cmd/parallelgit-core
```

### Run the desktop app

```bash
cd desktop
npm install
npm run dev
```

The Electron app spawns the Go binary automatically. In development, it looks for the binary at `dist/parallelgit-core` relative to the project root.

### Package for distribution

```bash
cd desktop
npm run build:mac    # macOS
npm run build:win    # Windows
npm run build:linux  # Linux
```

---

## RPC methods

The Go backend exposes these JSON-RPC 2.0 methods over stdio:

| Method | Description |
|---|---|
| `repo.open` | Open a repo path, return repo info + branch list |
| `branches.list` | List all branches in a repository |
| `diff.compute` | N-way diff for a file across selected branches |
| `drift.scan` | Scan repo for per-file divergence across branches |
| `conflict.predict` | Simulate merge, return per-file conflict map |
| `patch.preview` | Preview applying an edit to N branches |
| `patch.apply` | Atomically apply patches with stash-rollback |
| `history.scrub` | Return diff state at a historical commit |

---

## Roadmap

- [x] Project scaffolding & architecture
- [x] Go JSON-RPC server (`parallelgit-core`)
- [x] Electron app shell with IPC plumbing
- [x] Lineage View (UI scaffold)
- [x] Drift Dashboard (UI scaffold)
- [x] Conflict Atlas (UI scaffold)
- [ ] Go diff engine integration (go-git)
- [ ] Monaco editor integration in Lineage View
- [ ] History Scrubber
- [ ] Cross-platform installers & code signing
- [ ] Conflict prediction backend (in-memory 3-way merge)
- [ ] Multi-Branch Edit & Reconciliation Workflow

See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for the full architecture and phased roadmap.

---

## License

MIT — see [LICENSE](LICENSE).
