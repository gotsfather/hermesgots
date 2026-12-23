import { AskOnce } from "./sheets"

/** Code Archive is a close, not just hiding a chat. The confirmation says what changes. */
export function CodeArchiveConfirm({
  title,
  onArchive,
  onCancel,
}: {
  title: string
  onArchive: () => void
  onCancel: () => void
}) {
  return (
    <AskOnce
      title={`Archive “${title}”?`}
      body="This closes open pull requests, deletes pushed branches and removes the session’s project copies. Copies with uncommitted or unpushed work are kept. Your conversation is kept."
      yes="Archive"
      no="Cancel"
      onYes={onArchive}
      onNo={onCancel}
    />
  )
}
