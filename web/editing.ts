// Run after the editor's own keymap, before VS Code forwards keys from window.
// Leave the browser default intact so paste still carries images and rich text.
export function keepEditorShortcut(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229 || event.altKey || !(event.ctrlKey || event.metaKey))
    return
  if (!/^[acvxyz]$/i.test(event.key) || (event.shiftKey && !/^[zv]$/i.test(event.key)))
    return
  const target = event.target as HTMLElement | null
  if (!target?.closest?.('input, textarea, [contenteditable="true"]')
    || target.closest('.xterm, [role="terminal"], [readonly], [disabled]')) {
    return
  }
  event.stopPropagation()
}
