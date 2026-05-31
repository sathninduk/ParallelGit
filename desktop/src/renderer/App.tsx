import { useEffect, useCallback } from 'react'
import { useAppStore } from './store'
import Sidebar from './components/Sidebar'
import StatusBar from './components/StatusBar'
import CommandPalette from './components/CommandPalette'
import ToastContainer from './components/ToastContainer'
import LineageView from './views/LineageView/LineageView'
import DriftDashboard from './views/DriftDashboard/DriftDashboard'
import ConflictAtlas from './views/ConflictAtlas/ConflictAtlas'
import SettingsView from './views/SettingsView'
import WelcomeView from './views/WelcomeView'

export default function App() {
  const repoPath = useAppStore((s) => s.repoPath)
  const activeView = useAppStore((s) => s.activeView)
  const commandPaletteOpen = useAppStore((s) => s.commandPaletteOpen)
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Cmd+Shift+P — command palette
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'p') {
        e.preventDefault()
        setCommandPaletteOpen(!commandPaletteOpen)
      }
      // Cmd+B — toggle sidebar
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
    },
    [commandPaletteOpen, setCommandPaletteOpen, toggleSidebar],
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  const renderView = () => {
    if (!repoPath) return <WelcomeView />
    switch (activeView) {
      case 'lineage':
        return <LineageView />
      case 'drift':
        return <DriftDashboard />
      case 'conflict':
        return <ConflictAtlas />
      case 'settings':
        return <SettingsView />
      default:
        return <LineageView />
    }
  }

  return (
    <div className="app-shell">
      <div className="app-body">
        <Sidebar />
        <div className="app-main">{renderView()}</div>
      </div>
      <StatusBar />
      {commandPaletteOpen && <CommandPalette />}
      <ToastContainer />
    </div>
  )
}
