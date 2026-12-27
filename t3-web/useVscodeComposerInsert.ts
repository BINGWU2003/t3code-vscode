import { useEffect, useEffectEvent, type RefObject } from "react";
import { serializeComposerFileLink } from "./hostSdk";
import { buildFileReviewComment, type ReviewCommentContext } from "./.cache/src/reviewCommentContext";

interface ComposerActions {
  composerMountedRef: RefObject<boolean>;
  composerFormRef: RefObject<HTMLElement | null>;
  gitCwd: string | null;
  isComposerCollapsedMobile: boolean;
  expandMobileComposer: () => void;
  focusComposer: () => void;
  insertComposerTextAtEndStable: (text: string, options: { ensureLeadingBoundary: boolean }) => boolean;
  addComment: (comment: ReviewCommentContext) => void;
}

export function useVscodeComposerInsert({
  composerMountedRef, composerFormRef, gitCwd, isComposerCollapsedMobile,
  expandMobileComposer, focusComposer, insertComposerTextAtEndStable, addComment,
}: ComposerActions) {
  const handleVscodeComposerInsert = useEffectEvent((payload: {
    readonly kind: "file";
    readonly files: ReadonlyArray<{ readonly fsPath: string; readonly relativePath: string }>;
  } | {
    readonly kind: "quote";
    readonly id?: string;
    readonly fsPath: string;
    readonly relativePath: string;
    readonly startLine: number;
    readonly endLine: number;
    readonly code: string;
  }): boolean => {
    if (!composerMountedRef.current) return false;
    if (composerFormRef.current?.closest("[inert]")) return false;
    const resolvePath = (item: { readonly fsPath: string; readonly relativePath: string }) => {
      const norm = (value: string) => value.replaceAll("\\", "/").replace(/\/+$/, "");
      const root = gitCwd ? norm(gitCwd) : "";
      const full = norm(item.fsPath);
      if (root && full.toLowerCase().startsWith(`${root.toLowerCase()}/`)) {
        return full.slice(root.length + 1);
      }
      return item.relativePath || full;
    };
    if (payload.kind === "quote") {
      const filePath = resolvePath(payload);
      const comment = buildFileReviewComment({
        id: payload.id ?? crypto.randomUUID(),
        filePath,
        startLine: payload.startLine,
        endLine: payload.endLine,
        text: "",
        contents: `${"\n".repeat(Math.max(0, payload.startLine - 1))}${payload.code}`,
      });
      addComment(comment);
      if (isComposerCollapsedMobile) expandMobileComposer();
      focusComposer();
      return true;
    }
    if (payload.kind === "file" && payload.files.length > 0) {
      const mentions = payload.files
        .map((item) => serializeComposerFileLink(resolvePath(item)))
        .join(" ");
      return insertComposerTextAtEndStable(`${mentions} `, { ensureLeadingBoundary: true });
    }
    return false;
  });
  useEffect(() => window.t3Host?.registerComposerInsert(handleVscodeComposerInsert), []);
}
