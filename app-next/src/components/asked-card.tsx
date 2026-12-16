/**
 * The Receipt card a clarify call leaves in the chat: the bot asked, the question, the choices it
 * offered, and what you picked or said. Read-only, so a reader can see what was answered without
 * the docked question card. Every colour is a theme token, so light, dark and AMOLED follow.
 */
import { useState } from "react"
import {
  CheckIcon,
  ClockIcon,
  QuoteIcon,
  SkipForwardIcon,
  StarIcon,
} from "lucide-react"

import type { Receipt, ReceiptChoice, ReceiptQuestion, ReceiptState } from "@/lib/clarify-receipt"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"

const TAG: Record<Exclude<ReceiptState, "answered">, { label: string; icon: typeof ClockIcon }> = {
  skipped: { label: "Skipped", icon: SkipForwardIcon },
  unanswered: { label: "No answer", icon: ClockIcon },
}

function StateTag({ state }: { state: Exclude<ReceiptState, "answered"> }) {
  const { label, icon: Icon } = TAG[state]
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-xs font-semibold text-muted-foreground">
      <Icon aria-hidden className="size-3" />
      {label}
    </span>
  )
}

function Chip({
  choice,
  instead,
}: {
  choice: ReceiptChoice
  instead?: boolean
}) {
  return (
    <span
      data-choice={choice.text}
      data-picked={choice.picked ? "true" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 whitespace-nowrap",
        instead ? "h-7 text-xs opacity-70" : "h-8 text-[13px]",
        choice.picked
          ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
          : "font-medium text-muted-foreground ring-1 ring-border",
      )}
    >
      {choice.picked && <CheckIcon aria-hidden className="size-3.5" strokeWidth={2.5} />}
      {choice.text}
      {choice.picked && <span className="sr-only"> picked</span>}
      {choice.recommended && (
        <StarIcon role="img" aria-label="Recommended" className="size-3 text-warning-ink" />
      )}
    </span>
  )
}

function ChoiceRow({
  choice,
  instead,
}: {
  choice: ReceiptChoice
  instead?: boolean
}) {
  return (
    <span
      data-choice={choice.text}
      data-picked={choice.picked ? "true" : undefined}
      className={cn(
        "flex items-start gap-2.5 rounded-[14px] px-3 py-2.5",
        choice.picked && "bg-(--hub-soft)",
        instead && "opacity-70",
      )}
    >
      {choice.picked ? (
        <span
          aria-hidden
          className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-(--hub) text-primary-foreground"
        >
          <CheckIcon className="size-3" strokeWidth={2.5} />
        </span>
      ) : (
        <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded-full ring-1 ring-border" />
      )}
      <span
        className={cn(
          "min-w-0 flex-1 text-sm font-medium break-words",
          choice.picked && "text-(--hub-fg)",
        )}
      >
        {choice.text}
      </span>
      {choice.picked && <span className="sr-only"> picked</span>}
      {choice.recommended && (
        <StarIcon
          role="img"
          aria-label="Recommended"
          className="mt-0.5 size-3 shrink-0 text-warning-ink"
        />
      )}
    </span>
  )
}

function ChoiceList({
  choices,
  instead,
}: {
  choices: ReceiptChoice[]
  instead?: boolean
}) {
  return (
    <div data-layout="list" className="flex flex-col gap-1.5">
      {choices.map((choice) => (
        <ChoiceRow key={choice.text} choice={choice} instead={instead} />
      ))}
    </div>
  )
}

function ChipList({
  choices,
  instead,
}: {
  choices: ReceiptChoice[]
  instead?: boolean
}) {
  return (
    <div data-layout="chips" className="flex flex-wrap gap-1.5">
      {choices.map((choice) => (
        <Chip key={choice.text} choice={choice} instead={instead} />
      ))}
    </div>
  )
}

function Choices({
  question,
  instead,
  defaultOpen,
}: {
  question: ReceiptQuestion
  instead?: boolean
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen))
  const folded = question.shown !== undefined && !open
  const visible = folded
    ? question.choices.filter((_, at) => question.shown?.includes(at))
    : question.choices
  const hidden = question.choices.length - visible.length
  return (
    <>
      {question.list ? (
        <ChoiceList choices={visible} instead={instead} />
      ) : (
        <ChipList choices={visible} instead={instead} />
      )}
      {question.shown !== undefined && (
        <div className="flex flex-wrap gap-1.5">
          {folded && hidden > 0 ? (
            <button
              type="button"
              aria-expanded={false}
              onClick={() => setOpen(true)}
              className="relative h-8 rounded-full bg-muted px-3 text-[13px] font-semibold whitespace-nowrap after:absolute after:-inset-1.5 after:content-['']"
            >
              +{hidden} more
            </button>
          ) : (
            <button
              type="button"
              aria-expanded={true}
              onClick={() => setOpen(false)}
              className="relative h-8 rounded-full bg-muted px-3 text-[13px] font-semibold whitespace-nowrap after:absolute after:-inset-1.5 after:content-['']"
            >
              Show fewer
            </button>
          )}
        </div>
      )}
    </>
  )
}

function QuestionBlock({
  question,
  at,
  total,
  defaultOpen,
}: {
  question: ReceiptQuestion
  at: number
  total: number
  defaultOpen?: boolean
}) {
  const tag = question.state !== "answered" ? question.state : undefined
  return (
    <div
      data-question={at + 1}
      className={cn("flex flex-col gap-2", at > 0 && "border-t border-border pt-3")}
    >
      {total > 1 && (
        <>
          {tag && <StateTag state={tag} />}
          <span className="text-xs font-semibold text-muted-foreground">
            {at + 1} of {total}
          </span>
        </>
      )}
      <p className="m-0 text-[15px] leading-[21px] font-semibold">{question.question}</p>
      {question.words && (
        <div className="flex items-start gap-2 rounded-[14px] bg-(--hub-soft) px-3 py-2.5">
          <QuoteIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-(--hub-fg)" />
          <p className="m-0 min-w-0 text-sm font-medium break-words text-foreground">
            {question.words}
          </p>
        </div>
      )}
      {question.words && question.choices.length > 0 && (
        <span className="text-xs font-semibold text-muted-foreground">Instead of</span>
      )}
      {question.choices.length > 0 && (
        <Choices
          question={question}
          instead={Boolean(question.words)}
          defaultOpen={defaultOpen}
        />
      )}
    </div>
  )
}

export function AskedCard({
  bot,
  model,
  defaultOpen,
}: {
  bot: Bot
  model: Receipt
  /** Stories draw the expanded many-choices state; the reader's own card starts folded. */
  defaultOpen?: boolean
}) {
  const questions = model.questions
  if (!questions.length) return null
  const single = questions.length === 1
  const tag = single && questions[0].state !== "answered" ? questions[0].state : undefined
  const dim = single && Boolean(tag)
  return (
    <figure
      data-asked-card=""
      data-state={questions[0].state}
      aria-label={`Hermes asked: ${questions[0].question}`}
      className={cn(
        "m-0 flex w-full max-w-[520px] flex-col gap-3 self-start rounded-[20px] bg-card px-3.5 pt-3 pb-3.5 ring-1 ring-border",
        dim && "opacity-85",
      )}
    >
      <header className="flex items-center gap-1.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <CoinFace coin={bot} size={20} /> {bot.name} asked
        </span>
        {single && tag ? (
          <span className="ml-auto">
            <StateTag state={tag} />
          </span>
        ) : !single ? (
          <span className="ml-auto text-xs font-semibold text-muted-foreground">
            {questions.length} questions
          </span>
        ) : null}
      </header>
      <div className="flex flex-col gap-3">
        {questions.map((question, at) => (
          <QuestionBlock
            key={`${at}-${question.question}`}
            question={question}
            at={at}
            total={questions.length}
            defaultOpen={defaultOpen}
          />
        ))}
      </div>
    </figure>
  )
}
