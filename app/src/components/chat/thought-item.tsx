import { memo, useLayoutEffect, useRef, useState } from "react"

import { Markdown } from "@/components/chat/markdown"
import { clippedThought, type RunPart } from "@/lib/thinking"
import { cn } from "@/lib/utils"

/**
 * One stretch of a reply's thinking, as the work row's list draws it (ADR 0202): its words at two
 * lines, and a control under them that opens the whole of it.
 *
 * Whether it is cut is asked twice, of the same words: `clippedThought` says a long or many-lined
 * thought will not fit, and the browser is asked when it has laid the words out — so a thought that
 * wraps past two lines under the rule's own threshold is still cut, with the control that opens it.
 * A DOM without layout answers nothing, and the rule is what decides there.
 *
 * The list is the only place a thought reads now: the thread's row names the thinking it holds and
 * opens here. Its words are not wrapped in a button of their own, since markdown may hold links and
 * code of its own.
 */
export const ThoughtItem = memo(function ThoughtItem({ run }: { run: RunPart }) {
  const [open, setOpen] = useState(false)
  // Whether the browser found the words taller than the two lines they are drawn to.
  const [tall, setTall] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const measured = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    // Measured once per thought, and only while it is drawn whole: a clamped box reports its cut
    // height, which would say it fits.
    if (open || measured.current === run.text) return
    const node = box.current
    if (!node) return
    measured.current = run.text
    if (!clippedThought(run.text)) {
      const line = parseFloat(getComputedStyle(node).lineHeight) || 20
      setTall(node.scrollHeight > line * 2 + 2)
    }
  }, [open, run.text])
  const over = clippedThought(run.text) || tall
  const cut = !open && over
  return (
    <div data-slot="thought-item" className="flex min-w-0 flex-1 flex-col py-2">
      <div ref={box}>
        <Markdown
          className={cn(
            "text-sm leading-relaxed text-muted-foreground",
            cut && "line-clamp-2 overflow-hidden",
          )}
        >
          {run.text}
        </Markdown>
      </div>
      {over && (
        <button
          type="button"
          className="mt-1 min-h-11 self-start text-sm text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : "Read it all"}
        </button>
      )}
    </div>
  )
})
