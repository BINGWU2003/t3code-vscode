import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { badge, buildInfo } from './build-info.mjs'
import { checkCandidate, probe, recent, tagCommit, update, validateRelease } from './update-upstream.mjs'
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

test('failed setup, typecheck, build or test restores the original checkout, dependencies and outputs', (t) => {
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
  fs.writeFileSync(`${upstream}/LICENSE`, 'license')
  git('add', 'LICENSE')
  const next = commit('v0.1.15')
  const current = commit('v0.1.16')
  fs.writeFileSync('package.json', JSON.stringify({ version: '1.0.0' }))
  const files = [lock, 'README.md', 'README.zh-CN.md', 'LICENSE.t3code', 'dist/old']
  const contents = new Map()
  for (const file of files) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const text = file === lock ? JSON.stringify(current) : badge(current)
    fs.writeFileSync(file, text)
    contents.set(file, text)
  }
  for (const failure of ['pnpm setup:upstream', 'pnpm typecheck', 'pnpm build', 'pnpm test']) {
    const attempts = []
    assert.throws(() => update(current, next, (command) => {
      const revision = currentRelease().commit
      attempts.push([revision, command])
      if (revision === current.commit)
        return
      assert.equal(revision, next.commit)
      assert.equal(fs.readFileSync('README.zh-CN.md', 'utf8'), badge(next))
      fs.mkdirSync('dist', { recursive: true })
      fs.writeFileSync('dist/new', 'generated')
      if (command === failure)
        throw new Error('simulated failure')
    }), /simulated failure/)
    assert.deepEqual(attempts.at(-1), [current.commit, 'pnpm setup:upstream'])
    assert.deepEqual(currentRelease(), current)
    for (const [file, text] of contents)
      assert.equal(fs.readFileSync(file, 'utf8'), text)
    assert.ok(!fs.existsSync('dist/new'))
  }
})

test('build metadata follows the packaged versions and rejects malformed release records', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 't3-info-'))
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }))
  const write = (file, value) => fs.writeFileSync(path.join(temp, file), JSON.stringify(value))
  write(lock, validateRelease(release, release.tag_name, sha))
  write('package.json', { version: '1.2.3' })
  const info = buildInfo(temp)
  assert.equal(info.extensionVersion, '1.2.3')
  assert.ok(badge(info).includes('/releases/tag/v0.1.16'))
  write(lock, { ...info, commit: 'invalid' })
  assert.throws(() => buildInfo(temp), /锁定记录/)
})

test('probe peels annotated tags and verifies lock before checking latest', async () => {
  const pin = validateRelease(release, release.tag_name, sha)
  const ref = `refs/tags/${pin.tag}`
  const other = 'b'.repeat(40)
  assert.equal(tagCommit(`${other}\t${ref}\n${sha}\t${ref}^{}\n`, pin.tag), sha)
  assert.equal(tagCommit(`${sha}\t${ref}`, pin.tag), sha)
  assert.throws(() => tagCommit(`${sha}\t${ref}^{}`, pin.tag))
  let calls = 0
  const latest = () => {
    calls++
    return release
  }
  await assert.rejects(probe(pin, other, () => pin, latest))
  await assert.rejects(probe(pin, sha, () => ({ ...pin, commit: other }), latest))
  await assert.rejects(probe(pin, sha, () => ({ ...pin, releasedAt: 'changed' }), latest))
  assert.equal(calls, 0)
  assert.deepEqual(await probe(pin, sha, () => pin, latest), { tag: pin.tag, changed: false })
  await assert.rejects(probe(pin, sha, () => pin, () => ({ ...release, target_commitish: other })))
  await assert.rejects(probe(pin, sha, () => pin, () => ({ ...release, prerelease: true })))
  assert.deepEqual(await probe(pin, sha, () => pin, () => ({ ...release, tag_name: 'v0.1.19' })), { tag: 'v0.1.19', changed: true })
  const selected = 'v0.1.20'
  const resolve = tag => tag === pin.tag ? pin : { ...pin, tag }
  assert.deepEqual(await probe(pin, sha, resolve, () => assert.fail(), selected), { tag: selected, changed: true })
  const packaged = []
  checkCandidate(cmd => packaged.push(cmd), true)
  assert.deepEqual(packaged, ['pnpm setup:upstream', 'pnpm typecheck', 'pnpm ext:package', 'pnpm test'])
  const checks = []
  checkCandidate(cmd => checks.push(cmd))
  assert.deepEqual(checks, ['pnpm setup:upstream', 'pnpm typecheck', 'pnpm build', 'pnpm test'])
})
