import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useOpenPrLink } from '~/lib/openPullRequestLink'
import { selectActiveRightPanelSurface, useRightPanelStore } from '~/rightPanelStore'

const { settings, preview, external } = vi.hoisted(() => ({
  settings: { pullRequestLinksOpenInApp: true, browserLinkTarget: 'app' },
  preview: vi.fn(async () => ({ _tag: 'Success' })),
  external: vi.fn(),
}))

vi.mock('@t3tools/contracts/auth', () => ({
  AuthPreviewOperateScope: 'preview',
}))
vi.mock('@t3tools/contracts/baseSchemas', () => ({
  EnvironmentId: { make: String },
  RunId: { make: String },
  ThreadId: { make: String },
}))
vi.mock('@t3tools/shared/url', () => ({
  isWebUrl: url => /^https?:\/\//i.test(url),
}))
vi.mock('@t3tools/client-runtime/environment', () => ({
  scopeThreadRef: (environmentId, threadId) => ({ environmentId, threadId }),
  scopedThreadKey: ref => `${ref.environmentId}:${ref.threadId}`,
  parseScopedThreadKey: () => null,
}))
vi.mock('@t3tools/client-runtime/change-request-links', () => ({
  resolveChangeRequestLinkTarget: () => ({ project: { id: 'project', environmentId: 'local' }, repository: 'org/repo', number: 12 }),
}))
vi.mock('@t3tools/client-runtime/source-control-clients', () => ({
  sourceControlClients: { parseCommitUrl: () => null, parseChangeRequestUrl: () => ({ link: { host: 'github.com', number: 12 } }) },
}))
vi.mock('@t3tools/shared/pullRequestAnchor', () => ({ parsePullRequestAnchor: () => null }))
vi.mock('@t3tools/client-runtime/state/runtime', () => ({ isAtomCommandInterrupted: () => false }))
vi.mock('@t3tools/client-runtime/errors', () => ({}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: vi.fn(), useRouter: vi.fn() }))
vi.mock('gt-react', () => ({ useMessages: vi.fn() }))
vi.mock('~/closedViewStore', () => ({}))
vi.mock('~/diffPanelStore', () => ({}))
vi.mock('~/components/ui/toast', () => ({}))
vi.mock('~/rpc/atomRegistry', () => ({ appAtomRegistry: { get: () => new Map([['local', {}]]) } }))
vi.mock('~/state/entities', () => ({
  readThreadShell: () => null,
  readProjects: () => [{
    id: 'project',
    environmentId: 'local',
    repositoryIdentity: { provider: 'github', canonicalKey: 'github.com/org/repo', owner: 'org', name: 'repo' },
  }],
}))
vi.mock('~/state/server', () => ({ environmentServerConfigsAtom: {} }))
vi.mock('~/state/review', () => ({ reviewEnvironment: { diffPreview: {} } }))
vi.mock('~/state/environments', () => ({ usePrimaryEnvironmentId: () => 'local' }))
vi.mock('~/state/use-atom-query-runner', () => ({ useAtomQueryRunner: vi.fn() }))
vi.mock('~/hooks/useSettings', () => ({
  useClientSettings: select => select(settings),
  ensureClientSettingsHydrated: vi.fn(),
  getClientSettings: () => settings,
}))
vi.mock('~/state/session', () => ({ readEnvironmentScope: () => true }))
vi.mock('~/state/preview', () => ({ previewEnvironment: { open: {} } }))
vi.mock('~/state/use-atom-command', () => ({ useAtomCommand: vi.fn() }))
vi.mock('~/browserHistoryStore', () => ({ recordVisitForThread: vi.fn() }))
vi.mock('~/browser/previewRuntime', () => ({ isPreviewAvailableFor: () => true }))
vi.mock('~/browser/openFileInPreview', () => ({ openUrlInPreview: preview }))
vi.mock('~/browser/useOpenInSystemBrowser', () => ({ useOpenInSystemBrowser: () => external }))

const ref = { environmentId: 'local', threadId: 'thread' }
const url = 'https://github.com/org/repo/pull/12'
const active = () => selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, ref)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('window', { t3Host: { local: true, open: vi.fn(() => true), openExternal: vi.fn() } })
  vi.stubGlobal('HTMLAnchorElement', class { href = url })
  useRightPanelStore.setState({ byThreadKey: {} })
  settings.pullRequestLinksOpenInApp = true
  settings.browserLinkTarget = 'app'
})
afterEach(() => vi.unstubAllGlobals())

function clickPr(modifiers = {}) {
  const event = { currentTarget: new HTMLAnchorElement(), button: 0, stopPropagation: vi.fn(), preventDefault: vi.fn(), ...modifiers }
  const openedPanel = useOpenPrLink(ref)(event, url)
  expect(event.preventDefault).toHaveBeenCalled()
  expect(window.t3Host.openExternal).not.toHaveBeenCalled()
  return openedPanel
}

it('keeps a local file and its reveal line in the T3 panel', () => {
  useRightPanelStore.getState().openFile(ref, 'src/index.ts', 32)
  expect(active()).toMatchObject({ kind: 'file', relativePath: 'src/index.ts', revealLine: 32 })
  expect(window.t3Host.open).not.toHaveBeenCalled()
})

it('opens a recognized PR in the thread panel before consulting the browser preference', () => {
  expect(clickPr()).toBe(true)
  expect(active()).toMatchObject({ kind: 'pull-request', number: 12 })
  expect(preview).not.toHaveBeenCalled()
  expect(external).not.toHaveBeenCalled()
})

it('uses the selected in-app browser when PR panels are disabled', async () => {
  settings.pullRequestLinksOpenInApp = false
  expect(clickPr()).toBe(false)
  await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce())
  expect(active()).toBeNull()
  expect(external).not.toHaveBeenCalled()
})

it('uses the system browser when both in-app destinations are disabled', async () => {
  settings.pullRequestLinksOpenInApp = false
  settings.browserLinkTarget = 'system'
  expect(clickPr()).toBe(false)
  await vi.waitFor(() => expect(external).toHaveBeenCalledExactlyOnceWith(url))
  expect(active()).toBeNull()
  expect(preview).not.toHaveBeenCalled()
})

it.each([{ ctrlKey: true }, { metaKey: true }, { button: 1 }])('opens a modified PR link externally once (%j)', async (modifiers) => {
  expect(clickPr(modifiers)).toBe(false)
  await vi.waitFor(() => expect(external).toHaveBeenCalledExactlyOnceWith(url))
  expect(active()).toBeNull()
  expect(preview).not.toHaveBeenCalled()
})
