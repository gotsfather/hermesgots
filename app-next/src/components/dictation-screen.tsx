/**
 * Dictation, as the Bubble board draws it: Settings › Dictation's On this phone section at each
 * moment the board shows — off with the three Android grants, turning on at its last step, on with
 * the Bot and History rows, and the Bot for the Bubble sheet. A story wrapper over the real card
 * and sheet, with a seeded phone's answers.
 */
import { ArrowLeftIcon } from "lucide-react"
import { useState } from "react"

import { BotBubbleSheet, BubbleCard, type BubblePickHost } from "./bubble-card"
import { Presence } from "./presence"
import type { BubbleGrant, BubbleState } from "@/lib/bubble-setup"
import type { Face } from "@/lib/face"

export type DictationStart = "off" | "setup" | "on" | "pick"

const HERMES: Face = {
  hue: 150,
  tone: "solid",
  lobes: 7,
  turn: 0.1,
  eyes: "pill",
  finish: "matte",
}
const SCOUT: Face = {
  hue: 290,
  tone: "solid",
  lobes: 7,
  turn: 0.3,
  eyes: "oval",
  finish: "chalk",
}
const ATLAS: Face = {
  hue: 240,
  tone: "solid",
  lobes: 6,
  turn: 0.6,
  eyes: "dot",
  finish: "neon",
}

const HOSTS: BubblePickHost[] = [
  {
    name: "home-server",
    bots: [
      { id: "hermes", name: "Hermes", face: HERMES, speech: "local/whisper-large-v3" },
      {
        id: "scout",
        name: "Scout",
        face: SCOUT,
        speech: "groq/whisper-large-v3-turbo",
      },
    ],
  },
  {
    name: "work-vps",
    bots: [{ id: "atlas", name: "Atlas", face: ATLAS, speech: "Dictation off" }],
  },
]

const STATE: Record<DictationStart, { state: BubbleState; asking: BubbleGrant | null; bot: string }> =
  {
    off: {
      state: { enabled: false, microphone: true, overlay: false, accessibility: false },
      asking: null,
      bot: "Hermes",
    },
    setup: {
      state: { enabled: false, microphone: true, overlay: true, accessibility: false },
      asking: "accessibility",
      bot: "Hermes",
    },
    on: {
      state: { enabled: true, microphone: true, overlay: true, accessibility: true },
      asking: null,
      bot: "Hermes",
    },
    pick: {
      state: { enabled: true, microphone: true, overlay: true, accessibility: true },
      asking: null,
      bot: "Hermes",
    },
  }

const FACES: Record<string, { name: string; face: Face }> = {
  Hermes: { name: "Hermes", face: HERMES },
  Scout: { name: "Scout", face: SCOUT },
}

export function DictationScreen({ start }: { start: DictationStart }) {
  const seed = STATE[start]
  const [state, setState] = useState(seed.state)
  const [asking, setAsking] = useState(seed.asking)
  const [picking, setPicking] = useState(start === "pick")
  const [bot, setBot] = useState(seed.bot)
  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-15 shrink-0 items-center gap-2 px-2">
        <button
          type="button"
          aria-label="Back to Settings"
          className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <ArrowLeftIcon className="size-[22px]" />
        </button>
        <h2 className="text-xl font-semibold tracking-[-0.01em]">Dictation</h2>
      </header>
      <div className="flex flex-1 flex-col gap-3 overflow-auto px-4 pt-1 pb-6">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-3">
          <h3 className="px-1 pt-2 text-[13px] font-semibold text-muted-foreground">
            On this phone
          </h3>
          <BubbleCard
            state={state}
            bot={FACES[bot]}
            asking={asking}
            onToggle={(on) => {
              setState((now) => ({ ...now, enabled: on }))
              setAsking(null)
            }}
            onGrant={(grant) => {
              if (asking !== grant) return
              const next = { ...state, [grant]: true } as BubbleState
              setState(next)
              if (next.overlay && next.accessibility && next.microphone) setAsking(null)
              else if (grant === "overlay") setAsking("accessibility")
            }}
            onNotNow={() => setAsking(null)}
            onPickBot={() => setPicking(true)}
            onOpenHistory={() => undefined}
          />
        </div>
      </div>
      <Presence>
        {picking && (
          <BotBubbleSheet
            hosts={HOSTS}
            chosenId={bot === "Hermes" ? "hermes" : bot === "Scout" ? "scout" : "atlas"}
            onPick={(picked) => {
              setBot(picked.name)
              setPicking(false)
            }}
            onClose={() => setPicking(false)}
          />
        )}
      </Presence>
    </div>
  )
}
