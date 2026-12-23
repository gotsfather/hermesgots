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
      body="Closes open PRs, deletes pushed branches and removes clean checkouts. Keeps chat and uncommitted or unpushed work."
      yes="Archive"
      danger={false}
      no="Cancel"
      onYes={onArchive}
      onNo={onCancel}
    />
  )
}
