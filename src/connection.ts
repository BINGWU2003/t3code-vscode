import type { ExtensionContext } from 'vscode'
import type { ConnectState } from '../shared/protocol'
import { t } from '../shared/i18n'
import { discover, pair, request, sessionToken } from './server'
import { serverUrl } from './settings'

export interface Endpoint {
  environmentId: string
  origin: string
  key: string
  token?: string
  local: boolean
}

export function createConnection(ctx: ExtensionContext, hasViews: () => boolean, syncAll: () => void, renderAll: () => void) {
  let endpoint: Endpoint | undefined
  let expired = false
  let connectState: ConnectState = { mode: 'searching' }
  let probe: Promise<void> | undefined
  let pairing: Promise<string> | undefined
  const writes = new Map<string, Promise<void>>()
  let lifetime = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let connected = false
  let closed = false

  function schedule() {
    clearTimeout(timer)
    if (closed || !hasViews() || pairing || probe)
      return
    const delay = endpoint ? (connected ? 60000 : 6000) : Math.min(30000, 2000 * 2 ** Math.max(0, failures - 1))
    timer = setTimeout(refresh, delay)
  }

  function invalidate() {
    clearTimeout(timer)
    lifetime.abort()
    lifetime = new AbortController()
    probe = undefined
    pairing = undefined
  }

  function refresh(): Promise<void> {
    if (closed || !hasViews())
      return Promise.resolve()
    if (pairing)
      return pairing.then(() => {}, () => {})
    if (probe)
      return probe
    clearTimeout(timer)
    const { signal } = lifetime
    probe = inspect(signal).finally(() => {
      if (signal.aborted)
        return
      probe = undefined
      syncAll()
      schedule()
    })
    return probe
  }

  async function inspect(signal: AbortSignal) {
    const custom = serverUrl()
    let failure = custom ? t.invalidOrigin : t.notFound
    let customUrl: string | undefined
    try {
      const origin = await discover(custom)
      signal.throwIfAborted()
      customUrl = custom ? origin : undefined
      failure = t.environment
      const descriptor = await request(origin, '/.well-known/t3/environment', { signal })
      signal.throwIfAborted()
      if (typeof descriptor.environmentId !== 'string')
        throw new Error('Missing environmentId')
      const key = `t3code:${custom ? origin : 'desktop'}:${descriptor.environmentId}`
      failure = t.keychain
      await writes.get(key)
      signal.throwIfAborted()
      const saved = await ctx.secrets.get(key)
      failure = t.session
      signal.throwIfAborted()
      const token = await sessionToken(origin, saved, signal)
      signal.throwIfAborted()
      failures = 0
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
      if (signal.aborted)
        return
      failures++
      endpoint = undefined
      connectState = {
        mode: 'offline',
        error: failure,
        customUrl,
      }
    }
  }

  // SecretStorage cannot cancel a write. Order later reads and deletions after it.
  function changeSecret(key: string, action: () => Thenable<void>) {
    const result = (writes.get(key) ?? Promise.resolve()).then(action)
    const done = result.catch(() => {}).finally(() => {
      if (writes.get(key) === done)
        writes.delete(key)
    })
    writes.set(key, done)
    return result
  }

  async function exchangeAndStore(raw: string, current = () => true): Promise<string> {
    const server = endpoint
    if (!server || closed)
      throw new Error(t.noServer)
    if (pairing)
      throw new Error(t.pairing)
    invalidate()
    const { signal } = lifetime
    function check() {
      if (signal.aborted || !current())
        throw new Error(t.pairChanged)
    }
    pairing = pair(server.origin, raw, signal).then(async (token) => {
      check()
      await changeSecret(server.key, () => {
        check()
        return ctx.secrets.store(server.key, token)
      })
      check()
      endpoint = { ...server, token }
      expired = false
      return token
    }).finally(() => {
      if (!signal.aborted) {
        pairing = undefined
        schedule()
      }
    })
    return pairing
  }

  async function reloadViews() {
    connected = false
    renderAll()
    await refresh()
  }

  return {
    refresh,
    reloadViews,
    exchangeAndStore,
    get endpoint() { return endpoint },
    get busy() { return Boolean(probe || pairing) },
    get diagnostic() {
      if (!endpoint)
        return connectState.error ?? t.searching
      const auth = endpoint.token ? t.paired : expired ? t.expired : t.unpaired
      return [endpoint.local ? t.local : t.remote, endpoint.origin, auth].join(' · ')
    },
    get state() { return connectState },
    retry() {
      failures = 0
      void refresh()
    },
    linkChanged(online: boolean) {
      if (online === connected)
        return
      connected = online
      if (hasViews() && (!online || !endpoint))
        void refresh()
      else
        schedule()
    },
    pause() {
      if (!hasViews()) {
        connected = false
        invalidate()
      }
    },
    dispose() {
      closed = true
      invalidate()
    },
    async reset(forget = false) {
      const previous = endpoint
      invalidate()
      failures = 0
      connected = false
      endpoint = undefined
      connectState = { mode: 'searching' }
      renderAll()
      if (forget && previous) {
        const { signal } = lifetime
        try {
          await changeSecret(previous.key, () => ctx.secrets.delete(previous.key))
        }
        finally {
          if (!signal.aborted)
            await refresh()
        }
        return
      }
      await refresh()
    },
  }
}

export type Connection = ReturnType<typeof createConnection>
