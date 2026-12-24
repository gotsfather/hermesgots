/** Shared chrome and disposable practice steps for two intentionally separate setup flows. */
import { useId, useState, type ReactNode } from "react"
import { CheckIcon, MicIcon, XIcon } from "lucide-react"
import { BottomSheet } from "@/components/sheets"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const SETUP_ACTION = "h-12 flex-1"
export const SETUP_GROUP =
  "shrink-0 divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border"
const EXERCISES = [
  "Help me plan my day.",
  "Make a list: review my notes, reply to emails, and take a break.",
]

export function DictationSetupFrame({
  title,
  context,
  step,
  steps,
  heading,
  centered,
  art,
  children,
  actions,
  onClose,
}: {
  title: string
  context: string
  step: number
  steps: string[]
  heading: string
  centered?: boolean
  art?: ReactNode
  children: ReactNode
  actions: ReactNode
  onClose: () => void
}) {
  const titleId = useId()
  return (
    <BottomSheet
      label={`Set up ${title}`}
      onClose={onClose}
      className="max-h-[calc(100%-var(--safe-top)-1rem)] overflow-hidden"
    >
      <div className="flex min-h-0 flex-col gap-4 p-2 pb-0">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold">{title}</div>
            <div className="text-xs text-muted-foreground">
              {context} · Step {step + 1} of {steps.length}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Close setup"
            className="size-11"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </div>
        <div
          className="flex shrink-0 gap-1"
          role="progressbar"
          aria-label={steps[step]}
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={step + 1}
        >
          {steps.map((label, n) => (
            <span
              key={label}
              className={cn("h-1 flex-1 rounded-full", n <= step ? "bg-primary" : "bg-muted")}
            />
          ))}
        </div>
        <section
          key={step}
          className="flex min-h-0 [scrollbar-width:none] flex-col gap-3 overflow-y-auto overscroll-contain px-1 pb-1 [&>*]:shrink-0"
          aria-labelledby={titleId}
        >
          {art}
          <h2
            id={titleId}
            className={cn(
              "text-[24px] leading-tight font-semibold tracking-tight",
              centered && "text-center",
            )}
          >
            {heading}
          </h2>
          {children}
        </section>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </div>
    </BottomSheet>
  )
}

/** Each attempt belongs to one exercise. A skipped/empty take never counts as completed. */
// oxlint-disable-next-line react/only-export-components -- shared practice state stays beside the two common practice surfaces
export function useSetupPractice(onDone: () => void, initialWords = "", alreadyCompleted = false) {
  const [exercise, setExercise] = useState(0)
  const [results, setResults] = useState<string[]>(
    alreadyCompleted && initialWords ? [initialWords] : [],
  )
  const [transcript, setTranscript] = useState(initialWords)
  const next = () => {
    setResults((old) => [...old, transcript.trim()])
    if (exercise === EXERCISES.length - 1) onDone()
    else {
      setExercise((n) => n + 1)
      setTranscript("")
    }
  }
  return { exercise, transcript, setTranscript, next, completed: results.filter(Boolean).length }
}
type Practice = ReturnType<typeof useSetupPractice>
export type PracticeRenderer = (index: number, onResult: (words: string) => void) => ReactNode

export function SetupPractice({
  practice,
  route,
  note,
  render,
}: {
  practice: Practice
  route: string
  note: string
  render: PracticeRenderer
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>
          Test {practice.exercise + 1} of {EXERCISES.length}
        </span>
        <span className="truncate">{route}</span>
      </div>
      <div className="rounded-2xl bg-muted p-4">
        <p className="text-xs font-semibold text-muted-foreground">Try saying</p>
        <p className="mt-1 text-[16px]">“{EXERCISES[practice.exercise]}”</p>
      </div>
      <p className="text-xs text-muted-foreground">{note}</p>
      <div>{render(practice.exercise, practice.setTranscript)}</div>
    </>
  )
}

export function SetupPracticeActions({ practice }: { practice: Practice }) {
  return (
    <>
      <Button variant="ghost" className={SETUP_ACTION} onClick={practice.next}>
        Skip test
      </Button>
      <Button
        className={SETUP_ACTION}
        disabled={!practice.transcript.trim()}
        onClick={practice.next}
      >
        {practice.exercise === EXERCISES.length - 1 ? "Finish" : "Next test"}
      </Button>
    </>
  )
}
export function SetupReady({ label, completed }: { label: string; completed: number }) {
  return (
    <div className={SETUP_GROUP}>
      <div className="flex items-center gap-3 p-4 text-sm">
        <CheckIcon className="size-5 shrink-0 text-success-ink" />
        {label} enabled
      </div>
      <div className="flex items-center gap-3 p-4 text-sm">
        <MicIcon className="size-5 shrink-0 text-muted-foreground" />
        {completed} of {EXERCISES.length} practice takes completed
      </div>
    </div>
  )
}
export function SetupReadyArt() {
  return (
    <div className="mx-auto mt-2 flex size-20 items-center justify-center rounded-full bg-success/10 text-success-ink">
      <CheckIcon className="size-10" />
    </div>
  )
}
