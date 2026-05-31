import { ipcMain, dialog } from 'electron'
import { execFile } from 'child_process'
import { existsSync } from 'fs'
import path from 'path'
import { CoreServer } from './coreServer'

function gitAsync(repoPath: string, args: string[], timeout = 10000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: repoPath, encoding: 'utf-8', timeout }, (err, stdout, stderr) => {
      if (err) {
        const e = err as any
        e.stdout = stdout
        e.stderr = stderr
        reject(e)
      } else {
        resolve((stdout || '').trim())
      }
    })
  })
}

/** Run git and return { code, stdout, stderr } without throwing on non-zero exit */
function gitRaw(repoPath: string, args: string[], timeout = 10000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: repoPath, encoding: 'utf-8', timeout }, (err, stdout, stderr) => {
      const code = (err as any)?.code ?? (err ? 1 : 0)
      resolve({ code, stdout: stdout || '', stderr: stderr || '' })
    })
  })
}

async function gitBranches(repoPath: string): Promise<string[]> {
  try {
    const out = await gitAsync(repoPath, ['branch', '-a', '--format=%(refname:short)'])
    const all = out.split('\n')
      .map((b) => b.replace(/"/g, '').trim())
      .filter(Boolean)
      .filter((b) => !b.endsWith('/HEAD'))
    // Collect local branch names
    const local = new Set(all.filter((b) => !b.startsWith('origin/')))
    // Add remote branches that don't have a local counterpart
    const result = [...local]
    for (const b of all) {
      if (b.startsWith('origin/')) {
        const short = b.replace(/^origin\//, '')
        if (!local.has(short)) {
          result.push(b)
        }
      }
    }
    return result
  } catch {
    return []
  }
}

async function gitTrackedFiles(repoPath: string): Promise<string[]> {
  try {
    const out = await gitAsync(repoPath, ['ls-files'])
    return out.split('\n').filter(Boolean)
  } catch {
    return []
  }
}

function isGitRepo(dirPath: string): boolean {
  return existsSync(path.join(dirPath, '.git'))
}

async function getMergeBase(repoPath: string, a: string, b: string): Promise<string> {
  try {
    return await gitAsync(repoPath, ['merge-base', a, b])
  } catch {
    return ''
  }
}

async function countChangedFiles(repoPath: string, source: string, target: string): Promise<number> {
  try {
    const mergeBase = await getMergeBase(repoPath, source, target)
    if (!mergeBase) return 0
    const output = await gitAsync(repoPath, ['diff', '--name-only', `${mergeBase}...${source}`], 15000)
    const sourceFiles = new Set(output.split('\n').filter(Boolean))
    const output2 = await gitAsync(repoPath, ['diff', '--name-only', `${mergeBase}...${target}`], 15000)
    output2.split('\n').filter(Boolean).forEach((f) => sourceFiles.add(f))
    return sourceFiles.size
  } catch {
    return 0
  }
}

function parseConflictLines(output: string): { path: string; hunk_count: number; complexity: string }[] {
  const files: { path: string; hunk_count: number; complexity: string }[] = []
  const seen = new Set<string>()

  for (const line of output.split('\n')) {
    // Match: CONFLICT (content): Merge conflict in <path>
    // Match: CONFLICT (modify/delete): <path> deleted in ... and modified in ...
    // Match: CONFLICT (add/add): Merge conflict in <path>
    let filePath: string | null = null

    const contentMatch = line.match(/CONFLICT \([^)]+\):\s*Merge conflict in\s+(.+)/)
    if (contentMatch) {
      filePath = contentMatch[1].trim()
    }

    if (!filePath) {
      const modDelMatch = line.match(/CONFLICT \([^)]+\):\s*(.+?)\s+deleted in/)
      if (modDelMatch) {
        filePath = modDelMatch[1].trim()
      }
    }

    if (!filePath) {
      const genericMatch = line.match(/CONFLICT \([^)]+\).*?(?:in\s+)(.+?)(?:\s+in\s+|\s*$)/)
      if (genericMatch) {
        filePath = genericMatch[1].trim()
      }
    }

    if (filePath && !seen.has(filePath)) {
      seen.add(filePath)
      files.push({ path: filePath, hunk_count: 1, complexity: 'moderate' })
    }
  }

  return files
}

async function predictConflicts(
  repoPath: string,
  source: string,
  target: string
): Promise<{ clean_files: number; conflict_files: { path: string; hunk_count: number; complexity: string }[] }> {
  // Use merge-tree --write-tree (Git 2.38+) — captures conflicts via exit code + messages
  const result = await gitRaw(repoPath, ['merge-tree', '--write-tree', target, source], 30000)
  const output = result.stdout + '\n' + result.stderr

  const changedFiles = await countChangedFiles(repoPath, source, target)

  if (result.code === 0) {
    // Clean merge
    return { clean_files: changedFiles, conflict_files: [] }
  }

  // Non-zero exit = conflicts — parse CONFLICT lines from output
  const conflictFiles = parseConflictLines(output)

  // If we found no files from CONFLICT lines, try counting from the informational messages
  if (conflictFiles.length === 0) {
    // Fallback: try old-style merge-tree for more detailed output
    const mergeBase = await getMergeBase(repoPath, source, target)
    if (mergeBase) {
      const oldResult = await gitRaw(repoPath, ['merge-tree', mergeBase, target, source], 30000)
      const oldOutput = oldResult.stdout
      // Parse for conflict markers in old-style output
      let currentFile: string | null = null
      let hunkCount = 0
      const seen = new Set<string>()

      for (const line of oldOutput.split('\n')) {
        const diffMatch = line.match(/^diff --git a\/(.+) b\//)
        if (diffMatch) {
          if (currentFile && hunkCount > 0 && !seen.has(currentFile)) {
            seen.add(currentFile)
            conflictFiles.push({
              path: currentFile,
              hunk_count: hunkCount,
              complexity: hunkCount <= 1 ? 'trivial' : hunkCount <= 3 ? 'moderate' : hunkCount <= 6 ? 'complex' : 'very complex'
            })
          }
          currentFile = diffMatch[1]
          hunkCount = 0
        }
        if (line.startsWith('<<<<<<<') || line.startsWith('+<<<<<<<')) hunkCount++
      }
      if (currentFile && hunkCount > 0 && !seen.has(currentFile)) {
        conflictFiles.push({
          path: currentFile,
          hunk_count: hunkCount,
          complexity: hunkCount <= 1 ? 'trivial' : hunkCount <= 3 ? 'moderate' : hunkCount <= 6 ? 'complex' : 'very complex'
        })
      }
    }
  }

  // If STILL no conflict files but exit code was non-zero, report at least 1 conflict
  if (conflictFiles.length === 0) {
    conflictFiles.push({ path: '(unknown — check manually)', hunk_count: 1, complexity: 'moderate' })
  }

  const cleanCount = Math.max(0, changedFiles - conflictFiles.length)
  return { clean_files: cleanCount, conflict_files: conflictFiles }
}

async function scanDrift(
  repoPath: string,
  base: string,
  branches: string[]
): Promise<{ base_branch: string; branches: string[]; files: any[] }> {
  const fileMap = new Map<string, any>()

  for (const branch of branches) {
    try {
      const mergeBase = await getMergeBase(repoPath, base, branch)
      if (!mergeBase) continue

      const diffOutput = await gitAsync(repoPath, ['diff', '--numstat', `${mergeBase}...${branch}`], 15000)
      for (const line of diffOutput.split('\n')) {
        if (!line.trim()) continue
        const parts = line.split('\t')
        if (parts.length < 3) continue
        const added = parseInt(parts[0]) || 0
        const removed = parseInt(parts[1]) || 0
        const filePath = parts[2]
        const divergingLines = added + removed

        if (!fileMap.has(filePath)) {
          fileMap.set(filePath, { path: filePath, rot_score: 0, per_branch: {} })
        }

        fileMap.get(filePath)!.per_branch[branch] = {
          diverging_lines: divergingLines,
        }
      }
    } catch {
      continue
    }
  }

  const files = Array.from(fileMap.values()).map((f) => {
    const branchDetails = Object.values(f.per_branch) as any[]
    const totalDivergence = branchDetails.reduce((sum: number, d: any) => sum + d.diverging_lines, 0)
    const branchCount = branchDetails.length
    f.rot_score = Math.round((totalDivergence * branchCount) / 10) / 10
    return f
  })

  files.sort((a, b) => b.rot_score - a.rot_score)

  return { base_branch: base, branches, files }
}

interface ConflictFile {
  path: string
  hunk_count: number
  complexity: string
}

interface RebaseCommit {
  sha: string
  short_sha: string
  subject: string
  status: 'clean' | 'conflict'
  conflict_files: ConflictFile[]
}

async function predictRebaseConflicts(
  repoPath: string,
  source: string,
  target: string
): Promise<{ commits: RebaseCommit[]; total_commits: number; conflict_commits: number; all_conflict_files: ConflictFile[] }> {
  let commitList: string[] = []
  try {
    const log = await gitAsync(repoPath, ['log', '--reverse', '--format=%H', `${target}..${source}`], 15000)
    commitList = log.split('\n').filter(Boolean)
  } catch {
    return { commits: [], total_commits: 0, conflict_commits: 0, all_conflict_files: [] }
  }

  const commits: RebaseCommit[] = []
  const allConflictFilesMap = new Map<string, ConflictFile>()

  for (const sha of commitList) {
    let subject = ''
    try { subject = await gitAsync(repoPath, ['log', '-1', '--format=%s', sha]) } catch {}

    // Simulate cherry-pick via merge-tree --write-tree
    // For a cherry-pick of commit C onto target T:
    //   base = C's parent, ours = T, theirs = C
    let parentSha = ''
    try { parentSha = await gitAsync(repoPath, ['rev-parse', `${sha}^`]) } catch {}

    if (!parentSha) {
      commits.push({ sha, short_sha: sha.slice(0, 7), subject, status: 'clean', conflict_files: [] })
      continue
    }

    // merge-tree --write-tree uses 3-way merge: exit 0 = clean, non-zero = conflicts
    const result = await gitRaw(repoPath, ['merge-tree', '--write-tree', '--merge-base', parentSha, target, sha], 15000)
    const output = result.stdout + '\n' + result.stderr

    let conflictFiles: ConflictFile[] = []
    if (result.code !== 0) {
      conflictFiles = parseConflictLines(output)
      // Fallback if CONFLICT lines not found
      if (conflictFiles.length === 0) {
        conflictFiles.push({ path: '(check manually)', hunk_count: 1, complexity: 'moderate' })
      }
    }

    if (conflictFiles.length > 0) {
      for (const f of conflictFiles) {
        if (!allConflictFilesMap.has(f.path)) {
          allConflictFilesMap.set(f.path, { ...f })
        } else {
          const existing = allConflictFilesMap.get(f.path)!
          existing.hunk_count += f.hunk_count
          const h = existing.hunk_count
          existing.complexity = h <= 1 ? 'trivial' : h <= 3 ? 'moderate' : h <= 6 ? 'complex' : 'very complex'
        }
      }
    }

    commits.push({
      sha,
      short_sha: sha.slice(0, 7),
      subject,
      status: conflictFiles.length > 0 ? 'conflict' : 'clean',
      conflict_files: conflictFiles
    })
  }

  const conflictCommits = commits.filter((c) => c.status === 'conflict').length
  return {
    commits,
    total_commits: commits.length,
    conflict_commits: conflictCommits,
    all_conflict_files: Array.from(allConflictFilesMap.values())
  }
}

export function setupIPC(core: CoreServer): void {
  ipcMain.handle('repo:open', async (_event, repoPath: string) => {
    if (!isGitRepo(repoPath)) {
      return { error: 'Not a git repository' }
    }
    const branches = await gitBranches(repoPath)
    const files = await gitTrackedFiles(repoPath)
    return { path: repoPath, branches, files }
  })

  ipcMain.handle('repo:openDialog', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Open Git Repository'
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const repoPath = result.filePaths[0]
    if (!isGitRepo(repoPath)) {
      return { error: 'Not a git repository', path: repoPath }
    }
    const branches = await gitBranches(repoPath)
    const files = await gitTrackedFiles(repoPath)
    return { path: repoPath, branches, files }
  })

  ipcMain.handle('branches:list', async (_event, repoPath: string) => {
    return { branches: await gitBranches(repoPath) }
  })

  ipcMain.handle('git:fetch', async (_event, repoPath: string) => {
    try {
      await gitAsync(repoPath, ['fetch', '--all', '--prune'], 30000)
      const branches = await gitBranches(repoPath)
      return { success: true, branches }
    } catch (err: any) {
      return { success: false, branches: [], error: err.message || 'Fetch failed' }
    }
  })

  ipcMain.handle('repo:files', async (_event, repoPath: string) => {
    return { files: await gitTrackedFiles(repoPath) }
  })

  ipcMain.handle('diff:compute', async (_event, params: { repoPath: string; file: string; branches: string[] }) => {
    const variants = await Promise.all(
      params.branches.map(async (branch) => {
        try {
          const content = await gitAsync(params.repoPath, ['show', `${branch}:${params.file}`], 5000)
          return { branch, content, error: null }
        } catch {
          return { branch, content: '', error: 'File not found on this branch' }
        }
      })
    )
    return { file: params.file, branches: params.branches, variants }
  })

  ipcMain.handle('drift:scan', async (_event, params: { repoPath: string; base: string; branches: string[] }) => {
    return scanDrift(params.repoPath, params.base, params.branches)
  })

  ipcMain.handle('conflict:predict', async (_event, params: { repoPath: string; source: string; target: string }) => {
    return predictConflicts(params.repoPath, params.source, params.target)
  })

  ipcMain.handle('conflict:predictRebase', async (_event, params: { repoPath: string; source: string; target: string }) => {
    return predictRebaseConflicts(params.repoPath, params.source, params.target)
  })

  ipcMain.handle('patch:preview', async (_event, params: any) => {
    try {
      return await core.call('patch.preview', params)
    } catch {
      return { file: '', branches: [] }
    }
  })

  ipcMain.handle('patch:apply', async (_event, params: any) => {
    try {
      return await core.call('patch.apply', params)
    } catch {
      return { transaction_id: '', results: [], rolled_back: false }
    }
  })

  ipcMain.handle('history:scrub', async (_event, params: any) => {
    try {
      return await core.call('history.scrub', params)
    } catch {
      return { entries: [] }
    }
  })
}
