export interface RepoInfo {
  id: string
  path: string
  branches: string[]
}

export interface DiffResult {
  file: string
  branches: string[]
  segments: DiffSegment[]
}

export interface DiffSegment {
  type: 'shared' | 'divergent'
  startLine: number
  endLine: number
  content: string
  variants?: BranchVariant[]
}

export interface BranchVariant {
  branch: string
  content: string
  startLine: number
  endLine: number
}

export interface DriftReport {
  baseBranch: string
  branches: string[]
  files: DriftFileReport[]
  generatedAt: string
}

export interface DriftFileReport {
  path: string
  rotScore: number
  perBranch: Record<string, BranchDriftDetail>
}

export interface BranchDriftDetail {
  divergingLines: number
  firstDivergenceDate: string
  daysSinceDivergence: number
}

export interface ConflictReport {
  source: string
  target: string
  cleanFiles: number
  conflictFiles: FileConflict[]
}

export interface FileConflict {
  path: string
  hunkCount: number
  complexity: 'trivial' | 'moderate' | 'complex' | 'very complex'
}

export interface PatchPreviewResult {
  file: string
  branches: PatchBranchResult[]
}

export interface PatchBranchResult {
  branch: string
  status: 'clean' | 'fuzzy' | 'conflict'
  fuzzScore?: number
  patch?: string
}

export interface PatchApplyResult {
  transactionId: string
  results: PatchBranchResult[]
  rolledBack: boolean
}
