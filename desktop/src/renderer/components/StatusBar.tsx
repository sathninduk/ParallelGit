import { GitBranch } from 'lucide-react'
import { useAppStore } from '../store'

export default function StatusBar() {
  const repoName = useAppStore((s) => s.repoName)
  const currentBranch = useAppStore((s) => s.currentBranch)
  const branches = useAppStore((s) => s.branches)
  const selectedFile = useAppStore((s) => s.selectedFile)
  const selectedBranches = useAppStore((s) => s.selectedBranches)

  const truncatedFile =
    selectedFile && selectedFile.length > 40
      ? '...' + selectedFile.slice(-37)
      : selectedFile

  return (
    <div className="statusbar">
      {/* Left section */}
      <div className="statusbar-section">
        <span className="statusbar-dot" />
        <span>{repoName || 'No repository'}</span>
      </div>

      {currentBranch && (
        <div className="statusbar-section">
          <GitBranch size={12} />
          <span>{currentBranch}</span>
        </div>
      )}

      <div className="statusbar-spacer" />

      {/* Right section */}
      {branches.length > 0 && (
        <div className="statusbar-section">
          <span>{branches.length} branches</span>
        </div>
      )}

      {truncatedFile && (
        <div className="statusbar-section">
          <span className="mono" style={{ fontSize: 11 }}>
            {truncatedFile}
          </span>
        </div>
      )}

      {selectedBranches.length > 0 && (
        <div className="statusbar-section">
          <span>{selectedBranches.length} selected</span>
        </div>
      )}
    </div>
  )
}
