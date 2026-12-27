import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveInsertTarget } from '../src/insertTarget'

describe('resolveInsertTarget', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('prefers the most recent visible composer, skipping a view with no input', async () => {
    const panel = { visible: () => true, composerReady: true }
    const views = new Map([['sidebar', { ...panel }], ['editor', panel]])
    const pick = () => resolveInsertTarget(views, 'editor', vi.fn(), () => 'sidebar', () => 'paired')
    expect(await pick()).toBe('editor')
    panel.composerReady = false
    expect(await pick()).toBe('sidebar')
  })

  it('reveals a retained hidden sidebar', async () => {
    let visible = false
    const views = new Map([['sidebar', { visible: () => visible, composerReady: true }]])
    const open = vi.fn(async () => {
      visible = true
    })
    expect(await resolveInsertTarget(views, undefined, open, () => 'sidebar', () => 'paired')).toBe('sidebar')
    expect(open).toHaveBeenCalledOnce()
  })

  it('uses a visible editor panel without opening the sidebar', async () => {
    const views = new Map([
      ['sidebar', { visible: () => false, composerReady: true }],
      ['panel', { visible: () => true, composerReady: true }],
    ])
    const open = vi.fn(async () => {})
    expect(await resolveInsertTarget(views, 'sidebar', open, () => 'sidebar', () => 'paired')).toBe('panel')
    expect(open).not.toHaveBeenCalled()
  })

  it('waits for sidebar attachment, authentication and composer registration', async () => {
    vi.useFakeTimers()
    const state = { visible: () => true, composerReady: false }
    const views = new Map<string, typeof state>()
    const result = resolveInsertTarget(views, undefined, async () => {}, () => views.keys().next().value, () => views.size ? 'paired' : 'connecting')
    await vi.advanceTimersByTimeAsync(100)
    views.set('sidebar', state)
    const done = vi.fn()
    void result.then(done)
    await vi.advanceTimersByTimeAsync(100)
    expect(done).not.toHaveBeenCalled()
    state.composerReady = true
    await vi.advanceTimersByTimeAsync(50)
    expect(await result).toBe('sidebar')
  })

  it('stops waiting if no composer mounts', async () => {
    vi.useFakeTimers()
    const views = new Map([['sidebar', { visible: () => true, composerReady: false }]])
    const result = resolveInsertTarget(views, undefined, async () => {}, () => 'sidebar', () => 'paired')
    await vi.advanceTimersByTimeAsync(10000)
    expect(await result).toBeUndefined()
  })
})
