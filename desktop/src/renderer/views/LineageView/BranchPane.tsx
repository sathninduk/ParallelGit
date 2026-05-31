import { useMemo, useRef, useEffect } from 'react'
import Editor, { OnMount } from '@monaco-editor/react'
import { getBranchColor } from './FilePanel'
import { useAppStore } from '../../store'
import { Plus, Minus, Edit3 } from 'lucide-react'

interface BranchPaneProps {
  branch: string
  content: string
  error: string | null
  layout: 'horizontal' | 'vertical'
  baseContent?: string | null
}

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

/* ── Simple line diff ── */
interface LineDiff {
  added: number[]
  removed: number[]
  modified: number[]
}

function computeLineDiff(base: string, current: string): LineDiff {
  const baseLines = base.split('\n')
  const currentLines = current.split('\n')
  const added: number[] = []
  const removed: number[] = []
  const modified: number[] = []

  // Simple LCS-based approach: compare line by line
  const maxLen = Math.max(baseLines.length, currentLines.length)
  const baseSet = new Map<string, number[]>()
  baseLines.forEach((line, i) => {
    if (!baseSet.has(line)) baseSet.set(line, [])
    baseSet.get(line)!.push(i)
  })

  // Track which base lines are matched
  const matchedBase = new Set<number>()
  const matchedCurrent = new Set<number>()

  // First pass: exact matches in order
  let bi = 0
  let ci = 0
  while (bi < baseLines.length && ci < currentLines.length) {
    if (baseLines[bi] === currentLines[ci]) {
      matchedBase.add(bi)
      matchedCurrent.add(ci)
      bi++
      ci++
    } else {
      // Look ahead in current for this base line
      let found = false
      for (let k = ci + 1; k < Math.min(ci + 5, currentLines.length); k++) {
        if (baseLines[bi] === currentLines[k]) {
          // Lines ci..k-1 are added
          for (let j = ci; j < k; j++) added.push(j + 1)
          matchedCurrent.add(k)
          matchedBase.add(bi)
          ci = k + 1
          bi++
          found = true
          break
        }
      }
      if (!found) {
        // Look ahead in base for this current line
        let found2 = false
        for (let k = bi + 1; k < Math.min(bi + 5, baseLines.length); k++) {
          if (baseLines[k] === currentLines[ci]) {
            // Lines bi..k-1 were removed, show as modified at ci
            modified.push(ci + 1)
            matchedBase.add(k)
            matchedCurrent.add(ci)
            bi = k + 1
            ci++
            found2 = true
            break
          }
        }
        if (!found2) {
          // Line was modified
          if (bi < baseLines.length && ci < currentLines.length) {
            modified.push(ci + 1)
            matchedBase.add(bi)
            matchedCurrent.add(ci)
          }
          bi++
          ci++
        }
      }
    }
  }

  // Remaining current lines are added
  for (let i = ci; i < currentLines.length; i++) {
    if (!matchedCurrent.has(i)) added.push(i + 1)
  }

  // Count removed lines (unmatched base lines)
  let removedCount = 0
  for (let i = bi; i < baseLines.length; i++) {
    if (!matchedBase.has(i)) removedCount++
  }

  return { added, removed: Array.from({ length: removedCount }, (_, i) => i), modified }
}

/* ── Diff stats ── */
function DiffStats({ diff }: { diff: LineDiff | null }) {
  if (!diff) return null
  const addCount = diff.added.length
  const modCount = diff.modified.length
  const remCount = diff.removed.length

  if (addCount === 0 && modCount === 0 && remCount === 0) {
    return <span style={{ fontSize: 10, color: 'var(--text-4)' }}>identical</span>
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {addCount > 0 && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 10, color: 'var(--green)' }}>
          <Plus size={9} />
          {addCount}
        </span>
      )}
      {modCount > 0 && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 10, color: 'var(--yellow)' }}>
          <Edit3 size={9} />
          {modCount}
        </span>
      )}
      {remCount > 0 && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 10, color: 'var(--red)' }}>
          <Minus size={9} />
          {remCount}
        </span>
      )}
    </div>
  )
}

export default function BranchPane({ branch, content, error, layout, baseContent }: BranchPaneProps) {
  const selectedFile = useAppStore((s) => s.selectedFile)
  const color = getBranchColor(branch)
  const lineCount = useMemo(() => content.split('\n').length, [content])
  const language = useMemo(() => detectLanguage(selectedFile), [selectedFile])
  const editorRef = useRef<any>(null)
  const monacoRef = useRef<any>(null)

  const diff = useMemo(() => {
    if (baseContent == null || error) return null
    if (baseContent === content) return { added: [], removed: [], modified: [] }
    return computeLineDiff(baseContent, content)
  }, [baseContent, content, error])

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor
    monacoRef.current = monaco
    applyDecorations(editor, monaco)
  }

  const applyDecorations = (editor: any, monaco: any) => {
    if (!diff || !editor || !monaco) return

    const decorations: any[] = []

    // Added lines — green background
    for (const line of diff.added) {
      decorations.push({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: 'diff-line-added',
          glyphMarginClassName: 'diff-glyph-added',
          overviewRuler: { color: '#34d39966', position: 4 },
        },
      })
    }

    // Modified lines — yellow background
    for (const line of diff.modified) {
      decorations.push({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: 'diff-line-modified',
          glyphMarginClassName: 'diff-glyph-modified',
          overviewRuler: { color: '#fbbf2466', position: 4 },
        },
      })
    }

    editor.createDecorationsCollection(decorations)
  }

  // Re-apply decorations when diff changes
  useEffect(() => {
    if (editorRef.current && monacoRef.current) {
      applyDecorations(editorRef.current, monacoRef.current)
    }
  }, [diff])

  return (
    <div className="branch-pane">
      {/* Header */}
      <div className="branch-pane-header">
        <span className="branch-dot" style={{ background: color }} />
        <span style={{ fontWeight: 500, color: 'var(--text-1)' }}>{branch}</span>
        {baseContent != null && <DiffStats diff={diff} />}
        <span style={{ marginLeft: 'auto', color: 'var(--text-4)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          {error ? 'error' : `${lineCount} lines`}
        </span>
      </div>

      {/* Body */}
      <div className="branch-pane-body">
        {error ? (
          <div style={{
            padding: 20, fontSize: 12, color: 'var(--text-4)',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '100%', gap: 8,
          }}>
            <span style={{ fontStyle: 'italic' }}>{error}</span>
            <span style={{ fontSize: 11, color: 'var(--text-4)' }}>
              This file may not exist on {branch}
            </span>
          </div>
        ) : !content ? (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--text-4)', fontStyle: 'italic' }}>
            Empty file on this branch
          </div>
        ) : (
          <Editor
            value={content}
            language={language}
            theme="vs-dark"
            onMount={handleEditorMount}
            options={{
              readOnly: true,
              fontSize: 12,
              fontFamily: 'var(--font-mono)',
              minimap: { enabled: layout === 'horizontal' },
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              wordWrap: 'off',
              renderLineHighlight: 'none',
              domReadOnly: true,
              contextmenu: false,
              overviewRulerLanes: 3,
              glyphMargin: baseContent != null,
              scrollbar: {
                verticalScrollbarSize: 7,
                horizontalScrollbarSize: 7,
              },
            }}
          />
        )}
      </div>
    </div>
  )
}
