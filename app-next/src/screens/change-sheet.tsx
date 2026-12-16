/**
 * A changed file's sheet: each edit the session made to it, oldest first, as its own diff. Opened from
 * a row under Changes; Previous and Next step through the other changed files. Only the edits the
 * chat holds: a file changed by a command, or the branch's whole diff, is the host's to show.
 */
import { useState } from "react"

import { editDiffOf, type DiffLine } from "@/chat-next/steps"
import { PageSheet, PillButton } from "@/components/page-frame"
import { DiffLines } from "@/components/work-row"
import { LineDiff } from "@/components/work-marks"
import type { ToolCall } from "@/chat-next/fold"
import type { FileChange } from "@/lib/session-work"
import { cn } from "@/lib/utils"

interface EditDiff {
  lines: DiffLine[]
  /** The first and last line it numbers in the file, where its diff gave numbers. */
  span?: [number, number]
}

function editsOf(change: FileChange): EditDiff[] {
  return change.calls.map((call) => {
    const lines = editDiffOf(call as ToolCall)
    const numbers = lines.flatMap((line) => (line.n === undefined ? [] : [line.n]))
    return {
      lines,
      ...(numbers.length ? { span: [Math.min(...numbers), Math.max(...numbers)] } : {}),
    }
  })
}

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
  const [shown, setShown] = useState<{ path: string; edit: number | "all" }>({ path, edit: "all" })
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
  const picks: ("all" | number)[] = edits.length > 1 ? ["all", ...edits.map((_, i) => i)] : []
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
      <div className="flex items-center gap-2">
        <LineDiff add={change.add} rem={change.rem} />
        {picks.length > 0 && (
          <div role="tablist" aria-label="Which edits" className="ml-auto flex gap-1.5">
            {picks.map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={edit === p}
                onClick={() => setShown({ path, edit: p })}
                className={cn(
                  "h-11 shrink-0 rounded-full px-3.5 text-sm whitespace-nowrap",
                  edit === p
                    ? "bg-foreground font-semibold text-background"
                    : "bg-muted font-medium text-muted-foreground",
                )}
              >
                {p === "all" ? "All" : `Edit ${p + 1}`}
              </button>
            ))}
          </div>
        )}
      </div>
      {edits.map((one, i) =>
        edit !== "all" && edit !== i ? null : (
          <section
            key={i}
            aria-label={`Edit ${i + 1}`}
            className="overflow-hidden rounded-xl ring-1 ring-border"
          >
            <h3 className="border-b border-border bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground">
              {[`Edit ${i + 1}`, one.span && `lines ${one.span[0]}–${one.span[1]}`]
                .filter(Boolean)
                .join(" · ")}
            </h3>
            {one.lines.length ? (
              <DiffLines lines={one.lines} />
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
