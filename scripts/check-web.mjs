import process from 'node:process'
import ts from 'typescript'
import { webPatches } from './adapt.mjs'

const format = {
  getCanonicalFileName: name => name,
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getNewLine: () => ts.sys.newLine,
}
const config = ts.getParsedCommandLineOfConfigFile('web/tsconfig.json', {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic(diagnostic) {
    throw new Error(ts.formatDiagnostic(diagnostic, format))
  },
})

// Check the adapter and its real call sites using the exact in-memory build patches.
const { files } = webPatches()
const host = ts.createCompilerHost(config.options)
const read = host.readFile
host.readFile = name => files.get(name.replaceAll('\\', '/')) ?? read(name)
const sources = [...config.fileNames, ...files.keys()]
const program = ts.createProgram(sources, config.options, host)
const diagnostics = [
  ...config.errors,
  ...program.getOptionsDiagnostics(),
  ...program.getGlobalDiagnostics(),
]
for (const name of sources) {
  const file = program.getSourceFile(name)
  if (!file)
    throw new Error(`Missing Web source: ${name}`)
  if (!file.isDeclarationFile)
    diagnostics.push(...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file))
}
if (diagnostics.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, format))
  process.exitCode = 1
}
