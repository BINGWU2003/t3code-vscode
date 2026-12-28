import type { RefObject } from 'react'
import type { ViewMethods } from '../shared/protocol'
import type { ReviewCommentContext } from '~/reviewCommentContext'
import { serializeComposerFileLink } from '@t3tools/shared/composerTrigger'
import { useEffect, useEffectEvent } from 'react'
import { buildFileReviewComment } from '~/reviewCommentContext'
import { relativePosixIfInside } from '../shared/paths'

interface ComposerActions {
  draftKey: string
  hasDraft: boolean
  composerMountedRef: RefObject<boolean>
  composerFormRef: RefObject<HTMLElement | null>
  gitCwd: string | null
  isComposerCollapsedMobile: boolean
  expandMobileComposer: () => void
  focusComposer: () => void
  insertComposerTextAtEndStable: (text: string, options: { ensureLeadingBoundary: boolean }) => boolean
  addComment: (comment: ReviewCommentContext) => void
}

export function useVscodeComposerInsert({
  draftKey,
  hasDraft,
  composerMountedRef,
  composerFormRef,
  gitCwd,
  isComposerCollapsedMobile,
  expandMobileComposer,
  focusComposer,
  insertComposerTextAtEndStable,
  addComment,
}: ComposerActions) {
  const handleVscodeComposerInsert = useEffectEvent((payload: ViewMethods['insert'][0]): boolean => {
    if (!composerMountedRef.current)
      return false
    if (composerFormRef.current?.closest('[inert]'))
      return false
    const resolvePath = (item: { readonly fsPath: string, readonly relativePath: string }) => {
      const relative = gitCwd && relativePosixIfInside(gitCwd, item.fsPath)
      return relative || item.relativePath || item.fsPath.replaceAll('\\', '/')
    }
    if (payload.kind === 'quote') {
      const filePath = resolvePath(payload)
      const comment = buildFileReviewComment({
        id: payload.id ?? crypto.randomUUID(),
        filePath,
        startLine: payload.startLine,
        endLine: payload.endLine,
        text: '',
        contents: `${'\n'.repeat(Math.max(0, payload.startLine - 1))}${payload.code}`,
      })
      addComment(comment)
      if (isComposerCollapsedMobile)
        expandMobileComposer()
      focusComposer()
      return true
    }
    if (payload.kind === 'file' && payload.files.length > 0) {
      const mentions = payload.files
        .map(item => serializeComposerFileLink(resolvePath(item)))
        .join(' ')
      return insertComposerTextAtEndStable(`${mentions} `, { ensureLeadingBoundary: true })
    }
    return false
  })
  const inspect = useEffectEvent(() => ({
    available: composerMountedRef.current && !composerFormRef.current?.closest('[inert]'),
    focused: Boolean(composerFormRef.current?.matches?.(':focus-within')),
    hasDraft,
    draftKey,
  }))
  useEffect(() => window.t3Host?.registerComposerInsert(
    payload => inspect().draftKey === draftKey && handleVscodeComposerInsert(payload),
    inspect,
  ), [draftKey, gitCwd])
  useEffect(() => window.t3Host?.runtime?.update())
}
