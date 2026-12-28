import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useOpenInPreferredEditor } from '~/editorPreferences'

const { preferredEditor, openInEditor } = vi.hoisted(() => ({
  preferredEditor: vi.fn(),
  openInEditor: vi.fn(async () => ({ _tag: 'Success' })),
}))

vi.mock('@t3tools/contracts/auth', () => ({ AuthOrchestrationOperateScope: 'operate' }))
vi.mock('@t3tools/contracts/baseSchemas', async () => {
  const Schema = await import('effect/Schema')
  return { EnvironmentId: Schema.String }
})
vi.mock('@t3tools/contracts/editor', async () => {
  const Schema = await import('effect/Schema')
  return { EDITORS: [], EditorId: Schema.String }
})
vi.mock('@t3tools/client-runtime/state/runtime', () => ({ mapAtomCommandResult: (_, select) => select() }))
vi.mock('@t3tools/client-runtime/errors', () => ({}))
vi.mock('@t3tools/shared/fileLinks', () => ({}))
vi.mock('@t3tools/shared/markdownLinks', () => ({}))
vi.mock('gt-react', () => ({ useMessages: vi.fn() }))
vi.mock('~/hooks/useLocalStorage', () => ({ getLocalStorageItem: preferredEditor }))
vi.mock('~/state/shell', () => ({ shellEnvironment: { openInEditor: {} } }))
vi.mock('~/state/use-atom-command', () => ({ useAtomCommand: () => openInEditor }))
vi.mock('~/state/session', () => ({ readEnvironmentScope: () => true }))
vi.mock('~/state/clientHostEnvironment', () => ({ useIsClientHostEnvironment: id => id === 'local' }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('window', { t3Host: { local: true, open: vi.fn(() => true) } })
})
afterEach(() => vi.unstubAllGlobals())

const target = 'src/index.ts:32:4'
const root = 'D:/repo'

it('opens local VS Code targets in the current window with their position', async () => {
  preferredEditor.mockReturnValue('vscode')
  await useOpenInPreferredEditor('local', ['vscode'], root)(target)
  expect(window.t3Host.open).toHaveBeenCalledExactlyOnceWith(target, root)
  expect(openInEditor).not.toHaveBeenCalled()
})

it.each([
  ['local', 'cursor'],
  ['remote', 'vscode'],
])('leaves %s targets for %s to T3', async (environmentId, editor) => {
  preferredEditor.mockReturnValue(editor)
  await useOpenInPreferredEditor(environmentId, ['vscode', 'cursor'], root)(target)
  expect(window.t3Host.open).not.toHaveBeenCalled()
  expect(openInEditor).toHaveBeenCalledExactlyOnceWith({ environmentId, input: { cwd: target, editor, projectRoot: root } })
})
