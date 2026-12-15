/**
 * The header and Roster, as Detail 1 draws them, over Hermes's chat. Hold the face (or press the
 * down arrow on it) and Roster grows out of it; pick a bot and the hub moves to it with a short note.
 * Each `start` is one of the board's frames: at rest, mid-hold, open, a finger sliding onto Scout,
 * twenty bots grouped, a search, a search with no match, and the super agent that does not exist yet.
 */
import { useState } from "react"

import { BOTS, THREE, needYou, type Bot } from "./bots"
import { chatSeed } from "./chat-seed"
import { ChatLog } from "./chat-screen"
import { Composer, MadeChip } from "./composer"
import { PhoneHub, Toast } from "./phone-hub"
import { Roster } from "./roster"

export type HeaderStart =
  "rest" | "holding" | "open" | "slide" | "grouped" | "search" | "nomatch" | "super"

const QUERY: Partial<Record<HeaderStart, string>> = { search: "co", nomatch: "Gardener" }

export function HeaderRosterScreen({
  start = "rest",
  bots: count = 3,
}: {
  start?: HeaderStart
  bots?: number
}) {
  const bots = count > 3 ? BOTS : THREE
  const [current, setCurrent] = useState<Bot>(bots[0])
  const [recent, setRecent] = useState(["scout", "courier", "atlas"])
  const [open, setOpen] = useState(!["rest", "holding"].includes(start))
  const [query, setQuery] = useState(QUERY[start] ?? "")
  const [toast, setToast] = useState("")
  const pick = (b: Bot) => {
    setRecent([current.id, ...recent.filter((id) => id !== b.id && id !== current.id)])
    setCurrent(b)
    setOpen(false)
    setQuery("")
    setToast(`Now in ${b.name}’s hub`)
  }
  return (
    <PhoneHub
      bot={current}
      others={needYou(bots, current.id).length}
      rosterOpen={open}
      holding={start === "holding"}
      onFaceHold={() => {
        setToast("")
        setOpen(true)
      }}
      onFaceTap={() => (open ? setOpen(false) : setToast(`Opens ${current.name}’s profile`))}
      roster={
        open && (
          <Roster
            bots={bots}
            current={current}
            recent={recent}
            query={query}
            onQueryChange={setQuery}
            onPick={pick}
            sliding={start === "slide" ? "scout" : undefined}
            superAgent={start === "super"}
          />
        )
      }
      dock={<Composer botName={current.name} value="" edge={<MadeChip label="2 files" />} />}
      over={toast && <Toast>{toast}</Toast>}
    >
      <ChatLog items={chatSeed("talk", current.name).items} botName={current.name} />
    </PhoneHub>
  )
}
