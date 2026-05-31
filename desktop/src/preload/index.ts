import { contextBridge, ipcRenderer } from 'electron'

const api = {
  repo: {
    open: (path: string) => ipcRenderer.invoke('repo:open', path),
    openDialog: () => ipcRenderer.invoke('repo:openDialog'),
    files: (repoPath: string) => ipcRenderer.invoke('repo:files', repoPath)
  },
  branches: {
    list: (repoPath: string) => ipcRenderer.invoke('branches:list', repoPath)
  },
  git: {
    fetch: (repoPath: string) => ipcRenderer.invoke('git:fetch', repoPath)
  },
  diff: {
    compute: (params: { repoPath: string; file: string; branches: string[] }) =>
      ipcRenderer.invoke('diff:compute', params)
  },
  drift: {
    scan: (params: { repoPath: string; base: string; branches: string[] }) =>
      ipcRenderer.invoke('drift:scan', params)
  },
  conflict: {
    predict: (params: { repoPath: string; source: string; target: string }) =>
      ipcRenderer.invoke('conflict:predict', params),
    predictRebase: (params: { repoPath: string; source: string; target: string }) =>
      ipcRenderer.invoke('conflict:predictRebase', params)
  },
  patch: {
    preview: (params: any) => ipcRenderer.invoke('patch:preview', params),
    apply: (params: any) => ipcRenderer.invoke('patch:apply', params)
  },
  history: {
    scrub: (params: any) => ipcRenderer.invoke('history:scrub', params)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type ElectronAPI = typeof api
