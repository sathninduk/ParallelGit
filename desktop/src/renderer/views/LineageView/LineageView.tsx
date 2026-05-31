import { useState, useEffect, useMemo } from 'react'
import { useAppStore } from '../../store'
import { DiffEditor } from '@monaco-editor/react'
import {
  Columns2, Rows2, GitBranch, FileCode, ArrowLeftRight,
} from 'lucide-react'
import FilePanel from './FilePanel'
import BranchPane from './BranchPane'

type LayoutMode = 'horizontal' | 'vertical'

/* ── Detect language from file extension ── */
function detectLanguage(filePath: string | null): string {
  if (!filePath) return 'plaintext'
  const ext = filePath.split('.').pop()?.toLowerCase() || ''
  const map: Record<string, string> = {
    ts: 'typescript', tsx: 'typescript', js: 'javascript', jsx: 'javascript',
    json: 'json', md: 'markdown', css: 'css', scss: 'scss', less: 'less',
    html: 'html', htm: 'html', xml: 'xml', svg: 'xml',
    py: 'python', rb: 'ruby', go: 'go', rs: 'rust',
    java: 'java', kt: 'kotlin', swift: 'swift', c: 'c', cpp: 'cpp', h: 'cpp',
    cs: 'csharp', php: 'php', sh: 'shell', bash: 'shell', zsh: 'shell',
    sql: 'sql', yaml: 'yaml', yml: 'yaml', toml: 'ini',
    dockerfile: 'dockerfile', makefile: 'makefile',
    graphql: 'graphql', gql: 'graphql',
  }
  return map[ext] || 'plaintext'
}

export default function LineageView() {
  const repoPath = useAppStore((s) => s.repoPath)
  const selectedBranches = useAppStore((s) => s.selectedBranches)
  const selectedFile = useAppStore((s) => s.selectedFile)
  const addToast = useAppStore((s) => s.addToast)

  const [layoutMode, setLayoutMode] = useState<LayoutMode>('horizontal')
  const [diffData, setDiffData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [diffInline, setDiffInline] = useState(false)

  useEffect(() => {
    if (!repoPath || !selectedFile || selectedBranches.length === 0) {
      setDiffData(null)
      return
    }
    setLoading(true)
    window.api.diff
      .compute({ repoPath, file: selectedFile, branches: selectedBranches })
      .then(setDiffData)
      .catch((e: any) => {
        addToast('error', e?.message || 'Failed to compute diff')
        setDiffData(null)
      })
      .finally(() => setLoading(false))
  }, [repoPath, selectedFile, selectedBranches.join(',')])

  const fileName = selectedFile ? selectedFile.split('/').pop() || selectedFile : null
  const language = useMemo(() => detectLanguage(selectedFile), [selectedFile])
  const isTwoBranch = selectedBranches.length === 2

  // For multi-branch view: first selected branch is the "base" for diff decorations
  const baseVariant = diffData?.variants?.[0]
  const baseContent = baseVariant?.error ? null : (baseVariant?.content ?? null)

  return (
    <div className="panel">
      {/* Tab bar */}
      <div className="tab-bar">
        {selectedFile ? (
          <button className="tab active">
            <FileCode size={12} style={{ color: 'var(--text-3)' }} />
            <span>{fileName}</span>
          </button>
        ) : (
          <div style={{ flex: 1 }} />
        )}

        {/* Right-side controls in tab bar */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 2,
          marginLeft: 'auto', padding: '0 8px',
        }}>
          {isTwoBranch && diffData && (
            <button
              className={`btn btn-xs ${diffInline ? 'btn-secondary' : 'btn-ghost'}`}
              onClick={() => setDiffInline((v) => !v)}
              title="Toggle inline diff"
            >
              <ArrowLeftRight size={12} />
              {diffInline ? 'Inline' : 'Side by Side'}
            </button>
          )}
          {!isTwoBranch && (
            <div className="segmented" style={{ height: 26 }}>
              <button
                className={`segmented-btn ${layoutMode === 'horizontal' ? 'active' : ''}`}
                onClick={() => setLayoutMode('horizontal')}
                style={{ padding: '3px 8px', fontSize: 11 }}
              >
                <Columns2 size={11} />
              </button>
              <button
                className={`segmented-btn ${layoutMode === 'vertical' ? 'active' : ''}`}
                onClick={() => setLayoutMode('vertical')}
                style={{ padding: '3px 8px', fontSize: 11 }}
              >
                <Rows2 size={11} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Breadcrumb */}
      {selectedFile && (
        <div className="breadcrumb">
          {selectedFile}
          {selectedBranches.length > 0 && (
            <span style={{ marginLeft: 8, color: 'var(--text-4)' }}>
              — comparing {selectedBranches.length} branch{selectedBranches.length > 1 ? 'es' : ''}
            </span>
          )}
        </div>
      )}

      {/* Editor area */}
      <div className="editor-area">
        <FilePanel />

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
          {/* Empty states */}
          {!selectedFile ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <FileCode size={44} />
              </div>
              <div className="empty-state-text">Select a file to view</div>
              <div className="empty-state-hint" style={{ maxWidth: 320, textAlign: 'center', lineHeight: 1.6 }}>
                Browse the file explorer on the left, then select branches to compare different versions
              </div>
            </div>
          ) : selectedBranches.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <GitBranch size={44} />
              </div>
              <div className="empty-state-text">Select branches to compare</div>
              <div className="empty-state-hint" style={{ maxWidth: 340, textAlign: 'center', lineHeight: 1.6 }}>
                Pick 2 branches for a full diff view, or select multiple to compare side by side.
                Use the checkboxes in the branches panel.
              </div>
            </div>
          ) : loading ? (
            <div className="empty-state">
              <div className="spinner" style={{
                width: 24, height: 24,
                border: '2px solid var(--border-2)', borderTopColor: 'var(--accent)', borderRadius: '50%',
              }} />
              <div className="empty-state-text">Loading file across branches...</div>
            </div>

          /* ── Two-branch diff view using Monaco DiffEditor ── */
          ) : isTwoBranch && diffData ? (
            <TwoBranchDiff
              diffData={diffData}
              branches={selectedBranches}
              language={language}
              inline={diffInline}
            />

          /* ── Multi-branch view with diff decorations ── */
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: layoutMode === 'horizontal' ? 'row' : 'column',
                flex: 1, minHeight: 0, overflow: 'hidden',
              }}
            >
              {selectedBranches.map((branch, i) => {
                const variant = diffData?.variants?.find((v: any) => v.branch === branch)
                return (
                  <BranchPane
                    key={branch}
                    branch={branch}
                    content={variant?.content || ''}
                    error={variant?.error || null}
                    layout={layoutMode}
                    baseContent={i > 0 ? baseContent : null}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── Two-branch diff component ── */
function TwoBranchDiff({
  diffData, branches, language, inline,
}: {
  diffData: any
  branches: string[]
  language: string
  inline: boolean
}) {
  const v1 = diffData.variants?.find((v: any) => v.branch === branches[0])
  const v2 = diffData.variants?.find((v: any) => v.branch === branches[1])

  const original = v1?.content || ''
  const modified = v2?.content || ''
  const origError = v1?.error
  const modError = v2?.error

  if (origError && modError) {
    return (
      <div className="empty-state">
        <div className="empty-state-text">File not found on either branch</div>
      </div>
    )
  }

  // Compute diff stats
  const origLines = original.split('\n')
  const modLines = modified.split('\n')
  let addedCount = 0
  let removedCount = 0
  const maxLen = Math.max(origLines.length, modLines.length)
  for (let i = 0; i < maxLen; i++) {
    if (i >= origLines.length) addedCount++
    else if (i >= modLines.length) removedCount++
    else if (origLines[i] !== modLines[i]) { addedCount++; removedCount++ }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {/* Diff header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12, padding: '6px 12px',
        background: 'var(--bg-1)', borderBottom: '1px solid var(--border)',
        fontSize: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="branch-dot" style={{
            width: 7, height: 7,
            background: `var(--branch-main)`,
          }} />
          <span style={{ color: origError ? 'var(--text-4)' : 'var(--text-1)', fontWeight: 500 }}>
            {branches[0]}
          </span>
          {origError && <span style={{ fontSize: 10, color: 'var(--red)' }}>(not found)</span>}
        </div>

        <ArrowLeftRight size={12} style={{ color: 'var(--text-4)' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="branch-dot" style={{
            width: 7, height: 7,
            background: `var(--branch-feature)`,
          }} />
          <span style={{ color: modError ? 'var(--text-4)' : 'var(--text-1)', fontWeight: 500 }}>
            {branches[1]}
          </span>
          {modError && <span style={{ fontSize: 10, color: 'var(--red)' }}>(not found)</span>}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, fontSize: 11 }}>
          {addedCount > 0 && (
            <span style={{ color: 'var(--green)' }}>+{addedCount}</span>
          )}
          {removedCount > 0 && (
            <span style={{ color: 'var(--red)' }}>-{removedCount}</span>
          )}
          {addedCount === 0 && removedCount === 0 && (
            <span style={{ color: 'var(--green)' }}>Identical</span>
          )}
        </div>
      </div>

      {/* Monaco diff editor */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <DiffEditor
          original={original}
          modified={modified}
          language={language}
          theme="vs-dark"
          options={{
            readOnly: true,
            fontSize: 12,
            fontFamily: 'var(--font-mono)',
            minimap: { enabled: true },
            scrollBeyondLastLine: false,
            renderSideBySide: !inline,
            domReadOnly: true,
            contextmenu: false,
            renderOverviewRuler: true,
            diffWordWrap: 'off',
            scrollbar: {
              verticalScrollbarSize: 7,
              horizontalScrollbarSize: 7,
            },
          }}
        />
      </div>
    </div>
  )
}
