import { FolderOpen, GitBranch, BarChart3, AlertTriangle } from 'lucide-react'
import { useAppStore } from '../store'

export default function WelcomeView() {
  const openRepo = useAppStore((s) => s.openRepo)

  const handleOpen = async () => {
    const result = await window.api.repo.openDialog()
    if (result && !result.error) {
      openRepo(result)
    }
  }

  return (
    <div className="welcome dot-grid">
      <h1 className="welcome-brand">ParallelGit</h1>
      <p className="welcome-sub">
        Multi-branch code visualization and conflict intelligence
      </p>

      <button className="btn btn-primary" style={{ padding: '10px 24px', fontSize: 14 }} onClick={handleOpen}>
        <FolderOpen size={18} />
        Open a Repository
      </button>

      <div className="welcome-features">
        <div className="welcome-feature">
          <GitBranch size={24} style={{ color: 'var(--accent)' }} />
          <span style={{ fontWeight: 500, color: 'var(--text-2)' }}>Lineage View</span>
          <span style={{ fontSize: 11, color: 'var(--text-4)', textAlign: 'center' }}>
            Compare N branches side-by-side
          </span>
        </div>

        <div className="welcome-feature">
          <BarChart3 size={24} style={{ color: 'var(--fuchsia)' }} />
          <span style={{ fontWeight: 500, color: 'var(--text-2)' }}>Drift Dashboard</span>
          <span style={{ fontSize: 11, color: 'var(--text-4)', textAlign: 'center' }}>
            Track divergence across branches
          </span>
        </div>

        <div className="welcome-feature">
          <AlertTriangle size={24} style={{ color: 'var(--amber)' }} />
          <span style={{ fontWeight: 500, color: 'var(--text-2)' }}>Conflict Atlas</span>
          <span style={{ fontSize: 11, color: 'var(--text-4)', textAlign: 'center' }}>
            Preview merge &amp; rebase conflicts
          </span>
        </div>
      </div>

      <p style={{ fontSize: 12, color: 'var(--text-4)', marginTop: 12 }}>
        Tip: Press{' '}
        <span className="mono" style={{ color: 'var(--text-3)' }}>
          {'\u2318'}+Shift+P
        </span>{' '}
        for command palette
      </p>
    </div>
  )
}
