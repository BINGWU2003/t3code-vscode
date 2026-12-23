import type { ConnectState } from './connectPage'
import type { ComposerReferencePayload } from './editorReference'

export interface Settings {
  folders: string[]
  fileOpenMode: 'preview' | 'vscode' | 'auto'
  autoOpenWorkspace: 'never' | 'prompt' | 'always'
}

export interface Candidate {
  id: string
  title: string
  root: string
}

interface Methods {
  pair: [string, string]
  openFile: [{ path: string, root?: string | null, workspaceOnly?: boolean }, boolean]
  openQuote: [string, boolean]
  chooseWorkspace: [{ folder: string, candidates: Candidate[] }, string | null]
}

type Request = {
  [K in keyof Methods]: { kind: 'request', id: number, method: K, args: Methods[K][0] }
}[keyof Methods]

type ViewEvent = { kind: 'event' } & (
  | { type: 'ready' | 'retry' | 'reload' | 'openSettings' | 'noComposer' }
  | { type: 'composerReady', ready: boolean }
  | { type: 'openExternal', url: string }
  | { type: 'addProjectError', message: string }
)

export type HostEvent = { kind: 'event', channel: string } & (
  | { type: 'start', origin: string, environmentId: string, token: string | null, local: boolean, settings: Settings }
  | { type: 'settings', settings: Settings }
  | { type: 'status', state: ConnectState }
  | { type: 'insert', payload: ComposerReferencePayload & { id?: string } }
  | { type: 'addProject', request: { version: 1, requestId: string, type: 'open-workspace', platform: string, workspaceRoot: string } }
)

export function parseMessage(data: any, channel: string): Request | ViewEvent | null {
  if (!data || data.channel !== channel)
    return null
  if (data.kind === 'event') {
    switch (data.type) {
      case 'ready': case 'retry': case 'reload': case 'openSettings': case 'noComposer': return data
      case 'composerReady': return typeof data.ready === 'boolean' ? data : null
      case 'openExternal': return typeof data.url === 'string' ? data : null
      case 'addProjectError': return typeof data.message === 'string' ? data : null
    }
  }
  if (data.kind !== 'request' || !Number.isSafeInteger(data.id))
    return null
  const a = data.args
  switch (data.method) {
    case 'pair': case 'openQuote': return typeof a === 'string' ? data : null
    case 'openFile': return typeof a?.path === 'string' && (a.workspaceOnly === undefined || typeof a.workspaceOnly === 'boolean') && (a.root == null || typeof a.root === 'string') ? data : null
    case 'chooseWorkspace': return typeof a?.folder === 'string' && Array.isArray(a.candidates)
      && a.candidates.every((c: Candidate) => typeof c?.id === 'string' && typeof c.title === 'string' && typeof c.root === 'string')
      ? data
      : null
    default: return null
  }
}

export function createClient(channel: string, send: (data: (Request | ViewEvent) & { channel: string }) => void) {
  let sequence = 0
  const pending = new Map<number, (value: any, error?: string) => void>()
  return {
    event(event: ViewEvent) { send({ ...event, channel }) },
    request<K extends keyof Methods>(method: K, args: Methods[K][0]): Promise<Methods[K][1]> {
      const id = ++sequence
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => pending.get(id)?.(null, '宿主请求超时'), 60000)
        const finish = (value: Methods[K][1], error?: string) => {
          clearTimeout(timer)
          pending.delete(id)
          if (error)
            reject(new Error(error))
          else
            resolve(value)
        }
        pending.set(id, finish)
        send({ channel, kind: 'request', id, method, args } as Request & { channel: string })
      })
    },
    receive(data: any) {
      if (data?.channel === channel && data.kind === 'response')
        pending.get(data.id)?.(data.value, data.error)
    },
    dispose() {
      for (const finish of pending.values()) finish(null, '页面已关闭')
    },
  }
}
