import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useOpenPrLink } from '../t3-web/.cache/src/lib/openPullRequestLink'
import { selectActiveRightPanelSurface, useRightPanelStore } from '../t3-web/.cache/src/rightPanelStore'

const { settings, preview, external } = vi.hoisted(() => ({
  settings: { pullRequestLinksOpenInApp: true, browserLinkTarget: 'app' },
  preview: vi.fn(async () => ({ _tag: 'Success' })),
  external: vi.fn(),
}))

// CI runs tests before building the SDK. Keep the same project available with a built SDK.
vi.mock('t3-sdk/contracts/auth', () => ({
  AuthPreviewOperateScope: 'preview',
}))
vi.mock('t3-sdk/contracts/baseSchemas', () => ({
  EnvironmentId: { make: String },
  RunId: { make: String },
  ThreadId: { make: String },
}))
vi.mock('t3-sdk/shared/url', () => ({
  isWebUrl: url => /^https?:\/\//i.test(url),
}))
vi.mock('t3-sdk/client-runtime/environment', () => ({
  scopeThreadRef: (environmentId, threadId) => ({ environmentId, threadId }),
  scopedThreadKey: ref => `${ref.environmentId}:${ref.threadId}`,
  parseScopedThreadKey: () => null,
}))
vi.mock('t3-sdk/client-runtime/change-request-links', () => ({
  resolveChangeRequestLinkTarget: () => ({ project: { id: 'project', environmentId: 'local' }, repository: 'org/repo', number: 12 }),
}))
vi.mock('t3-sdk/client-runtime/source-control-clients', () => ({
  sourceControlClients: { parseCommitUrl: () => null, parseChangeRequestUrl: () => ({ link: { host: 'github.com', number: 12 } }) },
}))
vi.mock('t3-sdk/shared/pullRequestAnchor', () => ({ parsePullRequestAnchor: () => null }))
vi.mock('t3-sdk/client-runtime/state/runtime', () => ({ isAtomCommandInterrupted: () => false }))
vi.mock('t3-sdk/client-runtime/errors', () => ({}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: vi.fn(), useRouter: vi.fn() }))
vi.mock('gt-react', () => ({ useMessages: vi.fn() }))
vi.mock('../t3-web/.cache/src/closedViewStore', () => ({}))
vi.mock('../t3-web/.cache/src/diffPanelStore', () => ({}))
vi.mock('../t3-web/.cache/src/components/ui/toast', () => ({}))
vi.mock('../t3-web/.cache/src/rpc/atomRegistry', () => ({ appAtomRegistry: { get: () => new Map([['local', {}]]) } }))
vi.mock('../t3-web/.cache/src/state/entities', () => ({
  readThreadShell: () => null,
  readProjects: () => [{
    id: 'project',
    environmentId: 'local',
    repositoryIdentity: { provider: 'github', canonicalKey: 'github.com/org/repo', owner: 'org', name: 'repo' },
  }],
}))
vi.mock('../t3-web/.cache/src/state/server', () => ({ environmentServerConfigsAtom: {} }))
vi.mock('../t3-web/.cache/src/state/review', () => ({ reviewEnvironment: { diffPreview: {} } }))
vi.mock('../t3-web/.cache/src/state/environments', () => ({ usePrimaryEnvironmentId: () => 'local' }))
vi.mock('../t3-web/.cache/src/state/use-atom-query-runner', () => ({ useAtomQueryRunner: vi.fn() }))
vi.mock('../t3-web/.cache/src/hooks/useSettings', () => ({ useClientSettings: select => select(settings) }))
vi.mock('~/hooks/useSettings', () => ({ ensureClientSettingsHydrated: vi.fn(), getClientSettings: () => settings }))
vi.mock('~/state/session', () => ({ readEnvironmentScope: () => true }))
vi.mock('~/state/preview', () => ({ previewEnvironment: { open: {} } }))
vi.mock('~/state/use-atom-command', () => ({ useAtomCommand: vi.fn() }))
vi.mock('~/browserHistoryStore', () => ({ recordVisitForThread: vi.fn() }))
vi.mock('../t3-web/.cache/src/browser/previewRuntime', () => ({ isPreviewAvailableFor: () => true }))
vi.mock('../t3-web/.cache/src/browser/openFileInPreview', () => ({ openUrlInPreview: preview }))
vi.mock('../t3-web/.cache/src/browser/useOpenInSystemBrowser', () => ({ useOpenInSystemBrowser: () => external }))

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
