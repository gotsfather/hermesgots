/**
 * Shelf, with a real bot: its host's shelf (`plugin/shelf.py`), which every bot on the host saves to
 * and answers from. The home opens on one pick for the time you have, the box that asks the shelf,
 * what was just saved, then everything by kind and by who saved it. An item's page shows why it was
 * saved and what the host read: its take, summary, points and parts, or the steps while it reads, or
 * three fixes when it couldn't. An answer shows the items it used, and carries on in a chat or as
 * research.
 *
 * What the host can't do stays hidden: the place needs `shelf`, Ask needs `shelf_ask`. The shapes and
 * routes are `lib/shelf-host.ts`'s; the pieces are the board's (`components/shelf-parts.tsx`).
 */
import { useLiveQuery } from "dexie-react-hooks"
import { LibraryBigIcon, PlusIcon } from "lucide-react"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { BOTS, type Bot } from "@/components/bots"
import { INPUT, PageSheet, PillButton } from "@/components/page-frame"
import { useDevice } from "@/components/responsive"
import {
  fits,
  filtered,
  type ShelfAnswer,
  type ShelfFilter,
  type ShelfItem,
} from "@/components/shelf-data"
import {
  AnswerActs,
  AnswerPage,
  AskCard,
  ItemActs,
  ItemPage,
  JustSaved,
  PickCard,
  ShelfCard,
  ShelfHome,
  ShelfPageHead,
} from "@/components/shelf-parts"
import { EmptyState, FilterChips, LeadLine, WorkSpinner } from "@/components/work-marks"
import { db } from "@/lib/db"
import { HOST_WORK_MS, LIST_MS, READ_TIMEOUT_MS } from "@/lib/freshness"
import { openLink } from "@/lib/open-link"
import { PluginRefused, usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { words as said } from "@/lib/profile-words"
import {
  SHELF_FEATURES as F,
  askShelf,
  changeShelfItem,
  keepShelfLink,
  listShelf,
  pasteShelfText,
  readShelfAsk,
  shelfFileUrl,
  readShelfItem,
  removeShelfItem,
  retryShelfItem,
  saveToShelf,
  saverName,
  shelfItem,
  type HostShelfAsk,
  type HostShelfItem,
} from "@/lib/shelf-host"
import { tell } from "@/lib/tell"
import { useMinute } from "@/lib/use-minute"
import { cn } from "@/lib/utils"

export interface ShelfPlaceOptions {
  onScreen: boolean
  /** The item whose page is open, by its id. */
  open?: string
  /** Opens an item's page, or the home with none. */
  onOpen: (id: string | undefined) => void
  /** Opens a new chat with its box filled in: an answer to carry on, or an ask to use Chrome. */
  onChat: (words: string) => void
  /** Opens a chat the host remembers, where an item was saved or used. */
  onThread: (sessionId: string) => void
  /** Opens Research with its box filled in. */
  onResearch: (words: string) => void
}

const DAY_MS = 24 * 3_600_000
/** Reads of an answer that fail in a row before the wait ends. */
const ASK_MISSES = 10
const WEEK_MS = 7 * DAY_MS

/** Starting questions for the ask, from the shelf's own tags. */
function chipsFrom(items: ShelfItem[]): [string, string][] {
  const count = new Map<string, number>()
  for (const x of items) for (const t of x.tags) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => [t, `What did I save on ${t}?`])
}

export function useShelfPlace(bot: Bot, options: ShelfPlaceOptions) {
  const { onScreen, open, onOpen, onChat, onThread, onResearch } = options
  const device = useDevice()
  const phone = device === "phone"
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const baseUrl = profile?.baseUrl
  const apiKey = profile?.apiKey
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const info = usePluginInfo(onScreen ? host : undefined)
  const has = (feature: string) => Boolean(info?.features.includes(feature))
  const offered = has(F.shelf)
  const now = useMinute()
  const read = useShelf(host, onScreen && offered, open)

  const [time, setTime] = useState<number | null>(null)
  const [turn, setTurn] = useState(0)
  const [filter, setFilter] = useState<ShelfFilter>("all")
  const [who, setWho] = useState("all")
  const [question, setQuestion] = useState("")
  const [why, setWhy] = useState<string | null>(null)
  const [sheet, setSheet] = useState<"" | "paste" | "summary" | "save" | "remove">("")
  const [draft, setDraft] = useState("")
  const [link, setLink] = useState("")
  const [asking, setAsking] = useState<HostShelfAsk>()
  const [busy, setBusy] = useState(false)
  // What's drafted for one item stays with it: another item opens with none.
  const [draftFor, setDraftFor] = useState(open)
  if (draftFor !== open) {
    setDraftFor(open)
    setWhy(null)
    if (sheet === "paste" || sheet === "summary" || sheet === "remove") setSheet("")
  }

  // --- what the host has --------------------------------------------------------------------
  const nameOf = (x: { bot: string }) => saverName(x.bot, bot.name)
  const raw = read.items ?? []
  const items = raw.map((x) => shelfItem(read.details[x.id] ?? x, now, bot.name))
  const later = raw.filter((x) => x.later_until && x.later_until > now).map((x) => x.id)
  const current = open ? items.find((x) => x.id === open) : undefined
  const gone = Boolean(open && read.items && !current)
  const leave = useEffectEvent(() => onOpen(undefined))
  useEffect(() => {
    if (gone && onScreen) leave()
  }, [gone, onScreen])
  // An item opened unread is read now, on the host too.
  const unreadOpen = current?.unread ? current.id : undefined
  const markOpened = useEffectEvent((id: string) => {
    if (!host) return
    void changeShelfItem(host, id, { opened: true })
      .then(read.put)
      .catch((error) => tell.error(said(error, "Couldn’t mark it read")))
  })
  useEffect(() => {
    if (unreadOpen && onScreen) markOpened(unreadOpen)
  }, [unreadOpen, onScreen])

  // --- asking ---------------------------------------------------------------------------------
  const askingId = asking?.state === "asking" ? asking.id : undefined
  useEffect(() => {
    if (!host || !askingId) return
    let gone = false
    let timer: number | undefined
    let misses = 0
    const tick = async () => {
      try {
        const next = await readShelfAsk(host, askingId, AbortSignal.timeout(READ_TIMEOUT_MS))
        if (gone) return
        if (next.state !== "asking") return setAsking(next)
        misses = 0
      } catch (error) {
        if (gone) return
        // A question the host doesn't know, or a host gone for a while, ends the wait.
        if ((error instanceof PluginRefused && error.status === 404) || ++misses >= ASK_MISSES) {
          return setAsking((was) =>
            was?.id === askingId
              ? { ...was, state: "failed", error: said(error, `${bot.host} couldn’t be reached`) }
              : was,
          )
        }
      }
      if (!gone) timer = window.setTimeout(() => void tick(), HOST_WORK_MS)
    }
    timer = window.setTimeout(() => void tick(), HOST_WORK_MS)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [host, askingId, bot.host])
  const ask = async (q: string) => {
    if (!host) return
    if (!has(F.ask)) return tell(`${bot.name}’s host can’t answer from the shelf yet.`)
    setQuestion("")
    if (open) onOpen(undefined)
    try {
      setAsking(await askShelf(host, q))
    } catch (error) {
      tell.error(said(error, `Couldn’t reach ${bot.host}`))
    }
  }
  const answer: ShelfAnswer | undefined = asking && {
    question: asking.question,
    text:
      asking.state === "failed"
        ? `Couldn’t answer: ${asking.error ?? "something went wrong"}`
        : (asking.answer?.text ?? ""),
    used: asking.answer?.used ?? [],
    searched: asking.answer?.searched ?? 0,
  }

  // --- changes --------------------------------------------------------------------------------
  const write = async (job: () => Promise<HostShelfItem | void>, done?: string) => {
    if (!host || busy) return false
    setBusy(true)
    // The host answers with the item as it now is; only without one is the shelf read again.
    let fresh = false
    try {
      const item = await job()
      if (item) {
        read.put(item)
        fresh = true
      }
      if (done) tell(done)
      return true
    } catch (error) {
      tell.error(said(error, `Couldn’t reach ${bot.host}`))
      return false
    } finally {
      setBusy(false)
      if (!fresh) read.reread()
    }
  }
  const sessionOf = (id: string) => raw.find((r) => r.id === id)?.session_id ?? undefined
  /** Whether there's a page, a file or a chat to open: saved words alone have none. */
  const opens = (x: ShelfItem) => Boolean(x.url || x.file || sessionOf(x.id))
  const openOriginal = async (x: ShelfItem) => {
    if (x.url) return openLink(x.url)
    if (x.file && host) {
      try {
        openLink(await shelfFileUrl(host, x.id))
      } catch (error) {
        tell.error(said(error, "Couldn’t open the file"))
      }
      return
    }
    const session = sessionOf(x.id)
    if (session) onThread(session)
  }

  // --- the home -------------------------------------------------------------------------------
  const ready = items.filter((x) => x.state === "ready" || x.state === "link")
  const unread = ready.filter((x) => x.unread && !x.done).length
  const fit = time === null ? [] : fits(items, time, later)
  const picked = fit.length ? fit[turn % fit.length] : undefined
  // Still reading, couldn't be read, or saved in the last day: the newest three.
  const just = items
    .filter(
      (x, i) => x.state === "reading" || x.state === "failed" || now - raw[i].created_at < DAY_MS,
    )
    .slice(0, 3)
  const savers = [...new Set(items.filter((x) => x.who === "bot").map((x) => x.bot))]
  const faces = savers.length > 1
  const coinOf = (x: ShelfItem) =>
    faces ? (BOTS.find((b) => b.name === nameOf(x)) ?? bot) : undefined

  const missing =
    info === null ? (
      <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
    ) : info && !offered ? (
      <EmptyState icon={<LibraryBigIcon aria-hidden className="size-8" />}>
        {bot.name}’s host doesn’t have Shelf yet. Update its Gots plugin to save things for later
        and ask about them.
      </EmptyState>
    ) : !read.items ? (
      read.failed ? (
        <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
      ) : (
        <div className="flex justify-center py-16">
          <WorkSpinner className="size-6" />
        </div>
      )
    ) : undefined

  const saveButton = (
    <PillButton size={38} onClick={() => setSheet("save")} label="Save a link">
      <PlusIcon aria-hidden className="size-4" />
      Save
    </PillButton>
  )

  const home = missing ? (
    <div
      className={cn(
        "flex flex-col gap-6",
        phone ? "pb-6" : "mx-auto w-full max-w-[1120px] px-7 pt-7 pb-8",
      )}
    >
      <h1 className="text-[28px] leading-tight font-semibold tracking-tight">Shelf</h1>
      {missing}
    </div>
  ) : (
    <ShelfHome
      inHub
      title="Shelf"
      botName={bot.name}
      empty={!items.length}
      lead={
        <div className="flex flex-wrap items-center gap-3">
          <LeadLine
            className="flex-1"
            parts={[
              { t: `${ready.length} saved · ` },
              { t: `${unread} unread`, tone: unread ? "info" : undefined },
            ]}
          />
          {saveButton}
          {read.unavailable && (
            <p className="w-full text-sm text-warning-ink">{read.unavailable}</p>
          )}
        </div>
      }
      pick={
        <PickCard
          time={time}
          onTime={(t) => {
            setTime(t)
            setTurn(0)
          }}
          item={picked}
          onStart={() => {
            if (!picked) return
            onOpen(picked.id)
          }}
          onAnother={() =>
            fit.length > 1 ? setTurn((n) => n + 1) : tell("Only one fits. Try longer.")
          }
          onNotNow={() => {
            if (!picked || !host) return
            void write(
              () => changeShelfItem(host, picked.id, { later_until: Date.now() + WEEK_MS }),
              "Back next week",
            )
          }}
        />
      }
      ask={
        has(F.ask) ? (
          <AskCard
            value={question}
            onChange={setQuestion}
            onAsk={(q) => void ask(q)}
            chips={chipsFrom(ready)}
          />
        ) : null
      }
      just={<JustSaved items={just} onOpen={(id) => onOpen(id)} />}
      filters={
        <div className="flex flex-col gap-2">
          <FilterChips
            label="Which kind"
            value={filter}
            onChange={setFilter}
            items={[
              { key: "all", name: "All" },
              { key: "read", name: "Read" },
              { key: "watch", name: "Watch" },
              { key: "listen", name: "Listen" },
              { key: "notes", name: "Notes" },
              { key: "done", name: "Done", count: items.filter((x) => x.done).length },
            ]}
          />
          {!phone && savers.length > 0 && (
            <FilterChips
              label="Who saved it"
              value={who}
              onChange={setWho}
              items={[
                { key: "all", name: "Everyone" },
                { key: "you", name: "You" },
                ...savers.map((id) => ({ key: id, name: nameOf({ bot: id }) })),
              ]}
            />
          )}
        </div>
      }
      cards={filtered(items, filter, who).map((x) => (
        <ShelfCard
          key={x.id}
          item={x}
          saver={nameOf(x)}
          coin={coinOf(x)}
          onOpen={() => onOpen(x.id)}
        />
      ))}
    />
  )

  const itemPage = current && host && (
    <>
      <ShelfPageHead onBack={() => onOpen(undefined)}>
        <PillButton size={38} danger onClick={() => setSheet("remove")}>
          Remove
        </PillButton>
      </ShelfPageHead>
      <ItemPage
        item={current}
        saver={nameOf(current)}
        why={why}
        onWhy={(v, save) => {
          if (!save) return setWhy(v)
          setWhy(null)
          void write(() => changeShelfItem(host, current.id, { why: (v ?? "").trim() }))
        }}
        onUse={(i) => {
          const session = current.used[i]?.session
          if (session) onThread(session)
        }}
        onEditSummary={() => {
          setDraft(current.summary)
          setSheet("summary")
        }}
        onPaste={() => {
          setDraft("")
          setSheet("paste")
        }}
        onChrome={() =>
          onChat(
            `Open ${current.url ?? current.title} in my Chrome, read it, and save the text to my shelf as “${current.title}”.`,
          )
        }
        onKeepLink={() => void write(() => keepShelfLink(host, current.id), "Kept the link")}
        onRetry={() =>
          void write(() => retryShelfItem(host, current.id), `${nameOf(current)} is reading it`)
        }
      />
    </>
  )

  const answerPage = answer && (
    <>
      <ShelfPageHead onBack={() => setAsking(undefined)} />
      <AnswerPage
        answer={answer}
        waiting={asking?.state === "asking"}
        onSource={(id) => {
          setAsking(undefined)
          onOpen(id)
        }}
      />
    </>
  )

  const body = itemPage || answerPage || home

  const acts =
    current && host ? (
      <ItemActs
        item={current}
        onOpen={opens(current) ? () => void openOriginal(current) : undefined}
        onAsk={() => void ask(`What does “${current.title}” say?`)}
        onDone={() =>
          void write(
            () => changeShelfItem(host, current.id, { done: !current.done }),
            current.done ? "Back on your shelf" : "Done. Still searchable.",
          )
        }
      />
    ) : answer && asking?.state !== "asking" ? (
      <AnswerActs
        onChat={() =>
          onChat(
            [
              answer.question,
              answer.text,
              answer.used.length
                ? `From my shelf: ${answer.used.map((u) => u.title).join("; ")}`
                : "",
            ]
              .filter(Boolean)
              .join("\n\n"),
          )
        }
        onResearch={() => onResearch(answer.question)}
      />
    ) : undefined

  const dock = acts && <div className={phone ? "px-4" : "mx-auto w-full max-w-[720px]"}>{acts}</div>

  const over = (
    <>
      {(sheet === "paste" || sheet === "summary") && current && host && (
        <PageSheet
          title={sheet === "paste" ? "Paste the text" : "Edit the summary"}
          sub={sheet === "paste" ? `${nameOf(current)} reads what you paste` : current.title}
          onClose={() => setSheet("")}
        >
          <textarea
            aria-label={sheet === "paste" ? "The text" : "Summary"}
            className={`${INPUT} h-48 resize-none py-3`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <PillButton
            wide
            dark
            disabled={!draft.trim() || busy}
            onClick={() => {
              const text = draft.trim()
              void write(
                () =>
                  sheet === "paste"
                    ? pasteShelfText(host, current.id, text)
                    : changeShelfItem(host, current.id, { summary: text }),
                sheet === "paste" ? `${nameOf(current)} is reading the text` : "Summary saved",
              ).then((ok) => ok && setSheet(""))
            }}
          >
            {sheet === "paste" ? "Read it" : "Save"}
          </PillButton>
        </PageSheet>
      )}
      {sheet === "remove" && current && host && (
        <PageSheet
          title={`Remove “${current.title}”?`}
          sub="It leaves the shelf, and your bots can’t answer from it."
          onClose={() => setSheet("")}
        >
          <PillButton
            wide
            danger
            disabled={busy}
            onClick={() =>
              void write(() => removeShelfItem(host, current.id), "Removed").then((ok) => {
                if (!ok) return
                setSheet("")
                read.drop(current.id)
                onOpen(undefined)
              })
            }
          >
            Remove
          </PillButton>
        </PageSheet>
      )}
      {sheet === "save" && host && (
        <PageSheet
          title="Save to Shelf"
          sub={`${bot.name} reads it and can answer from it`}
          onClose={() => setSheet("")}
        >
          <input
            aria-label="Link"
            className={INPUT}
            placeholder="https://"
            inputMode="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          <input
            aria-label="Why save it?"
            className={INPUT}
            placeholder="Why save it? (optional)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <PillButton
            wide
            dark
            disabled={!/^https?:\/\/\S+$/i.test(link.trim()) || busy}
            onClick={() =>
              void write(
                () => saveToShelf(host, { url: link.trim(), why: draft.trim(), how: "app" }),
                `Saved. ${bot.name} is reading it.`,
              ).then((ok) => {
                if (!ok) return
                setSheet("")
                setLink("")
                setDraft("")
              })
            }
          >
            Save to Shelf
          </PillButton>
        </PageSheet>
      )}
    </>
  )

  return {
    body,
    over,
    dock,
    wide: "scroll" as const,
    /** What hasn't been read, for the sidebar's line. */
    unread,
  }
}

// --- reading the host -----------------------------------------------------------------------------

interface Held {
  key: string
  items?: HostShelfItem[]
  details: Record<string, HostShelfItem>
  unavailable: string
  failed?: boolean
}

/** What the last two hosts said, so coming back to Shelf draws at once. */
const heldByHost = new Map<string, Held>()
const HELD_HOSTS = 2

function hold(key: string, held: Held) {
  heldByHost.delete(key)
  heldByHost.set(key, held)
  for (const old of heldByHost.keys()) {
    if (heldByHost.size <= HELD_HOSTS) break
    heldByHost.delete(old)
  }
}

/**
 * The host's shelf, read while Shelf shows: once a minute, and every few seconds while something is
 * being read. The open item is read on its own for its outline and where it was used.
 */
function useShelf(host: HostConnection | undefined, onScreen: boolean, open: string | undefined) {
  const key = host ? `${host.baseUrl}\n${host.apiKey}` : ""
  const [held, setHeldState] = useState<Held | undefined>(() => heldByHost.get(key))
  const setHeld = (change: (was: Held) => Held) =>
    setHeldState((was) => {
      const base =
        was?.key === key ? was : (heldByHost.get(key) ?? { key, details: {}, unavailable: "" })
      const next = change(base)
      hold(key, next)
      return next
    })
  const [round, setRound] = useState(0)
  const mine = held?.key === key ? held : heldByHost.get(key)
  const busy = (mine?.items ?? []).some((x) => x.state === "reading")
  const reading = useRef(false)
  const step = useEffectEvent(async () => {
    if (!host || reading.current) return
    reading.current = true
    try {
      const { items, unavailable } = await listShelf(host, AbortSignal.timeout(READ_TIMEOUT_MS))
      // The open item is read every round: where it was used, and a bot's edits, don't move it in
      // the list.
      const listed = open ? items.find((x) => x.id === open) : undefined
      const had = open ? mine?.details[open] : undefined
      const detail = listed
        ? await readShelfItem(host, listed.id, AbortSignal.timeout(READ_TIMEOUT_MS)).catch(
            () => had,
          )
        : had
      setHeld((was) => ({
        ...was,
        items,
        unavailable: unavailable ?? "",
        details: detail ? { ...was.details, [detail.id]: detail } : was.details,
        failed: false,
      }))
    } catch {
      setHeld((was) => ({ ...was, failed: true }))
    } finally {
      reading.current = false
    }
  })
  // An item opened is read at once, not at the next round.
  const keepDetail = useEffectEvent((detail: HostShelfItem) =>
    setHeld((was) => ({ ...was, details: { ...was.details, [detail.id]: detail } })),
  )
  useEffect(() => {
    if (!host || !onScreen || !open) return
    let gone = false
    readShelfItem(host, open, AbortSignal.timeout(READ_TIMEOUT_MS)).then(
      (detail) => {
        if (!gone) keepDetail(detail)
      },
      () => {}, // The next round reads it again.
    )
    return () => {
      gone = true
    }
  }, [host, onScreen, open])
  // A change of pace waits out the new pace; a new host, a return to Shelf or a reread reads now.
  const started = useRef("")
  useEffect(() => {
    if (!host || !onScreen) {
      started.current = ""
      return
    }
    let gone = false
    let timer: number | undefined
    const pace = busy ? HOST_WORK_MS : LIST_MS
    const tick = async () => {
      if (document.visibilityState === "visible") await step()
      if (!gone) timer = window.setTimeout(() => void tick(), pace)
    }
    const mark = `${key}\n${round}`
    if (started.current !== mark) {
      started.current = mark
      void tick()
    } else timer = window.setTimeout(() => void tick(), pace)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [host, key, onScreen, busy, round])
  return {
    items: mine?.items,
    details: mine?.details ?? {},
    unavailable: mine?.unavailable ?? "",
    failed: Boolean(mine?.failed),
    reread: () => setRound((n) => n + 1),
    /** An item as the host just answered with it. */
    put: (x: HostShelfItem) =>
      setHeld((was) => ({
        ...was,
        items: was.items?.some((z) => z.id === x.id)
          ? was.items.map((z) => (z.id === x.id ? { ...z, ...x, parts: z.parts } : z))
          : [x, ...(was.items ?? [])],
        details: Array.isArray(x.parts)
          ? { ...was.details, [x.id]: x }
          : was.details[x.id]
            ? {
                ...was.details,
                [x.id]: { ...was.details[x.id], ...x, parts: was.details[x.id].parts },
              }
            : was.details,
      })),
    drop: (id: string) =>
      setHeld((was) => {
        const { [id]: _gone, ...details } = was.details
        return { ...was, items: was.items?.filter((x) => x.id !== id), details }
      }),
  }
}
