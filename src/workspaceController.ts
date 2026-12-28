import type { Webview } from 'vscode'
import type { Methods } from '../shared/protocol'
import type { Connection } from './connection'
import type { ManagedView, Views } from './view'
import { window } from 'vscode'
import { t } from '../shared/i18n'
import { settings } from './settings'
import { addProject } from './workspace'
import { workspaceDecision } from './workspaceDecision'

export function createWorkspaceController(connection: Connection, views: Views, getSidebar: () => Webview | undefined, open: () => PromiseLike<unknown>) {
  const approvals = new Map<string, ReturnType<typeof workspaceDecision>>()
  const choices = new Map<string, Promise<string | null>>()
  let generation = 0
  function reset() {
    generation++
    approvals.clear()
    choices.clear()
  }

  async function choose(view: ManagedView, { folder, candidates, navigation }: Methods['chooseWorkspace'][0]) {
    const server = connection.endpoint
    const epoch = generation
    const channel = view.channel
    const current = () => generation === epoch && view.channel === channel && view.server?.key === server?.key
      && connection.endpoint?.key === server?.key && connection.endpoint?.token === server?.token
      && settings().folders.includes(folder)
    if (!server?.local || !server.token || !current())
      return null
    if (candidates.length) {
      const key = JSON.stringify([server.key, folder, candidates.map(c => c.id).sort()])
      let choice = choices.get(key)
      if (!choice) {
        const items = candidates.map(c => ({ label: c.title, description: c.root, detail: c.id, id: c.id }))
        choice = Promise.resolve(window.showQuickPick(items, { title: t.pick(folder) }))
          .then(picked => picked?.id ?? null)
          .finally(() => {
            if (choices.get(key) === choice)
              choices.delete(key)
          })
        choices.set(key, choice)
      }
      const picked = await choice
      return current() ? picked : null
    }
    if (!approvals.has(server.key)) {
      approvals.set(server.key, workspaceDecision(async path =>
        await window.showInformationMessage(t.prompt(path), t.add, t.skip) === t.add))
    }
    const config = settings()
    await approvals.get(server.key)!(config, folder, async () => current()
      && config.autoOpenWorkspace === settings().autoOpenWorkspace
      && addProject(view.client, folder, navigation))
    return null
  }

  async function handleAddProject() {
    const sidebar = getSidebar()
    if (!sidebar || !views.get(sidebar)?.visible())
      await open()
    const target = getSidebar()
    const state = target && views.get(target)
    const server = connection.endpoint
    if (!target || !state?.ready || !server?.token) {
      void window.showInformationMessage(t.waitSidebar)
      return
    }
    if (!server.local) {
      void window.showInformationMessage(t.remoteProject)
      return
    }
    const channel = state.channel
    const [folder] = await window.showOpenDialog({
      title: t.addTitle,
      openLabel: t.addProject,
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
    }) ?? []
    if (!folder)
      return
    if (folder.scheme !== 'file') {
      void window.showWarningMessage(t.localFolder)
      return
    }
    if (views.get(target)?.channel !== channel || connection.endpoint?.key !== server.key || !connection.endpoint.token) {
      void window.showWarningMessage(t.changed)
      return
    }
    await addProject(state.client, folder.fsPath)
  }
  return { choose, handleAddProject, reset }
}
