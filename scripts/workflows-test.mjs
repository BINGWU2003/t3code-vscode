import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parse } from 'yaml'

const workflow = name => parse(readFileSync(`.github/workflows/${name}.yml`, 'utf8'))
const ci = workflow('ci')
const release = workflow('release')
const upstream = workflow('upstream')
const commands = job => job.steps.map(step => step.run).join('\n')
const action = (job, name) => job.steps.find(step => step.uses?.startsWith(`${name}@`))

test('only release calls CI for main, scheduled macOS runs separately and only PRs cancel', () => {
  assert(!('push' in ci.on))
  assert.deepEqual(release.on.push.branches, ['main'])
  assert('workflow_dispatch' in ci.on && ci.on.schedule.length)
  assert.match(ci.concurrency.group, /pull_request.number \|\| github.run_id/)
  assert.equal(ci.concurrency['cancel-in-progress'], `\${{ github.event_name == \'pull_request\' }}`)
  assert.match(ci.jobs.check.strategy.matrix.os, /schedule.*"macos-15".*"windows-latest","macos-15-intel"/)
  assert.match(ci.jobs.linux.if, /!= 'schedule'/)
  assert.equal(ci.jobs.linux['runs-on'], 'ubuntu-latest')
  for (const job of [ci.jobs.check, ci.jobs.linux]) {
    const checkout = action(job, 'actions/checkout').with
    assert.equal(checkout['fetch-depth'], 1)
    if (job === ci.jobs.linux)
      assert.equal(checkout.submodules, 'recursive')
    else
      assert.match(checkout.submodules, /inputs.original.*recursive.*false/)
    assert.match(checkout.ref, /inputs.commit/)
    assert.equal(action(job, 'actions/setup-node').with.cache, 'pnpm')
    assert.match(commands(job), /pnpm verify/)
  }
  assert.match(commands(ci.jobs.check), /pnpm verify:host/)
  for (const workflow of [ci, release, upstream]) {
    for (const job of Object.values(workflow.jobs))
      assert(job.uses || job['timeout-minutes'] > 0)
  }
})

test('Linux tests one pinned package in both orders before uploading by attempt', () => {
  const job = ci.jobs.linux
  assert.equal(commands(job).match(/pnpm ext:package/g).length, 1)
  assert.equal(job.steps.find(step => step.run === 'pnpm ext:package').if, 'inputs.original == \'\'')
  assert.match(commands(job), /gh release download[\s\S]+sha256sum --check[\s\S]+pnpm check:vsix/)
  assert.match(commands(job), /\.t3code-release\.json[\s\S]+t3@\$version[\s\S]+T3_TEST_CLI[\s\S]+unzip -q "\$VSIX"[\s\S]+T3_TEST_EXTENSION_PATH[\s\S]+EDITOR_FIRST=1 .*test:integration\s+T3_TEST_EDITOR_FIRST=0 .*test:integration\s+echo "\$SHA256 {2}\$VSIX" \| sha256sum --check/)
  const upload = action(job, 'actions/upload-artifact')
  assert.equal(upload, job.steps.at(-1))
  assert.match(upload.with.name, /run_id.*run_attempt/)
  assert(!upload.with.overwrite)
  for (const key of ['artifact-id', 'sha256'])
    assert.equal(ci.on.workflow_call.outputs[key].value, `\${{ jobs.linux.outputs.${key} }}`)
})

test('checks gate version and publication, manual retry cannot bypass detection', () => {
  const { detect, version, checks, release: publish } = release.jobs
  assert(release.on.workflow_dispatch.inputs.commit.required)
  assert.match(commands(detect), /release.mjs detect/)
  assert.equal(checks.needs, 'detect')
  assert.equal(checks.uses, './.github/workflows/ci.yml')
  assert.match(checks.with.original, /needs.detect.outputs.original/)
  assert.deepEqual(version.needs, ['detect', 'checks'])
  assert.match(version.if, /== 'push'/)
  assert.match(version.steps.at(-3).run, /commits\/main/)
  assert.equal(action(version, 'changesets/action').if, 'steps.head.outputs.sha == github.sha')
  assert.deepEqual(publish.needs, ['detect', 'checks'])
  assert.match(publish.concurrency, /needs.detect.outputs.version/)
  assert.equal(action(publish, 'actions/download-artifact').with['artifact-ids'], `\${{ needs.checks.outputs.artifact-id }}`)
  assert.equal(publish.steps.at(-2).env.SHA256, `\${{ needs.checks.outputs.sha256 }}`)
  assert.doesNotMatch(JSON.stringify(release), /submodules|setup:upstream|ext:package|pnpm typecheck|pnpm build|--clobber/)
  assert.doesNotMatch(commands(publish), /install/)
})

test('parallel markets revalidate originals, only Marketplace has OIDC and Open VSX stays optional', () => {
  for (const name of ['marketplace', 'open-vsx']) {
    const job = release.jobs[name]
    assert.equal(job.needs, 'release')
    assert.match(commands(job), /release.mjs download[\s\S]+--skip-duplicate/)
    assert.equal(job.steps.find(step => step.run?.includes('release.mjs download')).env.SHA256, `\${{ needs.release.outputs.sha256 }}`)
  }
  assert.deepEqual(Object.keys(release.jobs).filter(name => release.jobs[name].permissions?.['id-token'] === 'write'), ['marketplace'])
  assert.match(commands(release.jobs.marketplace), /--oidc/)
  for (const step of release.jobs['open-vsx'].steps.slice(1))
    assert.equal(step.if, 'steps.auth.outputs.enabled')
  assert.match(commands(release.jobs['open-vsx']), /::notice::OVSX_PAT[\s\S]+404\).*create-namespace[\s\S]+exit 1/)
})

test('upstream probe is read-only and skips dependency setup for unchanged pins unless forced', () => {
  assert.deepEqual(upstream.permissions, { contents: 'read' })
  const { probe, compatibility } = upstream.jobs
  assert(!action(probe, 'actions/checkout').with.submodules)
  assert.doesNotMatch(commands(probe), /install/)
  assert.match(commands(probe), /--probe/)
  assert.equal(compatibility.needs, 'probe')
  assert.equal(compatibility.if, 'needs.probe.outputs.changed == \'true\' || inputs.force')
  assert.match(commands(compatibility), /--tag "\$TAG" --package/)
})

test('pins actions, limits artifact retention and only publishes to configured markets', () => {
  for (const file of [ci, release, upstream]) {
    for (const job of Object.values(file.jobs)) {
      for (const step of job.steps ?? []) {
        if (step.uses)
          assert.match(step.uses, /@[a-f0-9]{40}$/)
        if (step.uses?.startsWith('actions/upload-artifact@')) {
          assert.equal(step.with['compression-level'], 0)
          assert.equal(step.with['retention-days'], 7)
          assert.equal(step.with['if-no-files-found'], 'error')
        }
      }
    }
  }
  const open = release.jobs['open-vsx']
  assert.equal(open.steps.at(-1).if, 'steps.auth.outputs.enabled')
  assert.equal(open.steps[0].id, 'auth')
  assert.equal(ci.jobs.check.steps.find(step => step.run === 'pnpm verify:host').if, `inputs.original == ''`)
  assert(ci.jobs.check.steps.some(step => step.if === `inputs.original != ''` && step.run.includes('pnpm test')))
})

test('skips dependency setup until a changed or forced stable release is selected', () => {
  const { probe, compatibility } = upstream.jobs
  assert.equal(upstream.on.workflow_dispatch.inputs.tag.type, 'string')
  assert.equal(upstream.on.workflow_dispatch.inputs.force.default, false)
  assert.equal(probe.steps[0].with.submodules, undefined)
  assert.match(probe.steps.at(-1).run, /--tag "\$TAG"/)
  assert.equal(compatibility.needs, 'probe')
  assert.equal(compatibility.if, 'needs.probe.outputs.changed == \'true\' || inputs.force')
  const candidate = compatibility.steps.find(step => step.run?.includes('upstream:update'))
  assert.match(candidate.run, /--tag "\$TAG" --package/)
  assert.match(candidate.env.TAG, /needs.probe.outputs.tag/)
  assert.match(compatibility.steps.at(-1).uses, /^actions\/upload-artifact@/)
})
