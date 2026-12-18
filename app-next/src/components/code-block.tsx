import { CheckIcon, CopyIcon } from "lucide-react"
import { isValidElement, type ReactElement, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { copyText, useCopied } from "@/lib/copied"
import { cn } from "@/lib/utils"

/**
 * The block a fence is drawn in, wherever the app draws one: a reply's code block, and the diagram a
 * closed ```mermaid fence becomes. One piece, so the two share the label, the Copy code control and
 * the plate, and a drawing stands exactly where its source did.
 */

/** The text inside a React node, so a copied fence carries its source exactly. */
export function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(textOf).join("")
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children)
  return ""
}

function firstElement(
  node: ReactNode,
): ReactElement<{ className?: string; children?: ReactNode }> | undefined {
  if (Array.isArray(node)) {
    for (const one of node) {
      const found = firstElement(one)
      if (found) return found
    }
    return undefined
  }
  return isValidElement(node)
    ? (node as ReactElement<{ className?: string; children?: ReactNode }>)
    : undefined
}

/**
 * The frame itself: the design's dark block, its label row and the control that copies the source.
 * A body reads the plate it is drawn on through the ref, which is what a diagram's colours come from.
 */
export function CodeFrame({
  language,
  code,
  className,
  children,
  ref,
  ...root
}: {
  /** What the body is written in: the fence's own label, and `mermaid` for a diagram. */
  language?: string
  /** The source the control copies, which is what the body draws. */
  code: string
  className?: string
  children: ReactNode
  /** The plate itself, for a body that reads the surface it is about to draw on (a diagram). */
  ref?: React.Ref<HTMLDivElement>
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  const { copied, noteCopied } = useCopied()
  return (
    <div
      {...root}
      ref={ref}
      data-slot="code-block"
      className={cn(
        "overflow-hidden rounded-xl bg-neutral-900 text-neutral-400",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-xs">
        <span>{language || "code"}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="relative text-neutral-400 after:absolute after:-inset-1.5 after:content-[''] hover:bg-white/10 hover:text-neutral-100"
          aria-label={copied ? "Copied" : "Copy code"}
          onClick={() => void copyText(code, noteCopied)}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </Button>
      </div>
      {children}
    </div>
  )
}

/** The measure a source is read at, wherever it stands: a code block and a diagram's first paint. */
export const SOURCE_MEASURE =
  "overflow-x-auto px-3 pb-2.5 font-code text-[13px] leading-normal text-neutral-200 [&>code]:bg-transparent [&>code]:p-0 [&>code]:text-inherit"

/** A fenced code block with its language and its own Copy, so a code-only reply still offers copy. */
export function CodeBlock({ children }: { children: ReactNode }) {
  const node = firstElement(children)
  const language = /language-([^\s]+)/.exec(node?.props.className ?? "")?.[1]
  const source = textOf(node ? node.props.children : children).replace(/\n$/, "")
  return (
    <CodeFrame language={language} code={source}>
      <pre className={SOURCE_MEASURE}>{children}</pre>
    </CodeFrame>
  )
}

/** A source drawn where a body will stand, so the body's arrival moves nothing. */
export function SourceBlock({
  language,
  code,
  ...root
}: {
  language?: string
  code: string
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  return (
    <CodeFrame language={language} code={code} {...root}>
      <pre className={SOURCE_MEASURE}>{code}</pre>
    </CodeFrame>
  )
}
