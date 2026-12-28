import type { ViewEventPayload, ViewMethods } from '../shared/protocol'
import { t } from '../shared/i18n'
import { parseViewRequest } from '../shared/protocol'

import { response } from '../shared/rpc'
import { createRuntime } from './runtime'

type WorkspaceHandler = (request: ViewMethods['addProject'][0] & { requestId: string }) => void
interface WorkspaceResult { requestId: string, ok: boolean, message?: string }

export function createViewRequests(
  channel: string,
  send: (message: unknown) => void,
  emit: (event: ViewEventPayload) => void,
) {
  const runtime = createRuntime(emit)
  let openWorkspace: WorkspaceHandler | undefined
  let workspaceReady = false
  function reply<K extends keyof ViewMethods>(method: K, id: string, value: ViewMethods[K][1], error?: string) {
    send(response(channel, method, id, value, error))
  }
  return {
    runtime,
    receive(data: unknown) {
      const request = parseViewRequest(data, channel)
      if (!request)
        return
      const { id, method, args } = request
      if (method === 'insert') {
        try {
          return reply(method, id, runtime.insert(args))
        }
        catch {
          return reply(method, id, false)
        }
      }
      const { navigation, ...activation } = args
      if (navigation !== undefined && !runtime.canNavigate(navigation))
        return reply(method, id, false)
      if (!workspaceReady || !openWorkspace)
        return reply(method, id, false, t.waitProjects)
      try {
        const request = { ...activation, requestId: id }
        if (navigation !== undefined)
          runtime.trackWorkspace(request, navigation)
        openWorkspace(request)
      }
      catch {
        reply(method, id, false, t.projectFailed)
      }
    },
    appActivation: {
      onRequest(handler: WorkspaceHandler) {
        openWorkspace = handler
        return () => {
          if (openWorkspace === handler)
            openWorkspace = undefined
        }
      },
      async setReady(ready: boolean) { workspaceReady = ready },
      async complete(result: WorkspaceResult) {
        reply('addProject', result.requestId, result.ok, result.ok ? undefined : result.message || t.projectFailed)
      },
    },
    registerComposerInsert: runtime.registerComposerInsert,
  }
}
