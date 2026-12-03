import { PLAIN_STATE } from "@/lib/busy-words"
import type { BarLine } from "@/lib/bar-line"
import { useBusyWord } from "@/lib/use-busy-word"

/**
 * A chat's decided line, as the bar draws it: the away sentence, the thread's own live word, or the
 * bot's presence, whichever `barLine` answered.
 *
 * A line the reply's foot also draws wears the same rotating word from the same seed, so the title
 * and the foot cannot say two words for one moment; the rotation is the eye's, and the plain state
 * is what a reader is told (ADR 0087). The line is a polite live region of its own, beside the
 * title's control rather than inside it: a live region inside a button becomes part of its name
 * (ADR 0196).
 */
export function BarLineNode({ line, seed }: { line: BarLine; seed: string }) {
  const turned = useBusyWord(line.kind, seed)
  return (
    <span role="status" data-slot="bar-line" className="min-w-0 truncate">
      <span data-slot="bar-word" aria-hidden={line.kind ? true : undefined}>
        {turned ?? line.words}
      </span>
      {line.kind && <span className="sr-only">{PLAIN_STATE[line.kind]}</span>}
    </span>
  )
}
