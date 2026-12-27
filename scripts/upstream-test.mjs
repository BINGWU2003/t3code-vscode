import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { badge, buildInfo } from './build-info.mjs'
import { prepareWeb } from './prepare-web.mjs'
import { recent, update, validateRelease } from './update-upstream.mjs'
import { currentRelease, git, lock, upstream } from './upstream.mjs'

const sha = 'a'.repeat(40)
const release = { tag_name: 'v0.1.16', published_at: '2026-12-12T12:02:00Z', draft: false, prerelease: false, target_commitish: sha }

test('filters unstable tags and pages through nightly releases', async () => {
  const results = await recent(async url => url.endsWith('page=1')
    ? Array.from({ length: 100 }, () => ({ ...release, prerelease: true }))
    : [{ ...release, draft: true }, { ...release, tag_name: 'v1.1.1-nightly' }, ...Array.from({ length: 24 }, (_, i) => ({ ...release, tag_name: `v1.0.${24 - i}` }))])
  assert.equal(results.length, 20)
  assert.equal(results[0].tag_name, 'v1.0.24')
  assert.equal(results.at(-1).tag_name, 'v1.0.5')
})

test('rejects mismatched tags, commits and non-public releases', () => {
  assert.equal(validateRelease(release, release.tag_name, sha).commit, sha)
  for (const change of [{ draft: true }, { prerelease: true }, { target_commitish: 'main' }, { target_commitish: 'b'.repeat(40) }, { tag_name: 'v1.0.0' }])
    assert.throws(() => validateRelease({ ...release, ...change }, release.tag_name, sha))
})

test('shallow checkout fetches only the locked tag and rejects a mismatched tag', (t) => {
  const cwd = process.cwd()
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 't3-shallow-'))
  process.chdir(temp)
  t.after(() => {
    process.chdir(cwd)
    fs.rmSync(temp, { recursive: true, force: true })
  })
  execFileSync('git', ['init', '-q', 'source'])
  const source = (...args) => execFileSync('git', ['-C', 'source', ...args], { encoding: 'utf8' }).trim()
  for (const tag of ['v0.1.15', 'v0.1.16']) {
    source('-c', 'user.name=test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', tag)
    source('tag', tag)
  }
  const current = { tag: 'v0.1.16', commit: source('rev-parse', 'HEAD'), releasedAt: release.published_at }
  fs.writeFileSync(lock, JSON.stringify(current))
  execFileSync('git', ['clone', '-q', '--no-local', '--depth=1', '--no-tags', 'source', upstream])
  assert.equal(git('tag'), '')
  assert.deepEqual(currentRelease(), current)
  assert.equal(git('tag'), current.tag)
  assert.equal(git('rev-parse', '--is-shallow-repository'), 'true')
  fs.writeFileSync(lock, JSON.stringify({ ...current, tag: 'v0.1.15' }))
  assert.throws(() => currentRelease(), /提交是否一致/)
})

test('Web cache is reusable, invalidates on adapter changes and rolls back failed patches', (t) => {
  const cwd = process.cwd()
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 't3-cache-'))
  process.chdir(temp)
  t.after(() => {
    process.chdir(cwd)
    fs.rmSync(temp, { recursive: true, force: true })
  })
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, value)
  }
  const app = `${upstream}/apps/web`
  write(`${app}/src/bootstrap.ts`, 'import "@t3tools/contracts/foo"')
  write(`${app}/src/example.test.ts`, '')
  write(`${app}/public/apple-touch-icon.png`, 'icon')
  execFileSync('git', ['init', '-q', upstream])
  git('add', '.')
  git('-c', 'user.name=test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture')
  git('tag', release.tag_name)
  write(lock, JSON.stringify({ tag: release.tag_name, commit: git('rev-parse', 'HEAD'), releasedAt: release.published_at }))
  write('t3-web/package.json', '{}')
  write('scripts/prepare-web.mjs', '')
  write('scripts/adapt.mjs', '')
  write('scripts/patches/test.mjs', '')
  prepareWeb()
  const cached = 't3-web/.cache/src/bootstrap.ts'
  assert.equal(fs.readFileSync(cached, 'utf8'), 'import "t3-sdk/contracts/foo"')
  assert.ok(!fs.existsSync('t3-web/.cache/src/example.test.ts'))
  assert.ok(!fs.existsSync('t3-web/src'))
  write('t3-web/.cache/marker', '')
  prepareWeb()
  assert.ok(fs.existsSync('t3-web/.cache/marker'))
  write('scripts/patches/test.mjs', '// revised')
  prepareWeb()
  assert.ok(!fs.existsSync('t3-web/.cache/marker'))
  write('t3-web/.cache/marker', '')
  write('scripts/adapt.mjs', 'process.exit(1)')
  assert.throws(() => prepareWeb(), /adapt.mjs/)
  assert.ok(fs.existsSync('t3-web/.cache/marker'))
  write('scripts/adapt.mjs', '// revised')
  prepareWeb()
  assert.ok(!fs.existsSync('t3-web/.cache/marker'))
  assert.equal(git('status', '--porcelain'), '')
})

test('failed sync, install, build and test restore the original checkout and outputs', (t) => {
  const cwd = process.cwd()
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 't3-test-'))
  process.chdir(temp)
  t.after(() => {
    process.chdir(cwd)
    fs.rmSync(temp, { recursive: true, force: true })
  })
  fs.mkdirSync(upstream, { recursive: true })
  execFileSync('git', ['init', '-q', upstream])
  function commit(tag) {
    git('-c', 'user.name=test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', tag)
    git('tag', tag)
    return { tag, commit: git('rev-parse', 'HEAD'), releasedAt: release.published_at }
  }
  const next = commit('v0.1.15')
  const current = commit('v0.1.16')
  const files = [lock, 'README.md', 't3-web/package.json', 'pnpm-lock.yaml', 'packages/t3-sdk/package.json', 'packages/t3-sdk/dist/old', 'node_modules/old', 'packages/t3-sdk/node_modules/old', 't3-web/.cache/src/old', 'dist/old', 't3-web/node_modules/old']
  for (const file of files) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, file === lock ? JSON.stringify(current) : '{"dependencies":{}}')
  }
  for (const failure of [1, 2, 3, 4]) {
    let calls = 0
    assert.throws(() => update(current, next, () => {
      assert.equal(currentRelease().commit, next.commit)
      fs.mkdirSync('t3-web/.cache/src', { recursive: true })
      fs.writeFileSync('t3-web/.cache/src/new', 'generated')
      if (++calls === failure)
        throw new Error('simulated failure')
    }), /simulated failure/)
    assert.deepEqual(currentRelease(), current)
    for (const file of files)
      assert.ok(fs.existsSync(file), file)
    assert.ok(!fs.existsSync('t3-web/.cache/src/new'))
  }
})

test('build metadata follows the packaged versions and rejects Web release drift', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 't3-info-'))
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }))
  fs.mkdirSync(path.join(temp, 't3-web'))
  const write = (file, value) => fs.writeFileSync(path.join(temp, file), JSON.stringify(value))
  write(lock, validateRelease(release, release.tag_name, sha))
  write('package.json', { version: '1.2.3' })
  write('t3-web/package.json', { version: '0.1.16' })
  const info = buildInfo(temp)
  assert.equal(info.extensionVersion, '1.2.3')
  assert.ok(badge(info).includes('/releases/tag/v0.1.16'))
  write('t3-web/package.json', { version: '0.1.17' })
  assert.throws(() => buildInfo(temp), /pnpm sync/)
})
