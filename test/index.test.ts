import type { Response, State } from '../shared/protocol'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { controller } from '../shared/controller'
import { response } from '../shared/protocol'
import { mock } from '../src/agent/mock'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})
async function setup() {
  let saved: State | undefined
  let sessionId = ''
  const events: Response[] = []
  const io = {
    load: () => saved,
    save: (s: State) => {
      saved = s
    },
    locale: 'en',
    files: async () => [],
    emit: (r: Response) => {
      events.push(response.parse(r))
      sessionId = r.sessionId
    },
  }
  const send = controller(mock, io)
  await send({ type: 'ready', sessionId, requestId: 'init' })
  const base = { sessionId, requestId: '1' }
  const run = (text: string, retry = false) =>
    send({ ...base, type: 'agent.run', mode: 'Agent', model: 'Mock Mini', lang: 'en', text, retry })
  return { send, run, base, events, io }
}
it.each(['tool.approve', 'tool.reject', 'agent.cancel'])('isolates pending approval %s', async (type) => {
  const { send, run, base, events, io } = await setup()
  const job = run('/edit')
  await vi.advanceTimersByTimeAsync(1500)
  await send({ ...base, requestId: 'stale', type: 'tool.approve' })
  expect(events.at(-1)).toMatchObject({ type: 'session.updated', busy: '1' })
  await send({ ...base, type })
  await vi.runAllTimersAsync()
  await job
  const msg = io.load()?.sessions[0].messages.at(-1)
  if (type === 'agent.cancel')
    expect(msg?.cancelled).toBe(true)
  else expect(msg?.text).toContain(type === 'tool.approve' ? 'complete' : 'rejected')
})
it('retries without duplicating the user turn and restores persisted history', async () => {
  const { run, io, base, events } = await setup()
  for (const retry of [false, true]) {
    const job = run('/error', retry)
    await vi.runAllTimersAsync()
    await job
  }
  expect(events.some(e => e.type === 'agent.error')).toBe(true)
  expect(io.load()?.sessions[0].messages).toHaveLength(2)
  await controller(mock, io)({ ...base, type: 'ready' })
  expect(events.at(-1)).toMatchObject({ data: io.load(), busy: '' })
})
it('rejects invalid input and replaces the last deleted session', async () => {
  const { send, base, events, io } = await setup()
  await send({ ...base, type: 'agent.run' })
  expect(events).toHaveLength(1)
  await send({ ...base, type: 'session.delete' })
  expect(io.load()?.current).not.toBe(base.sessionId)
})
