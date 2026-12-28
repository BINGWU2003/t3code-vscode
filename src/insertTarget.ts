interface InsertView {
  visible: () => boolean
  channel: string
  targetId: string | null
}

export interface InsertTarget<T> {
  view: T
  channel: string
  targetId: string
}

export function resolveInsertTarget<T>(
  views: ReadonlyMap<T, InsertView>,
  active: () => T | undefined,
  open: () => PromiseLike<unknown>,
  sidebar: () => T | undefined,
  connection: () => 'connecting' | 'offline' | 'unpaired' | 'paired',
  listeners: Set<() => void>,
): Promise<InsertTarget<T> | undefined> {
  const visible = [...views].filter(([, state]) => state.visible())
  const recent = visible.find(([view]) => view === active())
  const selected = recent?.[1].targetId ? recent : visible.find(([, state]) => state.targetId) ?? recent ?? visible[0]
  let view = selected?.[0] ?? sidebar()
  let pinned: InsertTarget<T> | undefined
  const initial = active()
  return new Promise((resolve) => {
    const timeout = setTimeout(finish, 10000)
    function finish(target?: InsertTarget<T>) {
      clearTimeout(timeout)
      listeners.delete(check)
      resolve(target)
    }
    function check() {
      view ??= sidebar()
      if (view === undefined)
        return
      const state = views.get(view)
      const status = connection()
      if (!state || status === 'offline' || status === 'unpaired'
        || (active() !== initial && active() !== view)) {
        return finish()
      }
      if (pinned && (pinned.channel !== state.channel || pinned.targetId !== state.targetId))
        return finish()
      if (state.targetId) {
        pinned ??= { view, channel: state.channel, targetId: state.targetId }
        if (state.visible() && status === 'paired')
          finish(pinned)
      }
    }
    listeners.add(check)
    check()
    if (!selected) {
      try {
        void Promise.resolve(open()).then(check, () => finish())
      }
      catch {
        finish()
      }
    }
  })
}
