import { useState } from 'react'
import { useAppStore } from '../../store'
import {
  AlertTriangle, CheckCircle2, ArrowRight, GitMerge, GitBranch,
  ChevronDown, ChevronRight, Loader2,
} from 'lucide-react'

type Mode = 'merge' | 'rebase'

interface ConflictFile {
  path: string
  hunk_count: number
  complexity: string
}

interface MergeResult {
  clean_files: number
  conflict_files: ConflictFile[]
}

interface RebaseCommit {
  sha: string
  short_sha: string
  subject: string
  status: 'clean' | 'conflict'
  conflict_files: ConflictFile[]
}

interface RebaseResult {
  commits: RebaseCommit[]
  total_commits: number
  conflict_commits: number
  all_conflict_files: ConflictFile[]
}

/* ── Complexity badge mapping ── */
const complexityBadge: Record<string, string> = {
  trivial: 'badge badge-muted',
  moderate: 'badge badge-yellow',
  complex: 'badge badge-red',
  'very complex': 'badge badge-red',
}

const complexityOrder = ['very complex', 'complex', 'moderate', 'trivial']

/* ── Conflict files list ── */
function ConflictFilesList({ files }: { files: ConflictFile[] }) {
  const sorted = files
    .slice()
    .sort((a, b) => complexityOrder.indexOf(a.complexity) - complexityOrder.indexOf(b.complexity))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {sorted.map((file) => (
        <div key={file.path} className="conflict-row">
          <AlertTriangle size={13} style={{ color: 'var(--amber)', flexShrink: 0 }} />
          <span className="mono truncate" style={{ flex: 1, fontSize: 11, color: 'var(--text-1)' }} title={file.path}>
            {file.path}
          </span>
          <span className="badge badge-accent" style={{ flexShrink: 0 }}>
            {file.hunk_count} {file.hunk_count === 1 ? 'hunk' : 'hunks'}
          </span>
          <span className={complexityBadge[file.complexity] || 'badge badge-muted'} style={{ flexShrink: 0 }}>
            {file.complexity}
          </span>
        </div>
      ))}
    </div>
  )
}

/* ── Summary bar ── */
function ConflictSummary({ clean, conflicts, label }: { clean: number; conflicts: number; label: string }) {
  const total = clean + conflicts
  const pct = total > 0 ? Math.round((clean / total) * 100) : 100

  return (
    <div className="conflict-summary">
      <div className="conflict-summary-item">
        <div className="conflict-summary-value" style={{ color: 'var(--green)' }}>{clean}</div>
        <div className="conflict-summary-label">clean {label}</div>
      </div>
      <div className="conflict-summary-item">
        <div className="conflict-summary-value" style={{ color: conflicts > 0 ? 'var(--amber)' : 'var(--green)' }}>
          {conflicts}
        </div>
        <div className="conflict-summary-label">conflicted {label}</div>
      </div>
      <div className="conflict-summary-item" style={{ justifyContent: 'center' }}>
        <div style={{ width: '100%', height: 6, background: 'var(--bg-3)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${pct}%`, background: 'var(--green)', borderRadius: 3, transition: 'width 0.3s ease' }} />
        </div>
        <div className="conflict-summary-label">{pct}% conflict-free</div>
      </div>
    </div>
  )
}

/* ── Merge view ── */
function MergeView({ result }: { result: MergeResult }) {
  const conflicts = result.conflict_files.length

  return (
    <div>
      <ConflictSummary clean={result.clean_files} conflicts={conflicts} label="files" />
      {conflicts === 0 ? (
        <div className="empty-state" style={{ minHeight: 160 }}>
          <CheckCircle2 size={40} style={{ color: 'var(--green)' }} />
          <div className="empty-state-text" style={{ color: 'var(--green)' }}>Clean merge — no conflicts detected</div>
        </div>
      ) : (
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', marginBottom: 10 }}>
            Conflicted files
          </div>
          <ConflictFilesList files={result.conflict_files} />
        </div>
      )}
    </div>
  )
}

/* ── Rebase commit row ── */
function RebaseCommitRow({ commit }: { commit: RebaseCommit }) {
  const [expanded, setExpanded] = useState(false)
  const hasConflicts = commit.status === 'conflict'

  return (
    <div className={`rebase-commit ${hasConflicts ? 'has-conflict' : ''}`}>
      <button
        className="rebase-commit-header"
        onClick={() => hasConflicts && setExpanded((v) => !v)}
        disabled={!hasConflicts}
        style={{ cursor: hasConflicts ? 'pointer' : 'default' }}
      >
        {hasConflicts ? (
          expanded ? (
            <ChevronDown size={13} style={{ color: 'var(--amber)', flexShrink: 0 }} />
          ) : (
            <ChevronRight size={13} style={{ color: 'var(--amber)', flexShrink: 0 }} />
          )
        ) : (
          <CheckCircle2 size={13} style={{ color: 'var(--green)', flexShrink: 0 }} />
        )}
        <span className="badge badge-muted mono" style={{ flexShrink: 0 }}>{commit.short_sha}</span>
        <span className="truncate" style={{ flex: 1 }}>{commit.subject}</span>
        {hasConflicts && (
          <span style={{ fontSize: 11, color: 'var(--amber)', flexShrink: 0 }}>
            {commit.conflict_files.length} file{commit.conflict_files.length > 1 ? 's' : ''} conflict
          </span>
        )}
      </button>
      {expanded && hasConflicts && (
        <div className="rebase-commit-body">
          <ConflictFilesList files={commit.conflict_files} />
        </div>
      )}
    </div>
  )
}

/* ── Rebase view ── */
function RebaseView({ result }: { result: RebaseResult }) {
  const cleanCommits = result.total_commits - result.conflict_commits

  return (
    <div>
      <ConflictSummary clean={cleanCommits} conflicts={result.conflict_commits} label="commits" />

      {result.conflict_commits === 0 ? (
        <div className="empty-state" style={{ minHeight: 160 }}>
          <CheckCircle2 size={40} style={{ color: 'var(--green)' }} />
          <div className="empty-state-text" style={{ color: 'var(--green)' }}>Clean rebase — no conflicts detected</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Aggregated conflict files */}
          {result.all_conflict_files.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', marginBottom: 10 }}>
                Files with conflicts across commits
              </div>
              <ConflictFilesList files={result.all_conflict_files} />
            </div>
          )}

          {/* Commit-by-commit breakdown */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', marginBottom: 10 }}>
              Commit-by-commit breakdown
              <span style={{ marginLeft: 8, fontWeight: 400, color: 'var(--text-4)' }}>
                ({result.total_commits} commits to replay)
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {result.commits.map((c) => (
                <RebaseCommitRow key={c.sha} commit={c} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Main ConflictAtlas ── */
export default function ConflictAtlas() {
  const repoPath = useAppStore((s) => s.repoPath)
  const branches = useAppStore((s) => s.branches)
  const addToast = useAppStore((s) => s.addToast)

  const [mode, setMode] = useState<Mode>('merge')
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [mergeResult, setMergeResult] = useState<MergeResult | null>(null)
  const [rebaseResult, setRebaseResult] = useState<RebaseResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setMergeResult(null)
    setRebaseResult(null)
    setError(null)
  }

  const analyze = async () => {
    if (!repoPath || !source || !target || source === target) return
    setLoading(true)
    setError(null)
    setMergeResult(null)
    setRebaseResult(null)
    try {
      if (mode === 'merge') {
        setMergeResult(await window.api.conflict.predict({ repoPath, source, target }))
      } else {
        setRebaseResult(await window.api.conflict.predictRebase({ repoPath, source, target }))
      }
    } catch (e: any) {
      setError(e?.message || 'Analysis failed')
      addToast('error', e?.message || 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }

  const hasResult = mode === 'merge' ? !!mergeResult : !!rebaseResult

  return (
    <div className="panel">
      {/* Header */}
      <div className="panel-header">
        <div className="panel-title">
          <AlertTriangle size={16} />
          Conflict Atlas
        </div>
        <div className="segmented">
          <button
            className={`segmented-btn ${mode === 'merge' ? 'active' : ''}`}
            onClick={() => { setMode('merge'); reset() }}
          >
            <GitMerge size={13} />
            Merge
          </button>
          <button
            className={`segmented-btn ${mode === 'rebase' ? 'active' : ''}`}
            onClick={() => { setMode('rebase'); reset() }}
          >
            <GitBranch size={13} />
            Rebase
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="panel-body-padded">
        {/* Branch selectors row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
          <select
            className="select"
            value={source}
            onChange={(e) => { setSource(e.target.value); reset() }}
          >
            <option value="">
              {mode === 'merge' ? 'Source branch...' : 'Branch to rebase...'}
            </option>
            {branches.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-4)', fontSize: 12 }}>
            <ArrowRight size={14} />
            <span>{mode === 'merge' ? 'into' : 'onto'}</span>
          </div>

          <select
            className="select"
            value={target}
            onChange={(e) => { setTarget(e.target.value); reset() }}
          >
            <option value="">
              {mode === 'merge' ? 'Target branch...' : 'Base branch...'}
            </option>
            {branches.filter((b) => b !== source).map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <button
            className="btn btn-primary"
            onClick={analyze}
            disabled={loading || !source || !target || source === target}
          >
            {loading && <Loader2 size={13} className="spinner" />}
            {loading ? 'Analyzing...' : mode === 'merge' ? 'Preview Merge' : 'Preview Rebase'}
          </button>
        </div>

        {source === target && source && (
          <div style={{ fontSize: 12, color: 'var(--amber)', marginBottom: 12 }}>
            Source and target must be different branches.
          </div>
        )}

        {/* Results area */}
        {loading ? (
          <div className="empty-state" style={{ minHeight: 200 }}>
            <div className="spinner" style={{ width: 24, height: 24, border: '2px solid var(--border-2)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
            <div className="empty-state-text">Analyzing conflicts...</div>
          </div>
        ) : error ? (
          <div className="empty-state" style={{ minHeight: 200 }}>
            <AlertTriangle size={32} style={{ color: 'var(--red)' }} />
            <div className="empty-state-text" style={{ color: 'var(--red)' }}>{error}</div>
          </div>
        ) : !hasResult ? (
          <div className="empty-state" style={{ minHeight: 200 }}>
            <div className="empty-state-icon">
              <AlertTriangle size={40} />
            </div>
            <div className="empty-state-text">
              {mode === 'merge'
                ? 'Select two branches and click Preview Merge'
                : 'Select a branch to rebase and a base, then click Preview Rebase'}
            </div>
          </div>
        ) : mode === 'merge' && mergeResult ? (
          <MergeView result={mergeResult} />
        ) : mode === 'rebase' && rebaseResult ? (
          <RebaseView result={rebaseResult} />
        ) : null}
      </div>
    </div>
  )
}
