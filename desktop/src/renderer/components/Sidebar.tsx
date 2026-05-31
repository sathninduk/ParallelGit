import {
  GitBranch,
  BarChart3,
  AlertTriangle,
  Settings,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  FileCode2,
} from 'lucide-react'
import { useAppStore, type ViewId } from '../store'

const navItems: { id: ViewId; label: string; icon: typeof GitBranch }[] = [
  { id: 'lineage', label: 'Lineage View', icon: GitBranch },
  { id: 'drift', label: 'Drift Dashboard', icon: BarChart3 },
  { id: 'conflict', label: 'Conflict Atlas', icon: AlertTriangle },
]

export default function Sidebar() {
  const repoPath = useAppStore((s) => s.repoPath)
  const repoName = useAppStore((s) => s.repoName)
  const currentBranch = useAppStore((s) => s.currentBranch)
  const files = useAppStore((s) => s.files)
  const activeView = useAppStore((s) => s.activeView)
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed)
  const setActiveView = useAppStore((s) => s.setActiveView)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const openRepo = useAppStore((s) => s.openRepo)

  const handleOpenRepo = async () => {
    const result = await window.api.repo.openDialog()
    if (result && !result.error) {
      openRepo(result)
    }
  }

  return (
    <div className={`sidebar${sidebarCollapsed ? ' collapsed' : ''}`}>
      {/* Header */}
      <div className="sidebar-header">
        {!sidebarCollapsed && <span className="sidebar-brand">ParallelGit</span>}
        <button
          className="btn btn-ghost btn-icon-sm"
          onClick={toggleSidebar}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      {/* Repo info */}
      {repoPath && !sidebarCollapsed && (
        <div className="px-3 pt-3 pb-1">
          <div className="card" style={{ padding: '10px 12px' }}>
            <div
              className="truncate"
              style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)', marginBottom: 4 }}
            >
              {repoName}
            </div>
            <div className="flex items-center gap-1.5" style={{ fontSize: 11, color: 'var(--text-3)' }}>
              <GitBranch size={12} style={{ color: 'var(--accent)' }} />
              <span className="truncate">{currentBranch}</span>
            </div>
            <div className="flex items-center gap-1.5 mt-1" style={{ fontSize: 11, color: 'var(--text-4)' }}>
              <FileCode2 size={12} />
              <span>{files.length} files</span>
            </div>
          </div>
        </div>
      )}

      {/* Section label */}
      <div className="sidebar-section-label">Views</div>

      {/* Nav items */}
      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = activeView === item.id
          return (
            <button
              key={item.id}
              className={`snav-btn${isActive ? ' active' : ''}`}
              onClick={() => setActiveView(item.id)}
              disabled={!repoPath}
              title={sidebarCollapsed ? item.label : undefined}
            >
              <span className="snav-icon">
                <Icon size={16} />
              </span>
              <span className="snav-label">{item.label}</span>
            </button>
          )
        })}

        <div className="divider" style={{ margin: '4px 12px' }} />

        <button
          className={`snav-btn${activeView === 'settings' ? ' active' : ''}`}
          onClick={() => setActiveView('settings')}
          title={sidebarCollapsed ? 'Settings' : undefined}
        >
          <span className="snav-icon">
            <Settings size={16} />
          </span>
          <span className="snav-label">Settings</span>
        </button>
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        <button
          className="btn btn-secondary btn-sm"
          style={{ width: sidebarCollapsed ? 32 : '100%', padding: sidebarCollapsed ? 0 : undefined }}
          onClick={handleOpenRepo}
          title="Open Repository"
        >
          <FolderOpen size={14} />
          {!sidebarCollapsed && <span>Open Repository</span>}
        </button>
      </div>
    </div>
  )
}
