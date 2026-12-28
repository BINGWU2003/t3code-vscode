import type { Connection } from '../src/connection'
import type { ManagedView } from '../src/view'
import { expect, it, vi } from 'vitest'
import { createWorkspaceController } from '../src/workspaceController'

const { pick } = vi.hoisted(() => ({ pick: vi.fn() }))
vi.mock('vscode', () => ({
  window: { showQuickPick: pick },
  workspace: {
    workspaceFolders: [{ uri: { scheme: 'file', fsPath: '/repo' } }],
    getConfiguration: () => ({ get: () => 'always' }),
  },
}))

function setup() {
  const server = { local: true, token: 'fixture', key: 'test' }
  const connection = { endpoint: server } as Connection
  const controller = createWorkspaceController(connection, new Map(), () => undefined, vi.fn())
  const request = vi.fn()
  const view = { channel: 'one', server, client: { request } } as unknown as ManagedView
  return { controller, request, view }
}

it('shares one picker across views but never returns a selection to a replaced page', async () => {
  const { controller, view } = setup()
  const waiting = Promise.withResolvers<{ id: string }>()
  pick.mockReturnValueOnce(waiting.promise)
  const candidates = ['a', 'b'].map(id => ({ id, title: id, root: '/repo' }))
  const first = controller.choose(view, { folder: '/repo', candidates })
  const second = controller.choose({ ...view, channel: 'two' }, { folder: '/repo', candidates: [...candidates].reverse() })
  view.channel = 'new'
  waiting.resolve({ id: 'b' })
  expect(await Promise.all([first, second])).toEqual([null, 'b'])
  expect(pick).toHaveBeenCalledOnce()
})

it('releases a failed automatic addition and deduplicates successful additions', async () => {
  const { controller, request, view } = setup()
  request.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const choose = () => controller.choose(view, { folder: '/repo', candidates: [], navigation: 1 })
  await choose()
  await Promise.all([choose(), choose()])
  await choose()
  expect(request).toHaveBeenCalledTimes(2)
})
