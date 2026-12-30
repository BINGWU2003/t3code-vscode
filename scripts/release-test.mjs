import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { releaseInfo } from './build-info.mjs'
import { canCreate, changesetFiles, isVersionBump, originalHash, releaseNotes, validatePR, verifyFile, verifyMetadata } from './release.mjs'

const sha = 'a'.repeat(40)
const other = 'b'.repeat(40)
const version = '1.2.3'
const pkg = { name: 't3code-vscode', publisher: 'BINGWU2003', version }
const info = releaseInfo({ tag: 'v0.1.18', commit: other, releasedAt: '2026-12-26T00:39:33Z' }, version)
const hash = 'e'.repeat(64)
const asset = { name: 't3code-vscode-1.2.3.vsix', state: 'uploaded', digest: `sha256:${hash}` }
const release = {
  target_commitish: sha,
  tag_name: 'v1.2.3',
  draft: false,
  prerelease: false,
  published_at: '2026-12-27T00:00:00Z',
  body: `Notes\r\nSHA256: ${hash}\r\n`,
  assets: [asset],
}

test('only a stable, strictly increasing version can be released', () => {
  assert(!isVersionBump(pkg, pkg))
  for (const version of ['1.2.4', '1.3.0', '2.0.0'])
    assert(isVersionBump(pkg, { ...pkg, version }))
  for (const version of ['0.99.99', '1.2.1', '1.2.4-rc.1', '1.3.0+git', '1.3.00', 'v1.3.0'])
    assert.throws(() => isVersionBump(pkg, { ...pkg, version }))
  assert.throws(() => isVersionBump({ ...pkg, version: '1.0.0-dev' }, pkg))
  assert.throws(() => isVersionBump(pkg, { ...pkg, name: 'other' }))
})

test('requires exact merged version PR, same repository and no unconsumed changesets', () => {
  const repo = { full_name: 'org/extension' }
  const base = { repo, ref: 'main' }
  const head = { repo, ref: 'changeset-release/main' }
  const pr = { base, head, merged_at: '2026-12-20', merge_commit_sha: sha }
  const validate = (pulls, files = ['README.md', 'config.json']) => validatePR(pulls, repo.full_name, sha, files)
  validate([pr])
  assert.throws(() => validate([]))
  for (const change of [
    { merged_at: null },
    { merge_commit_sha: other },
    { base: { repo, ref: 'master' } },
    { head: { repo, ref: 'feature' } },
    { head: { ...head, repo: null } },
    { head: { ...head, repo: { full_name: 'fork/extension' } } },
    { base: { ...base, repo: null } },
  ])
    assert.throws(() => validate([{ ...pr, ...change }]))
  assert.throws(() => validate([pr], ['remaining.md']))
  const files = changesetFiles(sha, (...args) => {
    assert.deepEqual(args, ['git', 'ls-tree', '-rz', '--name-only', `${sha}:.changeset`])
    return 'README.md\0待发布.md\0'
  })
  assert.throws(() => validate([pr], files), /Unconsumed/)
})

test('requires meaningful first changelog section and reserves the digest field', () => {
  const notes = releaseNotes('# Extension\r\n## 1.2.3\r\n- New\r\n## 1.2.2\r\nOld', info)
  assert.match(notes, /New/)
  assert.match(notes, /pingdotgg\/t3code\/releases\/tag\/v0.1.18/)
  assert.doesNotMatch(notes, /Old/)
  for (const changelog of ['', '## 1.2.3\n\n### Patch Changes\n', '## 1.2.3\n## 1.2.2\nOld', '## 1.2.30\nWrong', '## 1.2.3\nSHA256: spoof'])
    assert.throws(() => releaseNotes(changelog, info))
})

test('checks downloaded bytes, manifest and every upstream field', () => {
  const path = new URL(import.meta.url)
  verifyFile(path, createHash('sha256').update(readFileSync(path)).digest('hex'))
  assert.throws(() => verifyFile(path, hash))
  verifyMetadata(pkg, info, pkg, info)
  for (const key of Object.keys(info))
    assert.throws(() => verifyMetadata(pkg, { ...info, [key]: 'other' }, pkg, info))
  for (const key of ['version', 'name', 'publisher'])
    assert.throws(() => verifyMetadata({ ...pkg, [key]: 'other' }, info, pkg, info))
})

test('retries require the exact tag, commit, final Release, uploaded asset and one SHA256', () => {
  assert.equal(originalHash(release, sha, sha, version), hash)
  assert.throws(() => originalHash(release, other, sha, version))
  for (const change of [
    { tag_name: 'v1.2.2' },
    { target_commitish: other },
    { draft: true },
    { prerelease: true },
    { published_at: null },
    { published_at: undefined },
    { published_at: 'invalid' },
    { body: '' },
    { body: 'SHA256: short' },
    { body: release.body.repeat(2) },
    { assets: [] },
    { assets: [asset, asset] },
    { assets: [{ ...asset, name: 'other.vsix' }] },
    { assets: [{ ...asset, state: 'new' }] },
    { assets: [{ ...asset, digest: 'sha256:wrong' }] },
  ])
    assert.throws(() => originalHash({ ...release, ...change }, sha, sha, version))
})

test('only initial push creates, retries reuse identical originals, conflicts fail closed', () => {
  assert(canCreate('push', '', '', hash))
  assert(!canCreate('push', '', hash, hash))
  const changed = 'c'.repeat(64)
  for (const event of ['push', 'workflow_dispatch']) {
    assert(!canCreate(event, hash, hash, hash))
    assert.throws(() => canCreate(event, hash, '', hash))
    assert.throws(() => canCreate(event, hash, changed, changed))
    assert.throws(() => canCreate(event, hash, hash, changed))
    assert.throws(() => canCreate(event, '', changed, hash))
  }
  assert.throws(() => canCreate('workflow_dispatch', '', '', hash))
  assert.throws(() => canCreate('workflow_dispatch', '', hash, hash))
})
