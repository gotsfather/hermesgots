import { useEffect, useState, type HTMLAttributes, type ReactNode, type Ref } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"

import { useMonoFace } from "@/components/chat/code-face"
import { Button } from "@/components/ui/button"
import { copyText, useCopied } from "@/lib/copied"
import { highlightFence } from "@/lib/highlight"
import { cn } from "@/lib/utils"

/**
 * What the words are drawn on, which decides every colour a block of code needs. The page is the
 * app's own background, so a code fill is `bg-muted` and its chrome the muted grey. A bubble is a
 * filled surface of its own — the user's own words on the primary colour, a queued message on the
 * muted one — where `bg-muted` would sit at the fill's own lightness and a muted-foreground label
 * would vanish into it; there the fill and its chrome are a wash and a shade of the very colour the
 * words are drawn in, which reads on any of them (ADR 0083).
 */
export type Tone = "page" | "fill"

export const PAINT: Record<Tone, { fill: string; chrome: string }> = {
  page: { fill: "bg-muted", chrome: "text-muted-foreground" },
  fill: { fill: "bg-current/15", chrome: "text-current/85" },
}

/**
 * The measure a source is read at, wherever it is drawn: the code block's `<pre>`, and the body a
 * frame shows in place of a drawing that has yet to land. One constant, so the two cannot drift.
 */
export const SOURCE_MEASURE =
  "px-4 pt-1 pb-4 text-[13px] leading-relaxed wrap-anywhere whitespace-pre-wrap"

export function CodeFrame({
  language,
  code,
  tone = "page",
  className,
  children,
  ref,
  ...root
}: {
  /** What the body is written in: the fence's own label in a reply, the call's tool in an approval. */
  language?: string
  /** The source the control copies, which is what the body draws. */
  code: string
  tone?: Tone
  /** The frame's own spacing, where it stands in something that already spaces its children. */
  className?: string
  /** The plate itself, for a body that reads the surface it is about to draw on (a diagram). */
  ref?: Ref<HTMLDivElement>
  children: ReactNode
} & Omit<HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  const { copied, noteCopied } = useCopied()

  return (
    <div
      {...root}
      ref={ref}
      className={cn("my-3 overflow-hidden rounded-2xl not-italic", PAINT[tone].fill, className)}
    >
      <div
        className={cn(
          "flex items-center justify-between pt-1.5 pr-1.5 pl-4 text-xs",
          PAINT[tone].chrome,
        )}
      >
        <span>{language || "code"}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void copyText(code, noteCopied)}
          aria-label={copied ? "Copied" : "Copy code"}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </Button>
      </div>
      {children}
    </div>
  )
}

/**
 * A block of code anywhere the app draws one: a reply's fence, and the command an approval asks
 * about. One piece, so a command reads the same in a card as in the words it came from, and can be
 * taken away with the same press (ADR 0087).
 */
/** A pause this long in a fence's growth, and it is highlighted: a streaming fence isn't, per flush. */
const HIGHLIGHT_AFTER_MS = 200
/** Past this, the colour isn't worth the time it takes to lay down. */
const HIGHLIGHT_MAX = 20_000

/** The fence's source as highlighted HTML once its words have stopped changing, else nothing yet. */
function useHighlighted(code: string, language: string | undefined, on: boolean) {
  const [done, setDone] = useState<{ code: string; language?: string; html: string }>()
  useEffect(() => {
    if (!on || !language || code.length > HIGHLIGHT_MAX) return
    let live = true
    const timer = setTimeout(() => {
      highlightFence(code, language)
        .then((html) => live && html && setDone({ code, language, html }))
        .catch(() => undefined)
    }, HIGHLIGHT_AFTER_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [code, language, on])
  return done?.code === code && done.language === language ? done.html : undefined
}

export function CodeBlock({
  language,
  code,
  tone = "page",
  scrolling = false,
  className,
}: {
  language?: string
  code: string
  tone?: Tone
  /** A block that would push what follows it off the screen scrolls inside its own box. */
  scrolling?: boolean
  /** The block's own spacing, where it stands in something that already spaces its children. */
  className?: string
}) {
  const mono = useMonoFace()
  // The syntax colours are the page's: a bubble's fill is the primary colour, which they would not
  // read on.
  const html = useHighlighted(code, language, tone === "page")

  return (
    <CodeFrame data-md-code language={language} code={code} tone={tone} className={className}>
      <pre
        className={cn(
          mono,
          SOURCE_MEASURE,
          scrolling && "max-h-[30dvh] overflow-y-auto overscroll-contain",
        )}
      >
        {html ? <code dangerouslySetInnerHTML={{ __html: html }} /> : <code>{code}</code>}
      </pre>
    </CodeFrame>
  )
}
