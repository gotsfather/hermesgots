/**
 * A list's selection, as the bar it stands on: the count and the way out at the left, and the verbs a
 * selection offers at the right — each drawn live where every picked row takes it, and greyed where
 * one does not (`sharedVerbs`, `lib/selection.ts`). Archive and Resolve write at the tap; Delete asks
 * first, once, for the whole pick.
 *
 * One bar for the three lists that select, so a reader who learns it on Home reads it on Code and on a
 * project's Sessions without looking again. It reads the picked rows itself, from the ids the list
 * hands it: a list knows which of its rows are picked, and the records those ids name are one live
 * read away — which is also what lets the verbs follow a row that changed under the selection.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { ArchiveIcon, CheckIcon, Trash2Icon, XIcon, type LucideIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { ConfirmDestructive } from "@/components/confirm-destructive"
import { Button } from "@/components/ui/button"
import { archiveSelection, deleteSelection, refusalWords, resolveSelection } from "@/lib/bulk-marks"
import { db, type Conversation } from "@/lib/db"
import { COLUMN } from "@/lib/layout"
import {
  BULK_VERBS,
  selectableOf,
  selectionNouns,
  selectionWords,
  sharedVerbs,
  VERB_LABEL,
  type BulkVerb,
  type SelectKind,
} from "@/lib/selection"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"
import { CLOSE_WORDS } from "@/lib/workspace"

/** What each verb wears at the bar's end. */
const VERB_ICON: Record<BulkVerb, LucideIcon> = {
  archive: ArchiveIcon,
  resolve: CheckIcon,
  delete: Trash2Icon,
}

/**
 * What a bulk Delete does to each kind of row, said once per kind present: a room ends for every
 * device, a code session's work closes on its host, and a chat only leaves this one.
 */
const DELETE_NOTE: Record<SelectKind, string> = {
  room: "A room goes for every device, and that can't be undone.",
  chat: "A chat leaves this device; Hermes keeps its copy.",
  session: `${CLOSE_WORDS} Hermes keeps its copy.`,
}

export function SelectionBar({ ids, onClear }: { ids: readonly string[]; onClear: () => void }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  // The ids as one string, so the read runs when the pick changes rather than on every render.
  const key = ids.join("\n")
  const rows = useLiveQuery(
    async () => (await db.conversations.bulkGet([...ids])).filter(Boolean) as Conversation[],
    [key],
  )
  const records = useMemo(() => rows ?? [], [rows])
  const picked = useMemo(() => records.map(selectableOf), [records])
  const verbs = useMemo(() => sharedVerbs(picked), [picked])
  // What the batch would act on, not what was picked: a row that has gone from under the selection is
  // no longer one of the pick, and a count that said otherwise would disagree with the verbs beside it.
  const held = rows === undefined ? ids.length : records.length
  // What the question says a Delete does, by the kinds really picked: a chat's sentence is not a
  // session's, and a pick holding both says both.
  const notes = useMemo(
    () => [...new Set(picked.map((row) => row.kind))].map((kind) => DELETE_NOTE[kind]),
    [picked],
  )

  const write = async (verb: BulkVerb) => {
    setBusy(true)
    try {
      const refused =
        verb === "archive"
          ? await archiveSelection(records)
          : verb === "resolve"
            ? await resolveSelection(records)
            : await deleteSelection(records)
      // The batch's own sentence about its own count, and never a host's: nothing here is drawn from
      // a refusal's words, so there is no surface holding a control to keep it in (`test-error-toasts`).
      const refusedLine = refused.length ? refusalWords(refused.length, records.length) : ""
      if (refusedLine) tell.error(refusedLine)
      onClear()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div
        data-slot="selection-bar"
        className="sticky bottom-0 z-20 mt-auto bg-gradient-to-t from-background via-background/90 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div className={cn(COLUMN, "flex items-center gap-2")}>
          <Button variant="ghost" size="icon-lg" aria-label="Leave the selection" onClick={onClear}>
            <XIcon />
          </Button>
          <span
            data-slot="selection-count"
            className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums"
          >
            {selectionWords(held)}
          </span>
          {BULK_VERBS.map((verb) => {
            const Icon = VERB_ICON[verb]
            return (
              <Button
                key={verb}
                data-slot={`select-${verb}`}
                variant="outline"
                size="icon-lg"
                aria-label={VERB_LABEL[verb]}
                disabled={!verbs.includes(verb) || busy}
                onClick={() => (verb === "delete" ? setAsking(true) : void write(verb))}
              >
                <Icon />
              </Button>
            )
          })}
        </div>
      </div>
      <ConfirmDestructive
        open={asking}
        onOpenChange={setAsking}
        title={`Delete ${selectionNouns(picked)}?`}
        description={notes.join(" ")}
        confirmLabel="Delete"
        onConfirm={() => write("delete")}
      />
    </>
  )
}
