import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, promises, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { runTests } from '@vscode/test-electron'

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  socket.close()
  return port
}

const root = resolve(import.meta.dirname, '..')
const runtime = join(process.env.LOCALAPPDATA || '', 'Programs', 't3code')
const bundled = join(runtime, 'T3 Code (Beta).exe')
const useDesktop = !process.env.T3_TEST_CLI && existsSync(bundled)
const exe = useDesktop ? bundled : process.env.T3_TEST_CLI || 't3'
const args = useDesktop ? [join(runtime, 'resources/server.asar/apps/server/dist/bin.mjs')] : []
const temp = mkdtempSync(join(tmpdir(), 't3-extension-'))
const project = join(temp, 'sample')
const home = join(temp, 'server')
const user = join(temp, 'profile')
mkdirSync(project)
mkdirSync(join(user, 'User'), { recursive: true })
writeFileSync(join(project, 'sample.ts'), 'const first = 1\nconst second = 2\n')
const port = await freePort()
const debug = await freePort()
const origin = `http://127.0.0.1:${port}`
writeFileSync(join(user, 'User/settings.json'), JSON.stringify({
  't3code.serverUrl': origin,
  't3code.autoOpenWorkspace': 'always',
  'workbench.startupEditor': 'none',
}))
const env = { ...process.env, T3CODE_HOME: home, ...(useDesktop ? { ELECTRON_RUN_AS_NODE: '1', T3CODE_DESKTOP_CLI_LAUNCHER: '1' } : {}) }
const options = { cwd: project, env, windowsHide: true, stdio: 'ignore' }
const server = spawn(exe, [...args, 'serve', '--host', '127.0.0.1', '--port', String(port), '--base-dir', home], options)
try {
  for (let attempt = 0; ; attempt++) {
    if (server.exitCode !== null || attempt === 120)
      throw new Error('Test T3 server failed to start')
    if ((await fetch(`${origin}/.well-known/t3/environment`).catch(() => null))?.ok)
      break
    await delay(250)
  }
  const result = JSON.parse(execFileSync(exe, [...args, 'auth', 'pairing', 'create', '--base-dir', home, '--json'], {
    ...options,
    stdio: ['ignore', 'pipe', 'ignore'],
    encoding: 'utf8',
  }))
  if (!result.credential)
    throw new Error(`Expected a temporary token, received keys ${Object.keys(result)}`)
  writeFileSync(join(temp, 'pair'), result.credential, { mode: 0o600 })
  delete process.env.ELECTRON_RUN_AS_NODE
  await runTests({
    vscodeExecutablePath: process.env.VSCODE_TEST_EXE,
    extensionDevelopmentPath: process.env.T3_TEST_EXTENSION_PATH || root,
    extensionTestsPath: join(root, 'scripts/vscode-smoke.cjs'),
    extensionTestsEnv: { T3_TEST_EDITOR_FIRST: process.env.T3_TEST_EDITOR_FIRST ?? '1', T3_TEST_DIR: temp, T3_TEST_PORT: String(debug), T3CODE_HOME: home },
    launchArgs: [project, '--disable-extensions', '--disable-telemetry', `--user-data-dir=${user}`, `--extensions-dir=${join(temp, 'extensions')}`, `--remote-debugging-port=${debug}`],
  })
}
finally {
  if (server.exitCode === null) {
    server.kill()
    await Promise.race([once(server, 'exit'), delay(3000)])
  }
  await delay(1000)
  try {
    await promises.rm(temp, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 })
  }
  catch {
    console.warn('Temporary test profile still in use:', temp)
  }
}
