import { CheckIcon, CopyIcon } from "lucide-react"
import { isValidElement, type ReactElement, type ReactNode } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import { Button } from "@/components/ui/button"
import { copyText, useCopied } from "@/lib/copied"
import { cn } from "@/lib/utils"

/** The text inside a React node, so a copied fence carries its source exactly. */
function textOf(node: ReactNode): string {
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

/** A fenced code block with its language and its own Copy, so a code-only reply still offers copy. */
function CodeBlock({ children }: { children: ReactNode }) {
  const { copied, noteCopied } = useCopied()
  const node = firstElement(children)
  const language = /language-([^\s]+)/.exec(node?.props.className ?? "")?.[1]
  const source = textOf(node ? node.props.children : children).replace(/\n$/, "")
  return (
    <div
      data-slot="code-block"
      className="overflow-hidden rounded-xl bg-neutral-900 text-neutral-400"
    >
      <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-xs">
        <span>{language || "code"}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="relative text-neutral-400 after:absolute after:-inset-1.5 after:content-[''] hover:bg-white/10 hover:text-neutral-100"
          aria-label={copied ? "Copied" : "Copy code"}
          onClick={() => void copyText(source, noteCopied)}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </Button>
      </div>
      <pre className="overflow-x-auto px-3 pb-2.5 font-code text-[13px] leading-normal text-neutral-200 [&>code]:bg-transparent [&>code]:p-0 [&>code]:text-inherit">
        {children}
      </pre>
    </div>
  )
}

/**
 * A bot's reply as it was written: Hermes answers in Markdown (GitHub's flavour, so tables, task
 * lists and strikethrough too), and a reply drawn as plain text shows its asterisks and pipes. Raw
 * HTML in a reply is never drawn, only its text, and every link opens outside the app.
 *
 * The parts are styled here rather than by a typography plugin, so a reply reads at the chat's own
 * size and spacing; a code block is the design's dark block (the canvas's chat board).
 */
const PARTS: Components = {
  p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
  h1: ({ children }) => <h3 className="text-lg font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="text-lg font-semibold">{children}</h3>,
  h3: ({ children }) => <h3 className="text-base font-semibold">{children}</h3>,
  h4: ({ children }) => <h4 className="text-base font-semibold">{children}</h4>,
  h5: ({ children }) => <h5 className="text-base font-semibold">{children}</h5>,
  h6: ({ children }) => <h6 className="text-base font-semibold">{children}</h6>,
  ul: ({ children, className }) => (
    <ul
      className={
        className?.includes("contains-task-list")
          ? "flex flex-col gap-1"
          : "flex list-disc flex-col gap-1 pl-5 marker:text-muted-foreground"
      }
    >
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol
      start={start}
      className="flex list-decimal flex-col gap-1 pl-5 marker:text-muted-foreground"
    >
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  input: ({ checked }) => (
    <input type="checkbox" checked={!!checked} disabled readOnly className="mr-2 align-middle" />
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-2 border-l-2 border-border pl-3 text-muted-foreground">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="border-border" />,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  code: ({ children, className }) => (
    <code className={cn("rounded-md bg-muted px-1 py-0.5 font-code text-[0.875em]", className)}>
      {children}
    </code>
  ),
  table: ({ children }) => (
    <div className="max-w-full overflow-x-auto">
      <table className="w-max border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children, style }) => (
    <th style={style} className="border-b border-border px-2 py-1.5 text-left font-semibold">
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="border-b border-border px-2 py-1.5 align-top">
      {children}
    </td>
  ),
  img: ({ alt }) => <span className="text-muted-foreground">{alt || "Picture"}</span>,
}

const PLUGINS = [remarkGfm]

/** Ends the reply's last part with a mark of its own, inline after its last words. */
const END = "[&>:last-child]:after:ml-0.5 [&>:last-child]:after:inline-block"

export function Markdown({
  text,
  end,
  className,
}: {
  text: string
  /** What follows the last words: the caret while the reply is written, an ellipsis if it stopped. */
  end?: "caret" | "stopped"
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 break-words",
        end && END,
        end === "caret" &&
          "[&>:last-child]:after:h-4 [&>:last-child]:after:w-0.5 [&>:last-child]:after:translate-y-0.5 [&>:last-child]:after:bg-foreground [&>:last-child]:after:content-[''] motion-safe:[&>:last-child]:after:animate-pulse",
        end === "stopped" && "[&>:last-child]:after:content-['…']",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={PLUGINS} components={PARTS} skipHtml>
        {text}
      </ReactMarkdown>
    </div>
  )
}
