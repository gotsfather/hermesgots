/**
 * Canvas, with a real bot: its host's canvases (`plugin/canvases.py`, `builds.py`,
 * `canvas_widgets.py`). The home opens on your board of widgets, pictures the hosts draw, from every
 * bot; then this bot's canvases, pinned first. A canvas opens full size: its page drawn in a
 * locked-down frame (`components/canvas-frame.tsx`), and its changes beside it or over it on a
 * phone: the plan waiting for your OK, the build's steps, the versions to go back to and the box.
 *
 * The board is kept on this device. A page's libraries (charts, maps and the rest) aren't in the
 * new app yet, so a page that asks for one says so. The Android app pins a widget to the home screen
 * and hands the launcher's picker each bot's canvases (`lib/canvas-widget-native.ts`).
 */
import { useLiveQuery } from "dexie-react-hooks"
import { FrameIcon, LayoutGridIcon, PlusIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { useHostList, type ListCache } from "@/screens/host-list"

import type { Bot } from "@/components/bots"
import {
  STARTERS,
  hasSettings,
  hueOf,
  type GalleryView,
  type ToolView,
  type WidgetSize,
  leadParts,
  shownCanvases,
  type CanvasSheet,
  type ListFilter,
} from "@/components/canvas-data"
import { CanvasFrame } from "@/components/canvas-frame"
import { BoardPicture, HostPicture } from "@/components/canvas-picture"
import {
  CanvasHome,
  CanvasStartSheet,
  GallerySheet,
  MakeSheet,
  NewWidgetSheet,
  CanvasMenu,
  DeleteSheet,
  SettingsSheet,
  WidgetSheet,
} from "@/components/canvas-pages"
import {
  BoardGrid,
  BoardHead,
  CanvasCard,
  CanvasMark,
  ChangeBox,
  ChangesPanel,
  ForeignBand,
  GalleryBand,
  NoPage,
  PageHeader,
  PointBand,
  WidgetFace,
  WidgetTile,
} from "@/components/canvas-parts"
import { PageSheet, PageTitle, PageTopBar, PillButton } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { useDevice } from "@/components/responsive"
import { StartBox, StartSend, useStartChoice } from "@/components/start-box"
import { EmptyState } from "@/components/work-marks"
import {
  moveEarlier,
  sameTile,
  setBoard,
  syncBoard,
  useBoard,
  type BoardTile,
} from "@/lib/canvas-board"
import {
  CANVAS_READS,
  grantAction,
  grantWords,
  hostGrant,
  type CanvasGrant,
} from "@/lib/canvas-bridge"
import type { CanvasMode } from "@/lib/canvas-document"
import { IMPORT_MAX_BYTES, canvasFileName } from "@/lib/canvas-file"
import { saveToDevice } from "@/lib/device-save"
import {
  CANVAS_FEATURES as F,
  approveBuild,
  askChange,
  changeCanvas,
  deleteCanvas,
  exportCanvas,
  grantTool,
  checkGalleryUpdate,
  importCanvas,
  installGallery,
  updateFromGallery,
  listCanvases,
  listGallery,
  makeCanvas,
  readBuilds,
  readCanvas,
  refreshWidget,
  restoreVersion,
  stopBuild,
  type CanvasChanges,
  type GalleryUpdate,
  type HostCanvas,
  type HostLaneRow,
  type HostPage,
} from "@/lib/canvas-host"
import { canvasView, isWorking, lastEnding, pageLibrariesLine, versionsOf } from "@/lib/canvas-view"
import {
  WIDGET_CREATE_PROMPT,
  WIDGET_DEFAULT_REFRESH_MINUTES,
  WIDGET_DEFAULT_SIZE,
  pictureStamp,
} from "@/lib/canvas-widget"
import {
  canPinCanvasWidget,
  pinCanvasWidget,
  syncCanvasWidgetCatalog,
  syncCanvasWidgetConfig,
  type WidgetBot,
} from "@/lib/canvas-widget-native"
import { db } from "@/lib/db"
import { GALLERY_CHECK_MS, READ_TIMEOUT_MS } from "@/lib/freshness"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { pointText, type CanvasPoint } from "@/lib/point-marker"
import { canPinCanvas, pinCanvasShortcut } from "@/lib/canvas-shortcut"
import { exitOnSecondBack, setBackGuard } from "@/lib/native"
import { words as said } from "@/lib/profile-words"
import { tell } from "@/lib/tell"
import { useMinute } from "@/lib/use-minute"
import { cn } from "@/lib/utils"

/** The canvas surface while its page version reads. */
function CanvasPageSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      data-skeleton="canvas-page"
      className="m-skeleton flex h-full w-full flex-col gap-3 p-4"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden className="flex items-center gap-2">
        <span className="m-skeleton-block h-4 w-40 rounded-full" />
        <span className="m-skeleton-block ml-auto h-8 w-20 rounded-full" />
      </div>
      <div
        aria-hidden
        className="flex min-h-0 flex-1 flex-col gap-3 rounded-2xl bg-card p-6 ring-1 ring-border/40"
      >
        <span className="m-skeleton-block h-5 w-1/2 rounded-full" />
        <span className="m-skeleton-block h-4 w-full rounded-full" />
        <span className="m-skeleton-block h-4 w-11/12 rounded-full" />
        <span className="m-skeleton-block h-4 w-4/5 rounded-full" />
        <span className="m-skeleton-block mt-2 h-32 w-full rounded-xl" />
      </div>
    </div>
  )
}

export interface CanvasPlaceOptions {
  onScreen: boolean
  /** The canvas whose page is open, by its id. */
  open?: string
  /** Opens a canvas's page, or the home with none. */
  onOpen: (id: string | undefined) => void
  /** The page a canvas's Back control names. */
  backTo?: string
  /** Opens another bot's canvas, from its widget on the board. */
  onOther: (bot: string, id: string) => void
  /** Every bot, for the faces on other bots' widgets. */
  bots: Bot[]
  onBack: () => void
  onSearch: () => void
  /** The home sits in the page row, under the hub's own header on a phone. */
  homeRow?: boolean
  /** A canvas opened from its home-screen shortcut: the page alone, and back arms the exit. */
  standalone?: boolean
}

type Sheet = CanvasSheet

export function useCanvasPlace(bot: Bot, options: CanvasPlaceOptions) {
  const { onScreen, open, onOpen, onOther, bots, backTo, onBack, onSearch, homeRow, standalone } =
    options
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
  const offered = has(F.canvas)
  const now = useMinute()
  const read = useCanvases(host, onScreen && offered, open, {
    id: bot.id,
    name: bot.name,
    baseUrl: baseUrl ?? "",
    apiKey: apiKey ?? "",
  })
  const board = useBoard()
  const { resolvedTheme } = useTheme()
  const theme: CanvasMode = resolvedTheme === "dark" ? "dark" : "light"

  const [sheet, setSheet] = useState<Sheet>("")
  const [changes, setChanges] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pointing, setPointing] = useState(false)
  const [point, setPoint] = useState<CanvasPoint>()
  const [filter, setFilter] = useState<ListFilter>("all")
  const [ask, setAsk] = useState("")
  const [startFiles, setStartFiles] = useState<File[]>([])
  const [startPlus, setStartPlus] = useState(false)
  const startFileInput = useRef<HTMLInputElement>(null)
  const startChoices = [
    { id: "page", label: "Page", icon: FrameIcon },
    { id: "widget", label: "Widget", icon: LayoutGridIcon },
  ]
  const [startChoice, setStartChoice] = useStartChoice(bot.id, "canvas", startChoices)
  const [make, setMake] = useState("")
  const [change, setChange] = useState("")
  const [widgetAsk, setWidgetAsk] = useState("")
  const [newOn, setNewOn] = useState("new")
  const [size, setSize] = useState<WidgetSize | null>(null)
  const [mode, setMode] = useState<CanvasMode>(theme)
  const [stamp, setStamp] = useState(0)
  const [withData, setWithData] = useState(true)
  const [busy, setBusy] = useState(false)
  const [gallery, setGallery] = useState<{ items?: GalleryView[]; note?: string }>({})
  const [installed, setInstalled] = useState<Record<string, "busy" | "done">>({})
  // Asks wait their turn: a second tool asking while one is on screen is answered after it.
  const [asks, setAsks] = useState<{ tool: string; answer: (yes: boolean) => void }[]>([])
  const consent = asks[0]
  const importer = useRef<HTMLInputElement>(null)
  const menuFrom = useRef<HTMLElement | null>(null)

  const list = read.list ?? []
  const record = open ? list.find((c) => c.id === open) : undefined
  const page: HostPage | undefined =
    // The list's build is the fresh one: a page read before a build ended still carries it.
    record && read.page?.id === record.id
      ? { ...read.page, ...record, build: record.build }
      : undefined
  const current = record ? canvasView(record, bot.id, now) : undefined
  const views = list.map((c) => canvasView(c, bot.id, now))

  // A page whose canvas is gone, deleted here or elsewhere, goes back to the home.
  const gone = Boolean(open && read.list && !record)
  const leave = useEffectEvent(() => onOpen(undefined))
  useEffect(() => {
    if (gone && onScreen) leave()
  }, [gone, onScreen])
  // A standalone canvas's back press is its own: the first arms the exit and the second leaves,
  // never stepping back into the app's list behind it (ADR 0233).
  useEffect(() => {
    if (!standalone) return
    return setBackGuard(exitOnSecondBack)
  }, [standalone])

  const [shownPlan, setShownPlan] = useState<string>()
  // A new page starts with its changes closed, nothing pointed at, and its widget at its own size.
  const [was, setWas] = useState(open)
  if (was !== open) {
    setWas(open)
    setChanges(false)
    setPointing(false)
    setPoint(undefined)
    setSize(null)
    setChange("")
    setShownPlan(undefined)
    // Asks from the page that closed are answered no: their frame is gone.
    if (asks.length) {
      for (const a of asks) a.answer(false)
      setAsks([])
    }
  }

  // A plan that waits for your OK opens the changes once, so the OK is right there.
  const plan = record?.build?.phase === "waiting" ? record.build.id : undefined
  if (plan && plan !== shownPlan) {
    setShownPlan(plan)
    setChanges(true)
  }

  // A Gallery canvas is checked against the store as it opens and every few minutes while open.
  const checkKey =
    host && record?.galleryVersion && has(F.galleryUpdates)
      ? `${record.id}@${record.galleryVersion}`
      : ""
  const [checked, setChecked] = useState<{ key: string; answer: GalleryUpdate }>()
  useEffect(() => {
    if (!checkKey || !host || !onScreen) return
    const id = checkKey.slice(0, checkKey.lastIndexOf("@"))
    const stop = new AbortController()
    const ask = () =>
      checkGalleryUpdate(host, id, stop.signal).then(
        (answer) => !stop.signal.aborted && setChecked({ key: checkKey, answer }),
        () => undefined,
      )
    ask()
    const every = setInterval(ask, GALLERY_CHECK_MS)
    return () => {
      stop.abort()
      clearInterval(every)
    }
  }, [checkKey, host, onScreen])
  const galleryUpdate =
    checked?.key === checkKey && (checked.answer.latest || !checked.answer.listed)
      ? checked.answer
      : undefined

  // --- acting on a canvas -------------------------------------------------------------------
  const write = async (go: () => Promise<unknown>, done?: string) => {
    if (busy) return false
    setBusy(true)
    try {
      await go()
      if (done) tell(done)
      read.reread()
      return true
    } catch (error) {
      tell.error(said(error, `Couldn’t reach ${bot.host}`))
      return false
    } finally {
      setBusy(false)
    }
  }

  const makeIt = (words: string, then?: string) => {
    const prompt = words.trim()
    if (!host || !prompt) return
    void write(
      async () => {
        const made = await makeCanvas(host, bot.id, prompt, has(F.builds))
        read.put(made)
        setMake("")
        setAsk("")
        setSheet("")
        onOpen(made.id)
        setChanges(true)
      },
      then ??
        (has(F.builds)
          ? `${bot.name} is planning it. The plan waits for your OK.`
          : `${bot.name} is making it`),
    )
  }

  const sendChange = () => {
    const words = change.trim()
    if (!host || !record || !words) return
    const build = record.build
    const waiting = build?.phase === "waiting"
    const working = isWorking(build) && !waiting
    void write(
      async () => {
        await askChange(host, record, pointText(words, point ? [point] : []))
        setChange("")
        setPoint(undefined)
      },
      waiting
        ? "Changing the plan"
        : working
          ? "Asked. It starts once this build is done."
          : record.builds
            ? `${bot.name} is planning it`
            : `${bot.name} is changing it`,
    )
  }

  const patch = (c: HostCanvas, changes: CanvasChanges, done?: string) =>
    host &&
    void write(async () => {
      read.put(await changeCanvas(host, c.id, changes))
    }, done)

  const approve = (c: HostCanvas) =>
    host &&
    void write(() => approveBuild(host, c.id), "Building. It goes live once it passes its checks.")
  const stop = (c: HostCanvas) =>
    host && void write(() => stopBuild(host, c.id), "Stopped. Nothing changed.")
  const restore = (c: HostCanvas, v: number) =>
    host &&
    void write(async () => {
      const back = await restoreVersion(host, c.id, v)
      read.putPage(back)
      read.put(back)
    }, `Went back to v${v}, as a new version`)

  const askWidget = (c: HostCanvas, words: string) =>
    host &&
    void write(async () => {
      await askChange(host, c, `${WIDGET_CREATE_PROMPT} It shows: ${words}`)
      setWidgetAsk("")
      setSheet("")
    }, `${bot.name} is planning the widget`)

  const makeWidget = () => {
    const words = widgetAsk.trim()
    if (!words) return
    if (newOn === "new") {
      makeIt(`${words}. ${WIDGET_CREATE_PROMPT}`, `${bot.name} is planning it, with its widget`)
      setWidgetAsk("")
      return
    }
    // The sheet's pick can go stale while it's open: a widget can land, or a build start.
    const c = list.find(
      (x) => x.id === newOn && !x.widget && !x.archived && x.version > 0 && !x.build,
    )
    if (!c) return tell.error("That canvas can’t take a widget right now. Pick another.")
    askWidget(c, words)
  }

  const removeIt = (c: HostCanvas) =>
    host &&
    void write(async () => {
      await deleteCanvas(host, c.id)
      read.drop(c.id)
      setBoard((all) => all.filter((t) => !sameTile(t, { bot: bot.id, id: c.id })))
      setSheet("")
      onOpen(undefined)
    }, `${c.title} deleted`)

  const allowTool = (c: HostCanvas, tool: string, allow: boolean) =>
    host && void write(async () => read.setGrants(c.id, await grantTool(host, c.id, tool, allow)))

  const exportIt = (c: HostCanvas) =>
    host &&
    void write(async () => {
      const blob = await exportCanvas(host, c.id, withData)
      const saved = await saveToDevice(blob, canvasFileName(c.title))
      if (saved) tell(withData ? "Exported with its data" : "Exported without its data")
    })

  const importFile = (file: File) => {
    if (!host) return
    if (file.size > IMPORT_MAX_BYTES) return tell.error("A canvas file can be at most 9 MB.")
    void write(async () => {
      let pkg: unknown
      try {
        pkg = JSON.parse(await file.text())
      } catch {
        throw new Error("This file isn’t a Gots canvas.")
      }
      const { canvas, unmet } = await importCanvas(host, bot.id, pkg)
      read.put(canvas)
      setSheet("")
      onOpen(canvas.id)
      tell(
        unmet?.length
          ? `Imported. ${bot.name} has no server for ${unmet.join(", ")}.`
          : "Imported. It runs locked down until you trust it.",
      )
    })
  }

  const openGallery = () => {
    setSheet("gallery")
    if (!host || gallery.items) return
    setGallery({})
    listGallery(host)
      .then((all) => {
        const ready = all.filter((g) => !g.needs)
        const later = all.length - ready.length
        setGallery({
          items: ready.map((g) => ({
            slug: g.slug,
            title: g.title,
            what: g.summary,
            ...(g.mark ? { mark: g.mark } : {}),
            hue: hueOf(g.slug),
          })),
          ...(later
            ? {
                note: `${later} more need a newer Gots plugin on ${bot.host}.`,
              }
            : !all.length
              ? { note: "The Gallery is empty right now." }
              : {}),
        })
      })
      // No items kept, so opening it again tries again.
      .catch((error: unknown) => setGallery({ note: said(error, "Couldn’t open the Gallery") }))
  }
  const install = (slug: string) => {
    if (!host) return
    setInstalled((i) => ({ ...i, [slug]: "busy" }))
    installGallery(host, bot.id, slug).then(
      (c) => {
        read.put(c)
        setInstalled((i) => ({ ...i, [slug]: "done" }))
        tell("Installed. It runs locked down until you trust it.")
      },
      (error: unknown) => {
        setInstalled((was) => Object.fromEntries(Object.entries(was).filter(([k]) => k !== slug)))
        tell.error(said(error, "Couldn’t install it"))
      },
    )
  }

  const onBoard = (id: string) => board.some((t) => sameTile(t, { bot: bot.id, id }))
  const toggleBoard = (c: HostCanvas, on: boolean) => {
    const w = c.widget
    if (!w) return
    setBoard((all) =>
      on
        ? [
            ...all.filter((t) => !sameTile(t, { bot: bot.id, id: c.id })),
            {
              bot: bot.id,
              id: c.id,
              size: w.defaultSize,
              title: c.title,
              sizes: [...w.sizes],
              version: c.version,
              refresh: w.refreshMinutes,
            },
          ]
        : all.filter((t) => !sameTile(t, { bot: bot.id, id: c.id })),
    )
  }
  const cycle = (t: BoardTile) => {
    const sizes = t.sizes?.length ? t.sizes : [t.size]
    const next = sizes[(sizes.indexOf(t.size) + 1) % sizes.length] ?? t.size
    setBoard((all) => all.map((x) => (sameTile(x, t) ? { ...x, size: next } : x)))
  }

  const pin = (c: HostCanvas, at: WidgetSize) => {
    if (!profile) return
    pinCanvasWidget(profile, c, { size: at, previewMode: mode }).then(
      () => tell("Your launcher asks where to put it"),
      (error: unknown) => tell.error(said(error, "Couldn’t add it to the home screen")),
    )
  }

  const pinShortcut = (c: HostCanvas) => {
    pinCanvasShortcut(c, bot.id).then(
      () => {},
      (error: unknown) => tell.error(said(error, "Couldn’t add it to the home screen")),
    )
  }

  const askConsent = (tool: string) =>
    new Promise<boolean>((resolve) => setAsks((all) => [...all, { tool, answer: resolve }]))
  const answerConsent = (yes: boolean) => {
    const asked = consent
    if (!asked) return
    // One answer covers every ask for the same tool that's waiting, so it isn't asked twice.
    const same = asks.filter((a) => a.tool === asked.tool)
    setAsks((all) => all.filter((a) => !same.includes(a)))
    const answer = (allowed: boolean) => same.forEach((a) => a.answer(allowed))
    if (!yes || !host || !record) return answer(false)
    grantTool(host, record.id, asked.tool, true).then(
      (grants) => {
        read.setGrants(record.id, grants)
        answer(true)
      },
      (error: unknown) => {
        tell.error(said(error, `Couldn’t reach ${bot.host}`))
        answer(false)
      },
    )
  }

  // --- the home -----------------------------------------------------------------------------
  const mine = views
  const waiting = mine.filter((c) => c.build?.phase === "waiting")
  const building = mine.filter((c) => c.build && c.build.phase !== "waiting")
  const shown = shownCanvases(mine, filter)
  const lead = leadParts(mine, board.length)

  const boardView = (
    <section aria-label="Your board" className="flex flex-col gap-3">
      <BoardHead
        count={board.length}
        editing={editing}
        onEdit={() => setEditing((e) => !e)}
        onAdd={has(F.widgets) ? () => setSheet("newwidget") : undefined}
      />
      {board.length ? (
        <div className={cn(phone && "-mx-4 -mt-3 overflow-x-auto px-4 pt-3 pb-1")}>
          <BoardGrid>
            {board.map((t, i) => {
              const other = t.bot !== bot.id
              const title = t.title ?? "Widget"
              return (
                <WidgetTile
                  key={`${t.bot}:${t.id}`}
                  title={title}
                  size={t.size}
                  sizes={t.sizes?.length ? t.sizes : [t.size]}
                  coin={other ? bots.find((b) => b.id === t.bot) : undefined}
                  editing={editing}
                  onOpen={() => (other ? onOther(t.bot, t.id) : onOpen(t.id))}
                  onRemove={() => setBoard((all) => all.filter((x) => !sameTile(x, t)))}
                  onCycle={() => cycle(t)}
                  onEarlier={
                    i ? () => setBoard((all) => moveEarlier(all, (x) => sameTile(x, t))) : undefined
                  }
                >
                  <BoardPicture tile={t} mode={theme} title={title} />
                </WidgetTile>
              )
            })}
          </BoardGrid>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No widgets on your board. Plus makes one, or turn one on in a canvas’s widget.
        </p>
      )}
    </section>
  )

  const missing =
    info === null ? (
      <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
    ) : info && !offered ? (
      <EmptyState icon={<FrameIcon aria-hidden className="size-8" />}>
        {bot.name}’s host doesn’t have Canvas yet. Update its Gots plugin to have it make pages and
        widgets for you.
      </EmptyState>
    ) : !read.list && read.failed ? (
      <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
    ) : undefined
  const loading = missing === undefined && !read.list

  const homeTitle = <PageTitle title="Canvas" />
  const heading =
    phone && !homeRow ? (
      <PageTopBar onBack={onBack} backTo={backTo} onSearch={onSearch}>
        {homeTitle}
      </PageTopBar>
    ) : (
      homeTitle
    )
  const home = missing ? (
    <div
      className={cn(
        "flex flex-col gap-6",
        phone ? "pb-6" : "mx-auto w-full max-w-[1120px] px-7 pt-7 pb-8",
      )}
    >
      {heading}
      {missing}
    </div>
  ) : (
    <CanvasHome
      inHub
      homeRow={homeRow}
      onBack={onBack}
      backTo={backTo}
      onSearch={onSearch}
      title="Canvas"
      loading={loading}
      botName={bot.name}
      lead={lead}
      board={loading || mine.length || board.length ? boardView : undefined}
      filter={filter}
      onFilter={setFilter}
      counts={{
        building: mine.filter((c) => c.build && !c.archived).length,
        archived: mine.filter((c) => c.archived).length,
      }}
      cards={shown.map((c) => {
        const h = list.find((x) => x.id === c.id)
        return (
          <CanvasCard
            key={c.id}
            canvas={c}
            art={
              h?.image ? (
                <img alt="" src={h.image} className="absolute inset-0 size-full object-cover" />
              ) : (
                <CanvasMark mark={c.mark} hue={c.hue} size={48} className="opacity-80" />
              )
            }
            onOpen={() => onOpen(c.id)}
          />
        )
      })}
      empty={!mine.length}
      onMake={() => setSheet("make")}
      onGallery={has(F.gallery) ? openGallery : undefined}
    />
  )

  // --- one canvas ---------------------------------------------------------------------------
  const libraries = pageLibrariesLine(page?.html)
  const versions = page ? versionsOf(read.lane, page.keptFrom, now, page.version) : []
  const note = record && !record.build ? lastEnding(read.lane) : undefined

  const canvasPage = record && current && host && (
    <div
      className={cn(
        "relative flex min-h-0",
        standalone ? "size-full" : phone ? "-mx-4 -mt-4 -mb-4 h-[calc(100%+2rem)]" : "size-full",
      )}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!standalone && (
          <PageHeader
            canvas={current}
            changesOpen={changes}
            backLabel={backTo}
            onBack={() => onOpen(undefined)}
            onWidget={has(F.widgets) ? () => setSheet("widget") : undefined}
            onChanges={() => setChanges((o) => !o)}
            onMore={(button) => {
              menuFrom.current = button
              setSheet(sheet === "options" ? "" : "options")
            }}
          />
        )}
        {!standalone && record.foreign && (
          <ForeignBand
            onTrust={() =>
              patch(record, { foreign: false }, `${record.title} can use its tools now`)
            }
          />
        )}
        {!standalone && galleryUpdate && !pointing && (
          <GalleryBand
            latest={galleryUpdate.latest}
            needs={galleryUpdate.needs}
            busy={busy || Boolean(record.build)}
            onUpdate={() =>
              host &&
              write(
                () => updateFromGallery(host, record.id),
                `${record.title} is on version ${galleryUpdate.latest}`,
              )
            }
          />
        )}
        {!standalone && pointing && <PointBand onCancel={() => setPointing(false)} />}
        {!standalone && libraries && !pointing && (
          <p className="border-b border-border px-4 py-2 text-[13px] text-muted-foreground">
            {libraries}
          </p>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {page?.version ? (
            <CanvasFrame
              key={`${page.id}:${page.version}`}
              host={host}
              page={page}
              pointing={pointing}
              onPoint={(p) => {
                setPointing(false)
                setPoint(p)
                setChanges(true)
              }}
              onConsent={askConsent}
              className="m-loaded flex-1"
            />
          ) : record.version && !page ? (
            <CanvasPageSkeleton label="Reading the canvas…" />
          ) : (
            <NoPage build={current.build} />
          )}
        </div>
      </div>
      {!standalone && changes && (
        <ChangesPanel
          canvas={current}
          botName={bot.name}
          versions={versions}
          note={note}
          onClose={() => setChanges(false)}
          onApprove={() => approve(record)}
          onStop={() => stop(record)}
          onRestore={(v) => restore(record, v)}
          box={
            <ChangeBox
              value={change}
              onChange={setChange}
              onSend={sendChange}
              planning={current.build?.phase === "waiting"}
              pointAt={point?.label}
              onPoint={
                record.version
                  ? () => {
                      setPointing(true)
                      if (phone) setChanges(false)
                    }
                  : undefined
              }
              onUnpoint={() => setPoint(undefined)}
            />
          }
        />
      )}
    </div>
  )

  const body = !host ? null : open && !record && !gone ? null : canvasPage || home

  // --- sheets -------------------------------------------------------------------------------
  const widgetSize = size ?? current?.widget?.size ?? WIDGET_DEFAULT_SIZE
  // Every tool it declares, every grant given (a read allowed through its ask included) and, for a
  // page that asks before it reads, the four reads: each can be turned off where it was turned on.
  const toolNames = [
    ...new Set([
      ...(page?.tools ?? []),
      ...(page?.grants ?? []).map((g) => g.tool),
      ...(record?.foreign ? CANVAS_READS.map(hostGrant) : []),
    ]),
  ]
  const tools: ToolView[] = toolNames.map((tool) => {
    const allowed = page?.grants.find((g) => g.tool === tool)?.allowed ?? false
    const what = grantAction(tool)
    return {
      id: tool,
      name: grantWords(tool),
      what: what.charAt(0).toUpperCase() + what.slice(1),
      allowed,
    }
  })
  const native = canPinCanvasWidget()
  const settingsOf = record &&
    current && {
      canvas: current,
      botName: bot.name,
      onMark: has(F.mark) ? (mark: string) => patch(record, { mark }) : undefined,
      vault: has(F.vault) ? record.vault : undefined,
      onVault: (on: boolean) =>
        patch(record, { vault: on }, on ? "Backed up to the wiki" : "No longer backed up"),
      tools,
      onTool: (tool: string, allowed: boolean) => allowTool(record, tool, allowed),
      withData,
      onWithData: setWithData,
      onExport: has(F.transfer) ? () => exportIt(record) : undefined,
    }

  const over = (
    <>
      <Presence>
        {sheet === "make" && (
          <MakeSheet
            key="make"
            botName={bot.name}
            value={make}
            onChange={setMake}
            starters={STARTERS}
            files={[]}
            busy={busy}
            onMake={() => makeIt(make)}
            onClose={() => setSheet("")}
          />
        )}
        {sheet === "widget" && record && current && host && (
          <WidgetSheet
            key="widget"
            canvas={current}
            preview={
              current.widget ? (
                <WidgetFace size={widgetSize}>
                  <HostPicture
                    host={host}
                    id={record.id}
                    size={widgetSize}
                    mode={mode}
                    stamp={pictureStamp(record.version, record.widget?.refreshMinutes, now, stamp)}
                    title={record.title}
                  />
                </WidgetFace>
              ) : undefined
            }
            size={widgetSize}
            onSize={setSize}
            mode={mode}
            onMode={setMode}
            refresh={current.widget?.refresh ?? WIDGET_DEFAULT_REFRESH_MINUTES}
            onRefresh={(minutes) => patch(record, { widget_refresh_minutes: minutes })}
            onBoard={onBoard(record.id)}
            onToggleBoard={(on) => toggleBoard(record, on)}
            native={native}
            onHome={() => pin(record, widgetSize)}
            onRefreshNow={() =>
              void write(async () => {
                await refreshWidget(host, record.id)
                setStamp((n) => n + 1)
              }, "Drawn again")
            }
            onRemove={() =>
              void write(
                () => askChange(host, record, "Remove the widget from this canvas."),
                "Removing the widget is a change. The plan waits for your OK.",
              ).then((ok) => ok && setSheet(""))
            }
            ask={widgetAsk}
            onAsk={setWidgetAsk}
            onMake={() => askWidget(record, widgetAsk.trim())}
            onClose={() => {
              setSheet("")
              setSize(null)
            }}
          />
        )}
        {sheet === "newwidget" && (
          <NewWidgetSheet
            key="newwidget"
            botName={bot.name}
            busy={busy}
            value={widgetAsk}
            onChange={setWidgetAsk}
            on={newOn}
            onOn={setNewOn}
            without={mine.filter((c) => !c.widget && !c.archived && c.version > 0 && !c.build)}
            onMake={makeWidget}
            onClose={() => setSheet("")}
          />
        )}
        {sheet === "options" && record && current && (
          <CanvasMenu
            key="options"
            canvas={current}
            anchor={menuFrom}
            settings={Boolean(settingsOf && hasSettings(settingsOf))}
            onWidget={has(F.widgets) ? () => setSheet("widget") : undefined}
            onPin={() => {
              setSheet("")
              patch(record, { pinned: !record.pinned })
            }}
            onSettings={() => setSheet("settings")}
            onHomeShortcut={
              canPinCanvas()
                ? () => {
                    setSheet("")
                    pinShortcut(record)
                  }
                : undefined
            }
            onHome={
              native
                ? () => {
                    setSheet("")
                    pin(record, widgetSize)
                  }
                : undefined
            }
            onArchive={() => {
              patch(
                record,
                { archived: !record.archived },
                record.archived ? "Put back" : "Archived",
              )
              setSheet("")
            }}
            onDelete={() => setSheet("delete")}
            onClose={() => setSheet("")}
          />
        )}
        {sheet === "settings" && settingsOf && (
          <SettingsSheet key="settings" {...settingsOf} onClose={() => setSheet("")} />
        )}
        {sheet === "delete" && record && current && (
          <DeleteSheet
            key="delete"
            canvas={current}
            onDelete={() => removeIt(record)}
            onKeep={() => setSheet("")}
          />
        )}
        {sheet === "gallery" && (
          <GallerySheet
            key="gallery"
            items={gallery.items ?? []}
            installed={installed}
            onInstall={install}
            onImport={has(F.transfer) ? () => importer.current?.click() : undefined}
            note={gallery.note ?? (gallery.items ? undefined : "Opening the Gallery…")}
            onClose={() => setSheet("")}
          />
        )}
        {consent && (
          <PageSheet key="consent" title="Allow this tool?" onClose={() => answerConsent(false)}>
            <p className="text-[15px]">
              {record?.title ?? "This page"} wants to {grantAction(consent.tool)}. It keeps this
              until you turn it off in its options.
            </p>
            <div className="flex gap-2">
              <PillButton size={44} dark className="flex-1" onClick={() => answerConsent(true)}>
                Allow
              </PillButton>
              <PillButton size={44} className="flex-1" onClick={() => answerConsent(false)}>
                Not now
              </PillButton>
            </div>
          </PageSheet>
        )}
        {startPlus && (
          <CanvasStartSheet
            key="start"
            ideas={STARTERS}
            onFiles={() => {
              setStartPlus(false)
              startFileInput.current?.click()
            }}
            onIdea={(s) => {
              setAsk(s)
              setStartPlus(false)
            }}
            onClose={() => setStartPlus(false)}
          />
        )}
      </Presence>
      <input
        ref={startFileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])]
          e.target.value = ""
          if (picked.length) setStartFiles((all) => [...all, ...picked])
        }}
      />
      <input
        ref={importer}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) importFile(file)
        }}
      />
    </>
  )

  const startFromBox = () => {
    const words = ask.trim()
    if (!words) return
    if (startChoice === "widget")
      makeIt(`${words}. ${WIDGET_CREATE_PROMPT}`, `${bot.name} is planning it, with its widget`)
    else makeIt(words)
    setStartFiles([])
  }

  const loadingCanvas = host && offered && !read.list && !read.failed
  const dock =
    !record && host && offered && (read.list?.length || loadingCanvas) ? (
      <div
        aria-disabled={loadingCanvas || undefined}
        className={loadingCanvas ? "pointer-events-none opacity-55" : undefined}
      >
        <StartBox
          choices={startChoices}
          value={startChoice}
          onChoice={setStartChoice}
          text={ask}
          onText={setAsk}
          onSend={startFromBox}
          placeholder={
            startChoice === "widget" ? "What should the widget show?" : "Make something…"
          }
          label={startChoice === "widget" ? "Start a widget" : "Make something…"}
          files={startFiles.map((f, i) => ({
            name: f.name,
            onRemove: () => setStartFiles((all) => all.filter((_, j) => j !== i)),
          }))}
          before={
            <button
              type="button"
              aria-label="Add files"
              aria-haspopup="dialog"
              aria-expanded={startPlus || undefined}
              onClick={() => setStartPlus(true)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <PlusIcon className="size-5" />
            </button>
          }
          after={(typed) => <StartSend typed={typed} />}
        />
      </div>
    ) : undefined

  return {
    body,
    over,
    dock,
    wide: (record ? "fill" : "scroll") as "fill" | "scroll",
    /** Canvases whose plan waits on the person, for the sidebar's line. */
    needs: waiting.length,
    /** Canvases being built. */
    working: building.length,
  }
}

// --- reading the host -----------------------------------------------------------------------------

/** The open canvas, read on its own: its page and its builds, newest first. */
interface Opened {
  page?: HostPage
  lane: HostLaneRow[]
}

/** What each host last said, so coming back to Canvas draws at once. */
const heldByHost: ListCache<HostCanvas, Opened> = new Map()

/** What the launcher's picker was last told per bot, and each pinned widget per canvas. */
const toldPicker = new Map<string, string>()
const toldWidget = new Map<string, string>()

/**
 * Hands a bot's canvases to the Android launcher: the picker's list, and each pinned widget's title
 * and refresh, so a change made on another device reaches them too. Only what changed since the
 * last round crosses the bridge.
 */
function tellLauncher(owner: WidgetBot, list: HostCanvas[]) {
  const widgets = list.filter((c) => c.widget)
  const picker = JSON.stringify([owner, widgets.map((c) => [c.id, c.title, c.archived, c.widget])])
  if (toldPicker.get(owner.id) !== picker) {
    toldPicker.set(owner.id, picker)
    void syncCanvasWidgetCatalog(owner, list)
  }
  for (const c of widgets) {
    const refreshMinutes = c.widget!.refreshMinutes
    const said = `${c.title}\n${refreshMinutes}`
    if (toldWidget.get(c.id) === said) continue
    toldWidget.set(c.id, said)
    void syncCanvasWidgetConfig(c.id, { title: c.title, refreshMinutes })
  }
}

/** The open canvas's page, read again only when its version or trust moved, and its builds. */
async function readOpened(
  host: HostConnection,
  record: HostCanvas,
  had: Opened | undefined,
  signal: AbortSignal,
): Promise<Opened> {
  const fresh =
    had?.page && had.page.version === record.version && had.page.foreign === record.foreign
  const [page, lane] = await Promise.all([
    fresh ? had.page : readCanvas(host, record.id, signal),
    readBuilds(host, record.id, signal).catch(() => had?.lane ?? []),
  ])
  return { page, lane }
}

/**
 * The bot's canvases, read while Canvas shows: once a minute, and every few seconds while one is
 * building (`screens/host-list.ts`). The open canvas's page and builds are read with the list, at
 * once when it opens, and on their own: a page that won't read leaves the list as read. Each round
 * also brings the board's tiles and the launcher up to date.
 */
function useCanvases(
  host: HostConnection | undefined,
  onScreen: boolean,
  open: string | undefined,
  owner: WidgetBot,
) {
  const { held, set, reread } = useHostList<HostCanvas, Opened>(host, heldByHost, {
    onScreen,
    open,
    busy: (h) => (h?.items ?? []).some((c) => isWorking(c.build)),
    step: async (h, was, stop) => {
      const signal = AbortSignal.any([stop, AbortSignal.timeout(READ_TIMEOUT_MS)])
      const list = await listCanvases(h, signal)
      syncBoard(owner.id, list)
      tellLauncher(owner, list)
      const record = open ? list.find((c) => c.id === open) : undefined
      const opened = record
        ? await readOpened(h, record, was?.details[record.id], signal).catch(() => undefined)
        : undefined
      return (now) => ({
        ...now,
        items: list,
        failed: false,
        // Only the open canvas is held on its own; one closed is read afresh when it opens again.
        details: record && opened ? { [record.id]: opened } : record ? now.details : {},
        unread: record && !opened ? [record.id] : [],
      })
    },
    readOne: async (h, id, signal) => {
      const was = heldByHost.get(`${h.baseUrl}\n${h.apiKey}`)
      const record = was?.items?.find((c) => c.id === id)
      return record
        ? readOpened(h, record, was?.details[id], signal)
        : { page: await readCanvas(h, id, signal), lane: [] }
    },
  })
  const opened = open ? held?.details[open] : undefined
  const change = (id: string, f: (o: Opened) => Opened) =>
    set((was) => {
      const o = was.details[id]
      return o ? { ...was, details: { ...was.details, [id]: f(o) } } : was
    })
  return {
    list: held?.items,
    page: opened?.page,
    lane: opened?.lane ?? [],
    failed: Boolean(held?.failed),
    reread,
    /** A record as the host just answered with it. */
    put: (c: HostCanvas) =>
      set((was) => ({
        ...was,
        items: was.items?.some((x) => x.id === c.id)
          ? was.items.map((x) => (x.id === c.id ? { ...x, ...c } : x))
          : [c, ...(was.items ?? [])],
      })),
    /** A page as the host just answered with it, such as a version brought back. */
    putPage: (p: HostPage) =>
      set((was) => ({
        ...was,
        details: { ...was.details, [p.id]: { lane: was.details[p.id]?.lane ?? [], page: p } },
      })),
    setGrants: (id: string, grants: CanvasGrant[]) =>
      change(id, (o) => (o.page ? { ...o, page: { ...o.page, grants } } : o)),
    drop: (id: string) => set((was) => ({ ...was, items: was.items?.filter((c) => c.id !== id) })),
  }
}
