import { expect, it, vi } from 'vitest'
import { keepEditorShortcut } from '../t3-web/editing'

it('keeps text editing shortcuts inside the webview without blocking native paste, IME, terminal or workbench keys', () => {
  const stopPropagation = vi.fn()
  const key = { key: 'v', ctrlKey: true, stopPropagation, target: { closest: (selector: string) => selector.includes('contenteditable') } }
  const dispatch = (overrides: object) => keepEditorShortcut({ ...key, ...overrides } as unknown as KeyboardEvent)
  for (const name of ['a', 'c', 'x', 'v', 'y', 'z']) dispatch({ key: name })
  dispatch({ key: 'Z', metaKey: true, shiftKey: true, ctrlKey: false })
  dispatch({ key: 'P', shiftKey: true })
  dispatch({ isComposing: true })
  dispatch({ keyCode: 229 })
  dispatch({ altKey: true })
  dispatch({ target: { closest: () => true } })
  expect(stopPropagation).toHaveBeenCalledTimes(7)
})
