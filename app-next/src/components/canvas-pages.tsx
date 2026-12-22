/**
 * Canvas's home and sheets, as the board draws them and the live place reuses them: the home with
 * its board and every canvas, the sheets that make a canvas or a widget, a widget's own sheet, a
 * canvas's options and the Gallery, and the Android home screen and picker the stories show.
 */
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  DownloadIcon,
  FrameIcon,
  HousePlusIcon,
  ImportIcon,
  PaperclipIcon,
  PinIcon,
  PinOffIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  StoreIcon,
  Trash2Icon,
} from "lucide-react"
import type { ClipboardEvent, ReactNode, RefObject } from "react"

import { cn } from "@/lib/utils"
import { pastedFiles } from "@/lib/attachment-caps"
import { Switch } from "@/components/ui/switch"
import type { CanvasMode } from "@/lib/canvas-document"
import {
  MARKS,
  REFRESH,
  WIDGET_IDEAS,
  CANVAS_WIDGET_IDEAS,
  WIDGET_SIZES,
  refreshWords,
  sizeWords,
  type CanvasView,
  type GalleryView,
  type ToolView,
  type WidgetSize,
  type ListFilter,
} from "./canvas-data"
import { CanvasMark } from "./canvas-parts"
import { OptionsMenu } from "./options-menu"
import { PageSheet, PageTitle, PageTopBar, PhoneTop, PillButton } from "./page-frame"
import { useDevice } from "./responsive"
import { BottomSheet, SheetRow } from "./sheets"
import { EmptyState, FilterChips, LeadParts, type Tone } from "./work-marks"

/**
 * Canvas's home: the title and what needs you, the board, then every canvas with its filter, and
 * the Gallery. With nothing made yet, one sentence on what a canvas is and the starters.
 */
export function CanvasHome({
  title,
  lead,
  board,
  filter,
  onFilter,
  counts,
  cards,
  empty,
  onMake,
  onGallery,
  botName = "Hermes",
  inHub,
  loading,
  homeRow,
  onBack,
  backTo,
  onSearch,
}: {
  title: string
  lead: { t: string; tone?: Tone }[]
  /** The board, or nothing where it's empty and the list is too. A board with tiles shows even
   * when this bot has no canvases, since its tiles can be any bot's. */
  board?: ReactNode
  filter: ListFilter
  onFilter: (f: ListFilter) => void
  counts: { building: number; archived: number }
  cards: ReactNode[]
  /** Nothing made at all. */
  empty: boolean
  onMake: () => void
  /** Opens the Gallery, where the host has one. */
  onGallery?: () => void
  botName?: string
  /** Drawn in the app's hub, which brings its own phone header and gutters. */
  inHub?: boolean
  /** The list is still on its way: draw the title and skeleton cards in the home's shape. */
  loading?: boolean
  /** The home sits in the page row, under the hub's own header on a phone. */
  homeRow?: boolean
  onBack?: () => void
  backTo?: string
  onSearch?: () => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const bar = phone && inHub && !homeRow
  const heading = (
    <PageTitle title={title} sub={loading || !empty ? <LeadParts parts={lead} /> : undefined} />
  )
  return (
    <div
      className={cn(
        "m-loaded mx-auto flex w-full max-w-[1120px] flex-col gap-6",
        phone ? (inHub ? "pb-10" : "px-4 pb-10") : "px-7 pt-7 pb-10",
      )}
    >
      {phone && !inHub && <PhoneTop search="Search canvases" />}
      {bar ? (
        <PageTopBar onBack={onBack} backTo={backTo} onSearch={onSearch}>
          {heading}
        </PageTopBar>
      ) : (
        heading
      )}
      {loading ? (
        <CanvasLoading board={board} />
      ) : (
        <>
          {empty && board}
          {empty ? (
            <EmptyState
              icon={<FrameIcon />}
              className="pt-10"
              action={
                <PillButton size={44} dark onClick={onMake}>
                  Make a canvas
                </PillButton>
              }
            >
              <span className="block text-lg font-semibold text-foreground">
                Ask for a page, get one
              </span>
              A tracker, a dashboard, a tool. {botName} keeps it current.
            </EmptyState>
          ) : (
            <>
              {board}
              <section aria-label="Canvases" className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="flex-1 text-[15px] font-semibold">Canvases</h2>
                  {onGallery && (
                    <PillButton size={44} onClick={onGallery}>
                      <StoreIcon aria-hidden className="size-4" />
                      Gallery
                    </PillButton>
                  )}
                </div>
                <FilterChips
                  label="Which canvases"
                  value={filter}
                  onChange={onFilter}
                  items={[
                    { key: "all", name: "All" },
                    ...(counts.building
                      ? [{ key: "building" as const, name: "Building", count: counts.building }]
                      : []),
                    ...(counts.archived
                      ? [{ key: "archived" as const, name: "Archived", count: counts.archived }]
                      : []),
                  ]}
                />
                {cards.length ? (
                  <div
                    className={cn(
                      "grid gap-3",
                      phone ? "grid-cols-1" : device === "tablet" ? "grid-cols-2" : "grid-cols-3",
                    )}
                  >
                    {cards}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing here with this filter.</p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  )
}

export function CanvasLoading({ board }: { board?: ReactNode }) {
  const device = useDevice()
  const phone = device === "phone"
  const grid = phone ? "grid-cols-1" : device === "tablet" ? "grid-cols-2" : "grid-cols-3"
  return (
    <div role="status" data-skeleton="canvas" className="m-skeleton flex flex-col gap-6">
      <span className="sr-only">Reading your canvases…</span>
      {board}
      <section aria-label="Canvases" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-[15px] font-semibold">Canvases</h2>
          <PillButton size={44} disabled>
            Gallery
          </PillButton>
        </div>
        <FilterChips
          label="Which canvases"
          value="all"
          onChange={() => undefined}
          disabled
          items={[{ key: "all", name: "All" }]}
        />
        <div aria-hidden className={cn("grid gap-3", grid)}>
          {[0, 1, 2].map((card) => (
            <div key={card} className="overflow-hidden rounded-3xl bg-card ring-1 ring-border/40">
              <div className="m-skeleton-block h-24" />
              <div className="flex items-center gap-2.5 p-3.5">
                <span className="m-skeleton-block size-8 shrink-0 rounded-lg" />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="m-skeleton-block h-4 w-2/3 rounded-full" />
                  <span className="m-skeleton-block h-3 w-1/2 rounded-full" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

/** One choice of a few, as a row of pills: a widget's size, its light or dark, its refresh. */
function Choice<K extends string | number>({
  label,
  items,
  value,
  onChange,
}: {
  label: string
  items: { key: K; name: string; off?: boolean }[]
  value: K
  onChange: (k: K) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {items.map((it) => (
          <button
            key={String(it.key)}
            type="button"
            role="radio"
            aria-checked={it.key === value}
            onClick={() => onChange(it.key)}
            className={cn(
              "inline-flex h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap",
              it.key === value ? "bg-foreground text-background" : "bg-muted hover:bg-accent",
              it.off && it.key !== value && "text-muted-foreground",
            )}
          >
            {it.name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** A switch row in a sheet: its words, then the switch. */
export function SwitchRow({
  title,
  sub,
  on,
  onChange,
}: {
  title: string
  sub?: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
      <Switch checked={on} onCheckedChange={(next) => onChange(next)} aria-label={title} />
    </label>
  )
}

/** Words to ask with, and ideas to tap that fill them in. */
function AskField({
  label,
  value,
  onChange,
  ideas,
  onPasteFiles,
  rows = 3,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  ideas: string[]
  /** Files a paste carried into the field; text pastes never call it. */
  onPasteFiles?: (files: File[]) => void
  rows?: number
}) {
  const pasted = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onPasteFiles) return
    const files = pastedFiles(event.clipboardData)
    if (!files.length) return
    event.preventDefault()
    onPasteFiles(files)
  }
  return (
    <div className="flex flex-col gap-2">
      <textarea
        aria-label={label}
        placeholder={label}
        value={value}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
        onPaste={pasted}
        className="w-full resize-none rounded-2xl bg-muted p-4 text-base ring-1 ring-transparent outline-none focus:ring-ring"
      />
      <div className="flex flex-col gap-1.5">
        {ideas.length > 0 && <span className="px-1 text-sm font-medium">Ideas</span>}
        <div className="flex flex-col gap-1">
          {ideas.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange(s)}
              className="flex min-h-11 items-center rounded-2xl bg-muted px-3 text-left text-sm font-medium hover:bg-accent"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** The Canvas + sheet: add files, or pick an idea to put in the box. */
export function CanvasStartSheet({
  ideas,
  onFiles,
  onIdea,
  onClose,
}: {
  ideas: string[]
  onFiles: () => void
  onIdea: (words: string) => void
  onClose: () => void
}) {
  return (
    <BottomSheet label="Add to your canvas" onClose={onClose}>
      <SheetRow
        icon={PaperclipIcon}
        title="Add files"
        sub="Photos, a PDF or a note"
        onClick={onFiles}
      />
      <p className="px-2 pt-1 pb-1 text-sm font-semibold">Ideas</p>
      {ideas.map((s) => (
        <SheetRow key={s} icon={FrameIcon} title={s} onClick={() => onIdea(s)} />
      ))}
    </BottomSheet>
  )
}

/** New canvas: say what you want, tap a starter, add files; nothing is built until you OK the plan. */
export function MakeSheet({
  value,
  onChange,
  starters,
  files,
  onFiles,
  onPasteFiles,
  onMake,
  onClose,
  busy,
  botName = "Hermes",
}: {
  value: string
  onChange: (v: string) => void
  starters: string[]
  /** The names of the files added. */
  files: string[]
  onFiles?: () => void
  /** Files a paste carried into the field; text pastes never call it. */
  onPasteFiles?: (files: File[]) => void
  onMake: () => void
  onClose: () => void
  busy?: boolean
  botName?: string
}) {
  return (
    <PageSheet title="New canvas" sub={`${botName} makes it, you OK the plan`} onClose={onClose}>
      <AskField
        label="What should it be?"
        value={value}
        onChange={onChange}
        ideas={starters}
        onPasteFiles={onPasteFiles}
      />
      {files.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {files.length === 1 ? files[0] : `${files.length} files`} added
        </p>
      )}
      <div className="flex gap-2">
        {onFiles && (
          <PillButton size={48} onClick={onFiles}>
            <PaperclipIcon aria-hidden className="size-4" />
            Add files
          </PillButton>
        )}
        <PillButton
          size={48}
          dark
          className="flex-1"
          disabled={!value.trim() || busy}
          onClick={onMake}
        >
          {busy ? "Making it…" : "Make it"}
        </PillButton>
      </div>
    </PageSheet>
  )
}

/**
 * A canvas's widget. With one: a preview at its size and in light or dark, the sizes it allows, how
 * often it's drawn, whether it's on your board, the home screen, Refresh now and Remove. Without
 * one: say what it should show, and the bot adds it like any change.
 */
export function WidgetSheet({
  canvas,
  preview,
  size,
  onSize,
  mode,
  onMode,
  refresh,
  onRefresh,
  onBoard,
  onToggleBoard,
  native,
  onHome,
  onRefreshNow,
  onRemove,
  ask,
  onAsk,
  onMake,
  onClose,
}: {
  canvas: CanvasView
  /** The widget drawn at the size and mode picked. */
  preview?: ReactNode
  size: WidgetSize
  onSize: (s: WidgetSize) => void
  mode: CanvasMode
  onMode: (m: CanvasMode) => void
  refresh: number
  onRefresh: (minutes: number) => void
  onBoard: boolean
  onToggleBoard: (on: boolean) => void
  /** Whether this is the Android app, which can pin a home screen widget. */
  native: boolean
  onHome?: () => void
  onRefreshNow: () => void
  onRemove: () => void
  ask: string
  onAsk: (v: string) => void
  onMake: () => void
  onClose: () => void
}) {
  const w = canvas.widget
  const building = Boolean(canvas.build?.widget)
  if (!w)
    return (
      <PageSheet title="Widget" sub={canvas.title} onClose={onClose}>
        {building ? (
          <p className="text-[15px]">
            The widget is being made. You can close this. It lands on your board when it’s done.
          </p>
        ) : (
          <>
            <p className="text-[15px]">No widget yet. Say what it should show.</p>
            <AskField
              label="What should it show?"
              value={ask}
              onChange={onAsk}
              ideas={CANVAS_WIDGET_IDEAS}
              rows={2}
            />
            <PillButton size={48} dark wide disabled={!ask.trim()} onClick={onMake}>
              Make the widget
            </PillButton>
          </>
        )}
      </PageSheet>
    )
  const missing = !w.sizes.includes(size)
  return (
    <PageSheet title="Widget" sub={canvas.title} onClose={onClose}>
      <div className="flex justify-center rounded-[26px] bg-muted/60 p-4">{preview}</div>
      {missing && (
        <p className="text-sm text-muted-foreground">
          It isn’t made for {sizeWords(size)} yet. Ask for {sizeWords(size)} in Change it.
        </p>
      )}
      <Choice
        label="Size"
        value={size}
        onChange={onSize}
        items={WIDGET_SIZES.map((s) => ({ key: s, name: sizeWords(s), off: !w.sizes.includes(s) }))}
      />
      <Choice
        label="Preview in"
        value={mode}
        onChange={onMode}
        items={[
          { key: "light", name: "Light" },
          { key: "dark", name: "Dark" },
        ]}
      />
      <Choice
        label="Refresh"
        value={refresh}
        onChange={onRefresh}
        items={[
          ...REFRESH.map((r) => ({ key: r.minutes, name: r.name })),
          // A pace the host set that isn't one of these still shows as chosen.
          ...(REFRESH.some((r) => r.minutes === refresh)
            ? []
            : [
                { key: refresh, name: refreshWords(refresh).replace(/^./, (c) => c.toUpperCase()) },
              ]),
        ]}
      />
      <SwitchRow title="On your board" on={onBoard} onChange={onToggleBoard} />
      {native ? (
        <SheetRow icon={SmartphoneIcon} title="Add to home screen" onClick={onHome} />
      ) : (
        <p className="text-sm text-muted-foreground">Home screen widgets are in the Android app.</p>
      )}
      <p className="text-sm text-muted-foreground">
        Removing the widget is a change. The plan waits for your OK.
      </p>
      <div className="flex gap-2">
        <PillButton size={44} className="flex-1" onClick={onRefreshNow}>
          Refresh now
        </PillButton>
        <PillButton size={44} danger className="flex-1" onClick={onRemove}>
          Remove widget
        </PillButton>
      </div>
    </PageSheet>
  )
}

/** New widget, from the board: say what it shows, then put it on a new canvas or one without one. */
export function NewWidgetSheet({
  value,
  onChange,
  on,
  onOn,
  without,
  onMake,
  onClose,
  botName = "Hermes",
  busy,
}: {
  value: string
  onChange: (v: string) => void
  /** "new" for a new canvas, or the id of a canvas without a widget. */
  on: string
  onOn: (on: string) => void
  /** Canvases without a widget, that one could go on. */
  without: CanvasView[]
  onMake: () => void
  onClose: () => void
  botName?: string
  busy?: boolean
}) {
  return (
    <PageSheet title="New widget" sub="Say what it shows" onClose={onClose}>
      <AskField
        label="What should it show?"
        value={value}
        onChange={onChange}
        ideas={WIDGET_IDEAS}
        rows={2}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Put it on</span>
        <div role="radiogroup" aria-label="Put it on" className="flex flex-col gap-1">
          {[
            { id: "new", title: "A new canvas", sub: `${botName} makes a small page with it` },
            ...without.map((c) => ({ id: c.id, title: c.title, sub: "Adds it to this canvas" })),
          ].map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on === o.id}
              onClick={() => onOn(o.id)}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-2xl px-3 text-left",
                on === o.id
                  ? "bg-foreground/[0.06] ring-2 ring-foreground"
                  : "bg-muted hover:bg-accent",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{o.title}</span>
                <span className="block text-xs text-muted-foreground">{o.sub}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <PillButton size={48} dark wide disabled={!value.trim() || busy} onClick={onMake}>
        {busy ? "Making it…" : "Make it"}
      </PillButton>
    </PageSheet>
  )
}

/**
 * A canvas's … menu: its widget, pin, its settings, the home screen, archive and delete. Each row
 * shows only where the host can do it.
 */
export function CanvasMenu({
  canvas,
  anchor,
  settings,
  onWidget,
  onPin,
  onSettings,
  onHome,
  onHomeShortcut,
  onArchive,
  onDelete,
  onClose,
}: {
  canvas: CanvasView
  /** The … button it opened from. */
  anchor?: RefObject<HTMLElement | null>
  /** Whether the host offers any of what Settings holds. */
  settings: boolean
  /** Each is left out where the host doesn't offer it, and its row goes with it. */
  onWidget?: () => void
  onPin: () => void
  onSettings: () => void
  onHome?: () => void
  onHomeShortcut?: () => void
  onArchive: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const w = canvas.widget
  return (
    <OptionsMenu label="Canvas options" title={canvas.title} anchor={anchor} onClose={onClose}>
      {onWidget && (
        <SheetRow
          icon={FrameIcon}
          title="Widget"
          sub={w ? `${sizeWords(w.size)} · ${refreshWords(w.refresh)}` : "None yet"}
          onClick={onWidget}
        />
      )}
      <SheetRow
        icon={canvas.pinned ? PinOffIcon : PinIcon}
        title={canvas.pinned ? "Unpin" : "Pin to the top"}
        onClick={onPin}
      />
      {settings && <SheetRow icon={SlidersHorizontalIcon} title="Settings" onClick={onSettings} />}
      {onHomeShortcut && (
        <SheetRow icon={HousePlusIcon} title="Add to Home" onClick={onHomeShortcut} />
      )}
      {w && onHome && (
        <SheetRow icon={SmartphoneIcon} title="Add Widget to Home" onClick={onHome} />
      )}
      <SheetRow
        icon={canvas.archived ? ArchiveRestoreIcon : ArchiveIcon}
        title={canvas.archived ? "Put it back" : "Archive"}
        onClick={onArchive}
      />
      <SheetRow icon={Trash2Icon} title="Delete" danger onClick={onDelete} />
    </OptionsMenu>
  )
}

/**
 * A canvas's settings, from its menu: its mark, wiki backup, the tools it may use and export. Each
 * part shows only where the host can do it.
 */
export function SettingsSheet({
  canvas,
  botName,
  onMark,
  vault,
  onVault,
  tools,
  onTool,
  withData,
  onWithData,
  onExport,
  onClose,
}: {
  canvas: CanvasView
  botName: string
  onMark?: (mark: string) => void
  /** Whether it's backed up to a wiki, where the host can; undefined where it can't. */
  vault?: boolean
  onVault?: (on: boolean) => void
  tools: ToolView[]
  onTool: (id: string, allowed: boolean) => void
  withData: boolean
  onWithData: (on: boolean) => void
  onExport?: () => void
  onClose: () => void
}) {
  return (
    <PageSheet
      title="Settings"
      sub={`${canvas.title} · ${botName} · ${canvas.version ? `v${canvas.version}` : "No page yet"}`}
      onClose={onClose}
    >
      {onMark && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Mark</span>
          <div role="radiogroup" aria-label="Mark" className="flex flex-wrap gap-1.5">
            {Object.keys(MARKS).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-label={m.replace("-", " ")}
                aria-checked={canvas.mark === m}
                onClick={() => onMark(m)}
                className={cn(
                  "rounded-[30%] p-0.5",
                  canvas.mark === m ? "ring-2 ring-foreground" : "ring-1 ring-transparent",
                )}
              >
                <CanvasMark mark={m} hue={canvas.hue} size={34} />
              </button>
            ))}
          </div>
        </div>
      )}
      {vault !== undefined && onVault && (
        <SwitchRow
          title="Back up to a wiki"
          sub="Its page and data, as notes"
          on={vault}
          onChange={onVault}
        />
      )}
      {tools.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">Tools it may use</span>
          {tools.map((t) => (
            <SwitchRow
              key={t.id}
              title={t.name}
              sub={`${t.what} · ${t.allowed ? "Allowed" : "Not allowed"}`}
              on={t.allowed}
              onChange={(on) => onTool(t.id, on)}
            />
          ))}
        </div>
      )}
      {onExport && canvas.version > 0 && (
        <div className="flex items-center gap-2">
          <label className="flex flex-1 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={withData}
              onChange={(e) => onWithData(e.target.checked)}
              className="size-4 accent-foreground"
            />
            Include data
          </label>
          <PillButton size={44} onClick={onExport}>
            <DownloadIcon aria-hidden className="size-4" />
            Export
          </PillButton>
        </div>
      )}
    </PageSheet>
  )
}

/** Deleting a canvas asks once: its page, data, widget and chat go with it. */
export function DeleteSheet({
  canvas,
  onDelete,
  onKeep,
}: {
  canvas: CanvasView
  onDelete: () => void
  onKeep: () => void
}) {
  return (
    <PageSheet title={`Delete ${canvas.title}?`} onClose={onKeep}>
      <p className="text-muted-foreground">
        Its page, data, widget and chat go with it. This can’t be undone.
      </p>
      <div className="flex gap-2">
        <PillButton size={44} danger className="flex-1" onClick={onDelete}>
          Delete
        </PillButton>
        <PillButton size={44} className="flex-1" onClick={onKeep}>
          Keep it
        </PillButton>
      </div>
    </PageSheet>
  )
}

/** The Gallery: ready-made canvases to install, and a canvas file to import. */
export function GallerySheet({
  items,
  installed,
  onInstall,
  onImport,
  note,
  onClose,
}: {
  items: GalleryView[]
  /** Slugs installed, or being installed. */
  installed: Record<string, "busy" | "done">
  onInstall: (slug: string) => void
  onImport?: () => void
  /** What the host said, where it couldn't list them. */
  note?: string
  onClose: () => void
}) {
  return (
    <PageSheet title="Gallery" sub="Ready-made canvases" onClose={onClose}>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <ul className="flex flex-col divide-y divide-border">
        {items.map((g) => (
          <li key={g.slug} className="flex items-center gap-3 py-2.5">
            <CanvasMark mark={g.mark} hue={g.hue} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{g.title}</span>
              <span className="block text-sm text-muted-foreground">{g.what}</span>
            </span>
            <PillButton
              size={44}
              dark={!installed[g.slug]}
              disabled={Boolean(installed[g.slug])}
              onClick={() => onInstall(g.slug)}
            >
              {installed[g.slug] === "done"
                ? "Installed"
                : installed[g.slug]
                  ? "Installing…"
                  : "Install"}
            </PillButton>
          </li>
        ))}
      </ul>
      {onImport && <SheetRow icon={ImportIcon} title="Import a canvas file" onClick={onImport} />}
      <p className="text-center text-[13px] text-muted-foreground">
        Runs locked down until you trust it.
      </p>
    </PageSheet>
  )
}

/** The Android home screen with Gots widgets on it, as a story shows it. */
export function HomeScreenMock({ tiles }: { tiles: ReactNode }) {
  return (
    <div
      className="relative flex size-full flex-col gap-6 overflow-hidden p-5 pt-12"
      style={{ background: "linear-gradient(160deg, oklch(0.55 0.1 250), oklch(0.4 0.12 300))" }}
    >
      <p className="text-center text-5xl font-light text-white tabular-nums">09:41</p>
      <p className="-mt-4 text-center text-sm text-white/80">Wednesday 16 December</p>
      <div className="mx-auto flex flex-col gap-4">{tiles}</div>
      <p className="mt-auto text-center text-xs text-white/70">Tap a widget to open its canvas</p>
    </div>
  )
}

/** Android's picker when you add a Gots Canvas widget: each canvas with a widget, its bot and sizes. */
export function PickerMock({
  rows,
}: {
  rows: { title: string; bot: string; sizes: WidgetSize[]; mark?: string; hue: number }[]
}) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 rounded-t-[28px] bg-background p-5 shadow-2xl">
      <div>
        <p className="text-lg font-semibold">Choose a widget</p>
        <p className="text-sm text-muted-foreground">Gots Canvas</p>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((r) => (
          <li key={r.title} className="flex items-center gap-3 py-2.5">
            <CanvasMark mark={r.mark} hue={r.hue} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{r.title}</span>
              <span className="block text-sm text-muted-foreground">
                {r.bot} · {r.sizes.map(sizeWords).join(", ")}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
