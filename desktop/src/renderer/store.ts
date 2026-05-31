import { create } from 'zustand'

export interface Tab {
  id: string
  file: string
  branch: string
}

export interface Toast {
  id: string
  type: 'success' | 'error' | 'info' | 'warn'
  message: string
}

export type ViewId = 'lineage' | 'drift' | 'conflict' | 'settings'

interface AppState {
  // Repo
  repoPath: string | null
  repoName: string | null
  branches: string[]
  files: string[]
  selectedBranches: string[]
  selectedFile: string | null
  baseBranch: string | null
  currentBranch: string | null

  // UI chrome
  activeView: ViewId
  sidebarCollapsed: boolean
  commandPaletteOpen: boolean

  // Toasts
  toasts: Toast[]

  // Actions — repo
  openRepo: (result: { path: string; branches: string[]; files?: string[]; currentBranch?: string }) => void
  setBranches: (branches: string[]) => void
  setFiles: (files: string[]) => void
  setSelectedBranches: (branches: string[]) => void
  setSelectedFile: (file: string | null) => void
  setBaseBranch: (branch: string) => void
  reset: () => void

  // Actions — UI
  setActiveView: (view: ViewId) => void
  toggleSidebar: () => void
  setCommandPaletteOpen: (open: boolean) => void

  // Actions — toasts
  addToast: (type: Toast['type'], message: string) => void
  removeToast: (id: string) => void
}

let toastId = 0

export const useAppStore = create<AppState>((set, get) => ({
  repoPath: null,
  repoName: null,
  branches: [],
  files: [],
  selectedBranches: [],
  selectedFile: null,
  baseBranch: null,
  currentBranch: null,

  activeView: 'lineage',
  sidebarCollapsed: false,
  commandPaletteOpen: false,

  toasts: [],

  openRepo: (result) => {
    const name = result.path.split('/').pop() || result.path
    set({
      repoPath: result.path,
      repoName: name,
      branches: result.branches,
      files: result.files || [],
      baseBranch: result.branches[0] || null,
      currentBranch: result.currentBranch || result.branches[0] || null,
      selectedBranches: [],
      selectedFile: null,
      activeView: 'lineage',
    })
    // Auto-fetch in background to get latest remote branches
    window.api.git.fetch(result.path).then((res: any) => {
      if (res?.success && res.branches?.length > 0) {
        set({ branches: res.branches })
      }
    }).catch(() => {})
  },

  setBranches: (branches) => set({ branches, baseBranch: branches[0] || null }),
  setFiles: (files) => set({ files }),
  setSelectedBranches: (branches) => set({ selectedBranches: branches }),
  setSelectedFile: (file) => set({ selectedFile: file }),
  setBaseBranch: (branch) => set({ baseBranch: branch }),
  reset: () =>
    set({
      repoPath: null, repoName: null, branches: [], files: [],
      selectedBranches: [], selectedFile: null, baseBranch: null, currentBranch: null,
    }),

  setActiveView: (view) => set({ activeView: view }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  addToast: (type, message) => {
    const id = `toast-${++toastId}`
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }))
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }, 4000)
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
