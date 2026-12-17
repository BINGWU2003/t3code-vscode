import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import process from 'node:process'

// TypeScript emits JS but cannot serialize a few large Effect schema types.
// Use a declaration facade backed by their checked TS sources. Never guess types.
const require = createRequire(import.meta.url)
const result = spawnSync(
  process.execPath,
  ['--max-old-space-size=4608', require.resolve('typescript/bin/tsc'), '-p', '.', '--pretty', 'false'],
  { encoding: 'utf8', maxBuffer: 16e6 },
)
if (result.error)
  throw result.error
if (result.status !== 0) {
  const diagnostics = result.stdout.trim().split(/[\r\n]+/)
  const sources = new Set()
  for (const diagnostic of diagnostics) {
    const match = diagnostic.match(/^src\/([\w./-]+)\.ts\(\d+,\d+\): error TS7056:/)
    if (!match || ![1, 2].includes(result.status) || result.stderr)
      throw new Error(result.stderr + result.stdout)
    sources.add(match[1])
  }
  for (const file of sources) {
    const target = `dist/${file}`
    if (!existsSync(`${target}.js`) || existsSync(`${target}.d.ts`))
      throw new Error(`Unexpected compiler output: ${file}`)
    copyFileSync(`src/${file}.ts`, `${target}.inference.ts`)
    writeFileSync(`${target}.d.ts`, `export * from "./${file.split('/').pop()}.inference.js";\n`)
    console.log('Preserved schema inference:', file)
  }
}
