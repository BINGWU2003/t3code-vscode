import type { AgentProvider } from '../src/agent/mock'
import type { AgentEvent, Message, Response, Session, State } from './protocol'
import { command, state } from './protocol'

function fresh(): Session {
  return { id: crypto.randomUUID(), title: '', updated: Date.now(), messages: [] }
}
function bubble(role: Message['role'], text = ''): Message {
  return { id: crypto.randomUUID(), role, text, tools: [], reasoning: '' }
}
export function controller(
  provider: AgentProvider,
  io: {
    load: () => unknown
    save: (s: State) => void
    emit: (r: Response) => void
    files: (q: string) => Promise<string[]>
    locale: string
  },
) {
  const first = fresh()
  const parsed = state.safeParse(io.load())
  const data
    = parsed.success && parsed.data.sessions.some(s => s.id === parsed.data.current)
      ? parsed.data
      : { current: first.id, sessions: [first] }
  let active: { id: string, abort: AbortController, answer?: (ok: boolean) => void } | undefined
  return async (raw: unknown) => {
    const checked = command.safeParse(raw)
    if (!checked.success)
      return
    const c = checked.data
    const send = (r: AgentEvent) => io.emit({ ...r, sessionId: c.sessionId, requestId: c.requestId })
    const sync = (persist = true) => {
      if (persist)
        io.save(structuredClone(data))
      io.emit({
        type: 'session.updated',
        sessionId: data.current,
        requestId: c.requestId,
        data,
        busy: active?.id ?? '',
        locale: io.locale,
      })
    }
    if (c.type === 'ready')
      return sync(false)
    if (c.type === 'workspace.searchFiles') {
      const files = await io.files(c.value)
      io.emit({ type: 'workspace.files', files, sessionId: c.sessionId, requestId: c.requestId })
      return
    }
    const s = data.sessions.find(x => x.id === c.sessionId)
    if (!s)
      return
    if (active) {
      if (active.id === c.requestId && s.id === data.current) {
        if (c.type === 'agent.cancel') {
          active.abort.abort()
          active.answer?.(false)
        }
        if (c.type === 'tool.approve' || c.type === 'tool.reject') {
          active.answer?.(c.type === 'tool.approve')
          active.answer = undefined
        }
      }
      return
    }
    switch (c.type) {
      case 'session.create': {
        const next = fresh()
        data.sessions.unshift(next)
        data.current = next.id
        return sync()
      }
      case 'session.switch':
        data.current = s.id
        return sync()
      case 'session.delete':
        data.sessions = data.sessions.filter(x => x !== s)
        if (!data.sessions.length)
          data.sessions.push(fresh())
        if (data.current === s.id)
          data.current = data.sessions[0].id
        return sync()
      case 'session.rename':
        if (c.value.trim())
          s.title = c.value.trim()
        return sync()
      case 'agent.run':
        break
      default:
        return
    }
    if (s.id !== data.current)
      return
    if (c.retry) {
      if (s.messages.at(-2)?.text !== c.text)
        return
      s.messages.splice(-2)
    }
    const abort = new AbortController()
    active = { id: c.requestId, abort }
    const history = s.messages.slice()
    const out = bubble('assistant')
    s.messages.push(bubble('user', c.text), out)
    s.title ||= c.text.slice(0, 48)
    s.updated = Date.now()
    send({ type: 'agent.started' })
    sync(false)
    try {
      const approve = () =>
        new Promise<boolean>((resolve) => {
          if (active)
            active.answer = resolve
        })
      for await (const e of provider.run({ ...c, history, approve }, abort.signal)) {
        abort.signal.throwIfAborted()
        switch (e.type) {
          case 'agent.text.delta':
            out.text += e.value
            break
          case 'agent.reasoning.delta':
            out.reasoning += e.value
            break
          case 'agent.tool.start':
            out.tools.push({ name: e.name, args: e.args, status: e.approval ? 'pending' : 'running' })
            break
          case 'agent.tool.result':
            Object.assign(out.tools.at(-1)!, { status: 'done', result: e.value })
            break
          case 'agent.error':
            out.error = e.value
            break
        }
        send(e)
        sync(false)
      }
      abort.signal.throwIfAborted()
      send({ type: 'agent.completed' })
    }
    catch (err) {
      if (abort.signal.aborted) {
        out.cancelled = true
        send({ type: 'agent.cancelled' })
      }
      else {
        out.error = String(err)
        send({ type: 'agent.error', value: out.error })
      }
    }
    finally {
      active = undefined
      sync()
    }
  }
}
