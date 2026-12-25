/**
 * Search, as its spec draws it (`docs/specs/search.md`): one field over everything every bot holds.
 * It lies over the page it was opened on. A phone's fills the screen with the field at the foot,
 * where the thumb and the keyboard are; a wider screen's is a card, opened with Ctrl K, with a look
 * at the found thing beside the list on a desktop. Names come at once from the device; each bot's
 * coin turns until its host has looked inside. Drawn over made-up things; nothing here asks a host.
 */
import { Dialog } from "@base-ui/react/dialog"
import { ArrowLeftIcon } from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react"

import { cn } from "@/lib/utils"
import { BOTS, botById, type Bot } from "./bots"
import { ChatLog } from "./chat-screen"
import type { ChatItem } from "./chat-seed"
import { Composer } from "./composer"
import { FloatButton } from "./float-button"
import { FootFade, useHeight } from "./floating-foot"
import { Hub, Toast } from "./hub"
import { LINEUP } from "./lineup-seed"
import { PLACE_LINES } from "./menu-data"
import { STILL_LAYER, useOverlayOpen } from "./overlay"
import { PageTitle, PhoneTop } from "./page-frame"
import { Presence } from "./presence"
import { useDevice } from "./responsive"
import {
  SEARCHED,
  SEARCH_KINDS,
  hitsOf,
  look,
  matches,
  narrowed,
  rowId,
  thingById,
  wordsOf,
  type Answer,
  type Destination,
  type Findable,
  type Narrowing,
  type SearchKind,
} from "./search-data"
import { SearchField } from "./search-field"
import {
  Before,
  BotPicks,
  FoundBar,
  GoRow,
  GroupHead,
  HitRow,
  Key,
  KindPicks,
  LitPage,
  Nothing,
  Peek,
  PickDivider,
  PickRow,
  Unheard,
} from "./search-parts"
import { DayTake, GlanceTake } from "./search-takes"
import { Skeleton } from "./skeleton"
import { ThreadBar } from "./thread-bar"
import { ThreadRow } from "./thread-row"
import { THREADS } from "./threads-data"

export type SearchStart =
  | "closed"
  | "before"
  | "found"
  | "names"
  | "go"
  | "partial"
  | "bot"
  | "kind"
  | "keys"
  | "none"
  | "none-narrowed"
  | "host-away"
  | "all-away"
  | "old-plugin"
  | "one-bot"
  | "many-bots"
  | "opened"
  | "by-day"
  | "at-a-glance"

type Take = "list" | "days" | "glance"

const WORDS = "heat pump"

interface Seed {
  query?: string
  narrowing?: Narrowing
  answers?: Record<string, Answer>
  bots?: Bot[]
  take?: Take
  /** The row the arrow keys start on. */
  row?: number
}

/** Every bot on a host in one state, the rest as they were. */
const hostIs = (host: string, answer: Answer) =>
  Object.fromEntries(SEARCHED.filter((b) => b.host === host).map((b) => [b.id, answer]))
const all = (answer: Answer) => Object.fromEntries(SEARCHED.map((b) => [b.id, answer]))

const SEEDS: Record<SearchStart, Seed> = {
  closed: {},
  before: {},
  found: { query: WORDS },
  names: { query: WORDS, answers: all("asking") },
  go: { query: "res" },
  partial: { query: WORDS, answers: hostIs("Laptop", "asking") },
  bot: { query: WORDS, narrowing: { bot: "ledger" } },
  kind: { query: WORDS, narrowing: { kind: "chat" } },
  keys: { query: WORDS, row: 6 },
  none: { query: "solar tiles" },
  "none-narrowed": { query: "porto", narrowing: { bot: "ledger" } },
  "host-away": { query: WORDS, answers: hostIs("Laptop", "away") },
  "all-away": { query: WORDS, answers: all("away") },
  "old-plugin": { query: WORDS, answers: hostIs("Laptop", "old") },
  "one-bot": { query: WORDS, bots: [botById("hermes")] },
  "many-bots": { query: WORDS, bots: BOTS },
  opened: { query: WORDS },
  "by-day": { query: WORDS, take: "days" },
  "at-a-glance": { query: WORDS, take: "glance" },
}

/** How long each host takes to look inside, once you type in a story. */
const TAKES_MS: Record<string, number> = { "Home server": 350, Laptop: 900 }

/** Lineup calls the first place by what it holds: every bot's chat. */
const LINES = { ...PLACE_LINES, chat: { ...PLACE_LINES.chat, name: "Bots" } }

/** What the field covers: every bot's threads, with search where the app has it today. */
function Under({ onSearch, over }: { onSearch: () => void; over: ReactNode }) {
  const phone = useDevice() === "phone"
  const rows = (
    <div className="flex flex-col gap-0.5">
      {THREADS.filter((t) => t.kind !== "room" && !t.archived)
        .slice(0, 9)
        .map((t, i) => (
          <ThreadRow key={t.id} thread={t} bot={SEARCHED[i % SEARCHED.length]} />
        ))}
    </div>
  )
  const title = <PageTitle title="Threads" sub="1 needs you, 2 working" />
  return (
    <Hub bot={LINEUP} place="threads" lines={LINES} lineup bare onSearch={onSearch} over={over}>
      <div className="mx-auto flex max-w-[672px] flex-col gap-3">
        {phone ? (
          <PhoneTop search="Search" onSearch={onSearch}>
            {title}
          </PhoneTop>
        ) : (
          <div className="pt-3">{title}</div>
        )}
        {rows}
      </div>
    </Hub>
  )
}

/** The layer: a phone's whole screen, or a wider screen's card under the top edge. */
function SearchLayer({
  wide,
  onClose,
  children,
}: {
  wide?: "card" | "card-and-look"
  onClose: () => void
  children: ReactNode
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const { open, closing, onOpenChange } = useOverlayOpen(onClose)
  return (
    <div ref={setFrame} data-closing={closing || undefined} className="contents">
      <Dialog.Root open={open} modal onOpenChange={onOpenChange}>
        <Dialog.Portal
          container={frame}
          keepMounted
          data-closing={closing || undefined}
          className="contents"
        >
          <Dialog.Backdrop
            forceRender
            className="m-scrim absolute inset-0 z-30 overflow-hidden overscroll-contain bg-black/32"
          />
          <Dialog.Viewport
            {...STILL_LAYER}
            className={cn(
              "absolute inset-0 z-30 overflow-hidden overscroll-contain",
              wide && "flex items-start justify-center pt-[calc(var(--safe-top)+4.5rem)]",
            )}
          >
            <Dialog.Popup
              aria-label="Search"
              aria-modal="true"
              initialFocus={true}
              className={cn(
                "m-card relative flex flex-col outline-none",
                wide
                  ? "max-h-[min(680px,calc(100%-2rem))] overflow-hidden rounded-[26px] bg-popover shadow-xl ring-1 ring-border"
                  : "size-full bg-background",
                wide === "card" && "w-[640px]",
                wide === "card-and-look" && "w-[940px]",
              )}
            >
              {children}
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

/** Each bot's answer: as the moment sets it, and looked for afresh, host by host, once you type. */
function useAnswers(seed: Record<string, Answer>, bots: Bot[], query: string) {
  const [first] = useState(query)
  const [heard, setHeard] = useState<{ query: string; hosts: string[] }>({ query, hosts: [] })
  const typed = query !== first
  useEffect(() => {
    if (!typed || !query.trim()) return
    const timers = Object.entries(TAKES_MS).map(([host, ms]) =>
      window.setTimeout(
        () =>
          setHeard((h) => ({
            query,
            hosts: h.query === query ? [...h.hosts, host] : [host],
          })),
        ms,
      ),
    )
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [query, typed])
  return useMemo(() => {
    const now = (b: Bot): Answer => {
      const set = b.presence === "offline" ? "away" : (seed[b.id] ?? "in")
      if (!typed || set === "away" || set === "old") return set
      return heard.query === query && heard.hosts.includes(b.host) ? "in" : "asking"
    }
    return Object.fromEntries(bots.map((b) => [b.id, now(b)]))
  }, [seed, bots, typed, query, heard])
}

const LIST = "search-found"

function Search({
  seed,
  query,
  onQuery,
  narrowing,
  onNarrow,
  onClose,
  onOpen,
  onGo,
  onAsk,
}: {
  seed: Seed
  query: string
  onQuery: (query: string) => void
  narrowing: Narrowing
  onNarrow: (next: Narrowing) => void
  onClose: () => void
  onOpen: (thing: Findable) => void
  onGo: (to: Destination) => void
  onAsk: (bot: Bot) => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const desktop = device === "desktop"
  const bots = seed.bots ?? SEARCHED
  const take = seed.take ?? "list"
  const faces = bots.length > 1
  const answers = useAnswers(seed.answers ?? {}, bots, query)
  const words = useMemo(() => wordsOf(query), [query])
  const found = useMemo(() => look(query, { answers, bots }), [query, answers, bots])
  const list = useRef<HTMLDivElement>(null)
  const [foot, footHeight] = useHeight()
  const [row, setRow] = useState<{ query: string; at: number }>({ query, at: seed.row ?? 0 })

  const picked = Boolean(narrowing.bot || narrowing.kind)
  const go = picked ? [] : found.go
  const named = narrowed(found.named, narrowing)
  const inside = narrowed(found.inside, narrowing)
  const hits = [...named, ...inside]
  const looking = bots.some(
    (b) => answers[b.id] === "asking" && (!narrowing.bot || narrowing.bot === b.id),
  )
  // What the arrow keys walk, top to bottom. The first row is stood on whenever the words change.
  const ids = [...go.map((d) => d.id), ...hits.map((h) => h.thing.id)]
  const at = row.query === query ? Math.min(row.at, ids.length - 1) : 0
  // A finger needs no lit row; the keys do.
  const active = desktop && words.length ? ids[at] : undefined
  const looked = hits.find((h) => h.thing.id === active)
  const stand = (index: number) => {
    setRow({ query, at: index })
    list.current?.querySelector(`#${rowId(ids[index])}`)?.scrollIntoView?.({ block: "nearest" })
  }
  const over = desktop
    ? (id: string) => {
        const index = ids.indexOf(id)
        if (index !== at) setRow({ query, at: index })
      }
    : undefined
  const enter = () => {
    const id = ids[Math.max(0, at)]
    const to = go.find((d) => d.id === id)
    if (to) return onGo(to)
    const hit = hits.find((h) => h.thing.id === id)
    if (hit) onOpen(hit.thing)
  }

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const by = e.key === "ArrowDown" ? 1 : -1
      if (ids.length) stand((at + by + ids.length) % ids.length)
    } else if (e.key === "Enter" && ids.length) {
      e.preventDefault()
      enter()
    } else if (e.altKey && /^Digit[1-9]$/.test(e.code) && faces) {
      // The keys that switch bots in Roster pick one here.
      const bot = bots[Number(e.code.slice(5)) - 1]
      if (!bot) return
      e.preventDefault()
      onNarrow({ ...narrowing, bot: narrowing.bot === bot.id ? undefined : bot.id })
    } else if (e.key === "Backspace" && !query && picked) onNarrow({})
  }

  const field = (
    <SearchField
      value={query}
      onChange={onQuery}
      label={faces ? "Search or go anywhere" : `Search ${bots[0].name}`}
      onKeyDown={onKeyDown}
      autoFocus
      finds={{ id: LIST, active: active && rowId(active) }}
      className={
        phone
          ? "h-12 bg-background shadow-sm dark:bg-background"
          : "h-16 rounded-none border-0 bg-transparent px-2 ring-0! dark:bg-transparent [&_input]:text-lg"
      }
    />
  )
  const picks = { found, value: narrowing, onChange: onNarrow }
  const who = words.length > 0 && faces && <BotPicks bots={bots} answers={answers} {...picks} />
  const what = hitsOf(found).length > 0 && <KindPicks {...picks} />

  const rows = (from: typeof hits) =>
    from.map((hit) => (
      <HitRow
        key={hit.thing.id}
        hit={hit}
        words={words}
        faces={faces}
        active={active === hit.thing.id}
        onOpen={() => onOpen(hit.thing)}
        onOver={over && (() => over(hit.thing.id))}
      />
    ))
  const shared = {
    hits,
    words,
    faces,
    active,
    onOpen,
    onOver: over,
  }
  const results = !words.length ? (
    <Before faces={faces} bots={bots} onOpen={(id) => onOpen(thingById(id))} onWords={onQuery} />
  ) : !ids.length && !looking ? (
    <>
      <Nothing
        query={query.trim()}
        narrowing={narrowing}
        asks={botById(narrowing.bot ?? bots[0].id)}
        onWiden={() => onNarrow({})}
        onAsk={() => onAsk(botById(narrowing.bot ?? bots[0].id))}
      />
      <Unheard bots={bots} answers={answers} />
    </>
  ) : (
    <>
      <div id={LIST} role="listbox" aria-label="Found" aria-busy={looking}>
        {go.map((to) => (
          <GoRow
            key={`${to.what}-${to.id}`}
            to={to}
            words={words}
            active={active === to.id}
            onOpen={() => onGo(to)}
            onOver={over && (() => over(to.id))}
          />
        ))}
        {take === "days" ? (
          <DayTake {...shared} />
        ) : take === "glance" ? (
          <GlanceTake {...shared} columns={desktop ? 3 : 2} />
        ) : (
          <>
            {named.length > 0 && (
              <div role="group" aria-label="Names">
                <GroupHead>Names</GroupHead>
                {rows(named)}
              </div>
            )}
            {(inside.length > 0 || looking) && (
              <div role="group" aria-label="Inside">
                <GroupHead>Inside</GroupHead>
                {rows(inside)}
              </div>
            )}
          </>
        )}
      </div>
      {looking && <Skeleton count={inside.length ? 1 : 3} label="Looking inside…" />}
      {!looking && <Unheard bots={bots} answers={answers} />}
    </>
  )

  if (phone)
    return (
      <>
        <div
          ref={list}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-[calc(var(--safe-top)+8px)]"
          style={{ paddingBottom: footHeight + 8 }}
        >
          {/* Before typing there is little to show, so it stands by the thumb. */}
          <div className={cn("flex min-h-full flex-col", !words.length && "justify-end")}>
            {results}
          </div>
        </div>
        <div
          ref={foot}
          className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(12px,var(--safe-bottom))]"
        >
          <FootFade className="-top-6 from-75%" />
          {(who || what) && (
            <PickRow label="Narrow" className="-mx-3 px-3 pb-2">
              {who}
              {who && what && <PickDivider />}
              {what}
            </PickRow>
          )}
          <div className="flex items-center gap-2">
            <FloatButton aria-label="Close search" onClick={onClose}>
              <ArrowLeftIcon />
            </FloatButton>
            {field}
          </div>
        </div>
      </>
    )
  const beside = desktop && take === "list" && Boolean(looked)
  return (
    <>
      <div className="shrink-0 border-b border-border">
        <div className="flex items-center pr-3">
          <div className="min-w-0 flex-1">{field}</div>
          {who && (
            <PickRow label="Whose" className="max-w-[45%] shrink-0">
              {who}
            </PickRow>
          )}
          {desktop && (
            <span className="pl-3">
              <Key>Esc</Key>
            </span>
          )}
        </div>
        {what && (
          <PickRow label="What" className="px-3.5 pb-2.5">
            {what}
          </PickRow>
        )}
      </div>
      <div className="flex min-h-0 flex-1">
        <div ref={list} className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-2 pt-0">
          {results}
        </div>
        {beside && looked && (
          <div className="flex w-[360px] shrink-0 flex-col border-l border-border bg-background/60">
            <Peek
              key={looked.thing.id}
              hit={looked}
              words={words}
              onOpen={() => onOpen(looked.thing)}
            />
          </div>
        )}
      </div>
    </>
  )
}

const itemsOf = (thing: Findable): ChatItem[] =>
  (thing.said ?? []).map((s, i, every) =>
    s.by === "me"
      ? { k: "me", t: s.text, ago: (every.length - i) * 4 * 60_000 }
      : { k: "bot", t: s.text, by: thing.kind === "room" ? s.by : undefined },
  )

/** A chat opened from search: at the message found, its words lit, with the way to the next one. */
function Opened({
  thing,
  query,
  over,
  onBack,
}: {
  thing: Findable
  query: string
  over?: ReactNode
  onBack: () => void
}) {
  const phone = useDevice() === "phone"
  const bot = botById(thing.bot)
  const [finding, setFinding] = useState(query.trim())
  const words = useMemo(() => wordsOf(finding), [finding])
  const items = itemsOf(thing)
  const places = items.flatMap((x, i) => ("t" in x && matches(x.t, words) ? [i] : []))
  // The newest is where a chat is picked up, so it is where finding starts.
  const [step, setStep] = useState(Math.max(0, places.length - 1))
  return (
    <Hub
      bot={bot}
      place="threads"
      lineup
      noRow
      head={
        <ThreadBar
          bot={bot}
          title={thing.title}
          backTo="Search"
          onBack={onBack}
          onMenu={() => {}}
          phone={phone}
        />
      }
      dock={
        <div className="flex flex-col gap-2">
          {places.length > 0 && (
            <div className="px-4">
              <FoundBar
                words={finding}
                at={step}
                of={places.length}
                onStep={(by) => setStep((step + by + places.length) % places.length)}
                onClose={() => setFinding("")}
              />
            </div>
          )}
          <Composer botName={bot.name} value="" />
        </div>
      }
      over={over}
    >
      <LitPage words={words} at={places[step]}>
        <ChatLog items={items} botName={bot.name} bot={bot} />
      </LitPage>
    </Hub>
  )
}

const CHATS: SearchKind[] = ["chat", "code", "room"]

export function SearchScreen({ start = "found" }: { start?: SearchStart }) {
  const seed = SEEDS[start]
  const device = useDevice()
  const [shown, setShown] = useState(start !== "closed")
  const [query, setQuery] = useState(seed.query ?? "")
  const [narrowing, setNarrowing] = useState<Narrowing>(seed.narrowing ?? {})
  const [open, setOpen] = useState<string | undefined>(start === "opened" ? "quotes" : undefined)
  const [toast, setToast] = useState("")

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      setOpen(undefined)
      setShown((now) => !now)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const say = (words: string) => {
    setShown(false)
    setToast(words)
  }
  const note = toast && <Toast>{toast}</Toast>
  if (open)
    return (
      <Opened
        thing={thingById(open)}
        query={query}
        over={note}
        // Back is to the search it was opened from, its words and picks as they were.
        onBack={() => {
          setOpen(undefined)
          setShown(true)
        }}
      />
    )
  return (
    <Under
      onSearch={() => {
        setToast("")
        setShown(true)
      }}
      over={
        <>
          <Presence>
            {shown && (
              <SearchLayer
                wide={
                  device === "phone"
                    ? undefined
                    : device === "desktop" && (seed.take ?? "list") !== "days"
                      ? "card-and-look"
                      : "card"
                }
                onClose={() => setShown(false)}
              >
                <Search
                  seed={seed}
                  query={query}
                  onQuery={setQuery}
                  narrowing={narrowing}
                  onNarrow={setNarrowing}
                  onClose={() => setShown(false)}
                  onOpen={(thing) =>
                    CHATS.includes(thing.kind)
                      ? setOpen(thing.id)
                      : say(`Opens ${thing.title} in ${SEARCH_KINDS[thing.kind].name}`)
                  }
                  onGo={(to) => say(`Goes to ${to.name}`)}
                  onAsk={(bot) => say(`Starts a thread with ${bot.name}`)}
                />
              </SearchLayer>
            )}
          </Presence>
          {note}
        </>
      }
    />
  )
}
