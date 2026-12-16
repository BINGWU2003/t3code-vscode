import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'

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
  if (!raw.includes('://'))
    return raw
  let u = new URL(raw)
  if (u.protocol === 't3code:')
    u = new URL(u.searchParams.get('pairingUrl') || '')
  const token = new URLSearchParams(u.hash.slice(1)).get('token') || u.searchParams.get('token')
  if (!token)
    throw new Error('无效的配对链接')
  return token
}
export async function request(origin: string, path: string, init: RequestInit = {}) {
  const res = await fetch(origin + path, { ...init, redirect: 'error', signal: AbortSignal.timeout(6000) })
  if (!res.ok)
    throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<Record<string, any>>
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

/** Only the desktop-installed CLI, never a workspace executable. */
export async function desktopLink() {
  const shell = join(process.env.SystemRoot || 'C:/Windows', 'System32', 'cmd.exe')
  const { stdout } = await promisify(execFile)(
    shell,
    ['/d', '/c', '.\\t3.cmd pair --ttl 1m --label VSCode'],
    {
      windowsHide: true,
      cwd: join(homedir(), '.t3', 'bin'),
      timeout: 12000,
      encoding: 'utf8',
    },
  )
  const link = stdout.match(/https?:\/\/\S+token=[\w.-]+/)?.[0]
  if (!link)
    throw new Error('无法获取配对链接')
  return link
}
