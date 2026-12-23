import { expect, it, vi } from 'vitest'
import { workspaceDecision } from '../src/workspaceDecision'

it('only prompts once per local workspace and never adds a folder from the webview', async () => {
  const prompt = vi.fn(async () => true)
  const choose = workspaceDecision(prompt)
  const settings = { folders: ['D:/repo'], autoOpenWorkspace: 'prompt' as const, fileOpenMode: 'preview' as const }
  expect(await choose(settings, 'D:/other')).toBe(false)
  expect(await choose({ ...settings, autoOpenWorkspace: 'never' }, 'D:/repo')).toBe(false)
  expect(await Promise.all([choose(settings, 'D:/repo'), choose(settings, 'D:/repo')])).toEqual([true, false])
  expect(prompt).toHaveBeenCalledOnce()
  expect(await workspaceDecision(prompt)({ ...settings, autoOpenWorkspace: 'always' }, 'D:/repo')).toBe(true)
  expect(prompt).toHaveBeenCalledOnce()
})
