import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import {
  FolderOpen,
  GitBranch,
  BarChart3,
  AlertTriangle,
  Settings,
  PanelLeftClose,
} from 'lucide-react'
import { useAppStore } from '../store'

interface Command {
  id: string
  label: string
  icon: typeof FolderOpen
  shortcut?: string
  action: () => void
}

export default function CommandPalette() {
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen)
  const setActiveView = useAppStore((s) => s.setActiveView)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const openRepo = useAppStore((s) => s.openRepo)

  const [query, setQuery] = useState('')
  const [focusIndex, setFocusIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const commands: Command[] = useMemo(
    () => [
      {
        id: 'open-repo',
        label: 'Open Repository',
        icon: FolderOpen,
        action: async () => {
          close()
          const result = await window.api.repo.openDialog()
          if (result && !result.error) openRepo(result)
        },
      },
      {
        id: 'lineage',
        label: 'Lineage View',
        icon: GitBranch,
        action: () => { setActiveView('lineage'); close() },
      },
      {
        id: 'drift',
        label: 'Drift Dashboard',
        icon: BarChart3,
        action: () => { setActiveView('drift'); close() },
      },
      {
        id: 'conflict',
        label: 'Conflict Atlas',
        icon: AlertTriangle,
        action: () => { setActiveView('conflict'); close() },
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: Settings,
        action: () => { setActiveView('settings'); close() },
      },
      {
        id: 'toggle-sidebar',
        label: 'Toggle Sidebar',
        icon: PanelLeftClose,
        shortcut: '\u2318B',
        action: () => { toggleSidebar(); close() },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const close = () => setCommandPaletteOpen(false)

  const filtered = useMemo(() => {
    if (!query) return commands
    const q = query.toLowerCase()
    return commands.filter((c) => c.label.toLowerCase().includes(q))
  }, [query, commands])

  useEffect(() => {
    setFocusIndex(0)
  }, [query])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusIndex((i) => (i + 1) % filtered.length)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusIndex((i) => (i - 1 + filtered.length) % filtered.length)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        filtered[focusIndex]?.action()
      }
    },
    [filtered, focusIndex],
  )

  // Scroll focused item into view
  useEffect(() => {
    const el = listRef.current?.children[focusIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }, [focusIndex])

  return (
    <div className="cmd-overlay" onClick={close}>
      <div
        className="cmd-palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <input
          ref={inputRef}
          className="cmd-input"
          placeholder="Type a command..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="cmd-list" ref={listRef}>
          {filtered.map((cmd, i) => {
            const Icon = cmd.icon
            return (
              <button
                key={cmd.id}
                className={`cmd-item${i === focusIndex ? ' focused' : ''}`}
                onClick={() => cmd.action()}
                onMouseEnter={() => setFocusIndex(i)}
              >
                <Icon size={16} style={{ flexShrink: 0 }} />
                <span>{cmd.label}</span>
                {cmd.shortcut && <span className="cmd-shortcut">{cmd.shortcut}</span>}
              </button>
            )
          })}
          {filtered.length === 0 && (
            <div
              className="flex-center"
              style={{ padding: 24, color: 'var(--text-4)', fontSize: 13 }}
            >
              No matching commands
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
