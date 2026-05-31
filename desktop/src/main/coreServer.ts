import { spawn, ChildProcess } from 'child_process'
import { app } from 'electron'
import path from 'path'

export class CoreServer {
  private proc: ChildProcess | null = null
  private nextId = 1
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()
  private buffer = ''

  start(): void {
    const binaryName = process.platform === 'win32' ? 'parallelgit-core.exe' : 'parallelgit-core'
    const binaryPath = app.isPackaged
      ? path.join(process.resourcesPath, 'bin', binaryName)
      : path.join(__dirname, '../../../dist', binaryName)

    try {
      this.proc = spawn(binaryPath, [], { stdio: ['pipe', 'pipe', 'pipe'] })

      this.proc.stdout!.on('data', (data: Buffer) => this.onData(data))
      this.proc.stderr!.on('data', (data: Buffer) => {
        console.error('[core]', data.toString())
      })
      this.proc.on('error', (err) => {
        console.warn('[core] failed to start:', err.message)
        this.proc = null
      })
      this.proc.on('exit', (code) => {
        console.warn('[core] exited with code', code)
        this.proc = null
      })
    } catch (err) {
      console.warn('[core] binary not found, running without Go backend')
      this.proc = null
    }
  }

  async call<T>(method: string, params: unknown): Promise<T> {
    if (!this.proc) throw new Error('core server not running')
    const id = this.nextId++
    const req = { jsonrpc: '2.0', id, method, params }
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.proc!.stdin!.write(JSON.stringify(req) + '\n')
    })
  }

  private onData(data: Buffer): void {
    this.buffer += data.toString()
    let newlineIdx: number
    while ((newlineIdx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newlineIdx)
      this.buffer = this.buffer.slice(newlineIdx + 1)
      if (!line.trim()) continue
      try {
        const resp = JSON.parse(line)
        const pending = this.pending.get(resp.id)
        if (!pending) continue
        this.pending.delete(resp.id)
        if (resp.error) pending.reject(new Error(resp.error.message))
        else pending.resolve(resp.result)
      } catch (e) {
        console.error('[core] bad response:', line, e)
      }
    }
  }

  stop(): void {
    this.proc?.kill()
    this.proc = null
  }
}
