import type { Connection } from './connection'

export function diagnostics(connection: Connection, version: string, tag: string, views: number) {
  const { endpoint, state } = connection
  const service = endpoint ? endpoint.local ? 'local' : 'remote' : state.mode
  const auth = endpoint ? endpoint.token ? 'paired' : 'unpaired' : 'unknown'
  // Copy only enumerated states. Never include URLs, server names, paths or raw errors.
  return [
    `T3 Code VS Code ${version}`,
    `T3 Web ${tag}`,
    `Service: ${service}`,
    `Session: ${auth}`,
    `Views: ${views}`,
  ].join('\n')
}
