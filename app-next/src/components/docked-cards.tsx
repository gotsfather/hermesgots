/**
 * What docks in the composer's place when the bot needs you, so the answer is under your thumb. An
 * approval keeps today's four answers, with the plain sentence first and the command one tap away. A
 * question pages through "1 of 2", ticks for several, and always offers your own words.
 */
import { CheckIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"

export type ApprovalAnswer = "no" | "once" | "chat" | "always"

interface ApprovalCardProps {
  botName: string
  /** What the command does, in plain words; without it the command itself shows. */
  plain?: string
  command: string
  defaultShowCommand?: boolean
  /** The answers the host offers; all four where it doesn't say. */
  offered?: ApprovalAnswer[]
  onAnswer?: (answer: ApprovalAnswer) => void
}

export function ApprovalCard({
  botName,
  plain,
  command,
  defaultShowCommand,
  offered = ["no", "once", "chat", "always"],
  onAnswer,
}: ApprovalCardProps) {
  const [shown, setShown] = useState(!!defaultShowCommand || !plain)
  const has = (answer: ApprovalAnswer) => offered.includes(answer)
  const title = `${botName} wants to run a command`
  return (
    <section
      aria-label={title}
      className="mx-3 flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-1 ring-border"
    >
      <div>
        <h3 className="font-semibold">{title}</h3>
        {plain && <p className="text-sm text-muted-foreground">{plain}</p>}
      </div>
      {shown && (
        <code className="max-h-40 overflow-y-auto rounded-xl bg-muted px-3 py-2 font-mono text-xs break-all">
          {command}
        </code>
      )}
      {plain && (
        <button
          type="button"
          onClick={() => setShown(!shown)}
          className="h-11 self-start rounded-full px-2 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
        >
          {shown ? "Hide the command" : "Show the command"}
        </button>
      )}
      <div className="grid grid-cols-3 gap-2">
        {has("no") && (
          <button
            type="button"
            onClick={() => onAnswer?.("no")}
            className="h-12 rounded-full bg-muted font-semibold whitespace-nowrap hover:bg-accent"
          >
            Don’t allow
          </button>
        )}
        {has("once") && (
          <button
            type="button"
            onClick={() => onAnswer?.("once")}
            className={cn(
              has("no") ? "col-span-2" : "col-span-3",
              "h-12 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground",
            )}
          >
            Allow once
          </button>
        )}
        {has("chat") && (
          <button
            type="button"
            onClick={() => onAnswer?.("chat")}
            className="col-span-3 h-12 rounded-full bg-muted font-medium whitespace-nowrap hover:bg-accent"
          >
            Allow in this chat
          </button>
        )}
        {has("always") && (
          <button
            type="button"
            onClick={() => onAnswer?.("always")}
            className="col-span-3 h-12 rounded-full font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
          >
            Always allow
          </button>
        )}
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
  /** The choice the bot marked as its pick, drawn with a badge. */
  recommended?: string
  /** Ticks for several; without it a choice answers at once. */
  multi?: boolean
  picked?: string[]
  onPick?: (choice: string) => void
  onNext?: () => void
  onOwnWords?: () => void
  /** Goes on with no answer: Hermes records the question as skipped. */
  onSkip?: () => void
}

export function QuestionCard({
  botName,
  page,
  pages,
  question,
  choices,
  recommended,
  multi,
  picked = [],
  onPick,
  onNext,
  onOwnWords,
  onSkip,
}: QuestionCardProps) {
  return (
    <section
      aria-label={question}
      className="mx-3 flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-1 ring-border"
    >
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          {pages > 1 ? `${botName} asks · ${page} of ${pages}` : `${botName} asks`}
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
                "flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2 text-left font-medium",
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
              <span className="min-w-0 flex-1 break-words">{c}</span>
              {c === recommended && (
                <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  Recommended
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOwnWords}
          className="h-11 rounded-full px-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
        >
          Answer in my own words
        </button>
        <span className="flex-1" />
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="h-11 rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
          >
            Skip
          </button>
        )}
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
