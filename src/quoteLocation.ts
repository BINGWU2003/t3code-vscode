import { createHash } from 'node:crypto'

export function quoteHash(code: string) {
  return createHash('sha256').update(code.replaceAll('\r\n', '\n')).digest('hex')
}

// T3's line-based draft omits a final newline when the selection ends at column zero.
// Recover it only when the original hash matches. Offsets use the document's own EOL.
export function locateQuote(document: string, snippet: string, hash: string) {
  const text = snippet.replaceAll('\r\n', '\n')
  if (!text.trim())
    return null
  const original = quoteHash(text) === hash ? text : `${text}\n`
  if (quoteHash(original) !== hash)
    return null
  const needle = document.includes('\r\n') ? original.replaceAll('\n', '\r\n') : original
  const start = document.indexOf(needle)
  if (start < 0 || document.includes(needle, start + 1))
    return null
  return { start, end: start + needle.length }
}
