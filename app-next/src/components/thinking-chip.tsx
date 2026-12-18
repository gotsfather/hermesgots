/**
 * How hard the bot thinks, as the composer offers it: a chip in the box beside +, naming the level
 * this device sends with, and a sheet of Hermes's ladder under it. The level rides the run and leaves
 * the bot's own setting alone (`thinking-level.ts`, ADR 0288).
 *
 * It is drawn only where the host says it reads a run's options: a host older than the field ignores
 * it, and a control that changes nothing is worse than no control. The answer is asked once for the
 * connection a screen holds.
 */
import { BrainIcon, CheckIcon } from "lucide-react"
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useState } from "react"

import { supportsModelOptions } from "@/chat-next/api"
import { BottomSheet } from "@/components/sheets"
import { saveSettings, getSettings } from "@/lib/device-settings"
import {
  THINKING_LEVELS,
  THINKING_NOTES,
  THINKING_WORDS,
  thinkingOf,
  type Thinking,
} from "@/lib/thinking-level"
import { cn } from "@/lib/utils"

export function ThinkingChip({ server, apiKey }: { server?: string; apiKey?: string }) {
  const [open, setOpen] = useState(false)
  const offered = useOffered(server, apiKey)
  const level = thinkingOf(useLiveQuery(async () => (await getSettings()).thinking, []))
  if (!offered) return null
  return (
    <>
      <ThinkingButton level={level} onClick={() => setOpen(true)} />
      {open && (
        <BottomSheet label="How hard it thinks" onClose={() => setOpen(false)}>
          <ThinkingLevels
            level={level}
            onPick={(one) => {
              setOpen(false)
              if (one !== level) void saveSettings({ thinking: one })
            }}
          />
        </BottomSheet>
      )}
    </>
  )
}

/** The chip itself: the level's word beside a brain, at the box's 44 px. */
export function ThinkingButton({ level, onClick }: { level: Thinking; onClick?: () => void }) {
  return (
    <button
      type="button"
      aria-label={
        level === "default" ? "How hard it thinks" : `How hard it thinks: ${THINKING_WORDS[level]}`
      }
      aria-haspopup="dialog"
      onClick={onClick}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
    >
      <BrainIcon className="size-4" aria-hidden />
      {/* The box's own word for the control while no level is picked; a pick names itself. */}
      {level === "default" ? "Thinking" : THINKING_WORDS[level]}
    </button>
  )
}

/** The ladder, one radio a level, with the level in hand ticked. */
export function ThinkingLevels({
  level,
  onPick,
}: {
  level: Thinking
  onPick?: (level: Thinking) => void
}) {
  return (
    <div role="radiogroup" aria-label="How hard it thinks" className="flex flex-col">
      {THINKING_LEVELS.map((one: Thinking) => (
        <button
          key={one}
          type="button"
          role="radio"
          aria-checked={one === level}
          onClick={() => onPick?.(one)}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{THINKING_WORDS[one]}</span>
            <span className="block text-xs text-muted-foreground">{THINKING_NOTES[one]}</span>
          </span>
          <span className={cn("size-4 shrink-0", one === level && "text-foreground")}>
            {one === level && <CheckIcon className="size-4" aria-hidden />}
          </span>
        </button>
      ))}
    </div>
  )
}

/**
 * Whether this host reads a run's options, asked once for the connection. A probe that got no answer
 * is asked again, since a host that was away when a chat opened is a host that answers later.
 */
function useOffered(server?: string, apiKey?: string): boolean {
  const [offered, setOffered] = useState(false)
  useEffect(() => {
    if (!server || !apiKey) return
    let live = true
    let retry: number | undefined
    const ask = (attempt: number) =>
      void supportsModelOptions({ server, key: apiKey }).then((answer) => {
        if (!live) return
        if (answer === undefined) {
          if (attempt < PROBE_TRIES)
            retry = window.setTimeout(() => ask(attempt + 1), PROBE_MS * (attempt + 1))
          return
        }
        setOffered(answer)
      })
    ask(0)
    return () => {
      live = false
      if (retry) window.clearTimeout(retry)
    }
  }, [server, apiKey])
  return offered
}

/** How many times a probe that got no answer is asked again, and how long apart it waits. */
const PROBE_TRIES = 2
const PROBE_MS = 4_000
