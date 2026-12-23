import { AskOnce } from "./sheets"

/** Code Archive is a close, not just hiding a chat. The confirmation says what changes. */
export function CodeArchiveConfirm({
  onArchive,
  onCancel,
}: {
  onArchive: () => void
  onCancel: () => void
}) {
  return (
    <AskOnce
      title="Archive session?"
      body="Closes open pull requests, deletes pushed branches and removes clean project copies. Keeps the conversation and copies with uncommitted or unpushed work."
      yes="Archive"
      danger={false}
      no="Cancel"
      onYes={onArchive}
      onNo={onCancel}
    />
  )
}
