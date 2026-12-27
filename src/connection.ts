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
  let expired = false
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
    let failure = custom ? '服务地址格式无效，请使用 HTTPS 或本机 HTTP 根地址。' : '未发现运行中的 T3 Desktop，请启动桌面端或配置服务地址。'
    let customUrl: string | undefined
    try {
      const origin = await discover(custom)
      customUrl = custom ? origin : undefined
      failure = '无法读取服务环境，请检查服务地址、网络和服务版本。'
      const descriptor = await request(origin, '/.well-known/t3/environment')
      if (typeof descriptor.environmentId !== 'string')
        throw new Error('Missing environmentId')
      const key = `t3code:${custom ? origin : 'desktop'}:${descriptor.environmentId}`
      failure = '无法读取 VS Code 凭据存储，请检查系统钥匙串。'
      const saved = await ctx.secrets.get(key)
      failure = '无法验证会话，请检查服务是否可用。'
      const token = await sessionToken(origin, saved)
      expired = Boolean(saved && !token)
      const local = !custom || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)
      endpoint = {
        environmentId: descriptor.environmentId,
        origin,
        key,
        local,
        token,
      }
      connectState = { mode: 'searching', customUrl }
    }
    catch {
      endpoint = undefined
      connectState = {
        mode: 'offline',
        error: failure,
        customUrl,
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
      expired = false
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
    get diagnostic() {
      if (!endpoint)
        return connectState.error ?? '正在查找 T3 服务，请稍后重试。'
      const auth = endpoint.token ? '已配对' : expired ? '原配对已失效，请重新配对' : '等待配对'
      return [endpoint.local ? '本机服务' : '远程服务', endpoint.origin, auth].join(' · ')
    },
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
