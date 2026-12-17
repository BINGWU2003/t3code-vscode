import { describe, expect, it, vi } from 'vitest'
import { openExternalLink } from '../src/externalLink'

describe('openExternalLink', () => {
  it.each([
    'https://github.com/BINGWU2003/t3code-vscode/pull/12?tab=files#discussion_r123',
    'http://git.local:8080/team/app/-/merge_requests/5',
    'https://example.com/path%20name?q=a%26b#section',
  ])('opens %s without losing the query or anchor', async (url) => {
    const open = vi.fn(async () => true)
    expect(await openExternalLink(url, open)).toBe(true)
    expect(open).toHaveBeenCalledExactlyOnceWith(url)
  })

  it.each([
    null,
    { url: 'https://example.com' },
    'command:workbench.action.openSettings',
    'vscode://file/C:/secret',
    'file:///C:/secret',
    'javascript:alert(1)',
    'https://user:password@example.com',
    'https://',
    '/pull/42',
  ])('rejects unsafe or invalid input %j', async (value) => {
    const open = vi.fn(async () => true)
    expect(await openExternalLink(value, open)).toBe(false)
    expect(open).not.toHaveBeenCalled()
  })

  it('reports a rejected or unsuccessful OS request', async () => {
    const url = 'https://example.com/'
    expect(await openExternalLink(url, async () => false)).toBe(false)
    expect(await openExternalLink(url, async () => {
      throw new Error('No browser')
    })).toBe(false)
  })
})
