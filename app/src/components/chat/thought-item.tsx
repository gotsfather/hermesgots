import { memo } from "react"

import { Markdown } from "@/components/chat/markdown"
import type { RunPart } from "@/lib/thinking"

/**
 * One stretch of a reply's thinking, as the work row's list draws it (ADR 0202): its words, whole.
 * Nothing is cut and nothing sits behind a control — a reader who opens the row has already asked
 * for the working-out, and the list is where it reads.
 *
 * The list is the only place a thought reads: the thread's row names the thinking it holds and
 * opens here.
 */
export const ThoughtItem = memo(function ThoughtItem({ run }: { run: RunPart }) {
  return (
    <div data-slot="thought-item" className="flex min-w-0 flex-1 flex-col py-2">
      <Markdown className="text-sm leading-relaxed text-muted-foreground">{run.text}</Markdown>
    </div>
  )
})
