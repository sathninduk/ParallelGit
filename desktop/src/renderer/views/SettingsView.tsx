import { useState } from 'react'
import { Settings } from 'lucide-react'

export default function SettingsView() {
  const [sidebarDefault, setSidebarDefault] = useState(false)
  const [fontSize, setFontSize] = useState(13)
  const [wordWrap, setWordWrap] = useState(true)
  const [minimap, setMinimap] = useState(true)
  const [lineNumbers, setLineNumbers] = useState(true)

  return (
    <div className="panel">
      <div className="panel-header">
        <div className="panel-title">
          <Settings size={16} style={{ color: 'var(--accent)' }} />
          Settings
        </div>
      </div>

      <div className="panel-body-padded">
        <div style={{ maxWidth: 640 }}>
          {/* General */}
          <div className="settings-section">
            <div className="settings-section-title">General</div>
            <div className="settings-row">
              <div>
                <div className="settings-row-label">Sidebar collapsed by default</div>
                <div className="settings-row-hint">Start with the sidebar minimised</div>
              </div>
              <div className="segmented">
                <button
                  className={`segmented-btn${!sidebarDefault ? ' active' : ''}`}
                  onClick={() => setSidebarDefault(false)}
                >
                  Expanded
                </button>
                <button
                  className={`segmented-btn${sidebarDefault ? ' active' : ''}`}
                  onClick={() => setSidebarDefault(true)}
                >
                  Collapsed
                </button>
              </div>
            </div>
          </div>

          {/* Appearance */}
          <div className="settings-section">
            <div className="settings-section-title">Appearance</div>
            <div className="settings-row">
              <div>
                <div className="settings-row-label">Theme</div>
                <div className="settings-row-hint">Theme support coming soon</div>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-4)' }}>Dark (default)</span>
            </div>
          </div>

          {/* Editor */}
          <div className="settings-section">
            <div className="settings-section-title">Editor</div>

            <div className="settings-row">
              <div>
                <div className="settings-row-label">Font size</div>
                <div className="settings-row-hint">Editor font size in pixels</div>
              </div>
              <input
                type="number"
                className="input"
                style={{ width: 72 }}
                min={8}
                max={32}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
            </div>

            <div className="settings-row">
              <div>
                <div className="settings-row-label">Word wrap</div>
                <div className="settings-row-hint">Wrap long lines in the editor</div>
              </div>
              <div className="segmented">
                <button
                  className={`segmented-btn${wordWrap ? ' active' : ''}`}
                  onClick={() => setWordWrap(true)}
                >
                  On
                </button>
                <button
                  className={`segmented-btn${!wordWrap ? ' active' : ''}`}
                  onClick={() => setWordWrap(false)}
                >
                  Off
                </button>
              </div>
            </div>

            <div className="settings-row">
              <div>
                <div className="settings-row-label">Minimap</div>
                <div className="settings-row-hint">Show code minimap on the side</div>
              </div>
              <div className="segmented">
                <button
                  className={`segmented-btn${minimap ? ' active' : ''}`}
                  onClick={() => setMinimap(true)}
                >
                  On
                </button>
                <button
                  className={`segmented-btn${!minimap ? ' active' : ''}`}
                  onClick={() => setMinimap(false)}
                >
                  Off
                </button>
              </div>
            </div>

            <div className="settings-row">
              <div>
                <div className="settings-row-label">Line numbers</div>
                <div className="settings-row-hint">Display line numbers in the gutter</div>
              </div>
              <div className="segmented">
                <button
                  className={`segmented-btn${lineNumbers ? ' active' : ''}`}
                  onClick={() => setLineNumbers(true)}
                >
                  On
                </button>
                <button
                  className={`segmented-btn${!lineNumbers ? ' active' : ''}`}
                  onClick={() => setLineNumbers(false)}
                >
                  Off
                </button>
              </div>
            </div>
          </div>

          {/* About */}
          <div className="settings-section">
            <div className="settings-section-title">About</div>
            <div className="settings-row">
              <div className="settings-row-label">ParallelGit Desktop</div>
              <span style={{ fontSize: 12, color: 'var(--text-3)' }}>v0.1.0</span>
            </div>
            <div className="settings-row">
              <div className="settings-row-label">Source</div>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  textUnderlineOffset: 2,
                }}
              >
                View on GitHub
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
