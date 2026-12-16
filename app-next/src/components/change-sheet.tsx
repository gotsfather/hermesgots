/**
 * A changed file's sheet: each edit the session made to it, oldest first, as its own diff. It shows
 * when a row under a session's Changes is pressed, in the live session and in Code's Storybook
 * moment; Previous and Next step through the other changed files. Only the edits the
 * chat holds: a file changed by a command, or the branch's whole diff, is the host's to show.
 */
import { useState } from "react"

import { editDiffOf, type DiffLine } from "@/chat-next/steps"
import { PageSheet, PillButton } from "./page-frame"
import { DiffLines } from "./work-row"
import { FilterChips, LineDiff } from "./work-marks"
import type { ToolCall } from "@/chat-next/fold"
import type { FileChange } from "@/lib/session-work"

/** Each edit's lines, numbered where its diff gave the file's own line numbers. */
const editsOf = (change: FileChange): DiffLine[][] =>
  change.calls.map((call) => editDiffOf(call as ToolCall))

export function ChangeSheet({
  changes,
  path,
  onPath,
  onClose,
}: {
  changes: FileChange[]
  path: string
  onPath: (path: string) => void
  onClose: () => void
}) {
  const at = changes.findIndex((c) => c.path === path)
  const change = changes[at]
  const [shown, setShown] = useState({ path, edit: "all" })
  if (!change) return null
  const edit = shown.path === path ? shown.edit : "all"
  const edits = editsOf(change)
  const parts = change.path.split("/").filter(Boolean)
  const name = parts.at(-1) ?? change.path
  const folder = parts.slice(0, -1).join("/")
  const sub = [folder, edits.length === 1 ? "1 edit" : `${edits.length} edits`]
    .filter(Boolean)
    .join(" · ")
  const go = (step: number) => onPath(changes[(at + step + changes.length) % changes.length].path)
  const picks =
    edits.length > 1
      ? [
          { key: "all", name: "All" },
          ...edits.map((_, i) => ({ key: `${i}`, name: `Edit ${i + 1}` })),
        ]
      : []
  return (
    <PageSheet
      title={name}
      sub={sub}
      onClose={onClose}
      foot={
        changes.length > 1 && (
          <>
            <PillButton size={48} className="flex-1" onClick={() => go(-1)}>
              Previous file
            </PillButton>
            <PillButton size={48} dark className="flex-1" onClick={() => go(1)}>
              Next file
            </PillButton>
          </>
        )
      }
    >
      <div className="flex items-center gap-3">
        {picks.length > 0 && (
          <FilterChips
            label="Which edits"
            items={picks}
            value={edit}
            onChange={(key) => setShown({ path, edit: key })}
            className="min-w-0"
          />
        )}
        <LineDiff add={change.add} rem={change.rem} className="ml-auto shrink-0" />
      </div>
      {edits.map((lines, i) =>
        edit !== "all" && edit !== `${i}` ? null : (
          <section
            key={i}
            aria-label={`Edit ${i + 1}`}
            className="overflow-hidden rounded-xl ring-1 ring-border"
          >
            <h3 className="border-b border-border bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground">
              Edit {i + 1}
            </h3>
            {lines.length ? (
              <DiffLines lines={lines} />
            ) : (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                The host kept no diff for this edit.
              </p>
            )}
          </section>
        ),
      )}
    </PageSheet>
  )
}
