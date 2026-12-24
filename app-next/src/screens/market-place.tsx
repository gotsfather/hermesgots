/**
 * The Marketplace, with a real bot: skills, MCP servers and Hermes plugins read, searched and added
 * through its host (`plugin/market.py`). The host does the adding, so an add started here finishes
 * with the app closed; what it stopped on (a scan's warning, a sign-in, a plugin's asks) opens as a
 * sheet when it happens on screen, and otherwise waits under Needs you on the Added page.
 *
 * The pages are `components/market-view.tsx`'s and the sheets `components/market-sheets.tsx`'s, the
 * same ones Storybook draws. The hub loads this only when the marketplace is opened.
 */
import { useLiveQuery } from "dexie-react-hooks"
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import type { Bot } from "@/components/bots"
import { InSlot, type Slots } from "@/components/lineup-gather"
import type { MarketItem, MarketTab } from "@/components/market-item"
import { MarketPictures, type PictureOf } from "@/components/market-picture"
import type { AddedRow, WaitingRow } from "@/components/market-pages"
import {
  AsksSheet,
  NeedsSheet,
  OwnServerSheet,
  ScanSheet,
  type TypedServer,
} from "@/components/market-sheets"
import { McpSignIn } from "@/components/mcp-sign-in"
import { MarketNote, useMarketView, type MarketPage } from "@/components/market-view"
import { HomeTitle } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { AskOnce, BottomSheet } from "@/components/sheets"
import { db } from "@/lib/db"
import { MARKET_JOB_MS, MARKET_TYPING_MS } from "@/lib/freshness"
import { MARKET_FEATURES, marketTabs, type MarketAt } from "@/lib/market-features"
import {
  addFromMarket,
  addOwnServer,
  allowInMarket,
  marketPicture,
  readMarketAdded,
  readMarketHome,
  readMarketItem,
  readMarketJobs,
  readMarketShelf,
  removeFromMarket,
  searchMarket,
  switchInMarket,
  type AddedItem,
  type MarketAdded,
  type MarketJob,
} from "@/lib/market-host"
import { keepMarket, listingIn, marketHeld, useAsk, useMarketHeld } from "@/lib/market-store"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import { tell } from "@/lib/tell"
import { onWake } from "@/lib/wake"

interface MarketPlaceProps {
  bot: Bot
  at: MarketAt
  /** Opens one of its pages: the address after `market`. */
  onVisit: (path: string) => void
  onTab: (tab: MarketTab) => void
  onBack: () => void
  slots: Slots
  /** Told whether the page has something for the hub's foot. */
  onFoot?: (has: boolean) => void
  /** A phone's bar round the title, with what it is given at its end. */
  top?: (title: ReactNode, end: ReactNode) => ReactNode
  /** Lineup's pick of the bot it adds to. */
  chooser?: ReactNode
}

type Sheet =
  | { on: "needs"; item: MarketItem }
  | { on: "asks"; item: MarketItem; asks: string[] }
  | { on: "scan"; item: MarketItem; job: MarketJob }
  | { on: "signin"; item: MarketItem; server: string }
  | { on: "remove"; item: AddedItem }
  | { on: "own" }

/** What a server that waits for a sign-in is asking for, said the same on its row and its sheet. */
const WAITS = "Waiting for you to sign in"
const PICTURES_AT_ONCE = 4

export function MarketPlace(props: MarketPlaceProps) {
  const { bot, top } = props
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const baseUrl = profile?.baseUrl
  const apiKey = profile?.apiKey
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const info = usePluginInfo(host)
  const title = <HomeTitle title="Marketplace" />
  const note = (said: string) => (
    <MarketNote
      title={
        <>
          {top ? top(title, null) : title}
          {props.chooser}
        </>
      }
    >
      {said}
    </MarketNote>
  )
  if (info === null) return note(`Couldn’t reach ${bot.host}`)
  if (info && !info.features.includes(MARKET_FEATURES.market))
    return note(`${bot.name}’s host can’t add from the marketplace yet.`)
  if (!host || !info) return null
  return (
    <Market
      key={host.baseUrl}
      {...props}
      host={host}
      tabs={marketTabs((feature) => info.features.includes(feature))}
    />
  )
}

function Market({
  bot,
  at,
  host,
  tabs,
  onVisit,
  onTab,
  onBack,
  slots,
  onFoot,
  top,
  chooser,
}: MarketPlaceProps & { host: HostConnection; tabs: MarketTab[] }) {
  const key = host.baseUrl
  const held = useMarketHeld(key)
  const [sheet, setSheet] = useState<Sheet>()
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState<string>()
  const close = () => setSheet(undefined)
  const pictureOf = usePictures(host)

  // --- reading ---------------------------------------------------------------------------------
  const tab = "tab" in at && tabs.includes(at.tab) ? at.tab : "discover"
  const [query, setQuery] = useState("")
  const asked = useSettled(query.trim().toLowerCase())
  const looked = `${tab}\n${asked}`
  const home = useAsk(
    at.on === "home" ? `home ${tab}` : undefined,
    async (signal) => {
      const answer = await readMarketHome(host, tab, signal)
      keepMarket(key, (was) => ({ homes: { ...was.homes, [tab]: answer } }))
    },
    "Couldn’t read the marketplace.",
  )
  const search = useAsk(
    at.on === "home" && asked ? looked : undefined,
    async (signal) => {
      const found = await searchMarket(host, tab, asked, signal)
      keepMarket(key, (was) => ({ found: { ...was.found, [looked]: found } }))
    },
    "Couldn’t search the marketplace.",
  )
  const shelfKey = at.on === "shelf" ? `${at.tab}\n${at.shelf}` : ""
  const shelf = useAsk(
    shelfKey || undefined,
    async (signal) => {
      if (at.on !== "shelf") return
      const answer = await readMarketShelf(host, at.tab, at.shelf, signal)
      keepMarket(key, (was) => ({ shelves: { ...was.shelves, [shelfKey]: answer } }))
    },
    "Couldn’t read that shelf.",
  )
  // A server of the reader's own has no listing anywhere, so its page is what the bot says of it.
  const listed = at.on === "item" && !at.id.startsWith("own:") ? at.id : undefined
  const listing = useAsk(
    listed,
    async (signal) => {
      if (listed) await readPage(host, listed, signal)
    },
    "Couldn’t read that listing.",
  )
  const readAdded = useCallback(
    async (signal?: AbortSignal) => {
      const added = await readMarketAdded(host, signal)
      keepMarket(key, () => ({ added }))
    },
    [host, key],
  )
  const yours = useAsk("added", readAdded, `Couldn’t read what ${bot.name} has.`)
  // Back from a sign-in's page in the browser, or from another app: what it changed is on the host.
  useEffect(() => onWake(yours.again), [yours.again])

  // --- what the bot has, and the adds on their way -----------------------------------------------
  const added = held.added
  const jobs = added?.jobs ?? []
  const jobOf = (id: string) => jobs.find((job) => job.id === id)
  const hasOf = (id: string) => added?.items.find((item) => item.id === id)
  const stateOf = (item: MarketItem) =>
    jobOf(item.id)?.state === "adding" ? "adding" : hasOf(item.id) ? "added" : "open"
  /** The adds started on this screen, whose end it says; the rest are only shown. */
  const mine = useRef(new Set<string>())
  const running = jobs.some((job) => job.state === "adding")

  const settle = (job: MarketJob) => {
    if (job.state === "adding" || !mine.current.delete(job.id)) return
    const now = marketHeld(key)
    const item = listingIn(now, job.id) ?? now.pages[job.id]
    if (!item) return
    if (job.state === "failed") tell.error(job.reason ?? `Couldn’t add ${item.name}.`)
    else if (job.state === "scan" || job.state === "refused") setSheet({ on: "scan", item, job })
    else if (job.state === "signin" && job.server)
      setSheet({ on: "signin", item, server: job.server })
    else if (job.state === "asks") setSheet({ on: "asks", item, asks: job.asks })
    else
      tell(
        job.restart
          ? `Added. ${bot.name} can use it once Hermes restarts.`
          : `Added to ${bot.name}`,
      )
  }
  const heard = useEffectEvent(async (now: MarketJob[]) => {
    const done = now.some((job) => job.state !== "adding" && jobOf(job.id)?.state === "adding")
    // What was added is read before its spinner goes, so a row turns straight into a tick.
    if (done) await readAdded().catch(() => undefined)
    keepMarket(key, (was) => ({ added: { items: was.added?.items ?? [], jobs: now } }))
    for (const job of now) settle(job)
  })
  useEffect(() => {
    if (!running) return
    let timer: number | undefined
    const stop = new AbortController()
    const tick = async () => {
      try {
        await heard(await readMarketJobs(host, stop.signal))
      } catch {
        // A read that missed is asked again on the next beat; the host goes on with the add.
      }
      if (!stop.signal.aborted) timer = window.setTimeout(() => void tick(), MARKET_JOB_MS)
    }
    timer = window.setTimeout(() => void tick(), MARKET_JOB_MS)
    return () => {
      stop.abort()
      window.clearTimeout(timer)
    }
  }, [running, host])

  // --- adding ------------------------------------------------------------------------------------
  const putJob = (job: MarketJob) =>
    keepMarket(key, (was) => ({
      added: {
        items: was.added?.items ?? [],
        jobs: [job, ...(was.added?.jobs ?? []).filter((one) => one.id !== job.id)],
      },
    }))
  const dropJob = (id: string) =>
    keepMarket(key, (was) => ({
      added: was.added && { ...was.added, jobs: was.added.jobs.filter((one) => one.id !== id) },
    }))
  const start = async (
    item: MarketItem,
    how: { values?: Record<string, string>; anyway?: boolean } = {},
  ) => {
    close()
    mine.current.add(item.id)
    try {
      const job = await addFromMarket(host, item.id, how)
      putJob(job)
      settle(job)
    } catch (error) {
      mine.current.delete(item.id)
      dropJob(item.id)
      tell.error(words(error, `Couldn’t add ${item.name}.`))
    }
  }
  const add = async (item: MarketItem) => {
    const job = jobOf(item.id)
    if (job?.state === "adding") return
    if (job?.state === "scan") return setSheet({ on: "scan", item, job })
    // A skill asks for nothing. What a server or a plugin asks for is on its page, read or not.
    if (item.kind === "skill") return start(item)
    let whole = held.pages[item.id]
    if (!whole) {
      putJob({ id: item.id, state: "adding", findings: [], asks: [], restart: false })
      try {
        whole = await readPage(host, item.id)
      } catch (error) {
        return tell.error(words(error, `Couldn’t add ${item.name}.`))
      } finally {
        dropJob(item.id)
      }
    }
    if (whole.needs) return setSheet({ on: "needs", item: whole })
    return start(whole)
  }

  /** A change the host answers with everything the bot now has. */
  const change = async (run: () => Promise<MarketAdded>, fallback: string) => {
    setBusy(true)
    try {
      const now = await run()
      keepMarket(key, () => ({ added: now }))
      return true
    } catch (error) {
      tell.error(words(error, fallback))
      return false
    } finally {
      setBusy(false)
    }
  }
  const addOwn = async (server: TypedServer) => {
    setBusy(true)
    try {
      await addOwnServer(host, server)
      await readAdded().catch(() => undefined)
      if ("url" in server && server.auth === "oauth")
        setSheet({
          on: "signin",
          server: server.name,
          item: { id: `own:${server.name}`, kind: "mcp", name: server.name, does: "", by: "" },
        })
      else {
        close()
        tell(`Added to ${bot.name}`)
      }
    } catch (error) {
      tell.error(words(error, "Couldn’t add that server."))
    } finally {
      setBusy(false)
    }
  }

  // --- the page ------------------------------------------------------------------------------------
  const rowKey = (item: AddedItem) => `${item.id}\n${item.local}`
  const items = added?.items ?? []
  const signIns = items.filter((item) => item.on && item.state === "needs_access")
  const waiting: WaitingRow[] = [
    ...jobs.flatMap((job): WaitingRow[] => {
      const item = listingIn(held, job.id) ?? held.pages[job.id]
      if (!item || (job.state !== "scan" && job.state !== "asks")) return []
      return [
        {
          key: job.id,
          item,
          line: job.state === "scan" ? "Hermes’s scan found something" : "Asks for more",
          action: "Look",
          onAct: () =>
            setSheet(
              job.state === "scan"
                ? { on: "scan", item, job }
                : { on: "asks", item, asks: job.asks },
            ),
        },
      ]
    }),
    ...signIns.map((item) => ({
      key: rowKey(item),
      item,
      line: WAITS,
      action: "Sign in",
      onAct: () => setSheet({ on: "signin", item, server: item.local }),
    })),
  ]
  const rows: AddedRow[] | undefined =
    (added && yours.failed === undefined) || items.length
      ? items
          .filter((item) => !signIns.includes(item))
          .map((item) => ({
            key: rowKey(item),
            item,
            on: item.on,
            saving: saving === rowKey(item),
            ...(item.on && item.state === "failed"
              ? { trouble: item.reason ?? "Didn’t start" }
              : {}),
          }))
      : undefined

  const pageItem = at.on === "item" ? (held.pages[at.id] ?? listingIn(held, at.id)) : undefined
  const shelfTitle =
    at.on === "shelf"
      ? (held.shelves[shelfKey]?.title ??
        held.homes[at.tab]?.shelves.find((one) => one.id === at.shelf)?.title ??
        "")
      : ""
  const page: MarketPage =
    at.on === "item"
      ? { on: "item", item: pageItem, whole: !listed || Boolean(held.pages[at.id]) }
      : at.on === "shelf"
        ? { on: "shelf", title: shelfTitle, items: held.shelves[shelfKey]?.items }
        : at
  const asking =
    at.on === "item" ? listing : at.on === "shelf" ? shelf : at.on === "yours" ? yours : home
  const failing = at.on === "home" && query.trim() ? search : asking
  const theirs = at.on === "item" ? hasOf(at.id) : undefined
  const view = useMarketView({
    bot,
    page,
    tabs,
    tab,
    onTab: (next) => {
      setQuery("")
      onTab(next)
    },
    query,
    onQuery: setQuery,
    home: held.homes[tab],
    // Until the typing stops the last words' answer isn't these words'.
    found: asked === query.trim().toLowerCase() ? held.found[looked] : undefined,
    failed: failing.failed ? { said: failing.failed, again: failing.again } : undefined,
    added: rows,
    waiting,
    own: tabs.includes("mcp"),
    stateOf,
    onOpen: (item) => onVisit(`item?${new URLSearchParams({ id: item.id })}`),
    onAdd: (item) => void add(item),
    onShelf: (one) => onVisit(`shelf?${new URLSearchParams({ tab, shelf: one.id })}`),
    onYours: () => onVisit("added"),
    onSwitch: ({ key: row }, on) => {
      const item = items.find((one) => rowKey(one) === row)
      if (!item || busy) return
      setSaving(row)
      void change(() => switchInMarket(host, item, on), "Couldn’t switch that.").finally(() =>
        setSaving(undefined),
      )
    },
    onOwn: () => setSheet({ on: "own" }),
    onRemove: theirs && (() => setSheet({ on: "remove", item: theirs })),
    onBack,
    top,
    chooser,
  })
  const mark = useKeptScroll(JSON.stringify(at))
  const hasFoot = view.dock !== undefined
  useLayoutEffect(() => onFoot?.(hasFoot), [hasFoot, onFoot])

  return (
    <MarketPictures value={pictureOf}>
      <span ref={mark} hidden />
      {view.body}
      <InSlot slot={slots.dock}>{view.dock}</InSlot>
      <InSlot slot={slots.over}>
        <Presence>
          {sheet && sheet.on !== "remove" && (
            <BottomSheet
              key={sheet.on}
              label={sheet.on === "own" ? "Your own server" : sheet.item.name}
              onClose={close}
            >
              {sheet.on === "own" ? (
                <OwnServerSheet
                  first=""
                  busy={busy}
                  onClose={close}
                  onAdd={(server) => void addOwn(server)}
                />
              ) : sheet.on === "needs" ? (
                <NeedsSheet
                  item={sheet.item}
                  onClose={close}
                  onAdd={(values) => void start(sheet.item, { values })}
                />
              ) : sheet.on === "asks" ? (
                <AsksSheet
                  item={sheet.item}
                  asks={sheet.asks}
                  onAnswer={(allow) => {
                    close()
                    void change(
                      () => allowInMarket(host, sheet.item.id, allow),
                      "Couldn’t save that.",
                    ).then((ok) => ok && tell(`Added to ${bot.name}`))
                  }}
                />
              ) : sheet.on === "scan" ? (
                <ScanSheet
                  item={sheet.item}
                  findings={sheet.job.findings}
                  refused={sheet.job.state === "refused"}
                  onClose={close}
                  onAnyway={() => void start(sheet.item, { anyway: true })}
                />
              ) : (
                <McpSignIn
                  botId={bot.id}
                  host={host}
                  item={sheet.item}
                  server={sheet.server}
                  onClose={close}
                  onSignedIn={() => {
                    close()
                    yours.again()
                    tell(`Signed in to ${sheet.item.name}`)
                  }}
                />
              )}
            </BottomSheet>
          )}
        </Presence>
        <Presence>
          {sheet?.on === "remove" && (
            <AskOnce
              title={`Remove ${sheet.item.name}?`}
              body={
                sheet.item.kind === "skill"
                  ? `${bot.name} stops knowing it. You can add it again.`
                  : "Keys it was given stay on the host."
              }
              yes="Remove"
              no="Keep it"
              onYes={() => {
                close()
                void change(
                  () => removeFromMarket(host, sheet.item),
                  `Couldn’t remove ${sheet.item.name}.`,
                ).then((ok) => ok && sheet.item.id.startsWith("own:") && onBack())
              }}
              onNo={close}
            />
          )}
        </Presence>
      </InSlot>
    </MarketPictures>
  )
}

/** Reads a listing in full and keeps it. */
async function readPage(host: HostConnection, id: string, signal?: AbortSignal) {
  const page = await readMarketItem(host, id, signal)
  keepMarket(host.baseUrl, (was) => ({ pages: { ...was.pages, [id]: page } }))
  return page
}

/** The words once the typing has stopped. */
function useSettled(typed: string) {
  const [settled, setSettled] = useState(typed)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(typed), typed ? MARKET_TYPING_MS : 0)
    return () => window.clearTimeout(timer)
  }, [typed])
  return settled
}

/**
 * The listings' pictures, a few at a time so a shelf of them never holds up what is being read, each
 * asked for once and let go with the place.
 */
function usePictures(host: HostConnection): PictureOf {
  const kept = useRef(new Map<string, Promise<string | undefined>>())
  useEffect(() => {
    const pictures = kept.current
    return () => {
      for (const one of pictures.values()) void one.then((src) => src && URL.revokeObjectURL(src))
      pictures.clear()
    }
  }, [])
  const queueRef = useRef({ running: 0, waiting: [] as (() => void)[] })
  return useCallback(
    (id, cover) => {
      const key = `${cover ? "cover" : "icon"} ${id}`
      const before = kept.current.get(key)
      if (before) return before
      const queue = queueRef.current
      const read = async () => {
        if (queue.running >= PICTURES_AT_ONCE)
          await new Promise<void>((go) => queue.waiting.push(go))
        queue.running += 1
        try {
          return URL.createObjectURL(await marketPicture(host, id, cover))
        } catch {
          // No picture, or a host that couldn't get it: the listing keeps its glyph.
          return undefined
        } finally {
          queue.running -= 1
          queue.waiting.shift()?.()
        }
      }
      const picture = read()
      kept.current.set(key, picture)
      return picture
    },
    [host],
  )
}

/**
 * Puts each page back where it was left, so coming back from a listing lands on its row. The hub
 * opens every new address at its top first.
 */
function useKeptScroll(page: string) {
  const mark = useRef<HTMLSpanElement>(null)
  const kept = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const scroller = mark.current?.closest("main")
    if (!scroller) return
    const places = kept.current
    scroller.scrollTop = places.get(page) ?? 0
    const note = () => places.set(page, scroller.scrollTop)
    scroller.addEventListener("scroll", note, { passive: true })
    return () => scroller.removeEventListener("scroll", note)
  }, [page])
  return mark
}
