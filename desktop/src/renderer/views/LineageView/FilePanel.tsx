import { useState, useMemo, useEffect } from 'react'
import { useAppStore } from '../../store'
import {
  Search, File, Folder, GitBranch, ChevronRight, ChevronDown,
  CheckSquare, Square, X,
} from 'lucide-react'

/* ── Branch color helper ── */
export function getBranchColor(name: string): string {
  const lower = name.toLowerCase()
  if (lower.includes('main') || lower.includes('master')) return 'var(--branch-main)'
  if (lower.includes('dev')) return 'var(--branch-dev)'
  if (lower.includes('release')) return 'var(--branch-release)'
  if (lower.includes('feature')) return 'var(--branch-feature)'
  if (lower.includes('hotfix') || lower.includes('fix')) return 'var(--branch-hotfix)'
  return 'var(--accent)'
}

/* ── Tree node type ── */
interface TreeNode {
  name: string
  path: string
  isDir: boolean
  children: TreeNode[]
}

function buildTree(paths: string[]): TreeNode[] {
  const root: TreeNode[] = []

  for (const filePath of paths) {
    const parts = filePath.split('/')
    let current = root

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      const isDir = i < parts.length - 1
      const fullPath = parts.slice(0, i + 1).join('/')

      let existing = current.find((n) => n.name === part && n.isDir === isDir)
      if (!existing) {
        existing = { name: part, path: fullPath, isDir, children: [] }
        current.push(existing)
      }
      current = existing.children
    }
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] => {
    const dirs = nodes.filter((n) => n.isDir).sort((a, b) => a.name.localeCompare(b.name))
    const files = nodes.filter((n) => !n.isDir).sort((a, b) => a.name.localeCompare(b.name))
    dirs.forEach((d) => { d.children = sortNodes(d.children) })
    return [...dirs, ...files]
  }

  return sortNodes(root)
}

/** Get all ancestor directory paths for a file path */
function getAncestorPaths(filePath: string): string[] {
  const parts = filePath.split('/')
  const ancestors: string[] = []
  for (let i = 1; i < parts.length; i++) {
    ancestors.push(parts.slice(0, i).join('/'))
  }
  return ancestors
}

/* ── Tree item component ── */
function TreeItemRow({
  node, depth, selectedFile, expandedDirs, toggleDir, onSelectFile,
}: {
  node: TreeNode
  depth: number
  selectedFile: string | null
  expandedDirs: Set<string>
  toggleDir: (path: string) => void
  onSelectFile: (path: string) => void
}) {
  const isExpanded = expandedDirs.has(node.path)
  const isActive = !node.isDir && selectedFile === node.path

  return (
    <>
      <button
        className={`tree-item ${isActive ? 'active' : ''}`}
        onClick={() => {
          if (node.isDir) toggleDir(node.path)
          else onSelectFile(node.path)
        }}
        style={{ width: '100%', border: 'none', textAlign: 'left', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
      >
        {Array.from({ length: depth }).map((_, i) => (
          <span key={i} className="tree-indent" />
        ))}
        <span className="tree-icon">
          {node.isDir ? (
            isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />
          ) : (
            <File size={12} />
          )}
        </span>
        {node.isDir && (
          <span className="tree-icon" style={{ color: 'var(--accent)', marginRight: 2 }}>
            <Folder size={12} />
          </span>
        )}
        <span className="tree-label">{node.name}</span>
      </button>
      {node.isDir && isExpanded &&
        node.children.map((child) => (
          <TreeItemRow
            key={child.path}
            node={child}
            depth={depth + 1}
            selectedFile={selectedFile}
            expandedDirs={expandedDirs}
            toggleDir={toggleDir}
            onSelectFile={onSelectFile}
          />
        ))}
    </>
  )
}

/* ── Main FilePanel ── */
export default function FilePanel() {
  const files = useAppStore((s) => s.files)
  const branches = useAppStore((s) => s.branches)
  const selectedBranches = useAppStore((s) => s.selectedBranches)
  const selectedFile = useAppStore((s) => s.selectedFile)
  const setSelectedFile = useAppStore((s) => s.setSelectedFile)
  const setSelectedBranches = useAppStore((s) => s.setSelectedBranches)

  const [fileSearch, setFileSearch] = useState('')
  const [branchSearch, setBranchSearch] = useState('')
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set())
  const [branchSectionCollapsed, setBranchSectionCollapsed] = useState(false)

  const filteredBranches = useMemo(
    () => branches.filter((b) => b.toLowerCase().includes(branchSearch.toLowerCase())),
    [branches, branchSearch],
  )

  const filteredFiles = useMemo(
    () => files.filter((f) => f.toLowerCase().includes(fileSearch.toLowerCase())),
    [files, fileSearch],
  )

  const tree = useMemo(() => buildTree(filteredFiles), [filteredFiles])

  // Auto-expand tree to selected file
  useEffect(() => {
    if (selectedFile) {
      setExpandedDirs((prev) => {
        const ancestors = getAncestorPaths(selectedFile)
        if (ancestors.every((a) => prev.has(a))) return prev
        const next = new Set(prev)
        ancestors.forEach((a) => next.add(a))
        return next
      })
    }
  }, [selectedFile])

  const toggleBranch = (branch: string) => {
    setSelectedBranches(
      selectedBranches.includes(branch)
        ? selectedBranches.filter((b) => b !== branch)
        : [...selectedBranches, branch],
    )
  }

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const selectAllBranches = () => {
    setSelectedBranches(filteredBranches.slice())
  }

  const deselectAllBranches = () => {
    setSelectedBranches([])
  }

  return (
    <div className="file-panel">
      {/* ── Branches section ── */}
      <div className="file-panel-section">
        <button
          className="file-panel-header"
          onClick={() => setBranchSectionCollapsed((v) => !v)}
          style={{
            cursor: 'pointer', border: 'none', background: 'none', width: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {branchSectionCollapsed ? <ChevronRight size={10} /> : <ChevronDown size={10} />}
            <GitBranch size={12} />
            <span>BRANCHES</span>
          </div>
          <span style={{
            fontSize: 10, fontWeight: 600, padding: '1px 6px',
            borderRadius: 99, background: selectedBranches.length > 0 ? 'var(--accent-dim)' : 'var(--bg-4)',
            color: selectedBranches.length > 0 ? 'var(--accent)' : 'var(--text-4)',
          }}>
            {selectedBranches.length}/{branches.length}
          </span>
        </button>

        {!branchSectionCollapsed && (
          <>
            <div className="file-search" style={{ position: 'relative' }}>
              <Search
                size={11}
                style={{
                  position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)',
                  color: 'var(--text-4)', pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                className="input"
                placeholder={`Search ${branches.length} branches...`}
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
              />
            </div>

            {/* Quick actions */}
            <div style={{
              display: 'flex', gap: 4, padding: '0 8px 6px',
              fontSize: 10, color: 'var(--text-4)',
            }}>
              <button
                onClick={selectAllBranches}
                style={{
                  border: 'none', background: 'none', color: 'var(--accent)',
                  cursor: 'pointer', fontSize: 10, fontFamily: 'var(--font-sans)', padding: '1px 4px',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                All
              </button>
              <span>·</span>
              <button
                onClick={deselectAllBranches}
                style={{
                  border: 'none', background: 'none', color: 'var(--text-4)',
                  cursor: 'pointer', fontSize: 10, fontFamily: 'var(--font-sans)', padding: '1px 4px',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                None
              </button>
              {selectedBranches.length > 0 && (
                <>
                  <span style={{ marginLeft: 'auto' }}>
                    {selectedBranches.length} selected
                  </span>
                </>
              )}
            </div>

            <div style={{ maxHeight: 200, overflowY: 'auto', paddingBottom: 4 }}>
              {filteredBranches.map((b) => {
                const selected = selectedBranches.includes(b)
                return (
                  <button
                    key={b}
                    className={`tree-item ${selected ? 'active' : ''}`}
                    onClick={() => toggleBranch(b)}
                    style={{ width: '100%', border: 'none', textAlign: 'left', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
                  >
                    {selected
                      ? <CheckSquare size={12} style={{ flexShrink: 0, color: 'var(--accent)' }} />
                      : <Square size={12} style={{ flexShrink: 0, color: 'var(--text-4)' }} />
                    }
                    <span
                      className="branch-dot"
                      style={{ background: getBranchColor(b) }}
                    />
                    <span className="tree-label">{b}</span>
                  </button>
                )
              })}
              {filteredBranches.length === 0 && (
                <div style={{ padding: '4px 12px', fontSize: 11, color: 'var(--text-4)' }}>
                  No branches match "{branchSearch}"
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Selected branches chips ── */}
      {selectedBranches.length > 0 && (
        <div style={{
          padding: '6px 8px', borderBottom: '1px solid var(--border)',
          display: 'flex', flexWrap: 'wrap', gap: 4,
        }}>
          {selectedBranches.map((b) => (
            <span
              key={b}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 3,
                padding: '2px 6px 2px 8px', borderRadius: 99, fontSize: 10, fontWeight: 500,
                background: 'var(--accent-dim)', color: 'var(--accent)',
                border: '1px solid var(--accent-border)',
              }}
            >
              <span className="branch-dot" style={{
                width: 5, height: 5, background: getBranchColor(b),
              }} />
              <span className="truncate" style={{ maxWidth: 100 }}>{b}</span>
              <button
                onClick={() => toggleBranch(b)}
                style={{
                  border: 'none', background: 'none', cursor: 'pointer',
                  padding: 0, display: 'flex', color: 'var(--accent)',
                }}
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* ── Files section ── */}
      <div className="file-panel-section" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderBottom: 'none' }}>
        <div className="file-panel-header">
          <File size={12} />
          EXPLORER
          <span style={{
            marginLeft: 'auto', fontSize: 10, fontWeight: 600, padding: '1px 6px',
            borderRadius: 99, background: 'var(--bg-4)', color: 'var(--text-4)',
          }}>
            {files.length}
          </span>
        </div>
        <div className="file-search" style={{ position: 'relative' }}>
          <Search
            size={11}
            style={{
              position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-4)', pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            className="input"
            placeholder="Search files..."
            value={fileSearch}
            onChange={(e) => setFileSearch(e.target.value)}
          />
        </div>
        <div className="file-tree" style={{ flex: 1, overflowY: 'auto', paddingBottom: 8 }}>
          {tree.map((node) => (
            <TreeItemRow
              key={node.path}
              node={node}
              depth={0}
              selectedFile={selectedFile}
              expandedDirs={expandedDirs}
              toggleDir={toggleDir}
              onSelectFile={setSelectedFile}
            />
          ))}
          {tree.length === 0 && (
            <div style={{ padding: '8px 12px', fontSize: 11, color: 'var(--text-4)' }}>
              {fileSearch ? `No files match "${fileSearch}"` : 'No files found'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
