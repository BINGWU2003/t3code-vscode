const vscode = require('vscode')

exports.run = async () => {
  const extension = vscode.extensions.getExtension('local-starter.vscode-agent-starter')
  const api = await extension.activate()
  await vscode.commands.executeCommand('agent-starter.open')
  await Promise.race([
    api.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Webview handshake timed out')), 20000)),
  ])
  console.warn('Agent Starter handshake passed', api.dev ? 'Vite' : 'bundled')
}
