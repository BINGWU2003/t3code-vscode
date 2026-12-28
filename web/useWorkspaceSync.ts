import { scopeProjectRef } from '@t3tools/client-runtime/environment'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useNewThreadHandler } from '~/hooks/useHandleNewThread'
import { readProjects, readVisibleThreadShells } from '~/state/entities'
import { useEnvironmentConnected, usePrimaryEnvironmentId } from '~/state/environments'
import { latestRoot } from './useWorkspaceLanding'
import { workspaceChoices } from './workspaceMatch'

function subscribe(listener: () => void) {
  window.addEventListener('t3-workspace', listener)
  return () => window.removeEventListener('t3-workspace', listener)
}

export function useWorkspaceRevision() {
  return useSyncExternalStore(subscribe, () => window.t3Host?.revision ?? 0)
}

// Wait for the primary host's snapshot, including the case where it has no projects.
export function useWorkspaceSync(ready: boolean) {
  const connected = useEnvironmentConnected(usePrimaryEnvironmentId())
  useEffect(() => window.t3Host?.reportLink(connected), [connected])
  const revision = useWorkspaceRevision()
  const router = useRouter()
  useEffect(() => {
    const runtime = window.t3Host?.runtime
    if (!runtime)
      return
    return router.subscribe('onBeforeLoad', ({ fromLocation, toLocation, pathChanged }) => {
      if (!pathChanged || !fromLocation || fromLocation.pathname === '/pair')
        return
      // FirstRunGate redirects home to the wizard during automatic project creation.
      if (fromLocation.pathname === '/' && toLocation.pathname === '/welcome')
        return
      runtime.navigated()
    })
  }, [router])
  const newThread = useNewThreadHandler()
  const handled = useRef(-1)
  useEffect(() => {
    const host = window.t3Host
    if (!ready) {
      handled.current = -1
      return
    }
    if (!host?.local || handled.current === revision)
      return
    let disposed = false
    const navigation = host.runtime.navigation
    const current = () => !disposed && host.revision === revision && host.runtime.canNavigate(navigation)
    queueMicrotask(async () => {
      if (!current() || handled.current === revision)
        return
      handled.current = revision
      const local = readProjects().filter(p => p.environmentId === host.environmentId)
      const threads = readVisibleThreadShells()
      for (const folder of host.folders) {
        if (!current())
          return
        const options = workspaceChoices(local, threads, [folder])
        if (options.length === 1 || (!options.length && host.autoOpenWorkspace === 'never'))
          continue
        const id = await host.chooseWorkspace(folder, options.map(({ project }) => ({
          id: project.id,
          title: project.title,
          root: project.workspaceRoot,
        }))).catch(() => null)
        if (!current())
          return
        if (!id)
          continue
        const choice = options.find(c => c.project.id === id)
        if (!choice)
          continue
        const thread = latestRoot(choice.threads)
        const environmentId = choice.project.environmentId
        if (thread) {
          await router.navigate({ to: '/$environmentId/$threadId', params: { environmentId, threadId: thread.id } })
        }
        else {
          await newThread(scopeProjectRef(environmentId, choice.project.id))
        }
        return
      }
    })
    return () => {
      disposed = true
    }
  }, [ready, revision, router, newThread])
}
