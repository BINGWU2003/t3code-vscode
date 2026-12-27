import type { ConnectState } from '../src/connectPage'
import type { ComposerReferencePayload } from '../src/editorReference'

export interface Settings {
  folders: string[]
  fileOpenMode: 'preview' | 'vscode' | 'workspace'
  autoOpenWorkspace: 'never' | 'prompt' | 'always'
}

export interface Candidate {
  id: string
  title: string
  root: string
}

export interface DiffPayload {
  root: string
  oldPath: string
  path: string
  before: string
  after: string
}

// The bridge is for complete text snapshots only. Validate on both sides.
export function validDiff(d: any): d is DiffPayload {
  const name = (s: unknown) => typeof s === 'string' && s.length > 0 && s.length <= 4096 && !/[\0\r\n]/.test(s)
  return name(d?.root) && name(d.oldPath) && name(d.path)
    && typeof d.before === 'string' && typeof d.after === 'string'
    && d.before.length + d.after.length <= 2_000_000
    && !d.before.includes('\0') && !d.after.includes('\0')
}

export interface Methods {
  openDiff: [DiffPayload, boolean]
  pair: [string, string]
  openFile: [{ path: string, root?: string | null, workspaceOnly?: boolean }, boolean]
  openQuote: [{ id: string, snippet: string }, boolean]
  chooseWorkspace: [{ folder: string, candidates: Candidate[] }, string | null]
}

type Request = {
  [K in keyof Methods]: { kind: 'request', id: string, method: K, args: Methods[K][0] }
}[keyof Methods]

export type ViewEvent = { kind: 'event' } & (
  | { type: 'ready' | 'activity' | 'retry' | 'reload' | 'openSettings' }
  | { type: 'composerReady', ready: boolean }
  | { type: 'openExternal', url: string }
)

export type HostEvent = { kind: 'event', channel: string } & (
  | { type: 'start', origin: string, environmentId: string, token: string | null, local: boolean, settings: Settings }
  | { type: 'settings', settings: Settings }
  | { type: 'status', state: ConnectState }
)

export function parseMessage(data: any, channel: string): Request | ViewEvent | null {
  if (!data || data.channel !== channel)
    return null
  if (data.kind === 'event') {
    switch (data.type) {
      case 'ready': case 'activity': case 'retry': case 'reload': case 'openSettings': return data
      case 'composerReady': return typeof data.ready === 'boolean' ? data : null
      case 'openExternal': return typeof data.url === 'string' ? data : null
    }
  }
  if (data.kind !== 'request' || typeof data.id !== 'string' || !data.id)
    return null
  const a = data.args
  switch (data.method) {
    case 'pair': return typeof a === 'string' ? data : null
    case 'openQuote': return typeof a?.id === 'string' && a.id.startsWith('vscode-') && typeof a.snippet === 'string' ? data : null
    case 'openDiff': return validDiff(a) ? data : null
    case 'openFile': return typeof a?.path === 'string' && (a.workspaceOnly === undefined || typeof a.workspaceOnly === 'boolean') && (a.root == null || typeof a.root === 'string') ? data : null
    case 'chooseWorkspace': return typeof a?.folder === 'string' && Array.isArray(a.candidates)
      && a.candidates.every((c: Candidate) => typeof c?.id === 'string' && typeof c.title === 'string' && typeof c.root === 'string')
      ? data
      : null
    default: return null
  }
}

export interface ViewMethods {
  insert: [ComposerReferencePayload & { id?: string }, boolean]
  addProject: [{ version: 1, type: 'open-workspace', platform: string, workspaceRoot: string }, boolean]
}

export function parseViewRequest(data: any, channel: string) {
  if (data?.channel !== channel || data.kind !== 'request' || typeof data.id !== 'string' || !data.id)
    return null
  const a = data.args
  if (data.method === 'addProject' && a?.version === 1 && a.type === 'open-workspace'
    && typeof a.platform === 'string' && typeof a.workspaceRoot === 'string' && a.workspaceRoot) {
    return { method: 'addProject' as const, id: data.id, args: a as ViewMethods['addProject'][0] }
  }
  if (data.method !== 'insert')
    return null
  const file = (f: any) => typeof f?.fsPath === 'string' && typeof f.relativePath === 'string'
  const position = (p: any) => Number.isSafeInteger(p?.line) && p.line >= 0 && Number.isSafeInteger(p.character) && p.character >= 0
  const files = a?.kind === 'file' && Array.isArray(a.files) && a.files.length && a.files.every(file)
  const quote = a?.kind === 'quote' && file(a) && typeof a.code === 'string' && (a.id === undefined || typeof a.id === 'string')
    && position(a.range?.start) && position(a.range.end) && Number.isSafeInteger(a.startLine) && a.startLine > 0
    && Number.isSafeInteger(a.endLine) && a.endLine >= a.startLine
  if (files || quote) {
    return { method: 'insert' as const, id: data.id, args: a as ViewMethods['insert'][0] }
  }
  return null
}

export function normalizeFileMode(mode: unknown): Settings['fileOpenMode'] {
  return mode === 'preview' ? 'preview' : mode === 'vscode' ? 'vscode' : 'workspace'
}

function validSettings(data: any): data is Settings {
  return Array.isArray(data?.folders) && data.folders.every((f: unknown) => typeof f === 'string')
    && ['workspace', 'preview', 'vscode'].includes(data.fileOpenMode)
    && ['prompt', 'always', 'never'].includes(data.autoOpenWorkspace)
}

export function validHostEvent(data: any, channel: string): data is HostEvent {
  if (data?.kind !== 'event' || data.channel !== channel)
    return false
  switch (data.type) {
    case 'settings': return validSettings(data.settings)
    case 'status': return ['searching', 'offline', 'error'].includes(data.state?.mode)
      && (data.state.customUrl === undefined || typeof data.state.customUrl === 'string')
      && (data.state.error === undefined || typeof data.state.error === 'string')
    case 'start': return typeof data.origin === 'string' && /^https?:\/\//.test(data.origin)
      && typeof data.environmentId === 'string' && typeof data.local === 'boolean'
      && (data.token === null || typeof data.token === 'string') && validSettings(data.settings)
    default: return false
  }
}
