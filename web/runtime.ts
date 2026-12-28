import type { ViewEventPayload, ViewMethods } from '../shared/protocol'

type Insert = (payload: ViewMethods['insert'][0]) => boolean
type Inspect = () => { available: boolean, focused: boolean, hasDraft: boolean }

export function createRuntime(emit: (event: ViewEventPayload) => void) {
  const composers = new Map<string, { insert: Insert, inspect: Inspect }>()
  let targetId: string | null = null
  const automatic = new WeakMap<object, number>()
  let navigation = 0
  let hasDraft = false

  function update() {
    let next: string | null = null
    let drafted = false
    for (const [id, entry] of composers) {
      const state = entry.inspect()
      if (!state.available)
        continue
      drafted ||= state.hasDraft
      if (state.focused) {
        next = id
        break
      }
      if (!next || id === targetId)
        next = id
    }
    if (drafted && !hasDraft)
      navigation++
    hasDraft = drafted
    if (targetId !== next) {
      targetId = next
      emit({ type: 'composerReady', targetId })
    }
  }

  return {
    update,
    navigated() { navigation++ },
    get navigation() { return navigation },
    canNavigate(epoch: number) {
      update()
      return epoch === navigation && !hasDraft
    },
    trackWorkspace(request: object, epoch: number) {
      automatic.set(request, epoch)
    },
    canOpenThread(request: object) {
      const epoch = automatic.get(request)
      return epoch === undefined || this.canNavigate(epoch)
    },
    registerComposerInsert(insert: Insert, inspect: Inspect) {
      // Rotate even if the same React component switches to another draft.
      const id = crypto.randomUUID()
      composers.set(id, { insert, inspect })
      update()
      return () => {
        composers.delete(id)
        update()
      }
    },
    insert(payload: ViewMethods['insert'][0]) {
      update()
      return payload.targetId === targetId && Boolean(composers.get(payload.targetId)?.insert(payload))
    },
  }
}
