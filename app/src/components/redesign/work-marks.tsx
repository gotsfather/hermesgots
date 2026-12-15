/**
 * The small marks Projects, Code and Routines share: a project's letter Coin, the pills that say what
 * a project or session is doing, the ring that counts a session's steps, a routine's run strip, the
 * lines a change added and removed, and the chips that filter a home. Each is one element with no
 * parts, so the three screens read the same way.
 */
import { LoaderCircleIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { chroma, coinPath } from "./coin"

/** Green for work going well, in both themes: the app's primary, lifted in the dark. */
export const GREEN_TEXT = "text-primary dark:text-success"
export const GREEN_SOFT = "bg-primary/12 dark:bg-success/15"
export const GREEN_FILL = "bg-primary dark:bg-success"

/** A project's mark: a Coin in its own colour with its first letter, so no two projects blur. */
export function LetterCoin({
  hue,
  lobes,
  phase,
  letter,
  size = 52,
  className,
}: {
  hue: number
  lobes: number
  phase: number
  letter: string
  size?: number
  className?: string
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 48 48"
      className={cn("shrink-0 overflow-visible", className)}
      style={{ width: size, height: size }}
    >
      <path d={coinPath(lobes, phase)} fill={`oklch(0.56 ${chroma(hue)} ${hue})`} />
      <text
        x="24"
        y="24"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="17"
        fontWeight="600"
        fill={`oklch(0.99 0.01 ${hue})`}
      >
        {letter}
      </text>
    </svg>
  )
}

export type Flow = "needs" | "working" | "todo" | "rest"

const FLOW: Record<Flow, string> = {
  needs: "bg-info/10 text-info",
  working: cn(GREEN_SOFT, GREEN_TEXT),
  todo: "bg-muted text-foreground/75",
  rest: "bg-muted text-foreground/75",
}

/** What a project or session is doing, in a few words: a blue dot for needs you, a spinner for work. */
export function FlowPill({
  flow,
  children,
  className,
}: {
  flow: Flow
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium",
        FLOW[flow],
        className,
      )}
    >
      {flow === "needs" && <span aria-hidden className="size-1.5 rounded-full bg-info" />}
      {flow === "working" && (
        <LoaderCircleIcon aria-hidden className="size-3.5 motion-safe:animate-spin" />
      )}
      {children}
    </span>
  )
}

/** A session's steps as a ring: how many of its to-do list are done, with the count inside. */
export function StepRing({
  done,
  total,
  size = 52,
}: {
  done: number
  total: number
  size?: number
}) {
  const r = 22
  const c = 2 * Math.PI * r
  const part = total ? (done / total) * c : 0
  return (
    <span
      role="img"
      aria-label={`${done} of ${total} steps done`}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 52 52" className="absolute inset-0 size-full -rotate-90">
        <circle cx="26" cy="26" r={r} fill="none" strokeWidth="4" className="stroke-muted" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${part} ${c}`}
          className="stroke-primary dark:stroke-success"
        />
      </svg>
      <span className="text-[13px] font-semibold tabular-nums">
        {done}/{total}
      </span>
    </span>
  )
}

export type Run = "ok" | "fail" | null

/**
 * A routine's last runs, oldest first: green for done, red for failed, grey where there was none yet.
 * With `onPick` each bar opens its run.
 */
export function RunStrip({
  runs,
  height = 20,
  label,
  onPick,
  className,
}: {
  runs: Run[]
  height?: number
  /** What the strip says as a whole, read out in place of every bar. */
  label: string
  onPick?: (i: number) => void
  className?: string
}) {
  const bar = (r: Run) =>
    r === "ok" ? GREEN_FILL : r === "fail" ? "bg-destructive" : "bg-muted-foreground/25"
  if (!onPick)
    return (
      <span role="img" aria-label={label} className={cn("flex gap-[3px]", className)}>
        {runs.map((r, i) => (
          <span key={i} className={cn("w-1.5 rounded-full", bar(r))} style={{ height }} />
        ))}
      </span>
    )
  return (
    <span role="group" aria-label={label} className={cn("flex gap-[3px]", className)}>
      {runs.map((r, i) => (
        <button
          key={i}
          type="button"
          disabled={!r}
          aria-label={r ? `Run ${i + 1} of ${runs.length}, ${r === "ok" ? "succeeded" : "failed"}` : "No run yet"}
          onClick={() => onPick(i)}
          className={cn("w-2 rounded-full disabled:cursor-default", bar(r))}
          style={{ height }}
        />
      ))}
    </span>
  )
}

/** The lines a change added and removed, in the code font. */
export function LineDiff({ add, rem, className }: { add: number; rem: number; className?: string }) {
  return (
    <span
      aria-label={`${add} lines added, ${rem} removed`}
      className={cn("font-mono text-xs tabular-nums", className)}
    >
      <span className={GREEN_TEXT}>+{add}</span>{" "}
      <span className="text-destructive-ink">−{rem}</span>
    </span>
  )
}

/** A home's filter: one chip per choice, the chosen one in ink. */
export function FilterChips<K extends string>({
  label,
  items,
  value,
  onChange,
  className,
}: {
  label: string
  items: { key: K; name: string; count?: number; dot?: string }[]
  value: K
  onChange?: (k: K) => void
  className?: string
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex gap-2 overflow-x-auto pb-1", className)}
    >
      {items.map((it) => {
        const on = it.key === value
        return (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange?.(it.key)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium",
              on ? "bg-foreground text-background" : "bg-muted text-foreground/80 hover:bg-accent",
            )}
          >
            {it.dot && !on && <span aria-hidden className={cn("size-1.5 rounded-full", it.dot)} />}
            {it.name}
            {it.count !== undefined && (
              <span className={on ? "text-background/70" : "text-muted-foreground"}>
                {it.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** A lead line under a home's title: the counts that matter, each in its own colour. */
export function LeadLine({
  parts,
  className,
}: {
  parts: { t: string; tone?: "info" | "green" | "danger" }[]
  className?: string
}) {
  return (
    <p className={cn("text-[17px] text-foreground/70 md:text-lg", className)}>
      {parts.map((p, i) => (
        <span
          key={i}
          className={cn(
            p.tone && "font-semibold",
            p.tone === "info" && "text-info",
            p.tone === "green" && GREEN_TEXT,
            p.tone === "danger" && "text-destructive-ink",
          )}
        >
          {p.t}
        </span>
      ))}
    </p>
  )
}
