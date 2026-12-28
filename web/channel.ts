import type { ViewEventPayload } from '../shared/protocol'
import { createClient } from '../shared/rpc'

declare function acquireVsCodeApi(): { postMessage: (message: unknown) => void }

const api = acquireVsCodeApi()
export const channel = document.querySelector<HTMLMetaElement>('meta[name=t3-channel]')!.content
export const post = (message: unknown) => api.postMessage(message)
export const client = createClient(channel, post)
window.addEventListener('pagehide', () => client.dispose(), { once: true })

export function sendHost(event: ViewEventPayload) {
  client.event({ ...event, kind: 'event' })
}
