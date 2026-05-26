# ParallelGit

See divergence across branches at a glance. ParallelGit is a multi-branch Git diff tool that shows you how the same file has evolved on different branches — shared regions collapsed, divergent regions side-by-side.

---

## What it does

Most Git diff tools compare two things. ParallelGit compares N things at once.

Pick a file. Pick your branches. See every variant stacked in a single view, with shared code collapsed and divergent hunks surfaced. No more switching between tabs or mentally reconciling what changed where.

**Primary use case:** long-lived branch workflows — release trains, tenant forks, multi-environment deployments — where the same code drifts apart over time and you need to understand the shape of that drift.

---

## Phases

### Phase 1 — CLI (current)

A terminal tool written in Go.

```bash
parallelgit diff src/UserService.java --branches master,uat,dev
```

Compact N-way diff in your terminal. Fast, scriptable, works over SSH.

### Phase 2 — Desktop app (planned)

An Electron workbench built on top of the CLI's diff engine.

- **Lineage View** — N-pane code view with synced scrolling, collapsible shared regions, and per-line hover comparisons
- **Drift Dashboard** — repo-level view of every file's divergence, sorted by rot risk
- **History Scrubber** — timeline slider to replay how divergence evolved
- **Conflict Atlas** — pre-merge analysis: which files conflict, how complex, ranked
- **Multi-Branch Edit** *(v1.2)* — fix a bug once, apply atomically to N branches with per-branch conflict preview and stash-rollback safety
- **Reconciliation Workflow** *(v1.2)* — drag-to-merge across N branches into a unified version

See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for the full architecture and phased roadmap.

---

## Status

- [x] Repo scaffolded
- [ ] CLI v0.1 — diff engine, terminal renderer
- [ ] CLI v0.2 — `parallelgit serve --stdio` (JSON-RPC server mode for desktop)
- [ ] Desktop v1.0 — read-only Lineage View, Drift Dashboard, History Scrubber
- [ ] Desktop v1.1 — Conflict Atlas
- [ ] Desktop v1.2 — Multi-Branch Edit, Reconciliation Workflow

---

## License

MIT — see [LICENSE](LICENSE).
