/** Delivered Learn & understand workspace. The host owns research and every saved format. */
import { BookOpenIcon, CheckIcon, ChevronRightIcon, CircleHelpIcon, ListIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import type { Content, Seg } from "@/lib/research-plan"
import { cn } from "@/lib/utils"
import { PillButton } from "./page-frame"
import { ClaimChip, SideCard } from "./research-parts"
import { useDevice } from "./responsive"

const modes = ["Guide", "Practice", "Sources"] as const
type Mode = (typeof modes)[number]

function MakeFormat({
  name,
  busy,
  making,
  onMake,
}: {
  name: string
  busy: boolean
  making: boolean
  onMake: () => void
}) {
  return (
    <SideCard>
      <h2 className="font-semibold">
        {making ? `Making ${name.toLowerCase()}…` : `Make a ${name.toLowerCase()}`}
      </h2>
      <p className="text-sm text-muted-foreground">Use the sources already collected.</p>
      <PillButton dark size={44} disabled={busy} onClick={onMake}>
        Make {name.toLowerCase()}
      </PillButton>
    </SideCard>
  )
}

export function LearnWorkspace({
  content: sample,
  missionId,
  initialMode = "Guide",
  made,
  making,
  pending,
  makingRequest,
  revision,
  navigation,
  onMake,
  onClaim,
  onMore,
  onStats,
  requestPreview,
}: {
  content: Content
  missionId: string
  initialMode?: Mode
  made: string[]
  making?: string
  pending?: string
  makingRequest?: boolean
  revision?: number
  navigation?: { chapter: number; key: number }
  onMake: (format: string) => void
  onClaim: (id: string) => void
  onMore?: () => void
  onStats?: () => void
  requestPreview?: ReactNode
}) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const device = useDevice()
  const [chapterIndex, setChapter] = useState(0)
  const chapter = Math.min(chapterIndex, Math.max(0, sample.secs.length - 1))
  const [seenNavigation, setSeenNavigation] = useState<number | undefined>()
  if (navigation && seenNavigation !== navigation.key) {
    setSeenNavigation(navigation.key)
    setChapter(navigation.chapter)
    setMode("Guide")
  }
  const [contents, setContents] = useState(false)
  const [references, setReferences] = useState(false)
  const [glossary, setGlossary] = useState(made.includes("Glossary") && !made.includes("Guide"))
  const questions = sample.quiz ?? []
  // A new delivery can replace the questions at the same indices. Never carry old picks onto it.
  const quizKey = JSON.stringify([missionId, revision, questions])
  const [attempt, setAttempt] = useState<{ key: string; picks: Record<number, number> }>({
    key: quizKey,
    picks: {},
  })
  const answers = attempt.key === quizKey ? attempt.picks : {}
  const answered = Object.keys(answers).length
  const score = questions.filter((q, i) => answers[i] === q[2]).length
  const cite = (id: string) => <ClaimChip n={id.replace(/^c/, "")} onClick={() => onClaim(id)} />
  const words = (segs: Seg[]) =>
    segs.map(([text, id, more], i) => (
      <span key={i}>
        {text}{" "}
        {id && [id, ...(more ?? [])].some((c) => sample.cl[c]) ? (
          references &&
          [id, ...(more ?? [])]
            .filter((c) => sample.cl[c])
            .map((c) => <span key={c}>{cite(c)} </span>)
        ) : (
          <span className="text-sm text-warning-ink">No source</span>
        )}
      </span>
    ))
  const referenceButton = (
    <button
      type="button"
      aria-pressed={references}
      onClick={() => setReferences((was) => !was)}
      className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-background px-3 text-sm font-medium whitespace-nowrap text-muted-foreground ring-1 ring-border hover:bg-accent"
    >
      {references ? "Hide references" : "Show references"}
    </button>
  )
  const current = sample.secs[chapter]
  const openGuide = (i: number) => {
    setChapter(i)
    setMode("Guide")
  }
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div
        role="tablist"
        aria-label="Learning workspace"
        className={cn(
          "flex gap-1 rounded-full bg-muted p-1",
          device === "phone" ? "w-full" : "self-start",
        )}
      >
        {modes.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={mode === item}
            onClick={() => setMode(item)}
            className={cn(
              "h-10 rounded-full px-4 text-sm font-semibold whitespace-nowrap",
              device === "phone" && "min-w-0 flex-1",
              mode === item
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            {item}
          </button>
        ))}
      </div>
      {pending && (
        <p role="status" className="text-sm text-muted-foreground">
          {pending}
        </p>
      )}
      {mode === "Guide" && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
          <article className="flex min-w-0 flex-col gap-5">
            {!made.includes("Guide") ? (
              <MakeFormat
                name="Guide"
                busy={Boolean(making || pending || makingRequest)}
                making={making === "Guide"}
                onMake={() => onMake("Guide")}
              />
            ) : (
              <>
                {sample.learnSummary?.length ? (
                  <SideCard>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-semibold">TL;DR</h2>
                      {referenceButton}
                    </div>
                    <p className="text-lg leading-relaxed">{words(sample.learnSummary)}</p>
                  </SideCard>
                ) : (
                  <div className="flex justify-end">{referenceButton}</div>
                )}
                {sample.secs.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      aria-expanded={contents}
                      onClick={() => setContents((was) => !was)}
                      className="flex min-h-11 items-center gap-2 text-left text-sm font-semibold"
                    >
                      <ListIcon className="size-4" aria-hidden />{" "}
                      <span className="flex-1">
                        Contents · {chapter + 1} of {sample.secs.length}
                      </span>
                      <ChevronRightIcon
                        aria-hidden
                        className={cn("size-4", contents && "rotate-90")}
                      />
                    </button>
                    {contents && (
                      <div className="grid gap-1 sm:grid-cols-2">
                        {sample.secs.map(([title], i) => (
                          <button
                            key={title}
                            type="button"
                            aria-current={chapter === i ? "step" : undefined}
                            onClick={() => setChapter(i)}
                            className={cn(
                              "flex items-center gap-2 rounded-xl px-3 py-2.5 text-left",
                              chapter === i ? "bg-muted font-semibold" : "hover:bg-muted",
                            )}
                          >
                            <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                            <span className="flex-1">{title}</span>
                            <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {!sample.secs.length && (
                  <p className="text-sm text-muted-foreground">No guide sections were returned.</p>
                )}
                {current && (
                  <section
                    aria-label="Current chapter"
                    className="flex flex-col gap-3 border-t border-border pt-5"
                  >
                    <p className="text-sm text-muted-foreground">
                      Section {chapter + 1} of {sample.secs.length}
                    </p>
                    <h2 className="text-2xl font-semibold tracking-tight">{current[0]}</h2>
                    {(sample.guide?.[chapter]?.[1] ?? [current[1]]).map((paragraph, i) => (
                      <p key={i} className="text-[17px] leading-relaxed">
                        {words(paragraph)}
                      </p>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <PillButton
                        size={44}
                        disabled={chapter === 0}
                        onClick={() => setChapter(chapter - 1)}
                      >
                        Previous
                      </PillButton>
                      <PillButton
                        dark
                        size={44}
                        onClick={() =>
                          chapter + 1 < sample.secs.length
                            ? setChapter(chapter + 1)
                            : setMode("Practice")
                        }
                      >
                        {chapter + 1 < sample.secs.length ? "Next section" : "Test yourself"}
                      </PillButton>
                    </div>
                  </section>
                )}
              </>
            )}
            {!made.includes("Guide") && glossary && (
              <div className="flex justify-end">{referenceButton}</div>
            )}
            <button
              type="button"
              onClick={() => setGlossary((v) => !v)}
              aria-expanded={glossary}
              className="flex items-center gap-2 self-start text-sm font-semibold underline underline-offset-4"
            >
              <BookOpenIcon className="size-4" aria-hidden />{" "}
              {glossary ? "Hide glossary" : "Key terms"}
            </button>
            {glossary && !made.includes("Glossary") && (
              <MakeFormat
                name="Glossary"
                busy={Boolean(making || pending || makingRequest)}
                making={making === "Glossary"}
                onMake={() => onMake("Glossary")}
              />
            )}
            {glossary && made.includes("Glossary") && (
              <dl className="flex flex-col gap-3">
                {(sample.gloss ?? []).map(([term, definition, id]) => (
                  <div key={term}>
                    <dt className="font-semibold">{term}</dt>
                    <dd className="text-[15px]">
                      {definition} {references && sample.cl[id] && cite(id)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </article>
          <aside className="flex flex-col gap-3">
            <SideCard>
              <h2 className="font-semibold">Put it into practice</h2>
              <p className="text-sm text-muted-foreground">
                {answered
                  ? `${answered} of ${questions.length} answered`
                  : made.includes("Quiz")
                    ? `${questions.length} questions from your sources`
                    : "Make a quiz from your sources"}
              </p>
              <PillButton dark size={44} onClick={() => setMode("Practice")}>
                {answered ? "Continue practice" : "Test yourself"}
              </PillButton>
            </SideCard>
            {(onMore || pending) && (
              <SideCard>
                <h2 className="font-semibold">Go deeper</h2>
                <p className="text-sm text-muted-foreground">Ask what the guide missed.</p>
                <PillButton
                  size={44}
                  disabled={!onMore || Boolean(pending || makingRequest)}
                  onClick={onMore}
                >
                  Research further
                </PillButton>
                {requestPreview}
              </SideCard>
            )}
            {sample.revs.length > 0 && (
              <SideCard>
                <h2 className="font-semibold">Versions</h2>
                {sample.revs.map(([what, when], i) => (
                  <p key={i} className="text-sm">
                    {what} · {when}
                  </p>
                ))}
              </SideCard>
            )}
            {onStats && (
              <PillButton size={44} onClick={onStats}>
                Reading stats
              </PillButton>
            )}
          </aside>
        </div>
      )}
      {mode === "Practice" && (
        <section aria-label="Practice questions" className="flex max-w-[672px] flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold">Test your understanding</h2>
              <p className="text-sm text-muted-foreground">
                {answered} of {questions.length} answered · {score} correct
              </p>
            </div>
            <PillButton
              size={44}
              disabled={!answered}
              onClick={() => setAttempt({ key: quizKey, picks: {} })}
            >
              Try again
            </PillButton>
          </div>
          {!made.includes("Quiz") && (
            <MakeFormat
              name="Quiz"
              busy={Boolean(making || pending || makingRequest)}
              making={making === "Quiz"}
              onMake={() => onMake("Quiz")}
            />
          )}
          {made.includes("Quiz") &&
            questions.map(([q, opts, correct, id], i) => {
              const selected = answers[i]
              const supporting = id ? sample.cl[id] : undefined
              const section = id
                ? sample.secs.findIndex(([, segs]) =>
                    segs.some(([, c, more]) => c === id || more?.includes(id)),
                  )
                : -1
              return (
                <SideCard key={q}>
                  <h3 className="text-base font-semibold">
                    {i + 1}. {q}
                  </h3>
                  <div className="flex flex-col gap-2">
                    {opts.map((option, j) => (
                      <button
                        key={option}
                        type="button"
                        disabled={selected !== undefined}
                        onClick={() => setAttempt({ key: quizKey, picks: { ...answers, [i]: j } })}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-3 py-3 text-left",
                          selected !== undefined && j === correct
                            ? "bg-success/12 ring-1 ring-success"
                            : selected === j
                              ? "bg-destructive/8 ring-1 ring-destructive/50"
                              : "bg-muted",
                        )}
                      >
                        <span className="flex-1">{option}</span>
                        {selected !== undefined && j === correct && (
                          <CheckIcon aria-hidden className="size-5 shrink-0 text-success-ink" />
                        )}
                      </button>
                    ))}
                  </div>
                  {selected !== undefined && (
                    <div className="flex flex-col gap-2">
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          selected === correct ? "text-success-ink" : "text-destructive-ink",
                        )}
                      >
                        {selected === correct ? "Correct" : "Not quite"}
                      </p>
                      {supporting && id ? (
                        <>
                          <p className="text-[15px] leading-relaxed">
                            {supporting[0]} {references && cite(id)}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <PillButton size={44} onClick={() => onClaim(id)}>
                              View evidence
                            </PillButton>
                            {section >= 0 && (
                              <PillButton size={44} onClick={() => openGuide(section)}>
                                Review section
                              </PillButton>
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No supporting claim was supplied.
                        </p>
                      )}
                    </div>
                  )}
                </SideCard>
              )
            })}
        </section>
      )}
      {mode === "Sources" && (
        <section aria-label="Evidence ledger" className="flex max-w-[672px] flex-col gap-4">
          <div>
            <h2 className="text-xl font-semibold">Evidence ledger</h2>
            <p className="text-sm text-muted-foreground">
              Open a claim to see the passage behind it.
            </p>
          </div>
          {Object.entries(sample.src).map(([id, source]) => (
            <SideCard key={id}>
              <p className="font-semibold">{source.t}</p>
              <p className="text-sm text-muted-foreground">{source.site}</p>
              {Object.entries(sample.cl)
                .filter(([, c]) => c[1] === id)
                .map(([cid, c]) => (
                  <button
                    type="button"
                    key={cid}
                    onClick={() => onClaim(cid)}
                    className="flex items-start gap-2 border-t border-border py-3 text-left"
                  >
                    <span className="mt-1 font-mono text-xs text-muted-foreground">
                      {cid.slice(1)}
                    </span>
                    <span className="flex flex-1 flex-col gap-1">
                      <span>{c[0]}</span>
                      <span
                        className={cn("text-xs", c[3] ? "text-warning-ink" : "text-success-ink")}
                      >
                        {c[3] ? "Not checked" : "Checked on its page"}
                      </span>
                    </span>
                    <ChevronRightIcon className="mt-1 size-4 shrink-0" aria-hidden />
                  </button>
                ))}
            </SideCard>
          ))}
          {onMore && (
            <PillButton
              size={44}
              className="self-start"
              onClick={onMore}
              disabled={!onMore || Boolean(pending || makingRequest)}
            >
              <CircleHelpIcon className="size-4" aria-hidden /> Research further
            </PillButton>
          )}
        </section>
      )}
    </div>
  )
}
