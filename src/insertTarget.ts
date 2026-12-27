interface InsertView {
  visible: () => boolean
  composerReady: boolean
}

export async function resolveInsertTarget<T>(
  views: ReadonlyMap<T, InsertView>,
  active: T | undefined,
  open: () => PromiseLike<unknown>,
  sidebar: () => T | undefined,
  connection: () => 'connecting' | 'offline' | 'unpaired' | 'paired',
) {
  const visible = [...views].filter(([, state]) => state.visible())
  const recent = visible.find(([view]) => view === active)
  let target: T | undefined = recent?.[1].composerReady
    ? recent[0]
    : (visible.find(([, state]) => state.composerReady) ?? recent ?? visible[0])?.[0]
  if (!target)
    await open()

  // Focus can finish before VS Code attaches the sidebar or T3 mounts its composer.
  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    target ??= sidebar()
    const state = target && views.get(target)
    if (target && !state)
      return
    const status = connection()
    if (status === 'offline' || status === 'unpaired')
      return
    if (status === 'paired' && state?.visible() && state.composerReady)
      return target
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}
