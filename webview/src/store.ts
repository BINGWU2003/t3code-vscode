import type { Action, Bridge, Command, Response, State } from '../../shared/protocol'
import { create } from 'zustand'
import { response } from '../../shared/protocol'

declare const acquireVsCodeApi: undefined | (() => { postMessage: (c: Command) => void })
let bridge: Bridge
let search = ''
export const useChat = create(() => ({
  data: { current: '', sessions: [] } as State,
  busy: '',
  files: [] as string[],
  lang: 'zh' as 'zh' | 'en',
  mode: 'Agent' as 'Agent' | 'Ask',
  model: 'Mock Pro' as 'Mock Pro' | 'Mock Mini',
}))
export const set = useChat.setState
export function send(action: Action, sessionId = useChat.getState().data.current) {
  const requestId = ['agent.cancel', 'tool.approve', 'tool.reject'].includes(action.type)
    ? useChat.getState().busy
    : crypto.randomUUID()
  if (action.type === 'workspace.searchFiles')
    search = requestId
  bridge.send({ ...action, sessionId, requestId })
}
export function run(text: string, retry = false) {
  const { lang, model, mode } = useChat.getState()
  if (text.trim())
    send({ type: 'agent.run', text, lang, model, mode, retry })
}
function receive(r: Response) {
  if (r.type === 'session.updated')
    set({ data: r.data, busy: r.busy, lang: r.locale.startsWith('en') ? 'en' : 'zh' })
  if (r.type === 'workspace.files' && r.requestId === search)
    set({ files: r.files })
}
export async function connect() {
  if (typeof acquireVsCodeApi === 'function') {
    const api = acquireVsCodeApi()
    bridge = {
      send: c => api.postMessage(c),
      listen: fn =>
        window.addEventListener('message', (e) => {
          const r = response.safeParse(e.data)
          if (r.success)
            fn(r.data)
        }),
    }
  }
  else {
    const { controller } = await import('../../shared/controller')
    const { mock } = await import('../../src/agent/mock')
    let callback: (r: Response) => void
    const handle = controller(mock, {
      load: () => JSON.parse(localStorage.getItem('sessions') || 'null'),
      save: s => localStorage.setItem('sessions', JSON.stringify(s)),
      emit: r => callback(response.parse(r)),
      locale: new URLSearchParams(location.search).get('lang') || navigator.language,
      files: async q =>
        ['src/index.ts', 'package.json', 'webview/src/main.tsx', 'README.md'].filter(f => f.includes(q)),
    })
    bridge = {
      send: handle,
      listen: (fn) => {
        callback = fn
      },
    }
  }
  bridge.listen(receive)
  send({ type: 'ready' })
}
