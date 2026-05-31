import { useState, useEffect, useMemo } from 'react'
import { useAppStore } from '../../store'
import {
  BarChart3, RefreshCw, FileWarning, GitBranch, TrendingUp,
  Search, ChevronDown, ChevronRight, Info, ArrowUpDown,
  CheckSquare, Square, AlertTriangle, Eye,
} from 'lucide-react'

interface DriftFile {
  path: string
  rot_score: number
  per_branch: Record<string, { diverging_lines: number }>
}

type SortKey = 'rot_score' | 'path' | 'branches'
type SortDir = 'asc' | 'desc'

const PAGE_SIZE = 50

export default function DriftDashboard() {
  const repoPath = useAppStore((s) => s.repoPath)
  const branches = useAppStore((s) => s.branches)
  const baseBranch = useAppStore((s) => s.baseBranch)
  const setBaseBranch = useAppStore((s) => s.setBaseBranch)
  const setSelectedFile = useAppStore((s) => s.setSelectedFile)
  const setActiveView = useAppStore((s) => s.setActiveView)
  const addToast = useAppStore((s) => s.addToast)

  const [files, setFiles] = useState<DriftFile[]>([])
  const [loading, setLoading] = useState(false)
  const [scanned, setScanned] = useState(false)

  // Branch picker
  const [branchSearch, setBranchSearch] = useState('')
  const [selectedBranches, setSelectedBranches] = useState<Set<string>>(new Set())
  const [branchPickerOpen, setBranchPickerOpen] = useState(false)

  // Results controls
  const [fileSearch, setFileSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('rot_score')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [page, setPage] = useState(0)
  const [expandedFile, setExpandedFile] = useState<string | null>(null)

  // Base branch filter for dropdown
  const [baseSearch, setBaseSearch] = useState('')

  const otherBranches = useMemo(
    () => branches.filter((b) => b !== baseBranch),
    [branches, baseBranch],
  )

  // Filtered branches for the picker
  const filteredPickerBranches = useMemo(
    () => otherBranches.filter((b) => b.toLowerCase().includes(branchSearch.toLowerCase())),
    [otherBranches, branchSearch],
  )

  // Filtered base branches
  const filteredBaseBranches = useMemo(
    () => branches.filter((b) => b.toLowerCase().includes(baseSearch.toLowerCase())),
    [branches, baseSearch],
  )

  // Reset when repo or base changes
  useEffect(() => {
    setFiles([])
    setScanned(false)
    setSelectedBranches(new Set())
    setPage(0)
    setExpandedFile(null)
  }, [repoPath, baseBranch])

  // Auto-select first 20 branches when branches change
  useEffect(() => {
    if (otherBranches.length > 0 && selectedBranches.size === 0) {
      setSelectedBranches(new Set(otherBranches.slice(0, Math.min(20, otherBranches.length))))
    }
  }, [otherBranches])

  const scan = async () => {
    if (!repoPath || !baseBranch || selectedBranches.size === 0) return
    setLoading(true)
    setPage(0)
    setExpandedFile(null)
    try {
      const result = await window.api.drift.scan({
        repoPath,
        base: baseBranch,
        branches: Array.from(selectedBranches),
      })
      setFiles(result?.files || [])
      setScanned(true)
    } catch (e: any) {
      addToast('error', e?.message || 'Drift scan failed')
    } finally {
      setLoading(false)
    }
  }

  // Computed stats
  const filesAtRisk = files.filter((f) => f.rot_score > 0).length
  const mostDiverged = files.length > 0
    ? files.reduce((a, b) => (a.rot_score > b.rot_score ? a : b))
    : null
  const maxRotScore = files.length > 0 ? Math.max(...files.map((f) => f.rot_score), 1) : 1
  const totalDivergingLines = files.reduce((sum, f) => {
    return sum + Object.values(f.per_branch).reduce((s, d) => s + d.diverging_lines, 0)
  }, 0)

  // Filter & sort files
  const processedFiles = useMemo(() => {
    let result = files
    if (fileSearch) {
      const q = fileSearch.toLowerCase()
      result = result.filter((f) => f.path.toLowerCase().includes(q))
    }
    result = result.slice().sort((a, b) => {
      let cmp = 0
      if (sortKey === 'rot_score') cmp = a.rot_score - b.rot_score
      else if (sortKey === 'path') cmp = a.path.localeCompare(b.path)
      else if (sortKey === 'branches') cmp = Object.keys(a.per_branch).length - Object.keys(b.per_branch).length
      return sortDir === 'desc' ? -cmp : cmp
    })
    return result
  }, [files, fileSearch, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(processedFiles.length / PAGE_SIZE))
  const pagedFiles = processedFiles.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    else { setSortKey(key); setSortDir('desc') }
  }

  const handleRowClick = (path: string) => {
    setSelectedFile(path)
    setActiveView('lineage')
  }

  const toggleBranch = (b: string) => {
    setSelectedBranches((prev) => {
      const next = new Set(prev)
      if (next.has(b)) next.delete(b)
      else next.add(b)
      return next
    })
  }

  const selectAllVisible = () => {
    setSelectedBranches((prev) => {
      const next = new Set(prev)
      filteredPickerBranches.forEach((b) => next.add(b))
      return next
    })
  }

  const deselectAllVisible = () => {
    setSelectedBranches((prev) => {
      const next = new Set(prev)
      filteredPickerBranches.forEach((b) => next.delete(b))
      return next
    })
  }

  const getRiskLevel = (score: number): { label: string; color: string; bg: string } => {
    if (score === 0) return { label: 'None', color: 'var(--text-4)', bg: 'var(--bg-3)' }
    if (score < 5) return { label: 'Low', color: 'var(--green)', bg: 'var(--green-dim)' }
    if (score < 20) return { label: 'Medium', color: 'var(--yellow)', bg: 'var(--yellow-dim)' }
    if (score < 50) return { label: 'High', color: 'var(--amber)', bg: 'var(--amber-dim)' }
    return { label: 'Critical', color: 'var(--red)', bg: 'var(--red-dim)' }
  }

  return (
    <div className="panel">
      {/* Header */}
      <div className="panel-header">
        <div className="panel-title">
          <BarChart3 size={16} />
          Drift Dashboard
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-primary" onClick={scan} disabled={loading || selectedBranches.size === 0}>
            <RefreshCw size={13} className={loading ? 'spinner' : ''} />
            {loading ? 'Scanning...' : scanned ? 'Rescan' : 'Scan Drift'}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="panel-body" style={{ padding: 20 }}>

        {/* Description banner */}
        <div style={{
          display: 'flex', gap: 12, padding: '14px 16px', marginBottom: 20,
          background: 'var(--accent-dim)', border: '1px solid var(--accent-border)',
          borderRadius: 'var(--radius-lg)', alignItems: 'flex-start',
        }}>
          <Info size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--text-1)' }}>What is drift?</strong> Drift measures how much files have diverged
            across branches compared to a base branch. A high <strong>drift score</strong> means a file has been modified
            in many branches with many line changes — increasing the risk of merge conflicts. Use this view to identify
            files that need attention before merging.
          </div>
        </div>

        {/* Configuration row */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          {/* Base branch selector */}
          <div style={{ flex: '0 0 220px' }}>
            <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-3)', marginBottom: 4, display: 'block' }}>
              Base branch
            </label>
            <select
              className="select"
              value={baseBranch || ''}
              onChange={(e) => setBaseBranch(e.target.value)}
              style={{ width: '100%' }}
            >
              {branches.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {/* Branch picker */}
          <div style={{ flex: 1, minWidth: 280 }}>
            <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-3)', marginBottom: 4, display: 'block' }}>
              Compare against ({selectedBranches.size} of {otherBranches.length} branches selected)
            </label>
            <div style={{ position: 'relative' }}>
              <button
                className="select"
                onClick={() => setBranchPickerOpen((v) => !v)}
                style={{
                  width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center',
                  justifyContent: 'space-between', cursor: 'pointer',
                }}
              >
                <span style={{ color: selectedBranches.size > 0 ? 'var(--text-1)' : 'var(--text-4)' }}>
                  {selectedBranches.size === 0
                    ? 'Select branches to compare...'
                    : selectedBranches.size === otherBranches.length
                      ? 'All branches'
                      : `${selectedBranches.size} branch${selectedBranches.size > 1 ? 'es' : ''} selected`}
                </span>
                <ChevronDown size={12} style={{ color: 'var(--text-4)' }} />
              </button>

              {branchPickerOpen && (
                <>
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 10 }}
                    onClick={() => setBranchPickerOpen(false)}
                  />
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, zIndex: 11,
                    background: 'var(--bg-2)', border: '1px solid var(--border-2)',
                    borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-lg)',
                    maxHeight: 320, display: 'flex', flexDirection: 'column', overflow: 'hidden',
                  }}>
                    {/* Search */}
                    <div style={{ padding: 8, borderBottom: '1px solid var(--border)' }}>
                      <div style={{ position: 'relative' }}>
                        <Search size={12} style={{
                          position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)',
                          color: 'var(--text-4)', pointerEvents: 'none',
                        }} />
                        <input
                          className="input input-sm"
                          placeholder="Filter branches..."
                          value={branchSearch}
                          onChange={(e) => setBranchSearch(e.target.value)}
                          style={{ paddingLeft: 26 }}
                          autoFocus
                        />
                      </div>
                    </div>

                    {/* Select/deselect buttons */}
                    <div style={{
                      display: 'flex', gap: 4, padding: '6px 8px',
                      borderBottom: '1px solid var(--border)', fontSize: 11,
                    }}>
                      <button className="btn btn-xs btn-ghost" onClick={selectAllVisible}>Select all</button>
                      <button className="btn btn-xs btn-ghost" onClick={deselectAllVisible}>Deselect all</button>
                      <span style={{ marginLeft: 'auto', color: 'var(--text-4)', lineHeight: '22px' }}>
                        {filteredPickerBranches.length} shown
                      </span>
                    </div>

                    {/* Branch list */}
                    <div style={{ flex: 1, overflowY: 'auto', padding: 4 }}>
                      {filteredPickerBranches.length === 0 ? (
                        <div style={{ padding: '12px 8px', fontSize: 11, color: 'var(--text-4)', textAlign: 'center' }}>
                          No branches match filter
                        </div>
                      ) : (
                        filteredPickerBranches.map((b) => {
                          const checked = selectedBranches.has(b)
                          return (
                            <button
                              key={b}
                              onClick={() => toggleBranch(b)}
                              style={{
                                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                                padding: '5px 8px', border: 'none', borderRadius: 'var(--radius-sm)',
                                background: checked ? 'var(--accent-dim)' : 'transparent',
                                color: checked ? 'var(--accent)' : 'var(--text-2)',
                                fontSize: 12, fontFamily: 'var(--font-sans)', cursor: 'pointer',
                                textAlign: 'left', transition: 'background 0.1s',
                              }}
                            >
                              {checked
                                ? <CheckSquare size={13} style={{ flexShrink: 0 }} />
                                : <Square size={13} style={{ flexShrink: 0, color: 'var(--text-4)' }} />
                              }
                              <span className="truncate">{b}</span>
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Loading state */}
        {loading ? (
          <div className="empty-state" style={{ minHeight: 280 }}>
            <div className="spinner" style={{
              width: 28, height: 28, border: '2.5px solid var(--border-2)',
              borderTopColor: 'var(--accent)', borderRadius: '50%',
            }} />
            <div className="empty-state-text">
              Scanning {selectedBranches.size} branch{selectedBranches.size > 1 ? 'es' : ''} for drift...
            </div>
            <div className="empty-state-hint">This may take a moment for large repositories</div>
          </div>

        /* Empty state — not scanned yet */
        ) : !scanned ? (
          <div className="empty-state" style={{ minHeight: 280 }}>
            <div className="empty-state-icon">
              <BarChart3 size={44} />
            </div>
            <div className="empty-state-text">Select branches and click "Scan Drift" to analyze</div>
            <div className="empty-state-hint">
              Compares file changes across branches to find divergence hotspots
            </div>
          </div>

        /* Results */
        ) : (
          <>
            {/* Summary cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <FileWarning size={14} style={{ color: 'var(--amber)' }} />
                  <span style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 500 }}>Files at Risk</span>
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: filesAtRisk > 0 ? 'var(--amber)' : 'var(--green)' }}>
                  {filesAtRisk}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-4)', marginTop: 2 }}>
                  of {files.length} total files changed
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <TrendingUp size={14} style={{ color: 'var(--red)' }} />
                  <span style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 500 }}>Highest Drift</span>
                </div>
                <div className="mono truncate" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>
                  {mostDiverged ? mostDiverged.path.split('/').pop() : '--'}
                </div>
                {mostDiverged && (
                  <div style={{ fontSize: 11, color: 'var(--text-4)', marginTop: 2 }}>
                    Score: {mostDiverged.rot_score.toFixed(1)} — {getRiskLevel(mostDiverged.rot_score).label} risk
                  </div>
                )}
              </div>

              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <GitBranch size={14} style={{ color: 'var(--accent)' }} />
                  <span style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 500 }}>Branches Scanned</span>
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--accent)' }}>
                  {selectedBranches.size}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-4)', marginTop: 2 }}>
                  of {otherBranches.length} available
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <AlertTriangle size={14} style={{ color: 'var(--yellow)' }} />
                  <span style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 500 }}>Total Line Changes</span>
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-1)' }}>
                  {totalDivergingLines > 9999 ? `${(totalDivergingLines / 1000).toFixed(1)}k` : totalDivergingLines}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-4)', marginTop: 2 }}>
                  lines diverging from {baseBranch}
                </div>
              </div>
            </div>

            {/* Results table */}
            {files.length === 0 ? (
              <div className="empty-state" style={{ minHeight: 200 }}>
                <div className="empty-state-icon">
                  <BarChart3 size={40} />
                </div>
                <div className="empty-state-text">No file drift detected</div>
                <div className="empty-state-hint">Selected branches have no file changes compared to {baseBranch}</div>
              </div>
            ) : (
              <>
                {/* Search and pagination controls */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap',
                }}>
                  <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
                    <Search size={12} style={{
                      position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                      color: 'var(--text-4)', pointerEvents: 'none',
                    }} />
                    <input
                      className="input input-sm"
                      placeholder="Search files..."
                      value={fileSearch}
                      onChange={(e) => { setFileSearch(e.target.value); setPage(0) }}
                      style={{ paddingLeft: 28 }}
                    />
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-4)' }}>
                    {processedFiles.length} file{processedFiles.length !== 1 ? 's' : ''}
                    {fileSearch && ` matching "${fileSearch}"`}
                  </span>
                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      className="btn btn-xs btn-ghost"
                      disabled={page === 0}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Prev
                    </button>
                    <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                      {page + 1} / {totalPages}
                    </span>
                    <button
                      className="btn btn-xs btn-ghost"
                      disabled={page >= totalPages - 1}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>

                {/* File list */}
                <div style={{
                  borderRadius: 'var(--radius)', border: '1px solid var(--border)',
                  overflow: 'hidden',
                }}>
                  {/* Table header */}
                  <div style={{
                    display: 'grid', gridTemplateColumns: '1fr 120px 100px 140px',
                    background: 'var(--bg-1)', borderBottom: '1px solid var(--border)',
                    fontSize: 11, fontWeight: 600, textTransform: 'uppercase' as const,
                    letterSpacing: '0.5px', color: 'var(--text-4)', userSelect: 'none' as const,
                  }}>
                    <button
                      onClick={() => toggleSort('path')}
                      style={{
                        padding: '8px 12px', border: 'none', background: 'none',
                        color: sortKey === 'path' ? 'var(--text-2)' : 'var(--text-4)',
                        cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-sans)',
                        fontSize: 11, fontWeight: 600, letterSpacing: '0.5px',
                        display: 'flex', alignItems: 'center', gap: 4,
                      }}
                    >
                      File path <ArrowUpDown size={10} />
                    </button>
                    <button
                      onClick={() => toggleSort('branches')}
                      style={{
                        padding: '8px 12px', border: 'none', background: 'none',
                        color: sortKey === 'branches' ? 'var(--text-2)' : 'var(--text-4)',
                        cursor: 'pointer', textAlign: 'right', fontFamily: 'var(--font-sans)',
                        fontSize: 11, fontWeight: 600, letterSpacing: '0.5px',
                        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4,
                      }}
                    >
                      Branches <ArrowUpDown size={10} />
                    </button>
                    <div style={{ padding: '8px 12px', textAlign: 'right' }}>Risk</div>
                    <button
                      onClick={() => toggleSort('rot_score')}
                      style={{
                        padding: '8px 12px', border: 'none', background: 'none',
                        color: sortKey === 'rot_score' ? 'var(--text-2)' : 'var(--text-4)',
                        cursor: 'pointer', textAlign: 'right', fontFamily: 'var(--font-sans)',
                        fontSize: 11, fontWeight: 600, letterSpacing: '0.5px',
                        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4,
                      }}
                    >
                      Drift score <ArrowUpDown size={10} />
                    </button>
                  </div>

                  {/* Rows */}
                  <div style={{ maxHeight: 480, overflowY: 'auto' }}>
                    {pagedFiles.map((file) => {
                      const risk = getRiskLevel(file.rot_score)
                      const branchCount = Object.keys(file.per_branch).length
                      const isExpanded = expandedFile === file.path
                      const totalLines = Object.values(file.per_branch).reduce((s, d) => s + d.diverging_lines, 0)

                      return (
                        <div key={file.path}>
                          {/* Main row */}
                          <div
                            style={{
                              display: 'grid', gridTemplateColumns: '1fr 120px 100px 140px',
                              borderBottom: '1px solid var(--border)',
                              transition: 'background 0.1s', cursor: 'pointer',
                              background: isExpanded ? 'var(--bg-2)' : 'transparent',
                            }}
                            onMouseEnter={(e) => {
                              if (!isExpanded) (e.currentTarget as HTMLDivElement).style.background = 'var(--bg-2)'
                            }}
                            onMouseLeave={(e) => {
                              if (!isExpanded) (e.currentTarget as HTMLDivElement).style.background = 'transparent'
                            }}
                            onClick={() => setExpandedFile(isExpanded ? null : file.path)}
                          >
                            <div style={{
                              padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0,
                            }}>
                              {isExpanded
                                ? <ChevronDown size={12} style={{ color: 'var(--text-4)', flexShrink: 0 }} />
                                : <ChevronRight size={12} style={{ color: 'var(--text-4)', flexShrink: 0 }} />
                              }
                              <span className="mono truncate" style={{ fontSize: 11, color: 'var(--text-2)' }}
                                title={file.path}>
                                {file.path}
                              </span>
                            </div>
                            <div style={{
                              padding: '8px 12px', textAlign: 'right', fontSize: 12, color: 'var(--text-2)',
                              display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4,
                            }}>
                              <GitBranch size={11} style={{ color: 'var(--text-4)' }} />
                              {branchCount}
                            </div>
                            <div style={{
                              padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
                            }}>
                              <span style={{
                                display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
                                borderRadius: 99, fontSize: 10, fontWeight: 600,
                                background: risk.bg, color: risk.color,
                              }}>
                                {risk.label}
                              </span>
                            </div>
                            <div style={{
                              padding: '8px 12px', display: 'flex', alignItems: 'center',
                              justifyContent: 'flex-end', gap: 8,
                            }}>
                              <div style={{
                                width: 80, height: 6, background: 'var(--bg-3)',
                                borderRadius: 3, overflow: 'hidden',
                              }}>
                                <div style={{
                                  height: '100%',
                                  width: `${Math.min((file.rot_score / maxRotScore) * 100, 100)}%`,
                                  background: risk.color,
                                  borderRadius: 3,
                                  transition: 'width 0.3s ease',
                                }} />
                              </div>
                              <span className="mono" style={{
                                fontSize: 11, color: 'var(--text-3)', minWidth: 36, textAlign: 'right',
                              }}>
                                {file.rot_score.toFixed(1)}
                              </span>
                            </div>
                          </div>

                          {/* Expanded detail */}
                          {isExpanded && (
                            <div style={{
                              background: 'var(--bg-1)', borderBottom: '1px solid var(--border)',
                              padding: '12px 16px 12px 40px',
                            }}>
                              <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                marginBottom: 10,
                              }}>
                                <div style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 500 }}>
                                  {totalLines} total line changes across {branchCount} branch{branchCount > 1 ? 'es' : ''}
                                </div>
                                <button
                                  className="btn btn-xs btn-secondary"
                                  onClick={(e) => { e.stopPropagation(); handleRowClick(file.path) }}
                                >
                                  <Eye size={11} /> View in Lineage
                                </button>
                              </div>
                              <div style={{
                                display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                                gap: 6,
                              }}>
                                {Object.entries(file.per_branch)
                                  .sort((a, b) => b[1].diverging_lines - a[1].diverging_lines)
                                  .map(([branch, detail]) => (
                                    <div key={branch} style={{
                                      display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
                                      background: 'var(--bg-2)', borderRadius: 'var(--radius-sm)',
                                      border: '1px solid var(--border)',
                                    }}>
                                      <GitBranch size={11} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                      <span className="truncate" style={{ fontSize: 11, color: 'var(--text-2)', flex: 1 }}>
                                        {branch}
                                      </span>
                                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)', flexShrink: 0 }}>
                                        {detail.diverging_lines}L
                                      </span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Bottom pagination */}
                {totalPages > 1 && (
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    gap: 8, marginTop: 12,
                  }}>
                    <button className="btn btn-xs btn-ghost" disabled={page === 0} onClick={() => setPage(0)}>
                      First
                    </button>
                    <button className="btn btn-xs btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                      Prev
                    </button>
                    <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                      Page {page + 1} of {totalPages}
                    </span>
                    <button className="btn btn-xs btn-ghost" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                      Next
                    </button>
                    <button className="btn btn-xs btn-ghost" disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)}>
                      Last
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
