import type { Methods, ViewEvent, ViewMethods } from './protocol'
import { t } from './i18n'

import { record } from './protocol'

const timeouts = {
  insert: 5000,
  openFile: 10000,
  openQuote: 10000,
  openDiff: 15000,
  pair: 30000,
  addProject: 60000,
  chooseWorkspace: 180000,
} satisfies Record<keyof Contract, number>

export function response(channel: string, method: keyof Contract, id: string, value: unknown, error?: string) {
  return { channel, kind: 'response', method, id, value, error }
}

type Send = (message: unknown) => boolean | void | PromiseLike<boolean>
type Contract = Methods & ViewMethods
type Checkers<T extends keyof Contract> = { [K in T]: (value: unknown) => boolean }
const flag = (value: unknown) => typeof value === 'boolean'

// A page owns its pending calls. Replacing the page invalidates all of them.
function createRpc<T extends keyof Contract>(channel: string, send: Send, checks: Checkers<T>) {
  const pending = new Map<string, { method: T, finish: (value: unknown, error?: string) => void }>()
  let closed = false
  return {
    request<K extends T>(method: K, args: Contract[K][0]): Promise<Contract[K][1]> {
      if (closed)
        return Promise.reject(new Error(t.closed))
      const id = crypto.randomUUID()
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => finish(null, t.timeout), timeouts[method])
        function finish(value: unknown, error?: string) {
          clearTimeout(timer)
          pending.delete(id)
          if (error !== undefined)
            reject(new Error(error || t.failed))
          else if (!checks[method](value))
            reject(new Error(t.invalid))
          else
            resolve(value as Contract[K][1])
        }
        pending.set(id, { method, finish })
        function failed() {
          finish(null, t.unavailable)
        }
        try {
          void Promise.resolve(send({ channel, kind: 'request', id, method, args })).then((ok) => {
            if (ok === false)
              failed()
          }, failed)
        }
        catch {
          failed()
        }
      })
    },
    receive(data: unknown) {
      if (!record(data) || typeof data.id !== 'string' || data.channel !== channel || data.kind !== 'response')
        return false
      const call = pending.get(data.id)
      if (!call || data.method !== call.method)
        return false
      call.finish(data.value, data.error !== undefined && typeof data.error !== 'string' ? t.invalid : data.error)
      return true
    },
    dispose() {
      closed = true
      for (const call of pending.values()) call.finish(null, t.closed)
    },
  }
}

export function createClient(channel: string, send: Send) {
  return {
    ...createRpc<keyof Methods>(channel, send, {
      pair: value => typeof value === 'string' && value.length > 0,
      openDiff: flag,
      openFile: flag,
      openQuote: flag,
      chooseWorkspace: value => value === null || typeof value === 'string',
    }),
    event(event: ViewEvent) { send({ ...event, channel }) },
  }
}

export function createHostClient(channel: string, send: Send) {
  return createRpc<keyof ViewMethods>(channel, send, { insert: flag, addProject: flag })
}
export type HostClient = ReturnType<typeof createHostClient>
