import { afterEach, expect, it, vi } from 'vitest'
import { resolveInsertTarget } from '../src/insertTarget'

afterEach(() => vi.useRealTimers())

function setup() {
  const panel = { visible: () => true, channel: 'panel', targetId: 'draft' as string | null }
  const sidebar = { ...panel, channel: 'sidebar' }
  const views = new Map([['sidebar', sidebar], ['editor', panel]])
  const listeners = new Set<() => void>()
  const open = vi.fn(async () => {})
  const current = { active: 'editor', paired: true }
  const pick = () => resolveInsertTarget(views, () => current.active, open, () => views.has('sidebar') ? 'sidebar' : undefined, () => current.paired ? 'paired' : 'connecting', listeners)
  function notify() {
    for (const check of listeners) check()
  }
  return { panel, sidebar, views, listeners, current, open, pick, notify }
}

it('prefers the most recent visible ready composer', async () => {
  const { panel, sidebar, pick, open } = setup()
  expect(await pick()).toMatchObject({ view: 'editor', targetId: 'draft' })
  panel.targetId = null
  expect(await pick()).toMatchObject({ view: 'sidebar' })
  panel.targetId = 'other'
  sidebar.visible = () => false
  expect(await pick()).toMatchObject({ view: 'editor', targetId: 'other' })
  expect(open).not.toHaveBeenCalled()
})

it('reveals a retained hidden sidebar', async () => {
  const { views, sidebar, open, pick } = setup()
  views.delete('editor')
  sidebar.visible = () => false
  open.mockImplementation(async () => {
    sidebar.visible = () => true
  })
  expect(await pick()).toMatchObject({ view: 'sidebar' })
  expect(open).toHaveBeenCalledOnce()
})

it('waits for sidebar attachment, authentication and composer events without polling', async () => {
  vi.useFakeTimers()
  const { views, sidebar, pick, current, listeners, notify } = setup()
  views.clear()
  current.paired = false
  const result = pick()
  views.set('sidebar', sidebar)
  notify()
  expect(listeners.size).toBe(1)
  current.paired = true
  notify()
  expect(await result).toMatchObject({ view: 'sidebar', channel: 'sidebar' })
  expect(listeners.size).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
})

it.each(['channel', 'draft', 'focus', 'disposed'])('rejects a changed %s before dispatch', async (change) => {
  const { panel, pick, current, views, notify, listeners } = setup()
  current.paired = false
  const result = pick()
  if (change === 'channel')
    panel.channel = 'new'
  if (change === 'draft')
    panel.targetId = 'second'
  if (change === 'focus')
    current.active = 'sidebar'
  if (change === 'disposed')
    views.delete('editor')
  current.paired = true
  notify()
  expect(await result).toBeUndefined()
  expect(listeners.size).toBe(0)
})

it('stops waiting if no composer mounts', async () => {
  vi.useFakeTimers()
  const { panel, sidebar, pick, listeners } = setup()
  panel.targetId = sidebar.targetId = null
  const result = pick()
  await vi.advanceTimersByTimeAsync(10000)
  expect(await result).toBeUndefined()
  expect(listeners.size).toBe(0)
})
