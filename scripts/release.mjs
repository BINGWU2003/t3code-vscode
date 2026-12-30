import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import { releaseInfo } from './build-info.mjs'
import { tagCommit } from './update-upstream.mjs'
import { lock, upstream } from './upstream.mjs'

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const commit = /^[a-f0-9]{40}$/
const digest = /^[a-f0-9]{64}$/

export function isVersionBump(previous, current) {
  assert.equal(current.name, 't3code-vscode')
  assert.equal(previous.name, current.name)
  assert.equal(current.publisher, 'BINGWU2003')
  assert.match(previous.version, stable)
  assert.match(current.version, stable)
  const before = previous.version.split('.').map(BigInt)
  const after = current.version.split('.').map(BigInt)
  const index = after.findIndex((n, i) => n !== before[i])
  if (index < 0)
    return false
  assert(after[index] > before[index], 'Refusing a version rollback')
  return true
}

export function validatePR(pulls, repo, sha, files) {
  assert(pulls.some(pr => pr.merged_at && pr.merge_commit_sha === sha
    && pr.base.ref === 'main' && pr.base.repo?.full_name === repo
    && pr.head.ref === 'changeset-release/main' && pr.head.repo?.full_name === repo), 'Expected a merged Changesets PR for this commit')
  assert(!files.some(file => file !== 'README.md' && /(?:\.md|\/changes\.json)$/i.test(file)), 'Unconsumed changesets')
}

export function releaseNotes(changelog, pin) {
  const [latest] = changelog.replaceAll('\r\n', '\n').split(/^## /m).slice(1)
  const version = pin.extensionVersion
  assert(latest?.startsWith(`${version}\n`) && latest.slice(version.length).replace(/^#+ .*$/gm, '').trim(), 'Expected current version and release notes first in CHANGELOG.md')
  assert(!/^SHA256:/im.test(latest), 'Reserved SHA256 field')
  const repo = `https://github.com/${pin.repository}`
  return `## ${latest.trim()}\n\nExtension v${version} · [T3 Web ${pin.tag}](${repo}/releases/tag/${pin.tag}) · [${pin.commit.slice(0, 8)}](${repo}/commit/${pin.commit}) · Stable\n`
}

function filename(version) {
  assert.match(version, stable)
  return `t3code-vscode-${version}.vsix`
}

export function originalHash(release, tagged, sha, version) {
  assert.match(sha, commit)
  assert.equal(tagged, sha, 'Conflicting release tag')
  assert.equal(release.tag_name, `v${version}`)
  assert.equal(release.target_commitish, sha, 'Conflicting release target')
  assert.equal(release.draft, false)
  assert.equal(release.prerelease, false)
  assert(typeof release.published_at === 'string' && Number.isFinite(Date.parse(release.published_at)), 'Release is not published')
  const lines = release.body.split(/\r?\n/).filter(line => /^SHA256:/i.test(line))
  assert.equal(lines.length, 1, 'Expected exactly one original SHA256')
  assert.match(lines[0], /^SHA256: [a-f0-9]{64}$/)
  const hash = lines[0].slice(8)
  const assets = release.assets.filter(asset => asset.name === filename(version))
  assert.equal(assets.length, 1, 'Missing or ambiguous original VSIX')
  assert.equal(assets[0].state, 'uploaded')
  if (assets[0].digest != null)
    assert.equal(assets[0].digest, `sha256:${hash}`)
  return hash
}

export function verifyFile(path, hash) {
  assert.match(hash, digest)
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), hash, 'VSIX SHA256 mismatch')
}

export function verifyPackage(path, hash, pkg, info) {
  verifyFile(path, hash)
  const manifest = JSON.parse(run('unzip', '-p', path, 'extension/package.json'))
  const metadata = JSON.parse(run('unzip', '-p', path, 'extension/dist/web/upstream.json'))
  verifyMetadata(manifest, metadata, pkg, info)
}

export function verifyMetadata(manifest, metadata, pkg, info) {
  for (const key of ['name', 'version', 'publisher', 'main', 'license'])
    assert.equal(manifest[key], pkg[key])
  assert.deepEqual(metadata, info)
}

function run(cmd, ...args) {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim()
}

const { GITHUB_REPOSITORY: repo, GITHUB_SHA: head, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: output } = process.env
const api = endpoint => JSON.parse(run('gh', 'api', `repos/${repo}/${endpoint}`))
const emit = (key, value) => appendFileSync(output, `${key}=${value}\n`)
const show = (sha, file) => run('git', 'show', `${sha}:${file}`)

function findOriginal(sha, version) {
  const tag = `v${version}`
  const ref = `refs/tags/${tag}`
  const refs = run('git', 'ls-remote', 'origin', ref, `${ref}^{}`)
  if (!refs) {
    // Missing tags must not turn an orphaned release or draft into a new upload.
    const tags = run('gh', 'api', '--paginate', `repos/${repo}/releases?per_page=100`, '--jq', '.[].tag_name')
    assert(!tags.split(/\r?\n/).includes(tag), 'Existing release without tag')
    return ''
  }
  return originalHash(api(`releases/tags/${tag}`), tagCommit(refs, tag), sha, version)
}

function candidate(sha) {
  const pkg = JSON.parse(show(sha, 'package.json'))
  const info = releaseInfo(JSON.parse(show(sha, lock)), pkg.version)
  assert.equal(run('git', 'rev-parse', `${sha}:${upstream}`), info.commit)
  const notes = releaseNotes(show(sha, 'CHANGELOG.md'), info)
  return { pkg, info, notes }
}

export function changesetFiles(sha, exec = run) {
  return exec('git', 'ls-tree', '-rz', '--name-only', `${sha}:.changeset`).split('\0')
}

function detect() {
  const manual = event === 'workflow_dispatch'
  assert.equal(process.env.GITHUB_REF, 'refs/heads/main')
  const sha = manual ? process.env.RELEASE_COMMIT : head
  assert.match(sha, commit)
  run('git', 'merge-base', '--is-ancestor', sha, head)
  const pkg = JSON.parse(show(sha, 'package.json'))
  if (!manual) {
    const before = process.env.BEFORE
    assert.match(before, commit)
    if (/^0+$/.test(before))
      return
    run('git', 'merge-base', '--is-ancestor', before, sha)
    if (!isVersionBump(JSON.parse(show(before, 'package.json')), pkg))
      return
  }
  assert(isVersionBump(JSON.parse(show(`${sha}^1`, 'package.json')), pkg), 'Expected version bump on this commit')
  validatePR(api(`commits/${sha}/pulls`), repo, sha, changesetFiles(sha))
  candidate(sha)
  const original = findOriginal(sha, pkg.version)
  assert(!manual || original, 'Manual retry requires a published release')
  emit('commit', sha)
  emit('version', pkg.version)
  emit('original', original)
}

export function canCreate(event, expected, current, tested) {
  assert.match(tested, digest)
  if (expected || event !== 'push')
    assert(expected && current === expected, 'Original release missing or changed')
  if (current)
    assert.equal(current, tested, 'Existing release differs from tested VSIX')
  return !current
}

function publish(sha, version, hash) {
  assert.match(sha, commit)
  const { pkg, info, notes } = candidate(sha)
  assert.equal(pkg.version, version)
  const path = `tested/${filename(version)}`
  verifyPackage(path, hash, pkg, info)
  if (canCreate(event, process.env.ORIGINAL, findOriginal(sha, version), hash)) {
    assert.equal(sha, head)
    writeFileSync('notes.md', `${notes}\nSHA256: ${hash}\n`, { flag: 'wx' })
    run('gh', 'release', 'create', `v${version}`, path, '--repo', repo, '--target', sha, '--title', `v${version}`, '--notes-file', 'notes.md')
  }
  download(sha, version, hash)
  emit('sha256', hash)
}

function download(sha, version, hash) {
  const path = filename(version)
  assert.match(hash, digest)
  assert.equal(findOriginal(sha, version), hash, 'Release changed since verification')
  run('gh', 'release', 'download', `v${version}`, '--repo', repo, '--pattern', path)
  verifyFile(path, hash)
}

if (import.meta.main) {
  const { COMMIT, VERSION, SHA256 } = process.env
  switch (process.argv[2]) {
    case 'detect':
      detect()
      break
    case 'publish':
      publish(COMMIT, VERSION, SHA256)
      break
    case 'download':
      download(COMMIT, VERSION, SHA256)
      break
    default: throw new Error('Unknown release command')
  }
}
