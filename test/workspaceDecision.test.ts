import { expect, it, vi } from 'vitest'
import { workspaceDecision } from '../src/workspaceDecision'

it('only prompts once per local workspace and never adds a folder from the webview', async () => {
  const prompt = vi.fn(async () => true)
  const choose = workspaceDecision(prompt)
  const settings = { folders: ['D:/repo'], autoOpenWorkspace: 'prompt' as const, fileOpenMode: 'preview' as const }
  expect(await choose(settings, 'D:/other', async () => true)).toBe(false)
  expect(await choose({ ...settings, autoOpenWorkspace: 'never' }, 'D:/repo', async () => true)).toBe(false)
  expect(await Promise.all([choose(settings, 'D:/repo', async () => true), choose(settings, 'D:/repo', async () => true)])).toEqual([true, false])
  expect(prompt).toHaveBeenCalledOnce()
  expect(await workspaceDecision(prompt)({ ...settings, autoOpenWorkspace: 'always' }, 'D:/repo', async () => true)).toBe(true)
  expect(prompt).toHaveBeenCalledOnce()
})

it('allows retry after failure but remembers a refusal or successful add', async () => {
  const prompt = vi.fn(async () => true)
  const decide = workspaceDecision(prompt)
  const settings = { folders: ['/repo'], autoOpenWorkspace: 'prompt' as const, fileOpenMode: 'preview' as const }
  const add = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  expect(await decide(settings, '/repo', add)).toBe(false)
  expect(await decide(settings, '/repo', add)).toBe(true)
  expect(await decide(settings, '/repo', add)).toBe(false)
  expect(add).toHaveBeenCalledTimes(2)
  const refuse = vi.fn(async () => false)
  const reject = workspaceDecision(refuse)
  await reject(settings, '/repo', add)
  await reject(settings, '/repo', add)
  expect(refuse).toHaveBeenCalledOnce()
  expect(add).toHaveBeenCalledTimes(2)
})
