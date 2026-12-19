import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import process from 'node:process'
import ts from 'typescript'
import { parse } from 'yaml'
import { currentRelease, upstream } from '../../../scripts/upstream.mjs'
import {
  clientEntries,
  exportTarget,
  imports,
  packageName,
  vendorClosure,
  wholePackages,
} from './closure.mjs'

const read = file => readFileSync(file, 'utf8')
const json = file => JSON.parse(read(file))
const save = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
const stripSourceMapComment = text => `${text.replace(/\r?\n?\/\/# sourceMappingURL=[^\r\n]+$/, '')}\n`
function untarText(archive, entry) {
  return execFileSync('tar', ['-xOzf', archive, entry], { encoding: 'utf8', maxBuffer: 16e6 })
}

const rootPkg = json('package.json')
process.chdir('../..')
const release = currentRelease()
const checkout = resolve(upstream)
process.chdir('packages/t3-sdk')
if (!existsSync(`${checkout}/packages/contracts/src`))
  throw new Error('Run git -C upstream/t3code sparse-checkout add packages')
const root = `${checkout}/packages`
const { catalog } = parse(read(`${checkout}/pnpm-workspace.yaml`))
const manifest = name => json(`${root}/${name}/package.json`)
const entries = new Set(clientEntries.filter(s => existsSync(`${root}/${packageName(s).slice(9)}`)))
const all = new Map()
if (existsSync(`${root}/terminal-ghostty/src`))
  wholePackages.add('terminal-ghostty')
for (const name of wholePackages) {
  const src = `${root}/${name}/src`
  const files = readdirSync(src, { recursive: true })
    .map(f => `src/${f.replaceAll('\\', '/')}`)
    .filter(
      f =>
        f.endsWith('.ts')
        && !/\.(?:test|bench)\.ts$|\/testing\/|\/(?:managedPolicyFile|nodeSqliteClient|envTrampoline)\.ts$/.test(
          f,
        ),
    )
  all.set(name, files)
  for (const file of files) {
    for (const spec of imports(read(`${root}/${name}/${file}`))) {
      if (spec.startsWith('@t3tools/'))
        entries.add(spec)
    }
  }
}
for (const [name, files] of vendorClosure(root, entries).byPackage) all.set(name, files)

const out = '.'
for (const dir of ['src', 'dist', 'vendor']) rmSync(`${out}/${dir}`, { recursive: true, force: true })

const paths = new Map()
const deps = {}
const exports = { '.': rootPkg.exports['.'] }

for (const [name, files] of all) {
  const pkg = manifest(name)
  for (const f of files) {
    const file = `${name}/${f}`
    if (!/^[\w./-]+$/.test(file) || file.includes('..') || /\/server\/|managedPolicyFile/.test(file))
      throw new Error(file)
    const dest = `${out}/src/${file}`
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, read(`${root}/${file}`).replaceAll('\r\n', '\n'))
  }
  for (const [key, entry] of Object.entries(pkg.exports)) {
    const file = exportTarget(entry)?.replace(/^\.\//, '')
    if (files.includes(file))
      paths.set(name + key.slice(1), `${name}/${file}`)
  }
  for (const [dep, range] of Object.entries(pkg.dependencies ?? {})) {
    if (dep.startsWith('@t3tools/') || dep === 'ffi-rs' || !wholePackages.has(name))
      continue
    const version = range === 'catalog:' ? catalog[dep] : range
    if (!version || !/^[~^]?\d+\.\d+\.\d+/.test(version))
      throw new Error(`${dep} ${version}`)
    deps[dep] = version
  }
}

// TypeScript 5.9's DOM library predates the CSS field-sizing property.
if (all.has('terminal-ghostty'))
  writeFileSync('src/terminal-ghostty/fieldSizing.d.ts', 'interface CSSStyleDeclaration { fieldSizing: string }\n')

for (const f of readdirSync('patches')
  .filter(f => f.endsWith('.patch'))
  .sort()) {
  execFileSync('git', ['apply', '--unidiff-zero', '--directory=src', `patches/${f}`], {
    stdio: 'inherit',
  })
}

for (const [alias, file] of Object.entries({
  'rpc/session': 'rpc/session',
  'rpc/http': 'rpc/http',
  'connection/model': 'connection/model',
  'state/server-config-projection': 'state/serverConfigProjection',
  'state/thread-tag-filter': 'state/threadTagFilter',
})) {
  paths.set(`client-runtime/${alias}`, `client-runtime/src/${file}.ts`)
}

const extraVendorExports = new Set([
  'provider-core/client',
  'secret-provider-definitions/registry',
  'secret-provider-onepassword/shared/definition',
])

for (const [key, file] of paths) {
  if (!wholePackages.has(key.split('/')[0]) && !extraVendorExports.has(key))
    continue
  const base = `./dist/${file.slice(0, -3)}`
  exports[`./${key}`] = { types: `${base}.d.ts`, import: `${base}.js` }
}

// Resolve both runtime and type imports before emitting declarations.
for (const [name, files] of all) {
  for (const f of files) {
    const file = `${name}/${f}`
    const dest = `${out}/src/${file}`
    let src = read(dest)
    const ast = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true)
    const edits = []
    function visit(node) {
      if (
        ts.isStringLiteral(node)
        && (node.parent.moduleSpecifier === node
          || (ts.isCallExpression(node.parent) && node.parent.expression.kind === ts.SyntaxKind.ImportKeyword)
          || (ts.isLiteralTypeNode(node.parent) && ts.isImportTypeNode(node.parent.parent)))
      ) {
        const spec = node.text
        // Vite resolves these URLs relative to the emitted SDK modules.
        if (name === 'terminal-ghostty' && /^\.\/(?:vendor|fonts)\/[\w.-]+\.(?:wasm|woff2)\?url(?:&no-inline)?$/.test(spec)) {
          const asset = posix.join(posix.dirname(file), spec.split('?')[0])
          mkdirSync(dirname(`dist/${asset}`), { recursive: true })
          copyFileSync(`${root}/${asset}`, `dist/${asset}`)
          return
        }
        if (spec.startsWith('.') && spec.endsWith('.json')) {
          const asset = posix.join(posix.dirname(file), spec)
          if (!asset.startsWith(`${name}/src/`))
            throw new Error(asset)
          copyFileSync(`${root}/${asset}`, `${out}/src/${asset}`)
          if (!node.parent.attributes)
            edits.push([node.end, node.end, ' with { type: "json" }'])
          return
        }
        let target
        if (spec.startsWith('@t3tools/')) {
          target = paths.get(spec.slice(9))
          if (!target)
            throw new Error(`Unknown ${spec} in ${file}`)
        }
        else if (spec.startsWith('.')) {
          const base = posix.join(posix.dirname(file), spec.replace(/\.[jt]s$/, ''))
          target = [`${base}.ts`, `${base}/index.ts`].find(x => existsSync(`${out}/src/${x}`))
          if (!target)
            throw new Error(`${file} ${spec}`)
        }
        if (target) {
          const rel = posix.relative(posix.dirname(file), target).replace(/\.ts$/, '.js')
          edits.push([node.getStart(), node.end, JSON.stringify(rel.startsWith('.') ? rel : `./${rel}`)])
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(ast)
    for (const [start, end, value] of edits.reverse()) src = src.slice(0, start) + value + src.slice(end)
    writeFileSync(dest, src)
  }
}

for (const [name, entry] of [
  ['shared', 'formatBytes'],
  ['client-runtime', 'rpc/session'],
]) {
  const base = `./dist/${name}/index`
  const target = exports[`./${name}/${entry}`].import.slice((`./dist/${name}/`).length)
  writeFileSync(`${out}/src/${name}/index.ts`, `export * from "./${target}";\n`)
  exports[`./${name}`] = { types: `${base}.d.ts`, import: `${base}.js` }
}

// Bundle @pierre/words core + wasm from upstream apps/web/deps so downstream clients don't need local tarballs.
const webPkg = json(`${checkout}/apps/web/package.json`)
const wordsSpec = webPkg.dependencies?.['@pierre/words']
if (!wordsSpec?.startsWith('file:')) {
  throw new Error(`Expected file: dependency for @pierre/words in apps/web/package.json, got ${wordsSpec}`)
}
const wordsTarballRel = wordsSpec.slice('file:'.length)
const wordsTarball = resolve(`${checkout}/apps/web`, wordsTarballRel)
if (!existsSync(wordsTarball))
  throw new Error(`Missing @pierre/words tarball: ${wordsTarball}`)

const wordsOut = `${out}/vendor/pierre-words`
mkdirSync(wordsOut, { recursive: true })
for (const name of ['core.js', 'core.d.ts', 'types.d.ts', 'internal.d.ts']) {
  writeFileSync(`${wordsOut}/${name}`, stripSourceMapComment(untarText(wordsTarball, `package/dist/${name}`)))
}
writeFileSync(`${wordsOut}/words.wasm.mjs`, untarText(wordsTarball, 'package/dist/words.wasm.mjs'))
writeFileSync(
  `${wordsOut}/words.wasm.d.ts`,
  'declare const bytes: Uint8Array<ArrayBuffer>;\nexport default bytes;\n',
)
writeFileSync(`${out}/LICENSE.pierre-words`, untarText(wordsTarball, 'package/LICENSE.md'))
writeFileSync(`${out}/NOTICE.pierre-words`, untarText(wordsTarball, 'package/NOTICE.md'))
const wordsPkg = JSON.parse(untarText(wordsTarball, 'package/package.json'))
const wordsFork = JSON.parse(untarText(wordsTarball, 'package/t3-fork.json'))

exports['./pierre-words/core'] = {
  types: './vendor/pierre-words/core.d.ts',
  import: './vendor/pierre-words/core.js',
}
exports['./pierre-words/wasm'] = {
  types: './vendor/pierre-words/words.wasm.d.ts',
  import: './vendor/pierre-words/words.wasm.mjs',
}

for (const name of ['@types/hast', '@types/mdast', '@types/three']) deps[name] = rootPkg.dependencies[name]
const sharedDev = manifest('shared').devDependencies
for (const name of ['koffi', '@types/culori']) {
  const version = sharedDev?.[name]
  if (version)
    deps[name] = version === 'catalog:' ? catalog[name] : version
}

const manifestNext = { ...rootPkg, version: release.tag.slice(1), exports, dependencies: Object.fromEntries(Object.keys(deps).sort().map(name => [name, deps[name]])) }
if (process.argv.includes('--sync'))
  save('package.json', manifestNext)
else if (JSON.stringify(rootPkg) !== JSON.stringify(manifestNext))
  throw new Error('SDK manifest changed. Run pnpm sync && pnpm install')

save('upstream.json', {
  ...release,
  packages: [...all.keys()].sort(),
  pierreWords: {
    version: wordsPkg.version,
    tarball: wordsTarballRel,
    ...wordsFork,
  },
})
save(`${out}/tsconfig.json`, {
  compilerOptions: {
    target: 'ES2023',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
    noUncheckedIndexedAccess: true,
    skipLibCheck: true,
    resolveJsonModule: true,
    declaration: true,
    noEmitOnError: false,
    rootDir: 'src',
    outDir: 'dist',
    lib: ['ESNext', 'DOM', 'DOM.Iterable'],
  },
  include: ['src'],
})
console.log('t3-sdk', release.commit, all.size, 'packages', Object.keys(exports).length, 'exports')
