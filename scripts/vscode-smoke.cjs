const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const process = require('node:process')
const { setTimeout: delay } = require('node:timers/promises')
const { chromium } = require('playwright-core')
const vscode = require('vscode')

exports.run = async function () {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.T3_TEST_PORT}`, { timeout: 15000 })
  const command = vscode.commands.executeCommand
  async function find(selector) {
    for (let i = 0; i < 160; i++) {
      for (const page of browser.contexts()[0].pages()) {
        for (const frame of page.frames()) {
          const target = frame.locator(selector).first()
          if (await target.isVisible().catch(() => false))
            return target
        }
      }
      await delay(250)
    }
    throw new Error(`Missing webview control ${selector}`)
  }
  try {
    assert.equal(vscode.workspace.getConfiguration('t3code').get('fileOpenMode'), 'auto')
    const editorFirst = process.env.T3_TEST_EDITOR_FIRST !== '0'
    await command(editorFirst ? 't3code.editor' : 't3code.open')
    const token = await find('#pairing-token')
    const file = path.join(process.env.T3_TEST_DIR, 'pair')
    await token.fill(fs.readFileSync(file, 'utf8'))
    fs.unlinkSync(file)
    await token.press('Enter')
    const composer = '[data-testid="composer-editor"][contenteditable="true"]'
    const input = await find(composer)
    console.log('Paired, added test project and loaded composer')
    await input.click()
    await input.pressSequentially('example')
    await input.press('ControlOrMeta+a')
    await input.press('Backspace')
    assert.equal((await input.textContent()).trim(), '')
    await input.evaluate((el) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', 'first line\n第二行')
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    })
    await input.getByText('第二行', { exact: false }).first().waitFor({ timeout: 6000 })
    await input.press('ControlOrMeta+z')
    await input.getByText('第二行', { exact: false }).first().waitFor({ state: 'hidden', timeout: 6000 })
    const uri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri, 'sample.ts')
    await command('t3code.insert', uri, [uri])
    await input.getByText('sample.ts', { exact: false }).first().waitFor({ timeout: 6000 })
    const opened = await input.evaluate(() => {
      const host = window.t3Host
      return host.openChatFile(host.environmentId, async () => 'sample.ts:2:3', host.folders[0])
    })
    assert.equal(opened, true)
    const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.fsPath === uri.fsPath)
    assert.ok(editor?.selection.start.isEqual(new vscode.Position(1, 2)))
    editor.selection = new vscode.Selection(1, 0, 1, 16)
    await command('t3code.insert')
    await input.locator('xpath=ancestor::form').getByText('sample.ts', { exact: false }).nth(1).waitFor({ timeout: 6000 })
    // Move the original quote in an unsaved editor, then follow the real draft chip.
    await editor.edit(edit => edit.insert(new vscode.Position(0, 0), '// inserted\n'))
    editor.selection = new vscode.Selection(0, 0, 0, 0)
    await input.locator('xpath=ancestor::form').getByText('sample.ts', { exact: false }).nth(1).click()
    for (let i = 0; i < 60 && editor.selection.start.line !== 2; i++)
      await delay(100)
    assert.equal(editor.document.getText(editor.selection), 'const second = 2')
    console.log('Relocated a draft reference after an unsaved edit')
    const openedDiff = await input.evaluate(() => {
      const host = window.t3Host
      return host.openDiff(host.environmentId, host.folders[0], async () => ({
        oldFile: { name: 'sample.ts', contents: 'const sample = 1\n' },
        newFile: { name: 'sample.ts', contents: 'const sample = 2\n' },
      }))
    })
    assert.equal(openedDiff, true)
    const diffTab = vscode.window.tabGroups.all.flatMap(group => group.tabs)
      .find(tab => tab.input instanceof vscode.TabInputTextDiff && tab.input.original.scheme === 't3code-diff')
    assert.ok(diffTab)
    assert.equal((await vscode.workspace.openTextDocument(diffTab.input.original)).getText().trim(), 'const sample = 1')
    assert.equal((await vscode.workspace.openTextDocument(diffTab.input.modified)).getText().trim(), 'const sample = 2')
    await vscode.window.tabGroups.close(diffTab)
    console.log('Opened both immutable snapshots in a native VS Code diff')
    const channel = await input.evaluate(() => document.querySelector('meta[name="t3-channel"]').content)
    await command('t3code.refresh')
    await find(`html:has(meta[name="t3-channel"]:not([content="${channel}"])) ${composer}`)
    console.log('Refreshed the editor and restored the paired session')
    const firstChannel = await (await find(composer)).evaluate(() => document.querySelector('meta[name="t3-channel"]').content)
    await command(editorFirst ? 't3code.open' : 't3code.editor')
    await find(`html:has(meta[name="t3-channel"]:not([content="${firstChannel}"])) ${composer}`)
    console.log('Verified both views with a single pairing')
    console.log('Passed composer editing, file and selection references, and file navigation')
  }
  finally {
    await browser.close()
  }
}
