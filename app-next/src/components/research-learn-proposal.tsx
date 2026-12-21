/**
 * Storybook-only proposal for a Learn mission. The existing research board stays available for
 * comparison. All content is seeded; no host is called. The guide, ledger, quiz and glossary use
 * the shapes the host already supplies. Quiz progress is local to this prototype.
 */
import { BookOpenIcon, CheckIcon, ChevronRightIcon, CircleHelpIcon, ListIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { CoinFace } from "./coin-face"
import { BackButton, PageFrame, PageSheet, PillButton } from "./page-frame"
import { ClaimChip, SideCard } from "./research-parts"
import { useDevice } from "./responsive"
import { CONTENT, MISSED, type Content, type Seg } from "./research-data"

export type LearnProposalStart = "learn-proposal" | "learn-practice" | "learn-evidence"

const seed = CONTENT.r1!
// Use only a passage that belongs to the claim; a source-level quote is not proof of every claim.
const passages: Record<string, string | undefined> = {
  c4: seed.src.s2?.quote,
  c5: seed.src.s1?.quote,
}
const sample: Content = {
  ...seed,
  src: {
    ...seed.src,
    s1: { ...seed.src.s1!, url: "https://arxiv.org/abs/1706.03762" },
    s2: { ...seed.src.s2!, url: "https://jalammar.github.io/illustrated-transformer/" },
  },
  cl: Object.fromEntries(
    Object.entries(seed.cl).map(([id, [claim, source]]) => [
      id,
      [claim, source, passages[id], !passages[id]],
    ]),
  ),
}
const questions = sample.quiz ?? []
const evidence = ["c4", "c14", "c11"]
const suggestions = MISSED.r1 ?? []
const modes = ["Guide", "Practice", "Sources"] as const
type Mode = (typeof modes)[number]

export function LearnProposal({
  start,
  onBack,
}: {
  start: LearnProposalStart
  onBack: () => void
}) {
  const [mode, setMode] = useState<Mode>(
    start === "learn-practice" ? "Practice" : start === "learn-evidence" ? "Sources" : "Guide",
  )
  const device = useDevice()
  const [chapter, setChapter] = useState(0)
  const [contents, setContents] = useState(device !== "phone")
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [claim, setClaim] = useState("")
  const [followup, setFollowup] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [question, setQuestion] = useState("")
  const [request, setRequest] = useState<string[]>([])
  const [glossary, setGlossary] = useState(false)
  const answered = Object.keys(answers).length
  const score = questions.filter((q, i) => answers[i] === q[2]).length
  const cite = (id: string) => <ClaimChip n={id.replace(/^c/, "")} onClick={() => setClaim(id)} />
  const words = (segs: Seg[]) =>
    segs.map(([text, id, more], i) => (
      <span key={i}>
        {text}{" "}
        {id ? (
          [id, ...(more ?? [])].map((c) => <span key={c}>{cite(c)} </span>)
        ) : (
          <span className="text-sm text-warning-ink">No source</span>
        )}
      </span>
    ))
  const current = sample.secs[chapter]
  const pickedClaim = sample.cl[claim]
  const pickedSource = pickedClaim && sample.src[pickedClaim[1]]
  const pending = [...new Set([...chosen, question.trim()].filter(Boolean))]
  const openGuide = (i: number) => {
    setChapter(i)
    setMode("Guide")
  }

  return (
    <PageFrame
      place="research"
      bot={BOTS[0]}
      over={
        pickedClaim ? (
          <PageSheet
            title={`Claim ${claim.slice(1)}`}
            sub={pickedClaim[3] ? "Not checked" : "Checked on its page"}
            onClose={() => setClaim("")}
          >
            <p className="text-lg font-semibold">{pickedClaim[0]}</p>
            <SideCard>
              <p className="font-semibold">{pickedSource?.t}</p>
              <p className="text-sm text-muted-foreground">{pickedSource?.site}</p>
              {pickedClaim[2] ? (
                <blockquote className="border-l-2 border-border pl-3 text-[15px] leading-relaxed">
                  {pickedClaim[2]}
                </blockquote>
              ) : (
                <p className="text-sm text-warning-ink">No checked passage available.</p>
              )}
              {pickedSource?.url && (
                <a
                  href={pickedSource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="self-start text-sm font-semibold underline underline-offset-4"
                >
                  Open source
                </a>
              )}
            </SideCard>
            {sample.secs.flatMap(([title, segs], i) =>
              segs.some(([, id, more]) => id === claim || more?.includes(claim))
                ? [
                    <PillButton
                      key={title}
                      size={44}
                      onClick={() => {
                        openGuide(i)
                        setClaim("")
                      }}
                    >
                      Read {title}
                    </PillButton>,
                  ]
                : [],
            )}
          </PageSheet>
        ) : followup ? (
          <PageSheet
            title="Research further"
            sub="Up to 3 questions, added to a new version"
            onClose={() => setFollowup(false)}
            foot={
              <PillButton
                dark
                wide
                disabled={!pending.length || pending.length > 3}
                onClick={() => {
                  setRequest(pending)
                  setFollowup(false)
                }}
              >
                Preview request
              </PillButton>
            }
          >
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                role="checkbox"
                aria-checked={chosen.includes(s)}
                onClick={() =>
                  setChosen((old) =>
                    old.includes(s)
                      ? old.filter((x) => x !== s)
                      : old.length < 3
                        ? [...old, s]
                        : old,
                  )
                }
                className="flex items-center gap-3 rounded-2xl bg-muted p-3 text-left"
              >
                <span className="flex-1">{s}</span>
                {chosen.includes(s) && <CheckIcon className="size-5 shrink-0" />}
              </button>
            ))}
            <label className="flex flex-col gap-2 text-sm font-medium">
              Your question
              <textarea
                rows={2}
                className="rounded-2xl bg-muted p-3 text-base"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </label>
          </PageSheet>
        ) : null
      }
    >
      <div className="mx-auto flex w-full max-w-[1050px] flex-col gap-5 px-4 py-4 lg:px-7 lg:py-7">
        <header className="flex items-center gap-3">
          <BackButton to="Research" onClick={onBack} />
          <CoinFace coin={BOTS[0]} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">Learn &amp; understand</p>
            <h1 className="text-xl font-semibold tracking-tight">How transformers work</h1>
          </div>
        </header>
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">Your learning goal</p>
          <p className="text-lg leading-snug font-semibold">
            Understand attention, layers and where transformers struggle.
          </p>
          <p className="text-sm text-muted-foreground">
            Deep · {Object.keys(sample.src).length} sources · {Object.keys(sample.cl).length} claims
          </p>
        </div>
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
        {mode === "Guide" && (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
            <article className="flex min-w-0 flex-col gap-5">
              <SideCard>
                <h2 className="text-base font-semibold">TL;DR</h2>
                <p className="text-lg leading-relaxed">
                  {words([
                    ["Transformers use attention instead of processing tokens sequentially.", "c5"],
                    [
                      "Attention lets each token pull in information from the tokens that matter to it.",
                      "c4",
                    ],
                  ])}
                </p>
              </SideCard>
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
                  <ChevronRightIcon aria-hidden className={cn("size-4", contents && "rotate-90")} />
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
              {current && (
                <section
                  aria-label="Current chapter"
                  className="flex flex-col gap-3 border-t border-border pt-5"
                >
                  <p className="text-sm text-muted-foreground">
                    Section {chapter + 1} of {sample.secs.length}
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight">{current[0]}</h2>
                  <p className="text-[17px] leading-relaxed">{words(current[1])}</p>
                  <div className="flex flex-wrap gap-2">
                    <PillButton
                      size={44}
                      disabled={chapter === 0}
                      onClick={() => setChapter((i) => i - 1)}
                    >
                      Previous
                    </PillButton>
                    <PillButton
                      dark
                      size={44}
                      onClick={() =>
                        chapter + 1 < sample.secs.length
                          ? setChapter((i) => i + 1)
                          : setMode("Practice")
                      }
                    >
                      {chapter + 1 < sample.secs.length ? "Next section" : "Test yourself"}
                    </PillButton>
                  </div>
                </section>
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
              {glossary && (
                <dl className="flex flex-col gap-3">
                  {(sample.gloss ?? []).map(([term, definition, id]) => (
                    <div key={term}>
                      <dt className="font-semibold">{term}</dt>
                      <dd className="text-[15px]">
                        {definition} {cite(id)}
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
                    : `${questions.length} questions from your sources`}
                </p>
                <PillButton dark size={44} onClick={() => setMode("Practice")}>
                  {answered ? "Continue practice" : "Test yourself"}
                </PillButton>
              </SideCard>
              <SideCard>
                <h2 className="font-semibold">Go deeper</h2>
                <p className="text-sm text-muted-foreground">Ask what the guide missed.</p>
                <PillButton size={44} onClick={() => setFollowup(true)}>
                  Research further
                </PillButton>
                {request.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Preview: {request.length} {request.length === 1 ? "question" : "questions"} to
                    research. No request sent.
                  </p>
                )}
              </SideCard>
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
              <PillButton size={44} disabled={!answered} onClick={() => setAnswers({})}>
                Try again
              </PillButton>
            </div>
            {questions.map(([q, opts, correct], i) => {
              const selected = answers[i]
              const id = evidence[i]!
              const supporting = sample.cl[id]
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
                        onClick={() => setAnswers((old) => ({ ...old, [i]: j }))}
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
                  {selected !== undefined && supporting && (
                    <div className="flex flex-col gap-2">
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          selected === correct ? "text-success-ink" : "text-destructive-ink",
                        )}
                      >
                        {selected === correct ? "Correct" : "Not quite"}
                      </p>
                      <p className="text-[15px] leading-relaxed">
                        {supporting[0]} {cite(id)}
                      </p>
                      <PillButton
                        size={44}
                        onClick={() =>
                          openGuide(
                            sample.secs.findIndex(([, segs]) => segs.some(([, c]) => c === id)),
                          )
                        }
                      >
                        Review section
                      </PillButton>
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
                      onClick={() => setClaim(cid)}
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
            <PillButton size={44} className="self-start" onClick={() => setFollowup(true)}>
              <CircleHelpIcon className="size-4" aria-hidden /> Research further
            </PillButton>
          </section>
        )}
      </div>
    </PageFrame>
  )
}
