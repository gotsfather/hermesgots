import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { useLiveQuery } from "dexie-react-hooks"
import {
  CircleAlertIcon,
  CrosshairIcon,
  FrameIcon,
  ImportIcon,
  LayoutGridIcon,
  PencilIcon,
  PinIcon,
  Trash2Icon,
} from "lucide-react"
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router"

import { ChatBody } from "@/chat-next/chat-body"
import { BackButton } from "@/components/back-button"
import {
  CanvasConsentDialog,
  CanvasOptions,
  ForeignBanner,
  useCanvasConsent,
} from "@/components/canvas-consent"
import { CanvasGallery } from "@/components/canvas-gallery"
import { Bot } from "@/components/bot"
import { importNote } from "@/lib/canvas-transfer"
import { CanvasMark } from "@/components/canvas-mark"
import { EmptyPane } from "@/components/empty-pane"
import { Refusal } from "@/components/banner"
import { CanvasPointsProvider, type CanvasPoints } from "@/components/chat/canvas-points"
import { BarMenu, archiveItem, pinItem } from "@/components/chat/bar-menu"
import { ChatHeader } from "@/components/chat/chat-header"
import { useChatSurface } from "@/components/chat/chat-actions"
import { BotPicker } from "@/components/chat/bot-picker"
import { Composer } from "@/components/chat/composer"
import { PreviewerProvider } from "@/components/chat/previewer"
import { UsageSheet } from "@/components/chat/usage-sheet"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { UnreadDot } from "@/components/unread-dot"
import { acknowledgeRead } from "@/lib/read-state"
import { useReadPoint } from "@/lib/read-point"
import { hasNews } from "@/lib/session-work"
import { setBackGuard } from "@/lib/native"
import { plainPress, depth, useNav } from "@/lib/nav"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { failed, type RefusalHold } from "@/lib/refusal"
import { GalleryUpdateBanner } from "@/components/canvas-update"
import { quietly } from "@/lib/report"
import { useRefusal, useSaidRefusal } from "@/lib/use-refusal"
import { useSectionBot } from "@/lib/use-section-bot"
import { awayLine } from "@/lib/away"
import { barLine } from "@/lib/bar-line"
import { hostAnswered } from "@/lib/hermes"
import { bridgeHandler, foreignOpen, pointWatch } from "@/lib/canvas-bridge"
import { openCanvas, useCanvasOpened } from "@/lib/canvas-open"
import { canvasCss, canvasCssKey } from "@/lib/canvas-css"
import {
  canvasDocument,
  canvasLibraryPlan,
  readScroll,
  themeTokens,
  type CanvasLibrarySource,
  type CanvasMode,
} from "@/lib/canvas-document"
import { librarySource, loadLibraries } from "@/lib/canvas-library-sources"
import { keepPoint, takePoint } from "@/lib/canvas-point-pick"
import {
  approveBuild,
  callCanvasCall,
  canvasReader,
  deleteCanvas,
  grantCanvasTool,
  hasVersion,
  importCanvasFile,
  refreshCanvas,
  refreshCanvases,
  startCanvas,
  stopBuild,
  readCanvasVersion,
  restoreCanvas,
  updateCanvas,
  useCanvas,
  useCanvasBuilds,
  useCanvasRecord,
  useCanvases,
  writeCanvasData,
  type Canvas,
  type CanvasChanges,
} from "@/lib/canvases"
import {
  db,
  listEnabledProfiles,
  saveChatFilter,
  type Attachment,
  type Profile,
} from "@/lib/db"
import { MAX_ATTACHMENTS } from "@/lib/attachment-caps"
import { serverConfig } from "@/lib/connection"
import { usePluginFeature, usePluginFeatureOn, usePluginVersion } from "@/lib/features"
import { BuildPlanCard } from "@/components/chat/session-cards"
import { Chip, ChipRow } from "@/components/chip"
import { ItemSearch } from "@/components/item-list"
import { CHATS_SEARCH_FIELD_ID, ListFoot } from "@/components/list-foot"
import { SearchField } from "@/components/search-field"
import { filterByFuzzy } from "@/lib/fuzzy"
import { prefersReducedMotion, useXLarge } from "@/lib/media"
import { itemToOpen, useCanvasPane, useSplitWide, type FeaturePane } from "@/lib/pane"
import {
  CANVAS_FILTERS,
  CANVAS_PATH,
  emptyOf,
  keepsCanvas,
} from "@/lib/canvas-list"
import { useChatFilter } from "@/lib/use-chat-filter"
import {
  CanvasBuildsLane,
  CanvasBuildsView,
  type VersionControls,
} from "@/components/canvas-builds"
import {
  endPreview,
  PREVIEW_REFUSAL,
  showPreview,
  useHoldPreview,
  usePreview,
} from "@/lib/canvas-preview"
import { HEADER_BUTTON, PAGE_BODY, COLUMN } from "@/lib/layout"
import { cn } from "@/lib/utils"
import type { CanvasPoint } from "@/lib/point-marker"
import { openExternal } from "@/lib/native"
import { useOnline } from "@/lib/online"
import { useDark } from "@/lib/theme"
import { BUILDING_ACTIVITY, formatRelative } from "@/lib/format"
import { tell } from "@/lib/tell"
import { useNow } from "@/lib/threads"

/**
 * The two Canvas routes: `/canvas` lists every bot's pages beside the prompt that makes one, and
 * `/canvas/:id` draws one page in a sandboxed frame (ADR 0114).
 */

/**
 * How the tiles are laid out: two on a phone, three from a tablet's width up and never more. A fourth
 * column at a desktop's width squeezed the line a tile has to say — and a tile is a page, so its
 * picture is the fact a reader picks by, not how many fit.
 */
const TILES = "grid grid-cols-2 gap-3 sm:grid-cols-3"

/** How many tiles a list on its way is drawn as: two rows of a phone's grid, at any width. */
const SKELETONS = 4

/**
 * The chat beside the page at a display's width: the house's 412px lane, so the page keeps at least
 * 400px of the item pane the two share (see `useSplitWide`).
 */
const CHAT_SIDE = "flex min-h-0 w-103 shrink-0 flex-col border-l"

/** `min-h-0` lets the column shrink, so the chat's body scrolls and the column does not. */
const CHAT_LANE = "flex min-h-0 flex-1 flex-col"

/** What a page that asks for no library is drawn with: nothing, and no state to wait for. */
const NO_LIBRARIES: Record<string, CanvasLibrarySource> = {}

/**
 * The flow's own open: the reader picked this canvas on Canvas's own screens. A press meant for a new
 * tab opens nothing here, since this tab stays where it is.
 */
const openedBy = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
  if (plainPress(event)) openCanvas(id)
}

/**
 * A canvas in the list: the picture its bot put on it, or its own mark, over the name and where it
 * stands. A tile rather than a row, since what a reader picks from is a page — the picture is the
 * whole of what tells two canvases apart at a glance, and where a record holds none the mark its
 * reader chose stands in, which is the same slot the sidebar's row draws it in.
 */
function CanvasTile({
  canvas,
  bot,
  now,
  unread = false,
}: {
  canvas: Canvas
  /** The bot whose plugin holds it, which the corner of its picture wears. */
  bot?: Profile
  now: number
  /** Newer than the point this device has read it to: the tile wears the app's dot. */
  unread?: boolean
}) {
  // A build the host is running is what the tile says, whatever version sits under it: the page a
  // reader would open is the one being written. A build whose plan waits for an approval is the one
  // state a reader has to answer, so it is the tile's warning.
  const building = Boolean(canvas.build)
  const waiting = Boolean(canvas.build?.wait)
  // The canvas the lane stands beside: the reader picked it here, and the tile says which one the
  // item lane is holding (ADR 0130).
  const opened = useCanvasOpened(canvas.id)
  const age = canvas.at ? formatRelative(canvas.at, now) : ""
  const line = building
    ? "Building…"
    : canvas.version > 0
      ? [bot?.name, `v${canvas.version}`, age].filter(Boolean).join(" · ")
      : BUILDING_ACTIVITY
  return (
    <Link
      to={`/canvas/${canvas.id}`}
      onClick={openedBy(canvas.id)}
      data-canvas-tile
      className="group flex min-w-0 flex-col gap-2 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <div
        data-canvas-tile-image={canvas.image ? "picture" : "mark"}
        data-canvas-tile-open={opened || undefined}
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-2xl border bg-muted/40",
          opened && "ring-2 ring-ring ring-offset-1 ring-offset-background",
        )}
      >
        {canvas.image ? (
          <img src={canvas.image} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span
            aria-hidden
            className="flex size-full items-center justify-center text-muted-foreground"
          >
            <CanvasMark mark={canvas.mark} large />
          </span>
        )}
        {/* Whose canvas this is, on the picture's corner as a list row wears it on its disc's. */}
        {bot && (
          <span
            data-canvas-tile-bot
            className="absolute bottom-1.5 left-1.5 flex size-6 items-center justify-center overflow-hidden rounded-full bg-background ring-2 ring-background"
          >
            <Bot id={bot.botId} label={bot.name} className="size-[85%]" />
          </span>
        )}
        {/* The same dot every list row wears, on the corner a reader glances at: this canvas moved
            since this device last had it on screen. */}
        {unread && <UnreadDot className="absolute top-2 right-2 ring-2 ring-background" />}
      </div>
      <div className="min-w-0 px-0.5">
        <p className="line-clamp-2 text-sm font-medium">{canvas.title}</p>
        <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <span className="truncate">{line}</span>
          {building && <Spinner className="size-3 shrink-0" />}
          {canvas.pinned && (
            <PinIcon className="size-3.5 shrink-0" aria-label="Pinned" role="img" />
          )}
          {waiting && (
            <CircleAlertIcon className="size-3.5 shrink-0 text-warning" aria-label="Waiting for you" role="img" />
          )}
        </p>
      </div>
    </Link>
  )
}

/** A tile's place, held while the list is read: the picture's box and the two lines under it. */
function CanvasTileSkeleton() {
  return (
    <li className="min-w-0" aria-hidden>
      <Skeleton className="aspect-[4/3] rounded-2xl" />
      <div className="mt-2 space-y-1.5 px-0.5">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </li>
  )
}

/**
 * The create screen's own: a prompt and the files staged with it. The composer is the app's, in its
 * plain mode — a surface that is not a chat, which takes no `/` command and asks for words of its own
 * — so the ten-file cap, the dedupe, the refusal sentences, the tiles and their Remove are the ones
 * every other surface already has, rather than a second copy of them kept here (ADR 0131).
 */
export function CanvasPage() {
  const pane = useCanvasPane()
  const asked = Boolean((useLocation().state as { ask?: boolean } | null)?.ask)
  // Beside a list lane this address is the item the lane stands next to: the hero, or the canvas the
  // reader opened last. On a phone it is the list, with the hero above it (ADR 0130).
  if (!pane) return <CanvasList />
  return <CanvasHome ask={asked} />
}

/** The list kept on screen beside what it opened (see `useCanvasPane`). */
export function CanvasPane({ pane }: { pane: FeaturePane }) {
  return <CanvasList pane={pane} />
}

/**
 * The item lane's own screen at `/canvas`: the create hero, where that is what the reader pressed
 * for, and otherwise the canvas they opened last. It stands in the lane rather than in the 412px the
 * list has, because a prompt is a form and a form squeezed into a list's width is one nobody types
 * in — the same rule Research's own item lane keeps.
 */
function CanvasHome({ ask }: { ask?: boolean }) {
  const { canvases, loaded } = useCanvases()
  if (!loaded) return null
  if (!ask) {
    const first = itemToOpen(
      "canvas",
      canvases.map((canvas) => canvas.id),
    )
    if (first) return <Navigate to={`/canvas/${first}`} replace />
  }
  return (
    <div
      data-canvas-create
      className={cn(
        PAGE_BODY,
        "flex min-h-0 flex-1 flex-col overflow-y-auto pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] md:pt-10",
      )}
    >
      <CanvasCreate />
    </div>
  )
}

/**
 * The screen's one form: a prompt, the bot that answers it and the files staged with it. The composer
 * is the app's, in its plain mode — a surface that is not a chat, which takes no `/` command and asks
 * for words of its own — so the ten-file cap, the dedupe, the refusal sentences, the tiles and their
 * Remove are the ones every other surface already has, rather than a second copy of them kept here
 * (ADR 0131).
 *
 * One component draws it wherever it stands: above the tiles on a phone, and alone in the item lane
 * beside the list on a wider screen. It starts nothing itself beyond the canvas — the list's foot
 * only puts the caret in `fieldRef`'s field.
 */
function CanvasCreate({ fieldRef }: { fieldRef?: RefObject<HTMLTextAreaElement | null> }) {
  const navigate = useNavigate()
  const { unsupported } = useCanvases()
  const { profile, pick } = useSectionBot("canvas")
  // The host's answer about its attachments route, which decides whether a staged file is saved on
  // the host or rides the first turn inline — the same answer the composer's `+` menu asks before it
  // offers. Asked before a bot is read, `undefined` is no connection rather than a hook out of order.
  const filesFeature = usePluginFeature(profile, "attachments")
  const blocked = profile ? unsupported[profile.id] : undefined
  const [starting, setStarting] = useState(false)

  /**
   * A start, as the composer sends one: the words it holds and the files it staged. It clears its
   * own field with the send, and hands both back if this promise is refused — which is why a host
   * that didn't answer is thrown on rather than swallowed, so nothing the reader typed or picked is
   * lost before its own sentence has been said.
   */
  const create = async (text: string, attachments: Attachment[]) => {
    if (!profile || !text.trim() || starting) return
    setStarting(true)
    try {
      const started = await startCanvas(profile, text.trim(), {
        choice: profile.modelChoice,
        attachments,
        uploads: filesFeature === "yes",
      })
      // The canvas's own address, not its chat's: the preview decides which screen a canvas opens on
      // (a phone sends a canvas with no version to its chat from there), so only one screen owns that
      // rule (ADR 0130). A start is the flow's open too (ADR 0151).
      openCanvas(started.id)
      navigate(`/canvas/${started.id}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-center text-2xl font-semibold tracking-tight md:text-3xl">
          What should it be?
        </h2>
        {profile && (
          <div>
            <BotPicker profile={profile} onPick={(bot) => pick(bot.id)} />
          </div>
        )}
        <Composer
          plain
          files
          maxAttachments={MAX_ATTACHMENTS}
          fieldLabel="What the canvas should be"
          sendLabel="Make it"
          placeholder="A tip calculator for a restaurant bill, in the app's own colours"
          connection={serverConfig(profile)}
          filesFeature={filesFeature}
          imagesAvailable={profile?.imageInput !== false}
          busy={false}
          disabled={starting}
          onSend={create}
          onQueue={create}
          onStop={() => false}
          {...(fieldRef ? { fieldRef } : {})}
        />
        {blocked && <p className="text-sm text-muted-foreground">{blocked}</p>}
      </section>
    </>
  )
}

/**
 * Every canvas, as tiles: the pictures a reader picks from, narrowed by the bar's pills and one
 * search field. On a phone the hero that makes one stands above them; beside a list lane it is the
 * item lane's, so this draws the tiles alone.
 */
function CanvasList({ pane }: { pane?: FeaturePane }) {
  const navigate = useNavigate()
  const { canvases, loaded, unsupported } = useCanvases()
  const { profile } = useSectionBot("canvas")
  const now = useNow()
  const readPoint = useReadPoint()
  const [starting, setStarting] = useState(false)
  // Every bot's canvases are one list, so each tile names its own bot: the corner's face and the
  // name on its line are the record's, never the section picker's.
  const profiles = useLiveQuery(
    async () => new Map((await listEnabledProfiles()).map((bot) => [bot.id, bot])),
    [],
  )
  // The pill this device keeps for this list, read against the pills it draws (ADR 0193).
  const pill = useChatFilter(CANVAS_PATH, CANVAS_FILTERS)
  const kept = canvases.filter((canvas) => keepsCanvas(pill, canvas))
  // From the laptop width up the list has room for the field in its bar, and the screen draws none of
  // its own above the rows then: one field at each width (ADR 0145). The foot's circle opens the same
  // field, so while it stands the one above the rows is laid down and the two are never both there.
  const wide = useXLarge()
  const [search, setSearch] = useState("")
  const [footSearch, setFootSearch] = useState(false)
  const shown = filterByFuzzy(kept, search, (canvas) => [
    canvas.title,
    profiles?.get(canvas.profileId)?.name,
  ])
  // The pill narrows first and the words narrow what it kept, so a pill that holds nothing says its
  // own sentence and a pill whose tiles the words miss says the search's.
  const empty =
    kept.length === 0 ? emptyOf(pill) : shown.length === 0 ? "No canvases match." : null
  const importable = usePluginFeatureOn(profile, "canvas_transfer")
  const browsable = usePluginFeatureOn(profile, "canvas_gallery")
  const [gallery, setGallery] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const blocked = profile ? unsupported[profile.id] : undefined

  const importHold = useRefusal(profile?.id)

  // The hero is the screen's one form, so the foot's New starts nothing of its own: on a phone it
  // puts the reader in front of the prompt and the caret in it, and beside a list lane — where the
  // hero is the item lane's — it asks that lane for it (Research's own pattern).
  const hero = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const startHere = () => {
    if (pane) return void navigate(CANVAS_PATH, { replace: true, state: { ask: true } })
    hero.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    })
    field.current?.focus()
  }

  /** A canvas read from a file the reader picked, made on the section's bot (`canvas_transfer`). */
  const bring = async (file: File | undefined) => {
    if (!profile || !file || starting) return
    setStarting(true)
    let made: Awaited<ReturnType<typeof importCanvasFile>> | undefined
    try {
      await importHold.write("import the canvas", async () => {
        made = await importCanvasFile(profile, file)
      })
    } finally {
      setStarting(false)
      if (picker.current) picker.current.value = ""
    }
    if (!made) return
    const note = importNote(made.unmetTools)
    if (note) tell.info(note)
    arrived(made.canvas.id)
  }

  const arrived = (id: string) => {
    openCanvas(id)
    navigate(`/canvas/${id}`)
  }

  return (
    <div data-canvas-list className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ChatHeader
        pinned
        heading
        title="Canvas"
        lab
        below={
          // The pills stand under the title at every width, pinned with it, so a long list is
          // filtered without scrolling back up to reach them (ADR 0145, 0193). From the laptop width
          // up the field stands above them, in the slot a bot's chat list puts it in.
          <div className="flex flex-col gap-2">
            {wide && (
              <SearchField
                id={CHATS_SEARCH_FIELD_ID}
                value={search}
                onChange={setSearch}
                label="Search canvases"
              />
            )}
            <ChipRow label="Filter canvases">
              {CANVAS_FILTERS.map(({ key, label }) => (
                <Chip
                  key={key}
                  active={pill === key}
                  onClick={() =>
                    void saveChatFilter(CANVAS_PATH, key).catch(quietly("Saving the filter"))
                  }
                >
                  {label}
                </Chip>
              ))}
            </ChipRow>
          </div>
        }
        actions={
          <>
            {importable && (
              <input
                ref={picker}
                type="file"
                accept=".json,application/json"
                hidden
                data-canvas-import-file
                onChange={(event) => void bring(event.target.files?.[0])}
              />
            )}
            {/* One door rather than one per action: Gallery and Import are rows of the bar's `…`,
                each offered only where the host advertises the route it takes (ADR 0196). */}
            {(browsable || importable) && (
              <BarMenu
                label="Canvas options"
                above={[
                  ...(browsable
                    ? [
                        {
                          id: "gallery",
                          label: "Gallery",
                          icon: LayoutGridIcon,
                          onSelect: () => setGallery(true),
                        },
                      ]
                    : []),
                  ...(importable
                    ? [
                        {
                          id: "import",
                          label: "Import a canvas",
                          icon: ImportIcon,
                          onSelect: () => picker.current?.click(),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </>
        }
      />
      {gallery && profile && (
        <CanvasGallery
          onClose={() => setGallery(false)}
          profile={profile}
          onInstalled={(made) => {
            setGallery(false)
            arrived(made.id)
          }}
        />
      )}

      <div
        className={cn(
          PAGE_BODY,
          "flex flex-col gap-8 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] md:pt-10",
        )}
      >
        {!pane && (
          <>
            <div ref={hero}>
              <CanvasCreate fieldRef={field} />
            </div>
            <Refusal hold={importHold} />
          </>
        )}

        <section className="flex flex-col gap-4">
          {/* Below the laptop width the field stands above the rows, under the hero: the bar has no
              room for it there, and the foot's circle is the same field one press away. */}
          {!wide && canvases.length > 0 && !footSearch && (
            <ItemSearch value={search} onChange={setSearch} label="Search canvases" />
          )}
          {/* A pill that keeps nothing says its own sentence, so a reader can tell a list that is
              empty from one their filter emptied. A record still on its way says so instead. */}
          {shown.length === 0 && !blocked &&
            (loaded ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
            ) : (
              // A list still being read is drawn as the tiles it will hold rather than as a word:
              // the screen is the same shape a moment later, so nothing jumps when they land.
              <>
                <p className="sr-only">{LOADING}</p>
                <ul className={TILES} aria-hidden>
                  {Array.from({ length: SKELETONS }, (_, index) => (
                    <CanvasTileSkeleton key={index} />
                  ))}
                </ul>
              </>
            ))}
          {shown.length > 0 && (
            <ul className={TILES} aria-label="Canvases">
              {shown.map((canvas) => (
                <li key={canvas.id} className="min-w-0">
                  <CanvasTile
                    canvas={canvas}
                    bot={profiles?.get(canvas.profileId)}
                    now={now}
                    unread={hasNews(canvas.at, readPoint(canvas.id))}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ListFoot
        searchable={!wide}
        query={search}
        onQueryChange={setSearch}
        searchOpen={footSearch}
        onSearchOpenChange={setFootSearch}
        searchLabel="Search canvases"
        onNew={startHere}
        newLabel="New canvas"
      />
    </div>
  )
}

/**
 * Where the page was last left: the preview is unmounted while the reader is on the edit screen, so
 * the position has to outlive the screen that heard it (ADR 0130). One canvas is on screen at a
 * time, so one slot is the whole of it — the id it belongs to and the position it was left at.
 * Module-level for that reason alone.
 */
let leftAt = { id: "", at: 0 }

/** Where the page of `id` was left, which is no position for a canvas this slot isn't holding. */
const scrollOf = (id: string) => (leftAt.id === id ? leftAt.at : 0)

/** The words both screens use for a canvas no bot holds any more. */
const GONE = "This canvas is gone. Its bot doesn't hold one by that name."

/**
 * What the reader is told when the canvas they were on was named by no one: another device deleted
 * it. It names no canvas, since the record it is about has just left the store.
 */
const ELSEWHERE = "This canvas was deleted on another device."

/** What both screens say of a canvas whose page isn't here and whose bot can't be asked for it. */
const APART = "This canvas isn't on this device, and its bot isn't answering."

/** The line both screens draw while nothing of the canvas can be drawn yet. */
const LOADING = "Loading…"

/**
 * The head's small word for a read that has been out long enough to mean it: a dot and "Syncing", in
 * the line's own way of saying its other facts, and no spinner — the page under it was drawn from
 * this device's copy, so nothing here is busy, and a turning mark over a finished page claims more
 * than it knows. The store keeps the delay and whether it is owed, so mounting this is the whole of
 * the news: a read that answers at once never gets it mounted.
 */
function ReadingMark() {
  return (
    <>
      <span aria-hidden>·</span>
      <span data-canvas-reading role="status" className="shrink-0">
        Syncing
      </span>
    </>
  )
}

/**
 * What both a canvas's screens say of a host this device can't reach, read one way for both: a device
 * with no network can't reach the host either, and is told so in its own words (ADR 0071) rather than
 * being told its bot is down.
 */
function useAway(away: boolean) {
  const online = useOnline()
  const awayNow = away || !online
  return { awayNow, online, words: awayLine(awayNow, online) }
}

/**
 * Leaves a canvas another device deleted, from either screen (G5): a sweep answered without it, the
 * store called it gone and said why, and the screen that had it drawn lands on the Canvas list with
 * one toast. Once per canvas — the sweeps that follow say nothing more — and only for a canvas this
 * screen really drew, so a stale address that never had anything here says its GONE line instead,
 * and a canvas the reader deleted from its own options leaves by that path's own words.
 */
function useLeftElsewhere(id: string, canvas: Canvas | undefined, elsewhere: boolean) {
  const navigate = useNavigate()
  // The canvas this screen was drawing, and the one it has already left: ids rather than flags, so
  // the same screens opening another canvas don't carry this one's departure with them.
  const drawing = useRef("")
  const left = useRef("")
  useEffect(() => {
    if (canvas) drawing.current = id
  }, [canvas, id])
  useEffect(() => {
    if (!elsewhere || drawing.current !== id || left.current === id) return
    left.current = id
    tell.info(ELSEWHERE)
    // A replacement, never a step: back would return to a canvas no bot holds.
    void navigate("/canvas", { replace: true })
  }, [id, elsewhere, navigate])
}

/**
 * What both of a canvas's screens answer through its options: the reader's answers about the tools a
 * version declared, the canvas's own record, and its removal. One home for the three, so the preview
 * and the chat that is a phone's only screen of a canvas with no version cannot answer them
 * differently — and one place that says what a refusal looks like and where deleting leaves.
 */
function useCanvasManagement(id: string, hold: RefusalHold) {
  const navigate = useNavigate()

  /**
   * The reader's answer about a tool is kept on the host, and the host's canvas replaces the copy
   * the screen draws. A grant that couldn't be posted answers no — the page's own promise hears the
   * refusal rather than being retried on a permission the host never recorded. A host that answered
   * and refused said why (a version rewritten while the dialog was up no longer declares the tool),
   * and those words are held over the page; only a host that never landed answers no in silence.
   */
  const grant = async (tool: string, allow: boolean) => {
    try {
      await grantCanvasTool(id, tool, allow)
      return allow
    } catch (failure) {
      if (!hostAnswered(failure)) return false
      hold.refuse(failed(failure, "Couldn't allow that tool."))
      throw failure
    }
  }

  const update = async (changes: CanvasChanges) => {
    // A host that never answered already said so in `withHost`'s words; a refusal is this call's.
    // Either way it is thrown on, so the sheet keeps what was typed rather than closing on nothing.
    try {
      await updateCanvas(id, changes)
    } catch (failure) {
      if (hostAnswered(failure)) hold.refuse(failed(failure, "Couldn't change the canvas."))
      throw failure
    }
  }

  const remove = async () => {
    await deleteCanvas(id)
    tell.success("Canvas deleted.")
    // The canvas is gone, so the list is where the reader lands — from either screen, and in this
    // entry's place: stepping back would draw the canvas that was just deleted.
    void navigate("/canvas", { replace: true })
  }

  return { grant, update, remove }
}

/**
 * The head both canvas screens wear (ADR 0130). A title the record hasn't answered for yet is still
 * "Canvas", since the address may name one this device hasn't read.
 *
 * What leads the row is how the reader arrived, and that one rule holds on both screens, decided
 * here rather than by either of them. At the app's own entry nothing stands behind the screen — an
 * address a browser opened, a sidebar row, a pinned canvas — so the head leads with the drawer the
 * sidebar is collapsed into (the header draws it itself, and a wide screen, where the sidebar stands,
 * leads with nothing), and a device's back press is the app's, which arms its exit. A screen the
 * list opened leads back to it, and that press steps there too. The `Preview` / `Edit` corner is the
 * way to the canvas's other screen, not the way out of this one, so it never decides the left.
 */
function CanvasHead({
  canvas,
  profile,
  away,
  online,
  reading,
  missing,
  optionsOpen,
  onOpenOptions,
  leaveLabel,
  onLeave,
  actions,
}: {
  canvas: Canvas | undefined
  profile: Profile | undefined
  /** The host could not be reached: the line is that sentence, and nothing else (G5). */
  away: boolean
  /** The device has a network, which is what tells a dead host from a dead device. */
  online: boolean
  /** Whether a read for this canvas is out, from `useCanvas` or `useCanvasRecord`. */
  reading: boolean
  /** Whether the canvas is one no bot holds, where there is nothing left to read. */
  missing: boolean
  /** Whether the canvas's options are on screen, which the title's control says it opens. */
  optionsOpen: boolean
  /** The title's press: the options' only door, on either screen (ADR 0130). */
  onOpenOptions: () => void
  /**
   * The screen's leading control, where it has one: the words it is called by and the step it takes.
   * A caller that leaves them out leads with the drawer, which is the app's own entry — nothing
   * stands behind the screen, so the back press is the app's too.
   */
  leaveLabel?: string
  onLeave?: () => void
  actions: ReactNode
}) {
  const leadsBack = onLeave !== undefined
  // A mark for a read that is genuinely slow: a canvas that is gone has nothing to read, and a bot
  // that is away already says so in its own words.
  const marked = reading && !missing && !away
  const said = profile || hasVersion(canvas) || marked
  const line = barLine({
    away,
    online,
    rest: said ? (
      <>
        {profile && <span className="truncate">{profile.name}</span>}
        {/* The first version is what makes there be a page, so it is also what the line can name. */}
        {hasVersion(canvas) ? (
          <>
            <span aria-hidden>·</span>
            <span className="shrink-0">v{canvas?.version}</span>
          </>
        ) : null}
        {/* A read over a page this device's copy already drew is no reason to say the canvas is
            loading: it is a quiet mark in the line, shown only once the read has been out long
            enough to mean it. */}
        {marked ? <ReadingMark /> : null}
      </>
    ) : undefined,
  })
  return (
    <ChatHeader
      className="relative pb-2"
      leading={
        leadsBack ? <BackButton label={leaveLabel ?? "All canvases"} onClick={onLeave} /> : undefined
      }
      // The subtitle's away sentence stays outside the control: a live region inside a button
      // becomes part of its name.
      onTitlePress={canvas ? onOpenOptions : undefined}
      title={
        canvas ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={optionsOpen}
            data-canvas-options-open
            // The press is the block's (`onTitlePress`), and the block is what a thumb is given; this
            // button is what a reader, a tab stop and a keyboard activate, and its own presses bubble.
            // It hugs its words, so the line under it begins where they end.
            className="flex w-full min-w-0 items-center text-left outline-none"
          >
            <span className="min-w-0 truncate">{canvas.title}</span>
          </button>
        ) : (
          "Canvas"
        )
      }
      // The canvas's line is asked of the bar's one rule (ADR 0196): away first, then the name,
      // version and quiet read mark this screen says when nothing is live. A node, because words
      // alone cannot carry the three parts; the rule's away arm is still the bar's, not a copy.
      line={line}
      heading
      actions={actions}
    />
  )
}

type DrawnPage = { document?: string; error?: string } | null

/** The bar over a canvas's page: what it is drawing apart from the page itself, and its actions. */
function PageBar({ children, ...rest }: ComponentProps<"div">) {
  return (
    <div
      {...rest}
      className="mb-2 flex items-center gap-2 rounded-xl border bg-muted/60 py-1.5 pr-1.5 pl-3 text-sm"
    >
      {children}
    </div>
  )
}

/** A page bar's action, at the 44px a touch target keeps. */
const BAR_BUTTON = "h-11 rounded-lg"

function CanvasPagePane({
  canvas,
  drawn,
  escaped,
  banner,
  missing,
  awayNow,
  loaded,
  html,
  frameKey,
  frameAgain,
  shownDocument,
  frame,
  onFrameLoad,
  onCancelPick,
  previewing,
  onTrust,
  trustHold,
  gallery,
}: {
  /** A kept version drawn in the current one's place, and the bar that leads back from it. */
  previewing?: {
    version: number
    restoring: boolean
    canRestore: boolean
    onBack: () => void
    onRestore: () => void
  }
  canvas: Canvas | undefined
  drawn: DrawnPage
  escaped: boolean
  /** The address asked for a point to be picked, and this is the page it can be picked on. */
  banner: boolean
  missing: boolean
  awayNow: boolean
  loaded: boolean
  html: string | undefined
  frameKey: string
  frameAgain: boolean
  shownDocument: string
  frame: RefObject<HTMLIFrameElement | null>
  onFrameLoad: () => void
  onCancelPick: () => void
  onTrust: () => Promise<unknown>
  /** The page's own refusal, which a trust the host refused is held in. */
  trustHold: RefusalHold
  /** Whether this bot advertises Gallery updates, and the plugin version it runs — which a
   * version's need of a newer one is judged by. */
  gallery: { updates: boolean; plugin: string | null }
}) {
  // The page that isn't there yet says which of the three it is: the bot has not written the first
  // version — the only state in which a canvas has no page at all — this screen is still reading the
  // document of one that has, or the bot holding it isn't answering (ADR 0130).
  const line =
    awayNow && !html ? APART : loaded && canvas && !hasVersion(canvas) ? BUILDING_ACTIVITY : LOADING
  return (
    <div
      data-canvas-page
      className="relative flex min-h-0 flex-1 flex-col px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:pt-2"
    >
      {banner ? (
        <PageBar data-point-banner>
          <CrosshairIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex-1">Tap an element on the page</span>
          <Button variant="ghost" size="sm" className={BAR_BUTTON} onClick={onCancelPick}>
            Cancel
          </Button>
        </PageBar>
      ) : null}
      {previewing ? (
        <PageBar data-preview-bar={previewing.version}>
          <span className="flex-1">Previewing version {previewing.version}</span>
          <Button variant="ghost" size="sm" className={BAR_BUTTON} onClick={previewing.onBack}>
            Back to current
          </Button>
          <Button
            data-preview-restore
            variant="outline"
            size="sm"
            className={BAR_BUTTON}
            disabled={previewing.restoring || !previewing.canRestore}
            onClick={previewing.onRestore}
          >
            Restore
          </Button>
        </PageBar>
      ) : null}
      {canvas?.foreign && !missing ? (
        <ForeignBanner canvas={canvas} hold={trustHold} onTrust={onTrust} />
      ) : null}
      {canvas?.source && !missing ? (
        <GalleryUpdateBanner
          canvas={canvas}
          enabled={gallery.updates && !previewing && !awayNow}
          plugin={gallery.plugin}
          refusal={trustHold}
        />
      ) : null}
      {missing ? (
        <p className={cn(PAGE_BODY, "py-4 text-center text-sm text-muted-foreground")}>{GONE}</p>
      ) : drawn?.error ? (
        <p className={cn(PAGE_BODY, "py-4 text-sm text-muted-foreground")}>{drawn.error}</p>
      ) : escaped ? (
        <p className={cn(PAGE_BODY, "py-4 text-center text-sm text-muted-foreground")}>
          This page keeps trying to leave. Open it again from its chat.
        </p>
      ) : drawn?.document ? (
        <iframe
          ref={frame}
          key={frameAgain ? `${frameKey}:again` : frameKey}
          title={canvas?.title ?? "Canvas"}
          sandbox="allow-scripts"
          srcDoc={shownDocument}
          onLoad={onFrameLoad}
          className="min-h-0 w-full flex-1 rounded-2xl border bg-background"
          data-canvas-frame
        />
      ) : (
        <EmptyPane icon={FrameIcon} slot="canvas-empty">
          {line}
        </EmptyPane>
      )}
    </div>
  )
}

/**
 * One canvas, drawn from the version its record points at, with its chat beside it on a wide screen
 * and the header's Edit for the chat's own page on a phone.
 */
export function CanvasView() {
  const { id = "" } = useParams()
  const { back, up } = useNav()
  const navigate = useNavigate()
  useEffect(() => setBackGuard(back()), [back])
  const { canvas, profile, missing, elsewhere, loaded, away, reading } = useCanvas(id)
  useLeftElsewhere(id, canvas, elsewhere)
  // The canvas has been read here as of the record's own clock, which is what clears its tile's dot —
  // and, through the account's read status, the dot on every other device.
  const seenAt = canvas?.at
  useEffect(() => {
    if (id && seenAt) acknowledgeRead(id, seenAt)
  }, [id, seenAt])
  const { awayNow, online } = useAway(away)
  // Whether this bot's host keeps a vault, which is what its options sheet offers the backup switch
  // on: a host from before it writes no notes, and a switch that writes nothing is a promise broken.
  const vaultable = usePluginFeatureOn(profile, "canvas_vault")
  const exportable = usePluginFeatureOn(profile, "canvas_transfer")
  // The same for the mark a pinned row draws (#1065): a host whose record has no field for one
  // offers no picker, rather than one whose every pick it would refuse.
  const markable = usePluginFeatureOn(profile, "canvas_mark")
  const updatable = usePluginFeatureOn(profile, "canvas_gallery_updates")
  const hostPlugin = usePluginVersion(profile)?.version ?? null
  const dark = useDark()
  const mode: CanvasMode = dark ? "dark" : "light"
  // A kept version picked from the lane is drawn in the current one's place, read-only (ADR 0177),
  // until the reader goes back to the current one or leaves the canvas.
  const preview = usePreview(id)
  const previewRef = useRef(preview)
  previewRef.current = preview
  useHoldPreview(id)
  const html = preview?.html ?? canvas?.html
  // A page from outside this bot is drawn under the tighter policy and opens links from a tap alone.
  const foreign = canvas?.foreign === true
  const wide = useSplitWide()
  // The address asks for a point to be picked on the page: the edit screen has no page of its own,
  // so it sends the reader here with `?point=1` and takes the chip back when they return.
  const [params] = useSearchParams()
  const picking = params.get("point") === "1"
  // The first version is what makes there be a page at all, so it is also what there is to point at.
  const versioned = hasVersion(canvas)
  // How many times the frame has been drawn for this version (a document that left is drawn again),
  // and whether that one redraw was already spent.
  const [escapedFor, setEscapedFor] = useState("")
  const [optionsOpen, setOptionsOpen] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  // The page's classes compiled, kept with the version they were compiled for: an answer that lands
  // after the screen has moved to another version is no CSS to draw with, and no CSS at all keeps
  // the frame off the page until there is one.
  const [compiled, setCompiled] = useState<{ key: string; css: string } | null>(null)
  const canvasId = canvas?.id
  const version = preview?.version ?? canvas?.version
  const cssKey = canvasId && version !== undefined ? canvasCssKey(canvasId, version) : null
  const css = compiled && compiled.key === cssKey ? compiled.css : null
  useEffect(() => {
    if (!canvasId || version === undefined || !html) return
    const key = canvasCssKey(canvasId, version)
    let live = true
    void canvasCss(canvasId, version, html).then(
      (value) => {
        if (live) setCompiled({ key, css: value })
      },
      // A page whose classes couldn't be compiled is still a page: it is drawn with its own
      // `<style>` and the app's tokens, as a canvas was before any of its classes were compiled.
      () => {
        if (live) setCompiled({ key, css: "" })
      },
    )
    return () => {
      live = false
    }
  }, [canvasId, version, html])

  // The sources the page's own asks are answered with, kept with the page they were fetched for: a
  // page drawn from another page's sources would be a page naming a library it never got. The asks
  // are read off the markup, so a page asking for nothing fetches nothing at all, and no library is
  // fetched for a page that never named it.
  const plan = useMemo(() => (html ? canvasLibraryPlan(html) : []), [html])
  const [sources, setSources] = useState<{
    html: string
    libraries: Record<string, CanvasLibrarySource>
  } | null>(null)
  // A page that asks for nothing has its sources already: drawing it must not wait on a fetch that
  // has nothing to fetch, which is the common case and would otherwise paint the placeholder first.
  const libraries =
    sources && sources.html === html
      ? sources.libraries
      : html && plan.length === 0
        ? NO_LIBRARIES
        : null
  useEffect(() => {
    if (!html || plan.length === 0) return
    let live = true
    void loadLibraries(plan, librarySource).then((loaded) => {
      if (live) setSources({ html, libraries: loaded })
    })
    return () => {
      live = false
    }
  }, [html, plan])

  // The document at a position, built once for every draw: the reader's page, and the page drawn
  // again where they left it.
  const documentAt = useCallback(
    (scroll: number) => {
      // Both halves have to be in hand before the frame is given anything: a page drawn with its
      // classes missing, or with an ask still waiting on its source, is a page drawn twice.
      if (!html || css === null || libraries === null) return null
      try {
        return {
          document: canvasDocument(html, {
            mode,
            tokens: themeTokens(readTheme()),
            css,
            libraries,
            scroll,
            foreign,
          }),
        }
      } catch {
        return { error: "This canvas can't be drawn: its document has no head." }
      }
    },
    [html, mode, css, libraries, foreign],
  )
  const drawn: DrawnPage = useMemo(
    // Where this canvas was left, read when the document is built and never per scroll: a scroll is
    // news for the next draw, not a reason to draw again.
    () => documentAt(scrollOf(id)),
    [documentAt, id],
  )

  // The page says where it has been scrolled to, and only this screen's own frame is heard: a message
  // from any other window is not the canvas talking.
  useEffect(() => {
    const hear = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      const at = readScroll(event.data)
      if (at === null) return
      leftAt = { id, at }
    }
    window.addEventListener("message", hear)
    return () => window.removeEventListener("message", hear)
  }, [id])

  // The reader's answers about the canvas are the same two on either screen, so they are read from
  // one place: the options sheet and the page's own consent. The delete is the chat head's, on the
  // chat screen alone (G9).
  const refusal = useRefusal(id)
  const { grant, update } = useCanvasManagement(id, refusal)
  const consent = useCanvasConsent(grant)
  // The banner is the phone's: a wide screen draws the chat beside the page, so nothing needs
  // pointing here (ADR 0130) — and a canvas with no page has nothing to point at.
  const banner = picking && versioned && !wide && !missing
  // The bridge is registered once per canvas, so the ask is read through a ref: a new ask must not
  // re-register the listener under a running page. The device's copy is read at call time from the
  // store, so a read landing never re-registers it either.
  const askRef = useRef(consent.ask)
  askRef.current = consent.ask

  // Pointing, through the bridge (ADR 0114): the chat's composer arms the page through this, and the
  // element the page answers reaches the composer's chip by the bridge's own listener — so nothing but
  // this screen's frame is heard. The listeners are held for the screen's life rather than a render's,
  // so one press is one arm, and the page is let go only once the last listener has gone.
  const answers = useRef(new Set<(point: CanvasPoint) => void>())
  const tellPage = (watch: boolean) => {
    frame.current?.contentWindow?.postMessage(pointWatch(watch), "*")
  }
  const points = useMemo<CanvasPoints>(
    () => ({
      listen(answer) {
        answers.current.add(answer)
        tellPage(true)
        return () => {
          answers.current.delete(answer)
          if (!answers.current.size) tellPage(false)
        }
      },
      answer(point) {
        for (const answer of [...answers.current]) answer(point)
      },
    }),
    [],
  )
  /**
   * A version or a mode redraws the frame as a whole new document, and one that was never told is not
   * listening: the page says when its own half has run, and an arm still owed — a press waiting for a
   * tap — is told to that page. A message posted at the redraw instead would reach a window whose
   * script had not run yet.
   */
  const ready = () => {
    if (answers.current.size) tellPage(true)
  }

  /** The reader changing their mind: back to the chat they came from, with nothing kept for it. */
  const cancelPick = () => void navigate(`/canvas/${id}/edit`, { replace: true })
  /**
   * A point asked for by the address, picked on the page and carried back to the chat that asked for
   * it. The arm goes through this screen's own `listen` — the same arm the chat beside the page uses —
   * so the page outlines the element under the finger, a tap answers it, and an arm posted before the
   * page's script ran is said again when the page says it is ready. The answer is kept for the chat
   * (one trip only) and the address becomes the chat's own, replacing this one so back never returns
   * to a page that was only ever a visit.
   *
   * A wide screen has the chat beside the page, so nothing needs pointing from here, and a canvas with
   * no page has nothing to point at: both replace the address with what it would have been without the
   * ask, so an old link leaves no banner waiting over a page that isn't there.
   */
  useEffect(() => {
    if (!picking) return
    if (wide) {
      void navigate(`/canvas/${id}`, { replace: true })
      return
    }
    // A canvas with no version is already answered by the edit address below: it has no page to arm.
    if (!versioned) return
    return points.listen((point) => {
      keepPoint(id, point)
      void navigate(`/canvas/${id}/edit`, { replace: true })
    })
  }, [picking, wide, versioned, id, navigate, points])

  // A page that leaves the document it was drawn from — `location` to an outside URL, or a reload —
  // is refused by the app's own `frame-src 'self'`, and the browser leaves its error page in the
  // frame. The same version is drawn again where the reader is: the refusal is the boundary, and
  // this keeps them on their page inside it. A load of the document already shown is the page's own
  // doing, since React gives each document one load; one redraw per version and then words, so a
  // page that leaves on every load is not redrawn at the frame's pace for ever.
  const frameKey = `${canvas?.id}:${preview ? `preview-${preview.version}` : canvas?.version}:${mode}:${foreign}`
  const [redrawn, setRedrawn] = useState<{ key: string; document: string } | null>(null)
  const loads = useRef({ document: "", count: 0 })
  const drawnDocument = drawn?.document ?? ""
  const shownDocument = redrawn?.key === frameKey ? redrawn.document : drawnDocument
  // A version number is reused after an undo, so a new document — not a new number — is what starts
  // the redraw and the give-up words afresh.
  useEffect(() => {
    setRedrawn(null)
    setEscapedFor("")
  }, [drawnDocument])
  const escaped = escapedFor === frameKey
  const frameLoaded = () => {
    if (loads.current.document !== shownDocument) {
      loads.current = { document: shownDocument, count: 1 }
      return
    }
    loads.current.count += 1
    if (loads.current.count === 1 || !shownDocument) return
    if (redrawn?.key === frameKey) return setEscapedFor(frameKey)
    // A new frame is what draws the page again — the same version, at the reader's own position.
    const document = documentAt(scrollOf(id))?.document ?? ""
    loads.current = { document, count: 0 }
    setRedrawn({ key: frameKey, document })
  }

  // The page's own data and its calls through the app: a data read this device can answer is the
  // reader's, which answers from the copy it holds — a `query` is the one it hands to the host — and a
  // data write goes to the host's one route (ADR 0113); the host's four reads are asked freely, and a
  // declared tool's call waits here while the reader is asked (ADR 0114).
  useEffect(() => {
    const hear = bridgeHandler({
      frame: () => frame.current?.contentWindow ?? null,
      read: canvasReader(id),
      // A preview reads the canvas's data as the current page does — a query and a host read
      // included — and keeps nothing: its writes and its tools are refused, since the page that
      // would keep them is not the one drawn.
      write: async (call) => {
        if (previewRef.current) throw new Error(PREVIEW_REFUSAL)
        return writeCanvasData(id, call)
      },
      call: async (call) => {
        if (previewRef.current && call.method === "tool") throw new Error(PREVIEW_REFUSAL)
        return callCanvasCall(id, call)
      },
      consent: (tool) => askRef.current(tool),
      // A link the reader tapped opens in the platform's browser, never in this frame.
      open: (url) => openExternal(url),
      // A foreign page's link opens only from the reader's tap in its own frame (ADR 0178).
      mayOpen: foreign ? () => foreignOpen(frame.current) : () => true,
      point: (point) => points.answer(point),
      ready,
    })
    window.addEventListener("message", hear)
    return () => window.removeEventListener("message", hear)
  }, [id, points, foreign])

  // The preview's own Restore: the version on screen copied forward as the next one, and the screen
  // back on the current version, which is now that page (ADR 0177).
  const [restoring, setRestoring] = useState(false)
  const restorePreview = async () => {
    if (!canvas || !preview || restoring) return
    setRestoring(true)
    try {
      const restored = await refusal.write("restore this version", () =>
        restoreCanvas(canvas.id, preview.version),
      )
      if (restored) endPreview(id)
    } finally {
      setRestoring(false)
    }
  }

  // A canvas with no version has nothing to preview: on a phone its own address is replaced by the
  // edit one — a replacement, never a push, so back cannot land here and be sent there again
  // (ADR 0130). A wide screen keeps the lane, which is already where a canvas is built, and a
  // redirect there would chase its own address for ever.
  if (canvas && !versioned && !wide) return <Navigate to={`/canvas/${id}/edit`} replace />

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* One head over the item pane, and the page under it: the list lane stands beside this one, so
          a head inside it would be a second bar over the tiles. A display wide enough for three draws
          the chat beside the page, whose words are this canvas's own, so there is nothing to flip to
          there (ADR 0130); a canvas no bot holds has no chat to open, and no Edit either. */}
      <div className={cn(COLUMN, "pt-2")}>
        <Refusal hold={refusal} className="mb-2" />
      </div>
      <CanvasHead
          canvas={canvas}
          profile={profile}
          away={awayNow}
          online={online}
          reading={reading}
          missing={missing}
        optionsOpen={optionsOpen}
        onOpenOptions={() => setOptionsOpen(true)}
        leaveLabel="All canvases"
        {...(depth() > 0 ? { onLeave: () => up("/canvas") } : {})}
        actions={
          <>
            {canvas && !missing && !wide ? (
              <Button
                variant="outline"
                size="icon-lg"
                className={HEADER_BUTTON}
                data-canvas-flip="edit"
                aria-label={FLIP_EDIT}
                // A step onto the canvas's other screen, tagged with what it left: the page stays
                // where it was, so back from the chat lands on it again — the rung between the list
                // and the edit screen (ADR 0130, amended).
                onClick={() => navigate(`/canvas/${id}/edit`, { state: { pageBehind: true } })}
              >
                <PencilIcon />
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1">
        <CanvasPagePane
        canvas={canvas}
        drawn={drawn}
        escaped={escaped}
        banner={banner}
        missing={missing}
        awayNow={awayNow}
        loaded={loaded}
        html={html}
        frameKey={frameKey}
        frameAgain={redrawn?.key === frameKey}
        shownDocument={shownDocument}
        frame={frame}
        onFrameLoad={frameLoaded}
        onCancelPick={cancelPick}
        {...(preview
          ? {
              previewing: {
                version: preview.version,
                restoring,
                canRestore: !awayNow && !canvas?.build,
                onBack: () => endPreview(id),
                onRestore: () => void restorePreview(),
              },
            }
          : {})}
        onTrust={() => updateCanvas(id, { foreign: false })}
        trustHold={refusal}
        gallery={{ updates: updatable, plugin: hostPlugin }}
      />

        {wide && (
          <aside data-canvas-chat className={CHAT_SIDE}>
            <CanvasChat canvas={canvas} bot={profile} points={points} className={CHAT_LANE} />
          </aside>
        )}
      </div>

      <CanvasConsentDialog
        canvasTitle={canvas?.title ?? "Canvas"}
        ask={consent.current}
        total={consent.total}
        onAnswer={(allow) => void consent.answer(allow)}
      />
      <CanvasOptions
        open={optionsOpen}
        onOpenChange={setOptionsOpen}
        canvas={canvas}
        vaultable={vaultable}
        markable={markable}
        exportable={exportable}
        onGrant={grant}
        onUpdate={update}
      />
    </div>
  )
}

/**
 * A canvas's edit screen, at `/canvas/:id/edit`: its chat, full screen on a phone and in the item pane
 * at the split width, with one leading control and no corner (ADR 0130, amended 2026-12).
 *
 * What the head leads with is the version. With a page to return to it is the page — a step where this
 * screen was pushed from it, and a replacement where it was not, which is a phone sent here by the
 * canvas's own address. Without one there is nothing to return to above the list, so the control is
 * the list's arrow. The back press runs the same function, so the two cannot disagree. A record that
 * hasn't landed yet is reading: the same muted line the preview draws, and the same leading control,
 * never a control that a record landing a moment later would move under the reader's thumb.
 *
 * A display wide enough for three panes has the chat beside the page already, so this address folds
 * into the canvas's own there and is never drawn.
 *
 * A canvas with no version opens on this screen on a phone — it is the only screen it has — so this
 * one carries the canvas's actions too, in its head's `…`: Pin, Archive and Delete, or the canvas
 * could never be put away or deleted (ADR 0130, G9). The page's own head carries no menu.
 *
 * What this screen says in its body are the sentences about a canvas it cannot draw a chat for: a
 * canvas no bot holds is gone, a record that hasn't landed is being read, and a canvas with no version
 * whose bot isn't answering says so rather than leaving the chat bare. The build is not one of them:
 * the empty page and the line about it are the preview's, and a phone is sent to this screen before it
 * draws a page (ADR 0130, amended 2026-11-16).
 *
 * A point is a tap on a page, and the page is this screen's other half — so pointing here means going
 * to it: the chat's Point row replaces this address with the page's pointing one, and the element the
 * reader taps there comes back as a chip through `takePoint`. A canvas with no version has no page,
 * so its chat is given no provider and offers no Point at all.
 */
export function CanvasEdit() {
  const { id = "" } = useParams()
  // A version picked here is drawn on the page's screen, so the pick is held across the swap.
  useHoldPreview(id)
  const { up } = useNav()
  const navigate = useNavigate()
  const behind = Boolean((useLocation().state as { pageBehind?: boolean } | null)?.pageBehind)
  // The record alone: this screen draws no page, so what keeps it right is the list's sweep.
  const { canvas, profile, missing, elsewhere, away, loaded, reading } = useCanvasRecord(id)
  useLeftElsewhere(id, canvas, elsewhere)
  // Either screen of a canvas is a read of it: the tile's dot clears from the chat as it does from
  // the page.
  const seenAt = canvas?.at
  useEffect(() => {
    if (id && seenAt) acknowledgeRead(id, seenAt)
  }, [id, seenAt])
  const { awayNow, online } = useAway(away)
  // The same read the preview makes: a canvas's options are the same sheet on both screens.
  const vaultable = usePluginFeatureOn(profile, "canvas_vault")
  const exportable = usePluginFeatureOn(profile, "canvas_transfer")
  const markable = usePluginFeatureOn(profile, "canvas_mark")
  const wide = useSplitWide()
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // This screen draws no notice of its own, so the answers its options give are said in passing: the
  // preview beside it holds them over the page they are about.
  const refusal = useSaidRefusal()
  const { grant, update, remove } = useCanvasManagement(id, refusal)
  /**
   * A mark the chat's `…` writes — the pin or the archive — answered the way the sheet's switch
   * answered it: the record the host returns is what redraws, and a refused write leaves the mark
   * where the record holds it. The menu closes on the press, so nothing here holds a row busy.
   */
  const mark = (changes: CanvasChanges) =>
    void update(changes).catch(quietly("Marking a canvas"))
  // The first version is what makes there be a page at all, so it is also what the corners follow.
  const versioned = hasVersion(canvas)
  /**
   * Pointing from a screen that draws no page. `listen` and `answer` are the bridge's, which only runs
   * beside a page, so they have nothing to do here; the row has somewhere else to go instead, and the
   * element picked there is waiting in `takePoint` when this chat is drawn again. It is handed over
   * once, so a chip the reader already sent or took off never comes back.
   */
  const points = useMemo<CanvasPoints>(
    () => ({
      listen: () => () => {},
      answer: () => {},
      onArm: () => void navigate(`/canvas/${id}?point=1`, { replace: true }),
      take: () => takePoint(id),
    }),
    [id, navigate],
  )
  // A record that hasn't landed yet: nothing of the canvas is known, so the body says Loading… —
  // and it keeps saying so until the store has a record or a verdict, since one sweep that missed the
  // canvas is not yet a bot without it.
  const waiting = !canvas && !missing && !awayNow
  /**
   * The one line this screen says above its chat, if any: a canvas no bot holds is gone, a record that
   * hasn't landed says Loading…, and a canvas with no version whose bot isn't answering says so rather
   * than leaving the chat bare. The build itself is not said here — this screen is the chat, and on a
   * phone it is the only screen a canvas with no version has, so the line about the build sat over the
   * only thing it draws (ADR 0130, amended 2026-11-16).
   */
  const line = missing
    ? GONE
    : waiting
      ? LOADING
      : loaded && !versioned && awayNow
        ? APART
        : undefined
  /**
   * The one move out of this screen, shared by the head's leading control and the back press so the
   * two cannot disagree (ADR 0130). With a page to return to it is the page: a step where this screen
   * was pushed from it, and a replacement where it was not — a phone sent here by the canvas's own
   * address, or an address opened cold. With no page yet, the list is the rung behind.
   */
  const leave = useCallback(() => {
    if (!versioned) return up("/canvas")
    if (behind && depth() > 0) return void window.history.back()
    void navigate(`/canvas/${id}`, { replace: true })
  }, [versioned, behind, up, navigate, id])
  useEffect(
    () =>
      setBackGuard(() => {
        leave()
        return true
      }),
    [leave],
  )
  // A wide screen's item pane is the page with the chat beside it, so this address has nowhere of its
  // own to be: it is the canvas's address in its place, never a step, and back cannot return here.
  if (wide) return <Navigate to={`/canvas/${id}`} replace />
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CanvasHead
        canvas={canvas}
        profile={profile}
        away={awayNow}
        online={online}
        reading={reading}
        missing={missing}
        optionsOpen={optionsOpen}
        onOpenOptions={() => setOptionsOpen(true)}
        leaveLabel={versioned ? "The page" : "All canvases"}
        // This screen always leads somewhere: the page when it has one, and the list where it does
        // not — the two rungs of the canvas above it (ADR 0130, amended).
        onLeave={leave}
        actions={
          <>
            {/* The canvas's own actions (G7, G9): Pin, Archive — Delete. */}
            {canvas ? (
              <BarMenu
                label="Canvas options"
                // The two marks it can wear, then the act that ends it: the menu's one order (G7, G9).
                marks={[
                  pinItem(canvas.pinned, () => mark({ pinned: !canvas.pinned })),
                  archiveItem(canvas.archived, () => mark({ archived: !canvas.archived })),
                ]}
                danger={[
                  {
                    id: "delete",
                    label: "Delete",
                    icon: Trash2Icon,
                            onSelect: () => setDeleting(true),
                  },
                ]}
              />
            ) : null}
          </>
        }
      />
      {line ? <p className="p-4 text-center text-sm text-muted-foreground">{line}</p> : null}
      {/* The chat's own column, named as the page screen names the one beside it: the item pane holds
          the chat alone here, and the marker is what says which column it is. */}
      <div data-canvas-chat className="flex min-h-0 flex-1 flex-col">
        <CanvasChat
          canvas={canvas}
          bot={profile}
          points={versioned ? points : undefined}
          reread={refreshCanvases}
          className={CHAT_LANE}
        />
      </div>
      <CanvasOptions
        open={optionsOpen}
        onOpenChange={setOptionsOpen}
        canvas={canvas}
        vaultable={vaultable}
        markable={markable}
        exportable={exportable}
        onGrant={grant}
        onUpdate={update}
      />
      <ConfirmDestructive
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${canvas?.title ?? "this canvas"}?`}
        description="Its page, its data and its chat go with it. This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={remove}
      />
    </div>
  )
}

/** What the page's one control says: it names the screen it goes to, the chat. */
const FLIP_EDIT = "Edit"

/**
 * A canvas's chat, as its screen draws it: the record the canvas names, the providers a canvas's
 * thread asks for, the body itself, and the page re-read at every settled turn (ADR 0113). Where it
 * stands — in the desktop lane, or filling the edit screen — is the screen's, handed in as its own
 * classes; a canvas with no chat or no bot draws nothing at all. A chat handed no provider at all
 * (`points` left out) offers no Point control — a canvas with no page has nothing to point at — while a
 * screen whose page is another address hands one whose `onArm` takes the reader there (ADR 0130).
 *
 * The usage sheet is drawn here, beside the body, because its numbers are this chat's own: the
 * composer's limit line asks for it, and the sheet's portals are where the popup lands whatever it
 * is nested in — so the chat that reads the numbers is the chat that draws them, and no screen has
 * to hand them up to a root it does not own.
 *
 * Where the canvas has a build going, its composer queues sends on that build's own session — a
 * build is a session of its own, seeded with the page, and the queue is what hands a request to it or
 * opens one (ADR 0170) — while the lane draws every build the host lists, the one working now as its
 * last block. The canvas's own session holds nothing while a build runs, so a lane that drew it would
 * draw an empty thread.
 */
function CanvasChat({
  canvas,
  bot,
  points,
  reread = refreshCanvas,
  className,
}: {
  canvas: Canvas | undefined
  bot: Profile | undefined
  /** What this chat can point at; none for a canvas with no page to point at. */
  points?: CanvasPoints
  /** What a settled turn reads again: the page this chat sits beside, or the record of a screen that
   * draws none — so a canvas's chat on the edit screen never asks for a document either. */
  reread?: (id: string) => Promise<unknown>
  className: string
}) {
  const chatId = canvas?.chatId
  const chat = useLiveQuery(() => (chatId ? db.conversations.get(chatId) : undefined), [chatId])
  const builds = Boolean(canvas?.builds)
  const records = useCanvasBuilds(canvas?.id ?? "", bot, builds)
  const buildsShown = useMemo(() => [...records].reverse(), [records])
  // A published version's card offers its Preview where the host keeps versions to read, and the
  // preview's bar is where it is restored (ADR 0177). A phone's lane is the edit screen, with no page
  // beside it, so a preview goes to the page's screen, replacing this one as the Preview corner does.
  const versionsKept = usePluginFeatureOn(bot, "canvas_versions")
  const navigate = useNavigate()
  const wide = useSplitWide()
  const canvasId = canvas?.id
  const versions = useMemo<VersionControls | undefined>(
    () =>
      canvasId && versionsKept
        ? {
            preview: async (version) => {
              const found = await readCanvasVersion(canvasId, version)
              showPreview({ canvasId, version: found.version, html: found.html })
              // Beside the page the version is drawn where it is; on a screen of its own — a phone's,
              // or the split width's — the page is the canvas's other address (ADR 0130).
              if (!wide) void navigate(`/canvas/${canvasId}`, { replace: true })
            },
          }
        : undefined,
    [canvasId, versionsKept, wide, navigate],
  )
  const [usageOpen, setUsageOpen] = useState(false)
  const view = useCallback(() => setUsageOpen(true), [])
  const { summaries, usage, providerUsage, limit } = useChatSurface(chat, bot, view)
  const { tracked, tokens, window: windowSize, model } = usage
  if (!canvas || !chat || !bot) return null
  // A build whose plan waits holds the lane's controls: the plan's words with Approve and Stop in
  // the composer's place, the field staying under it so a message revises the plan (G6).
  const waiting = canvas.build?.wait ? canvas.build : undefined
  const body = (
    <PreviewerProvider>
      <CanvasBuildsLane
        rows={buildsShown}
        bot={bot}
        chatId={canvas.chatId}
        drawn={canvas.version}
        {...(canvas.keptFrom !== undefined ? { keptFrom: canvas.keptFrom } : {})}
        {...(versions ? { versions } : {})}
      >
        <ChatBody
          chat={chat}
          bot={bot}
          summaries={summaries}
          limit={limit}
          {...(canvas.build ? { session: canvas.build.session } : {})}
          queueSends={Boolean(canvas.builds)}
          {...(builds ? { view: CanvasBuildsView } : {})}
          {...(waiting
            ? {
                composerPlace: (
                  <BuildPlanCard
                    plan={waiting.plan ?? ""}
                    onApprove={() => approveBuild(canvas.id)}
                    onStop={() => stopBuild(canvas.id)}
                  />
                ),
              }
            : {})}
          afterSettled={() => {
            // Every turn's end re-reads what this screen draws: a stream can be open and silent (a
            // buffering proxy), so the event is never the only news. A read already in flight is joined
            // and one more is owed, so the edit's event and this cost one read between them.
            void reread(canvas.id).catch(() => undefined)
          }}
        />
      </CanvasBuildsLane>
    </PreviewerProvider>
  )
  return (
    <div className={className}>
      {points ? <CanvasPointsProvider points={points}>{body}</CanvasPointsProvider> : body}
      <UsageSheet
        open={usageOpen}
        onOpenChange={setUsageOpen}
        usage={{ tracked, tokens, window: windowSize, model }}
        providerUsage={providerUsage}
      />
    </div>
  )
}

/** A reader of the app's own theme, as it has landed on the page for the mode drawn. */
function readTheme() {
  const styles = getComputedStyle(document.documentElement)
  return (name: string) => styles.getPropertyValue(name)
}
