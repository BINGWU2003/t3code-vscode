import { parseViewRequest } from '../shared/protocol'

export function createViewRequests(channel, send, emit) {
  const composers = new Set()
  let openWorkspace
  let workspaceReady = false
  function reply(method, id, value, error) {
    send({ channel, kind: 'response', method, id, value, error })
  }
  return {
    receive(data) {
      const request = parseViewRequest(data, channel)
      if (!request) return
      const { id, method, args } = request
      if (method === 'insert') {
        for (const handler of [...composers].reverse()) {
          try {
            if (handler(args)) return reply(method, id, true)
          } catch {
            // Another mounted composer can still handle this reference.
          }
        }
        return reply(method, id, false)
      }
      if (!workspaceReady || !openWorkspace)
        return reply(method, id, false, '请等待本机 T3 项目列表加载完成后重试。')
      try {
        openWorkspace({ ...args, requestId: id })
      } catch {
        reply(method, id, false, '无法打开项目')
      }
    },
    appActivation: {
      onRequest(handler) {
        openWorkspace = handler
        return () => { if (openWorkspace === handler) openWorkspace = undefined }
      },
      async setReady(ready) { workspaceReady = ready },
      async complete(result) {
        reply('addProject', result.requestId, result.ok, result.ok ? undefined : result.message || '无法打开项目')
      },
    },
    registerComposerInsert(handler) {
      composers.add(handler)
      emit({ type: 'composerReady', ready: true })
      return () => {
        composers.delete(handler)
        if (!composers.size) emit({ type: 'composerReady', ready: false })
      }
    },
  }
}
