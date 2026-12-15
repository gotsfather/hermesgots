/**
 * What docks in the composer's place when the bot needs you, so the answer is under your thumb. An
 * approval keeps today's four answers, with the plain sentence first and the command one tap away. A
 * question pages through "1 of 2", ticks for several, and always offers your own words.
 */
import { CheckIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"

interface ApprovalCardProps {
  botName: string
  plain: string
  command: string
  defaultShowCommand?: boolean
  onAnswer?: (answer: "no" | "once" | "chat" | "always") => void
}

export function ApprovalCard({
  botName,
  plain,
  command,
  defaultShowCommand,
  onAnswer,
}: ApprovalCardProps) {
  const [shown, setShown] = useState(!!defaultShowCommand)
  const title = `${botName} wants to run a command`
  return (
    <section
      aria-label={title}
      className="mx-3 flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-1 ring-border"
    >
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{plain}</p>
      </div>
      {shown && (
        <code className="rounded-xl bg-muted px-3 py-2 font-mono text-xs break-all">{command}</code>
      )}
      <button
        type="button"
        onClick={() => setShown(!shown)}
        className="h-11 self-start rounded-full px-2 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
      >
        {shown ? "Hide the command" : "Show the command"}
      </button>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onAnswer?.("no")}
          className="h-12 rounded-full bg-muted font-semibold whitespace-nowrap hover:bg-accent"
        >
          Don’t allow
        </button>
        <button
          type="button"
          onClick={() => onAnswer?.("once")}
          className="col-span-2 h-12 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground"
        >
          Allow once
        </button>
        <button
          type="button"
          onClick={() => onAnswer?.("chat")}
          className="col-span-3 h-12 rounded-full bg-muted font-medium whitespace-nowrap hover:bg-accent"
        >
          Allow in this chat
        </button>
        <button
          type="button"
          onClick={() => onAnswer?.("always")}
          className="col-span-3 h-12 rounded-full font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
        >
          Always allow
        </button>
      </div>
    </section>
  )
}

interface QuestionCardProps {
  botName: string
  page: number
  pages: number
  question: string
  choices: string[]
  /** Ticks for several; without it a choice answers at once. */
  multi?: boolean
  picked?: string[]
  onPick?: (choice: string) => void
  onNext?: () => void
  onOwnWords?: () => void
}

export function QuestionCard({
  botName,
  page,
  pages,
  question,
  choices,
  multi,
  picked = [],
  onPick,
  onNext,
  onOwnWords,
}: QuestionCardProps) {
  return (
    <section
      aria-label={question}
      className="mx-3 flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-1 ring-border"
    >
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          {botName} asks · {page} of {pages}
        </p>
        <h3 className="font-semibold">{question}</h3>
      </div>
      <div
        role={multi ? "group" : undefined}
        aria-label={multi ? question : undefined}
        className="flex flex-col gap-2"
      >
        {choices.map((c) => {
          const on = picked.includes(c)
          return (
            <button
              key={c}
              type="button"
              role={multi ? "checkbox" : undefined}
              aria-checked={multi ? on : undefined}
              onClick={() => onPick?.(c)}
              className={cn(
                "flex h-12 items-center gap-3 rounded-2xl px-4 text-left font-medium",
                on ? "bg-(--hub-soft)" : "bg-muted hover:bg-accent",
              )}
            >
              {multi && (
                <span
                  aria-hidden
                  className={cn(
                    "inline-flex size-5 items-center justify-center rounded-md",
                    on
                      ? "bg-(--hub) text-primary-foreground"
                      : "ring-2 ring-muted-foreground/50 ring-inset",
                  )}
                >
                  {on && <CheckIcon className="size-3.5" />}
                </span>
              )}
              {c}
            </button>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOwnWords}
          className="h-11 rounded-full px-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
        >
          Answer in my own words
        </button>
        {multi && (
          <button
            type="button"
            onClick={onNext}
            className="h-11 rounded-full bg-(--hub) px-5 font-semibold text-primary-foreground"
          >
            Next
          </button>
        )}
      </div>
    </section>
  )
}
