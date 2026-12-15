/**
 * A bot's hub, with real bots: the header's face, Roster on a hold, the sidebar, rail or drawer, and
 * the bot's chat in the middle. The app opens on the bot this device was in last. Switching bots
 * replaces the address rather than adding to history (ADR 0144), so back leaves the app.
 *
 * Built so far is Chat alone. Every other place, search, the threads list, Workshop's tiles, the
 * profile and Settings stay out until their milestone, so nothing here is a button that does nothing.
 */
import { LogOutIcon } from "lucide-react"
import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react"
import { Navigate, useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { faceState, needYou, type Bot } from "@/components/bots"
import { CoinFace } from "@/components/coin-face"
import { Hub } from "@/components/hub"
import { Mark } from "@/components/mark"
import type { Place } from "@/components/places"
import { Responsive, useDevice, type Device } from "@/components/responsive"
import { Roster } from "@/components/roster"
import { BotCard, SidebarFoot, YouRow } from "@/components/sidebar"
import { openingBot, useHubBots, useRecentBots, visitBot } from "@/lib/hub-bots"
import { readLocal, writeLocal } from "@/lib/local"
import { signOut, useSyncState } from "@/lib/sync"
import { NewBotSheet } from "./new-bot-sheet"

/** The places built so far. */
const BUILT: Place[] = ["chat"]

const botPath = (id: string, place: Place = "chat") => `/bot/${encodeURIComponent(id)}/${place}`

/** `/`, and any address that isn't a bot's: the bot this device was in last. */
export function OpenLastBot() {
  const { bots, loaded } = useHubBots()
  const recent = useRecentBots()
  const bot = loaded ? openingBot(bots, recent) : undefined
  return bot ? <Navigate to={botPath(bot.id)} replace /> : <Mark />
}

export function BotHubScreen() {
  return (
    <Responsive className="h-dvh">
      <BotHub />
    </Responsive>
  )
}

function BotHub() {
  const { botId } = useParams()
  const { bots, loaded } = useHubBots()
  const recent = useRecentBots()
  const bot = bots.find((b) => b.id === botId)
  const found = Boolean(bot)

  // Every way the bot changes says so: a pick, Alt and a digit, a new bot, or a gone bot's fallback.
  const shownId = useRef<string>(undefined)
  const onShown = useEffectEvent((id: string) => {
    const name = bots.find((b) => b.id === id)?.name
    if (shownId.current && shownId.current !== id && name) toast(`Switched to ${name}`)
    shownId.current = id
    visitBot(id)
  })
  // Ids, not the live-query bot: a host's answer rebuilds the object without changing the bot.
  useEffect(() => {
    if (botId && found) onShown(botId)
  }, [botId, found])

  if (!loaded) return <Mark />
  if (!bot) {
    // A bot that's gone, or an old link: the one opened before it.
    const next = openingBot(
      bots,
      recent.filter((id) => id !== botId),
    )
    return next ? <Navigate to={botPath(next.id)} replace /> : <Mark />
  }
  return <BotHubFor bot={bot} bots={bots} recent={recent} />
}

function BotHubFor({ bot, bots, recent }: { bot: Bot; bots: Bot[]; recent: string[] }) {
  const navigate = useNavigate()
  const device = useDevice()
  const [rosterOpen, setRosterOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [held, setHeld] = useState(false)
  const [sliding, setSliding] = useState<string>()
  const [drawer, setDrawer] = useState(false)
  const [newBot, setNewBot] = useState(false)
  const [folded, setFolded] = useState(readFolded)
  const pointerDown = useRef(false)

  const closeRoster = () => {
    setRosterOpen(false)
    setQuery("")
  }

  const open = useCallback(
    (next: Bot) => {
      setRosterOpen(false)
      setQuery("")
      setDrawer(false)
      if (next.id === bot.id) return
      void navigate(botPath(next.id), { replace: true })
    },
    [bot.id, navigate],
  )
  const openById = useEffectEvent((id: string) => {
    const next = bots.find((b) => b.id === id)
    if (next) open(next)
  })
  const openNewBot = () => {
    closeRoster()
    setDrawer(false)
    setNewBot(true)
  }
  const onNewFromSlide = useEffectEvent(openNewBot)

  // Whether a finger or button is down, so a hold can go on into a slide.
  useEffect(() => {
    const on = () => (pointerDown.current = true)
    const off = () => (pointerDown.current = false)
    window.addEventListener("pointerdown", on, true)
    window.addEventListener("pointerup", off, true)
    window.addEventListener("pointercancel", off, true)
    return () => {
      window.removeEventListener("pointerdown", on, true)
      window.removeEventListener("pointerup", off, true)
      window.removeEventListener("pointercancel", off, true)
    }
  }, [])

  // Held open: the bot under the finger lights, and letting go on it opens it. Let go elsewhere
  // and Roster stays open to look at.
  useEffect(() => {
    if (!held) return
    const under = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)
    const botUnder = (e: PointerEvent) =>
      under(e)?.closest<HTMLElement>("[data-bot-id]")?.dataset.botId
    const move = (e: PointerEvent) => setSliding(botUnder(e))
    const end = () => {
      setHeld(false)
      setSliding(undefined)
    }
    const up = (e: PointerEvent) => {
      end()
      const id = botUnder(e)
      if (id) openById(id)
      else if (under(e)?.closest("[data-new-bot]")) onNewFromSlide()
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", end)
    return () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", end)
    }
  }, [held])

  // Alt+1 to Alt+9 open the bots in their order, on a screen with a keyboard to hand.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      // The topmost layer first: the drawer draws over Roster.
      if (drawer) setDrawer(false)
      else if (rosterOpen) closeRoster()
      return
    }
    if (device === "phone" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
    const next = n ? bots[Number(n) - 1] : undefined
    if (!next) return
    e.preventDefault()
    open(next)
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])

  const fold = (rail: boolean) => {
    if (device === "phone") return
    const next = { ...folded, [device]: rail }
    setFolded(next)
    writeLocal("rail", JSON.stringify(next))
  }

  const others = needYou(bots, bot.id).length
  const toggleRoster = () => (rosterOpen ? closeRoster() : setRosterOpen(true))
  const you = <You collapse={device !== "phone"} onCollapse={() => fold(true)} />

  return (
    <Hub
      bot={bot}
      others={others}
      place="chat"
      places={BUILT}
      onGo={(place) => {
        if (place !== "chat") void navigate(botPath(bot.id, place), { replace: true })
      }}
      noSearch
      noThreads
      noProfile
      workshop={false}
      you={you}
      collapsed={device === "phone" ? undefined : (folded[device] ?? device === "tablet")}
      onCollapse={() => fold(true)}
      onExpand={() => fold(false)}
      rosterOpen={rosterOpen}
      onFaceTap={toggleRoster}
      onFaceHold={() => {
        setRosterOpen(true)
        if (pointerDown.current) setHeld(true)
      }}
      onMenu={() => setDrawer(true)}
      roster={
        rosterOpen && (
          <Roster
            bots={bots}
            current={bot}
            recent={recent.filter((id) => id !== bot.id)}
            query={query}
            onQueryChange={setQuery}
            onPick={open}
            onNew={openNewBot}
            noProfile
            noManage
            sliding={sliding}
            held={held && !sliding}
          />
        )
      }
      over={
        <>
          {rosterOpen && (
            <button
              type="button"
              aria-label="Close"
              tabIndex={-1}
              onClick={closeRoster}
              className="absolute inset-0 z-10 cursor-default"
            />
          )}
          {drawer && device === "phone" && (
            <Drawer
              bot={bot}
              others={others}
              you={you}
              onBot={() => {
                setDrawer(false)
                setRosterOpen(true)
              }}
              onClose={() => setDrawer(false)}
            />
          )}
          {newBot && (
            <NewBotSheet
              bots={bots}
              onClose={() => setNewBot(false)}
              onJoined={(joined) => {
                setNewBot(false)
                open(joined)
              }}
            />
          )}
        </>
      }
    >
      <ChatEmpty key={bot.id} bot={bot} />
    </Hub>
  )
}

/** Which layouts this device keeps on the rail. A tablet starts there, a desktop opens. */
function readFolded(): Partial<Record<Device, boolean>> {
  let value: unknown
  try {
    value = JSON.parse(readLocal("rail") ?? "{}")
  } catch {
    return {}
  }
  if (!value || typeof value !== "object") return {}
  const kept: Partial<Record<Device, boolean>> = {}
  for (const device of ["tablet", "desktop"] as const) {
    const rail = (value as Record<string, unknown>)[device]
    if (typeof rail === "boolean") kept[device] = rail
  }
  return kept
}

/** The phone's menu: the bot card, then you. Search and threads join it with their milestones. */
function Drawer({
  bot,
  others,
  you,
  onBot,
  onClose,
}: {
  bot: Bot
  others: number
  you: ReactNode
  onBot: () => void
  onClose: () => void
}) {
  return (
    <div className="absolute inset-0 z-30 flex">
      <aside
        aria-label="Menu"
        className="flex h-full w-[85%] max-w-80 flex-col bg-sidebar pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-xl motion-safe:animate-in motion-safe:duration-200 motion-safe:slide-in-from-left"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pt-14 pb-3">
          <BotCard bot={bot} others={others} onClick={onBot} />
        </div>
        <SidebarFoot workshop={false} you={you} />
      </aside>
      <button
        type="button"
        aria-label="Close the menu"
        onClick={onClose}
        className="flex-1 bg-black/32"
      />
    </div>
  )
}

/** You, at the foot: the account this device is signed in with, and signing out. */
function You({ collapse, onCollapse }: { collapse?: boolean; onCollapse?: () => void }) {
  const sync = useSyncState()
  const user = sync.account.status === "signed-in" ? sync.account.user : undefined
  const name = user?.name?.trim() || user?.email || "You"
  return (
    <YouRow
      name={name}
      line="Signed in"
      collapse={collapse}
      onCollapse={onCollapse}
      action={
        <button
          type="button"
          aria-label="Sign out"
          onClick={() => void signOut()}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <LogOutIcon aria-hidden className="size-5" />
        </button>
      }
    />
  )
}

/** Chat before it can talk: the bot, where it runs, and whether its host answers. */
function ChatEmpty({ bot }: { bot: Bot }) {
  const away = bot.presence === "offline"
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 py-16 text-center motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in">
      <span style={{ opacity: away ? 0.55 : 1 }}>
        <CoinFace coin={bot} state={faceState(bot)} size={72} label={bot.name} />
      </span>
      <h1 className="m-0 text-[22px] font-semibold tracking-tight">{bot.name}</h1>
      <p
        className={
          away ? "m-0 text-[15px] text-warning-ink" : "m-0 text-[15px] text-muted-foreground"
        }
      >
        {away ? `${bot.name} is offline` : bot.host}
      </p>
    </div>
  )
}
