import fs from 'node:fs'

export function composer(patch, web) {
  // Bind host file/selection inserts to the active draft and reject stale targets.
  const composer = 'components/chat/ChatComposer.tsx'
  patch('composerImport', composer, 'import type { ReviewCommentContext } from "../../reviewCommentContext";', `import type { ReviewCommentContext } from "../../reviewCommentContext";
import { useVscodeComposerInsert } from "@vscode/useVscodeComposerInsert";`)
  patch('composerInsert', composer, '  const composerAttachmentMediaRow =', `  useVscodeComposerInsert({
    draftKey: composerDraftTargetKey,
    hasDraft: Boolean(prompt.trim() || composerImages.length || composerFiles.length ||
      composerDraft.persistedAttachments.length || composerTerminalContexts.length ||
      composerPreviewAnnotations.length || composerReviewComments.length || composerEnvironmentContexts.length),
    composerMountedRef, composerFormRef, gitCwd, isComposerCollapsedMobile,
    expandMobileComposer, focusComposer, insertComposerTextAtEndStable,
    addComment: (comment) => addComposerDraftReviewComment(composerDraftTarget, comment),
  });

  const composerAttachmentMediaRow =`)
  // Only composer quotes inserted by this extension opt into editor navigation.
  const registry = `${web}/src/components/contextPresentationRegistry.ts`
  if (!/kind:\s*"review-comment",\s*capabilities:\s*\{\s*details:\s*"popover"/.test(fs.readFileSync(registry, 'utf8')))
    throw new Error(`Review upstream quote preview in ${registry}`)
  const presentation = 'components/composerContextPresentation.tsx'
  patch('quoteProp', presentation, '  details: ReactNode;\n  detailsMode:', '  details: ReactNode;\n  editorQuote?: { id: string; snippet: string } | undefined;\n  detailsMode:')
  patch('quoteLabel', presentation, '        accessibleLabel={kindLabel + ", " + props.label}', '        editorQuote={props.editorQuote}\n        accessibleLabel={kindLabel + ", " + props.label}')
  patch('quoteNavigation', presentation, '      details={<ComposerReviewCommentDetails comment={props.record} />}', `      editorQuote={
        isFileQuote && props.record.id.startsWith("vscode-") && window.t3Host?.local
          ? { id: props.record.id, snippet: props.record.diff }
          : undefined
      }
      details={<ComposerReviewCommentDetails comment={props.record} />}`)
  // Let VS Code jump to local quote chips first and fall back to the popover preview on failure.
  const chipParts = 'components/contextChipParts.tsx'
  patch('chipImport', chipParts, 'import { useGT } from "gt-react";', 'import { useState } from "react";\nimport { useGT } from "gt-react";')
  patch('chipSignature', chipParts, 'export function ContextChipPopover(props: {', 'export function ContextChipPopover(props: {\n  editorQuote?: { id: string; snippet: string } | undefined;')
  patch('chipPreview', chipParts, `  const gt = useGT();
  return (
    <Popover>
      <PopoverTrigger`, `  const gt = useGT();
  const [showPreview, setShowPreview] = useState(false);
  const quote = props.editorQuote;
  const host = window.t3Host;
  const navigation = quote && host ? {
    open: showPreview,
    onOpenChange: (open: boolean) => {
      if (!open) {
        setShowPreview(false);
        return;
      }
      void host.openQuote(quote).then((opened: boolean) => setShowPreview(!opened));
    },
  } : {};
  return (
    <Popover {...navigation}>
      <PopoverTrigger`)
}
