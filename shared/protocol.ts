export type ConnectMode = 'searching' | 'offline' | 'error'

export interface ConnectState {
  mode: ConnectMode
  customUrl?: string
  error?: string
}

export interface EditorPositionLike {
  readonly line: number
  readonly character: number
}

export interface FileReferenceTarget {
  readonly fsPath: string
  readonly relativePath: string
}

export type ComposerReferencePayload
  = | {
    readonly kind: 'file'
    readonly files: readonly FileReferenceTarget[]
  }
  | {
    readonly kind: 'quote'
    readonly range: { start: EditorPositionLike, end: EditorPositionLike }
    readonly fsPath: string
    readonly relativePath: string
    readonly startLine: number
    readonly endLine: number
    readonly code: string
  }

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function optionalText(value: unknown) {
  return value === undefined || typeof value === 'string'
}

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
export function validDiff(d: unknown): d is DiffPayload {
  const name = (s: unknown) => typeof s === 'string' && s.length > 0 && s.length <= 4096 && !/[\0\r\n]/.test(s)
  return record(d) && name(d.root) && name(d.oldPath) && name(d.path)
    && typeof d.before === 'string' && typeof d.after === 'string'
    && d.before.length + d.after.length <= 2_000_000
    && !d.before.includes('\0') && !d.after.includes('\0')
}

export interface Methods {
  openDiff: [DiffPayload, boolean]
  pair: [string, string]
  openFile: [{ path: string, root?: string | null, workspaceOnly?: boolean }, boolean]
  openQuote: [{ id: string, snippet: string }, boolean]
  chooseWorkspace: [{ folder: string, candidates: Candidate[], navigation?: number }, string | null]
}

type Request = {
  [K in keyof Methods]: { kind: 'request', id: string, method: K, args: Methods[K][0] }
}[keyof Methods]

export type ViewEvent = { kind: 'event' } & ViewEventPayload

export type ViewEventPayload
  = | { type: 'ready' | 'activity' | 'retry' | 'reload' | 'openSettings' }
    | { type: 'link', connected: boolean }
    | { type: 'composerReady', targetId: string | null }
    | { type: 'openExternal', url: string }

export type HostEvent = { kind: 'event', channel: string } & (
  | { type: 'start', origin: string, environmentId: string, token: string | null, local: boolean, settings: Settings }
  | { type: 'settings', settings: Settings }
  | { type: 'status', state: ConnectState | null }
)

export function parseMessage(data: unknown, channel: string): (Request | ViewEvent) & { channel: string } | null {
  if (!record(data) || data.channel !== channel || !channel)
    return null
  if (data.kind === 'event') {
    const kind = 'event'
    const { type } = data
    switch (type) {
      case 'ready': case 'activity': case 'retry': case 'reload': case 'openSettings': return { channel, kind, type }
      case 'link': return typeof data.connected === 'boolean' ? { channel, kind, type, connected: data.connected } : null
      case 'composerReady': return data.targetId === null || (typeof data.targetId === 'string' && data.targetId.length > 0)
        ? { channel, kind, type, targetId: data.targetId }
        : null
      case 'openExternal': return typeof data.url === 'string' ? { channel, kind, type, url: data.url } : null
      default: return null
    }
  }
  const { id, method, args } = data
  if (data.kind !== 'request' || typeof id !== 'string' || !id)
    return null
  const kind = 'request'
  if (method === 'pair' && typeof args === 'string')
    return { channel, kind, id, method, args }
  if (!record(args))
    return null
  const { path, workspaceOnly, root, folder, candidates, navigation } = args
  switch (method) {
    case 'openQuote': return typeof args.id === 'string' && args.id.startsWith('vscode-') && typeof args.snippet === 'string'
      ? { channel, kind, id, method, args: { id: args.id, snippet: args.snippet } }
      : null
    case 'openDiff': return validDiff(args) ? { channel, kind, id, method, args } : null
    case 'openFile': return typeof path === 'string' && (workspaceOnly === undefined || typeof workspaceOnly === 'boolean') && (root == null || typeof root === 'string')
      ? { channel, kind, id, method, args: { path, root: root ?? null, ...(workspaceOnly === undefined ? {} : { workspaceOnly }) } }
      : null
    case 'chooseWorkspace': return typeof folder === 'string' && Array.isArray(candidates)
      && candidates.every((c: unknown) => record(c) && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.root === 'string')
      && (navigation === undefined || index(navigation))
      ? { channel, kind, id, method, args: { folder, candidates, ...(navigation === undefined ? {} : { navigation }) } }
      : null
    default: return null
  }
}

export interface ViewMethods {
  insert: [ComposerReferencePayload & { id?: string, targetId: string }, boolean]
  addProject: [{ version: 1, type: 'open-workspace', platform: 'linux' | 'win32' | 'darwin', workspaceRoot: string, navigation?: number }, boolean]
}

function index(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
}

function validInsert(a: Record<string, unknown>): a is Record<string, unknown> & ViewMethods['insert'][0] {
  if (typeof a.targetId !== 'string' || !a.targetId || !optionalText(a.id))
    return false
  const file = (f: unknown) => record(f) && typeof f.fsPath === 'string' && typeof f.relativePath === 'string'
  const position = (p: unknown) => record(p) && index(p.line) && index(p.character)
  if (a.kind === 'file')
    return Array.isArray(a.files) && a.files.length > 0 && a.files.every(file)
  return a.kind === 'quote' && file(a) && typeof a.code === 'string'
    && record(a.range) && position(a.range.start) && position(a.range.end)
    && index(a.startLine) && a.startLine > 0 && index(a.endLine) && a.endLine >= a.startLine
}

export function parseViewRequest(data: unknown, channel: string) {
  if (!record(data) || !channel || data.channel !== channel || data.kind !== 'request' || typeof data.id !== 'string' || !data.id)
    return null
  const a = data.args
  if (!record(a))
    return null
  if (data.method === 'addProject' && a.version === 1 && a.type === 'open-workspace'
    && (a.platform === 'linux' || a.platform === 'win32' || a.platform === 'darwin') && typeof a.workspaceRoot === 'string' && a.workspaceRoot
    && (a.navigation === undefined || index(a.navigation))) {
    return { method: 'addProject' as const, id: data.id, args: a as ViewMethods['addProject'][0] }
  }
  if (data.method === 'insert' && validInsert(a))
    return { method: 'insert' as const, id: data.id, args: a }
  return null
}

export function normalizeFileMode(mode: unknown): Settings['fileOpenMode'] {
  return mode === 'preview' ? 'preview' : mode === 'vscode' ? 'vscode' : 'workspace'
}

function validSettings(data: unknown): data is Settings {
  return record(data) && Array.isArray(data.folders) && data.folders.every((f: unknown) => typeof f === 'string')
    && typeof data.fileOpenMode === 'string' && ['workspace', 'preview', 'vscode'].includes(data.fileOpenMode)
    && typeof data.autoOpenWorkspace === 'string' && ['prompt', 'always', 'never'].includes(data.autoOpenWorkspace)
}

export function validHostEvent(data: unknown, channel: string): data is HostEvent {
  if (!record(data) || !channel || data.kind !== 'event' || data.channel !== channel)
    return false
  switch (data.type) {
    case 'settings': return validSettings(data.settings)
    case 'status': return data.state === null || (record(data.state) && typeof data.state.mode === 'string' && ['searching', 'offline', 'error'].includes(data.state.mode)
      && (data.state.customUrl === undefined || typeof data.state.customUrl === 'string')
      && (data.state.error === undefined || typeof data.state.error === 'string'))
    case 'start': return typeof data.origin === 'string' && /^https?:\/\//.test(data.origin)
      && typeof data.environmentId === 'string' && typeof data.local === 'boolean'
      && (data.token === null || typeof data.token === 'string') && validSettings(data.settings)
    default: return false
  }
}
