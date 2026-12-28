import { afterEach, expect, it, vi } from 'vitest'
import { createRuntime } from '../web/runtime'
import { useWorkspaceSync } from '../web/useWorkspaceSync'

const { router, open, effects } = vi.hoisted(() => ({
  router: { subscribe: vi.fn(), navigate: vi.fn() },
  open: vi.fn(),
  effects: [],
}))
vi.mock('react', () => ({
  useEffect: fn => effects.push(fn()),
  useRef: current => ({ current }),
  useSyncExternalStore: (_, read) => read(),
}))
vi.mock('@tanstack/react-router', () => ({ useRouter: () => router }))
vi.mock('@t3tools/client-runtime/environment', () => ({ scopeProjectRef: (_, id) => id }))
vi.mock('~/hooks/useHandleNewThread', () => ({ useNewThreadHandler: () => open }))
vi.mock('~/state/environments', () => ({ useEnvironmentConnected: () => true, usePrimaryEnvironmentId: () => 'local' }))
vi.mock('~/state/entities', () => ({
  readProjects: () => ['a', 'b'].map(id => ({ id, title: id, environmentId: 'local', workspaceRoot: '/repo' })),
  readVisibleThreadShells: () => [],
}))
vi.mock('../web/useWorkspaceLanding', () => ({ latestRoot: () => null }))

afterEach(() => {
  for (const cleanup of effects.splice(0)) cleanup?.()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each(['cleanup', 'revision', 'navigation', 'welcomeFromThread', 'draft', 'current'])('checks %s after waiting for a project pick', async (change) => {
  const result = Promise.withResolvers()
  const runtime = createRuntime(vi.fn())
  const host = {
    local: true,
    environmentId: 'local',
    folders: ['/repo'],
    revision: 1,
    reportLink: vi.fn(),
    runtime,
    chooseWorkspace: vi.fn(() => result.promise),
  }
  vi.stubGlobal('window', { t3Host: host })
  useWorkspaceSync(true)
  await Promise.resolve()
  expect(host.chooseWorkspace).toHaveBeenCalledOnce()
  if (change === 'cleanup')
    effects.pop()()
  if (change === 'revision')
    host.revision++
  if (change === 'navigation')
    router.subscribe.mock.calls[0][1]({ pathChanged: true, fromLocation: { pathname: '/local/old' } })
  if (change === 'welcomeFromThread')
    router.subscribe.mock.calls[0][1]({ pathChanged: true, fromLocation: { pathname: '/local/old' }, toLocation: { pathname: '/welcome' } })
  if (change === 'current') {
    const beforeLoad = router.subscribe.mock.calls[0][1]
    beforeLoad({ pathChanged: true })
    beforeLoad({ pathChanged: true, fromLocation: { pathname: '/' }, toLocation: { pathname: '/welcome' } })
    beforeLoad({ pathChanged: false, fromLocation: { pathname: '/' } })
    beforeLoad({ pathChanged: true, fromLocation: { pathname: '/pair' } })
  }
  if (change === 'draft')
    runtime.registerComposerInsert(vi.fn(), () => ({ available: true, focused: true, hasDraft: true }))
  result.resolve('a')
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(open).toHaveBeenCalledTimes(change === 'current' ? 1 : 0)
  expect(router.navigate).not.toHaveBeenCalled()
})
