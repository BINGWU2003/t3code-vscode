import type { ExtensionContext } from 'vscode'
import type { ConnectState } from './connectPage'
import { workspace } from 'vscode'
import { discover, pair, request, sessionToken } from './server'

export interface Endpoint {
  environmentId: string
  origin: string
  key: string
  token?: string
  local: boolean
}

export function createConnection(ctx: ExtensionContext, hasViews: () => boolean, syncAll: () => void, renderAll: () => void) {
  let endpoint: Endpoint | undefined
  let busy = false
  let pairing = false
  let connectState: ConnectState = { mode: 'searching' }

  function setConnectState(next: ConnectState) {
    connectState = next
    syncAll()
  }

  async function refresh() {
    if (busy || pairing || !hasViews())
      return
    busy = true
    const custom = workspace.getConfiguration('t3code').get('serverUrl', '').trim()
    try {
      const origin = await discover(custom)
      const descriptor = await request(origin, '/.well-known/t3/environment')
      if (typeof descriptor.environmentId !== 'string')
        throw new Error('Missing environmentId')
      const key = `t3code:${custom ? origin : 'desktop'}:${descriptor.environmentId}`
      const token = await sessionToken(origin, await ctx.secrets.get(key))
      const local = !custom || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)
      endpoint = {
        environmentId: descriptor.environmentId,
        origin,
        key,
        local,
        token,
      }
      connectState = { mode: 'searching', customUrl: custom || undefined }
    }
    catch {
      endpoint = undefined
      connectState = {
        mode: 'offline',
        customUrl: custom || undefined,
      }
    }
    finally {
      busy = false
      syncAll()
    }
  }

  async function exchangeAndStore(raw: string): Promise<string> {
    const server = endpoint
    if (!server)
      throw new Error('T3 服务不可用，请启动桌面端或检查 t3code.serverUrl。')
    if (pairing)
      throw new Error('正在配对中，请稍候。')
    pairing = true
    try {
      const token = await pair(server.origin, raw)
      if (server.origin !== endpoint?.origin || server.key !== endpoint?.key)
        throw new Error('服务地址已变更，请重新配对。')
      await ctx.secrets.store(server.key, token)
      endpoint = { ...server, token }
      return token
    }
    finally {
      pairing = false
    }
  }

  async function reloadViews() {
    renderAll()
    await refresh()
  }

  return {
    refresh,
    reloadViews,
    exchangeAndStore,
    get endpoint() { return endpoint },
    get busy() { return busy },
    get state() { return connectState },
    retry() {
      setConnectState({ mode: 'searching', customUrl: connectState.customUrl })
      void refresh()
    },
    async reset(forget = false) {
      if (forget && endpoint)
        await ctx.secrets.delete(endpoint.key)
      endpoint = undefined
      connectState = { mode: 'searching' }
      await reloadViews()
    },
  }
}
