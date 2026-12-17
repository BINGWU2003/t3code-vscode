import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

export function originOf(value: string) {
  const u = new URL(value)
  if (
    u.username
    || u.password
    || u.search
    || u.hash
    || u.pathname !== '/'
    || !(
      u.protocol === 'https:'
      || (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))
    )
  ) {
    throw new Error('请输入 HTTPS 服务地址或本机 HTTP 地址')
  }
  return u.origin
}
export async function discover(custom: string) {
  if (custom.trim())
    return originOf(custom)
  const home = process.env.T3CODE_HOME || join(homedir(), '.t3')
  const { port, pid } = JSON.parse(await readFile(join(home, 'userdata', 'server-runtime.json'), 'utf8'))
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(pid) || pid <= 0)
    throw new Error('Invalid runtime')
  process.kill(pid, 0)
  return originOf(`http://127.0.0.1:${port}`)
}
export function credential(value: string) {
  const raw = value.trim()
  if (!raw || raw.includes('://') || /\s/.test(raw))
    throw new Error('请输入一次性配对 Token，请勿粘贴链接。')
  return raw
}
class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

export async function request(origin: string, path: string, init: RequestInit = {}) {
  const res = await fetch(origin + path, { ...init, redirect: 'error', signal: AbortSignal.timeout(6000) })
  if (!res.ok)
    throw new HttpError(res.status)
  return res.json() as Promise<Record<string, any>>
}

export async function sessionToken(origin: string, token: string | undefined) {
  const path = '/api/auth/session'
  try {
    const info = await request(origin, path, token ? { headers: { Authorization: `Bearer ${token}` } } : {})
    return info.authenticated ? token : undefined
  }
  catch (error) {
    if (!token || !(error instanceof HttpError) || error.status !== 401)
      throw error
    // Confirm the anonymous session endpoint is available before showing the pairing form.
    await request(origin, path)
    return undefined
  }
}

export async function pair(origin: string, raw: string) {
  const response = await request(origin, '/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      subject_token: credential(raw),
      subject_token_type: 'urn:t3:params:oauth:token-type:environment-bootstrap',
      requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    }),
  })
  if (typeof response.access_token !== 'string' || !response.access_token)
    throw new Error('未返回凭据')
  return response.access_token as string
}
