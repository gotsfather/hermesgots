/**
 * Canvas's parts, as the board draws them and the live place reuses them: a canvas's mark, a widget
 * tile on the board (its face is the host's picture in the app, or the seed's drawing in a story),
 * the board itself, a canvas's card in the list, and the changes beside a page: the plan waiting
 * for your OK, the build's steps, the versions and the box.
 */
import {
  ArrowLeftIcon,
  CrosshairIcon,
  EllipsisIcon,
  FileIcon,
  FrameIcon,
  HistoryIcon,
  LayoutGridIcon,
  LockIcon,
  PinIcon,
  PlusIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react"
import { createElement, type ReactNode } from "react"

import type { Face } from "@/lib/face"
import { cn } from "@/lib/utils"
import { botById } from "./bots"
import {
  TILE_PX,
  cardLine,
  isEmoji,
  markIcon,
  sizeWords,
  stepsOf,
  type BuildView,
  type CanvasView,
  type Drawn,
  type VersionView,
  type WidgetSize,
} from "./canvas-data"
import { CANVAS_HUE_CLASS, canvasHueStyle } from "./canvas-hue"
import { CoinFace } from "./coin-face"
import { FloatButton } from "./float-button"
import { MoreButton } from "./options-menu"
import { BackButton, HeadAction, PillButton, SendButton } from "./page-frame"
import { ComposerBox, PromptForm } from "./composer"
import { useDevice } from "./responsive"
import { StageList, WorkSpinner } from "./work-marks"

/** A bot's face, as a tile or card draws it. */
type Coin = { face: Face; name?: string }

/** A canvas's mark: its icon or emoji on a square in its own hue. */
export function CanvasMark({
  mark,
  hue,
  size = 36,
  className,
}: {
  mark?: string
  hue: number
  size?: number
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[30%] bg-(--cv-pale) text-(--cv-ink)",
        CANVAS_HUE_CLASS,
        className,
      )}
      style={{ ...canvasHueStyle(hue), width: size, height: size }}
    >
      {isEmoji(mark) ? (
        <span style={{ fontSize: size * 0.55 }}>{mark}</span>
      ) : (
        createElement(markIcon(mark), { style: { width: size * 0.5, height: size * 0.5 } })
      )}
    </span>
  )
}

/** A short line of bars, the shape of a widget's or a page's numbers. */
function Spark({ values, hue, className }: { values: number[]; hue: number; className?: string }) {
  const top = Math.max(1, ...values)
  return (
    <span
      aria-hidden
      className={cn("flex w-full items-end gap-[3px]", CANVAS_HUE_CLASS, className)}
      style={canvasHueStyle(hue)}
    >
      {values.map((v, i) => (
        <span
          key={i}
          className={cn("flex-1 rounded-sm bg-(--cv-bar)", i < values.length - 1 && "opacity-45")}
          style={{ height: `${Math.max(8, (v / top) * 100)}%` }}
        />
      ))}
    </span>
  )
}

/**
 * A seeded widget's own face, as the host would draw it: its title and age, the value large, a line
 * under it, a spark from 4×2 and rows at 4×4. The live board draws the host's picture instead.
 */
export function DrawnWidget({
  title,
  mark,
  hue,
  size,
  drawn,
}: {
  title: string
  mark?: string
  hue: number
  size: WidgetSize
  drawn: Drawn
}) {
  const big = size === "4x4"
  const value = drawn.value ?? drawn.kpis[0]?.[1] ?? ""
  return (
    <span className="flex size-full flex-col gap-1 p-3.5 text-left">
      <span className="flex items-center gap-1.5">
        <CanvasMark mark={mark} hue={hue} size={20} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{title}</span>
        {drawn.wage && <span className="text-[11px] text-muted-foreground">{drawn.wage}</span>}
      </span>
      <span
        className="mt-auto leading-none font-semibold tracking-tight tabular-nums"
        style={{ fontSize: big ? 44 : value.length > 6 ? 28 : 34 }}
      >
        {value}
      </span>
      <span className="truncate text-[13px] text-muted-foreground">
        {drawn.sub ?? drawn.kpis[0]?.[0]}
      </span>
      {size !== "2x2" && drawn.spark && (
        <Spark values={drawn.spark} hue={hue} className={big ? "mt-2 h-16" : "mt-1 h-7"} />
      )}
      {big && drawn.wrows && (
        <span className="mt-2 flex flex-col divide-y divide-border text-[13px]">
          {drawn.wrows.map(([a, b]) => (
            <span key={a} className="flex justify-between py-1.5">
              <span>{a}</span>
              <span className="text-muted-foreground">{b}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  )
}

/** A widget on its own at its size, as a preview or the home screen shows it. */
export function WidgetFace({ size, children }: { size: WidgetSize; children: ReactNode }) {
  const [w, h] = TILE_PX[size]
  return (
    <span
      className="block shrink-0 overflow-hidden rounded-[26px] bg-card text-card-foreground ring-1 ring-border"
      style={{ width: w, height: h }}
    >
      {children}
    </span>
  )
}

/**
 * One widget on the board, at its size. Tapping it opens its canvas; while you arrange the board it
 * wiggles, with an X to take it off, an arrow to move it one place earlier and a chip that steps
 * through the sizes the widget allows. The
 * face shows whose canvas it is when the board holds more than one bot's.
 */
export function WidgetTile({
  title,
  size,
  sizes,
  bot,
  coin,
  editing,
  onOpen,
  onRemove,
  onCycle,
  onEarlier,
  children,
}: {
  title: string
  size: WidgetSize
  sizes: WidgetSize[]
  /** Whose canvas, where the board holds more than one bot's. */
  bot?: string
  /** A real bot's face, in place of the seed's. */
  coin?: Coin
  editing?: boolean
  onOpen?: () => void
  onRemove?: () => void
  onCycle?: () => void
  /** Moves it one place earlier on the board; absent on the first tile. */
  onEarlier?: () => void
  children: ReactNode
}) {
  const [w, h] = TILE_PX[size]
  return (
    <div
      className={cn("relative", editing && "animate-[wiggle_0.3s_ease-in-out_infinite_alternate]")}
      style={{
        width: w,
        height: h,
        gridColumn: `span ${size === "2x2" ? 1 : 2}`,
        gridRow: `span ${size === "4x4" ? 2 : 1}`,
      }}
    >
      <button
        type="button"
        aria-label={editing ? `${title}, ${sizeWords(size)}` : `Open ${title}`}
        onClick={editing ? undefined : onOpen}
        className="size-full overflow-hidden rounded-[26px] bg-card ring-1 ring-border"
      >
        {children}
      </button>
      {(coin ?? bot) && !editing && (
        <CoinFace
          coin={coin ?? botById(bot ?? "")}
          size={22}
          className="absolute right-2.5 bottom-2.5"
        />
      )}
      {editing && (
        <>
          <button
            type="button"
            aria-label={`Take ${title} off the board`}
            onClick={onRemove}
            className="absolute -top-2 -left-2 inline-flex size-8 items-center justify-center rounded-full bg-foreground text-background shadow after:absolute after:-inset-1.5"
          >
            <XIcon aria-hidden className="size-4" />
          </button>
          {onEarlier && (
            <button
              type="button"
              aria-label={`Move ${title} earlier`}
              onClick={onEarlier}
              className="absolute -top-2 -right-2 inline-flex size-8 items-center justify-center rounded-full bg-foreground text-background shadow after:absolute after:-inset-1.5"
            >
              <ArrowLeftIcon aria-hidden className="size-4" />
            </button>
          )}
          {sizes.length > 1 && (
            <button
              type="button"
              aria-label={`Make ${title} another size`}
              onClick={onCycle}
              className="absolute right-2.5 bottom-2.5 inline-flex h-8 items-center rounded-full bg-foreground px-3 text-xs font-semibold whitespace-nowrap text-background shadow after:absolute after:-inset-1.5"
            >
              {sizeWords(size)}
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** The board: tiles in a grid of 170 px steps, two across on a phone, four on a tablet, five wider. */
export function BoardGrid({ children }: { children: ReactNode }) {
  const device = useDevice()
  const cols = device === "phone" ? 2 : device === "tablet" ? 4 : 5
  return (
    <div
      className="grid gap-4"
      style={{
        gridTemplateColumns: `repeat(${cols}, 170px)`,
        gridAutoRows: "170px",
        gridAutoFlow: "dense",
      }}
    >
      {children}
    </div>
  )
}

/** The board's head: its name and count, Edit or Done, and the button that adds a widget. */
export function BoardHead({
  count,
  editing,
  onEdit,
  onAdd,
}: {
  count: number
  editing: boolean
  onEdit: () => void
  /** Left out where the host draws no widgets. */
  onAdd?: () => void
}) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="flex flex-1 items-center gap-2 text-[15px] font-semibold">
        <LayoutGridIcon aria-hidden className="size-4" />
        Your board
        <span className="font-medium text-muted-foreground tabular-nums">{count}</span>
      </h2>
      {count > 0 && (
        <PillButton size={44} dark={editing} onClick={onEdit}>
          {editing ? "Done" : "Edit"}
        </PillButton>
      )}
      {onAdd && (
        <PillButton size={44} onClick={onAdd}>
          <PlusIcon aria-hidden className="size-4" />
          Widget
        </PillButton>
      )}
    </div>
  )
}

/** A page's bars, as a canvas's card and a story's page draw its numbers. */
export function PageBars({
  bars,
  hue,
  className,
}: {
  bars: number[]
  hue: number
  className?: string
}) {
  return <Spark values={bars} hue={hue} className={className} />
}

/**
 * A canvas in the list: its picture or bars, its title, what it's doing or when it last changed,
 * and its marks: a widget, a pin, a lock for one from the Gallery, and its bot's face for everyone's.
 */
export function CanvasCard({
  canvas,
  art,
  face,
  coin,
  onOpen,
}: {
  canvas: CanvasView
  /** Its picture: the host's tile image, or the seed's bars. */
  art: ReactNode
  face?: boolean
  /** A real bot's face, in place of the seed's. */
  coin?: Coin
  onOpen: () => void
}) {
  const line = cardLine(canvas)
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex flex-col overflow-hidden rounded-3xl bg-card text-left ring-1",
        canvas.build?.phase === "waiting" ? "ring-2 ring-info" : "ring-border",
        canvas.archived && "opacity-60",
      )}
    >
      <span
        className={cn(
          "relative flex h-24 items-end overflow-hidden bg-(--cv-plate) px-4 pb-3",
          CANVAS_HUE_CLASS,
        )}
        style={canvasHueStyle(canvas.hue)}
      >
        {art}
        <span className="absolute top-3 left-3 flex gap-1.5">
          {canvas.widget && (
            <span className="inline-flex h-6 items-center rounded-full bg-background/85 px-2 text-[11px] font-semibold whitespace-nowrap">
              Widget
            </span>
          )}
          {canvas.foreign && (
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-background/85">
              <LockIcon aria-label="From the Gallery" className="size-3.5" />
            </span>
          )}
        </span>
        {canvas.pinned && (
          <PinIcon aria-label="Pinned" className="absolute top-3.5 right-3.5 size-4" />
        )}
      </span>
      <span className="flex items-center gap-2.5 p-3.5">
        <CanvasMark mark={canvas.mark} hue={canvas.hue} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{canvas.title}</span>
          <span
            className={cn(
              "flex items-center gap-1.5 text-[13px]",
              line.tone === "info" ? "font-medium text-info-ink" : "text-muted-foreground",
            )}
          >
            {line.tone === "work" && <WorkSpinner className="size-3.5" />}
            <span className="truncate">{line.t}</span>
          </span>
        </span>
        {face && <CoinFace coin={coin ?? botById(canvas.bot)} size={26} />}
      </span>
    </button>
  )
}

/**
 * A canvas's header. On a phone it is the floating pieces a thread and a room have: 48px back, the
 * mark with the title in a pill, History and the menu. Wider, it is the row a meeting's page has.
 */
export function CanvasHead({
  title,
  line,
  mark,
  hue,
  backLabel,
  onBack,
  onWidget,
  historyOpen,
  onHistory,
  onMore,
}: {
  title: string
  line: ReactNode
  mark?: string
  hue: number
  backLabel?: string
  onBack?: () => void
  /** Left out where the host draws no widgets; a phone keeps Widget in the menu. */
  onWidget?: () => void
  historyOpen?: boolean
  onHistory?: () => void
  onMore: (button: HTMLElement) => void
}) {
  const back = backLabel ?? "Canvas"
  if (useDevice() === "phone")
    return (
      <header className="grid shrink-0 grid-cols-[48px_minmax(0,1fr)_48px_48px] items-center gap-2 px-3 py-2">
        <FloatButton aria-label={`Back to ${back}`} onClick={onBack}>
          <ArrowLeftIcon aria-hidden />
        </FloatButton>
        <div className="flex h-12 max-w-full min-w-0 items-center gap-2 justify-self-center rounded-full bg-background/85 py-1.5 pr-4 pl-2 shadow-sm ring-1 ring-border backdrop-blur-md">
          <CanvasMark mark={mark} hue={hue} size={32} />
          <div className="min-w-0">
            <h2 className="truncate text-sm leading-tight font-semibold">{title}</h2>
            <p className="flex items-center gap-1 text-xs leading-tight text-muted-foreground">
              {line}
            </p>
          </div>
        </div>
        <FloatButton aria-label="History" onClick={onHistory}>
          <HistoryIcon aria-hidden />
        </FloatButton>
        <FloatButton
          aria-label="Canvas options"
          aria-haspopup="menu"
          onClick={(e) => onMore(e.currentTarget)}
        >
          <EllipsisIcon aria-hidden />
        </FloatButton>
      </header>
    )
  return (
    <header className="flex shrink-0 items-center gap-3 px-7 pt-5 pb-2">
      <BackButton to={back} onClick={onBack} />
      <CanvasMark mark={mark} hue={hue} size={40} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg font-semibold">{title}</h2>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">{line}</p>
      </div>
      {onWidget && (
        <HeadAction icon={FrameIcon} onClick={onWidget}>
          Widget
        </HeadAction>
      )}
      <HeadAction icon={HistoryIcon} dark={historyOpen} onClick={onHistory}>
        History
      </HeadAction>
      <MoreButton label="Canvas options" onOpen={onMore} />
    </header>
  )
}

/** A live canvas's header: its version, or what its build is doing, under its title. */
export function PageHeader({
  canvas: c,
  ...rest
}: {
  canvas: CanvasView
  historyOpen: boolean
  backLabel?: string
  onBack: () => void
  onWidget?: () => void
  onHistory: () => void
  onMore: (button: HTMLElement) => void
}) {
  const waits = c.build?.phase === "waiting"
  const words = c.build
    ? c.version
      ? `v${c.version} · ${waits ? "waiting for your OK" : "changing"}`
      : waits
        ? "Waiting for your OK"
        : "Building the first version"
    : c.version
      ? `v${c.version}`
      : "No page yet"
  return (
    <CanvasHead
      title={c.title}
      mark={c.mark}
      hue={c.hue}
      line={
        <>
          {c.build && <WorkSpinner className="size-3 shrink-0" />}
          <span className="truncate">{words}</span>
        </>
      }
      {...rest}
    />
  )
}

/** The band over a canvas from the Gallery or a file: it runs locked down until you trust it. */
export function ForeignBand({ onTrust }: { onTrust: () => void }) {
  return (
    <div className="flex items-center gap-3 bg-warning/15 px-4 py-2.5 text-sm">
      <LockIcon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1">From the Gallery. Runs locked down until you trust it.</span>
      <PillButton size={44} onClick={onTrust}>
        Trust
      </PillButton>
    </div>
  )
}

/**
 * The band over a Gallery canvas the store has moved past: Update takes the newer page, unless it
 * needs a newer plugin; a canvas the store no longer lists says so.
 */
export function GalleryBand({
  latest,
  needs,
  busy,
  onUpdate,
}: {
  latest?: string
  needs?: string
  busy?: boolean
  onUpdate: () => void
}) {
  return (
    <div className="flex items-center gap-3 bg-info/15 px-4 py-2.5 text-sm">
      <span className="flex-1">
        {!latest
          ? "No longer in the Gallery."
          : needs
            ? `Version ${latest} needs plugin ${needs}.`
            : `Version ${latest} is in the Gallery.`}
      </span>
      {latest && !needs && (
        <PillButton size={44} disabled={busy} onClick={onUpdate}>
          Update
        </PillButton>
      )}
    </div>
  )
}

/** The band while you point at a part of the page. */
export function PointBand({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="flex items-center gap-3 bg-info/15 px-4 py-2.5 text-sm font-medium text-info-ink">
      <CrosshairIcon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1">Tap a part of the page</span>
      <PillButton size={44} onClick={onCancel}>
        Cancel
      </PillButton>
    </div>
  )
}

/** Where a canvas has no page yet: the plan waits, the first version is building, or nothing yet. */
export function NoPage({ build }: { build?: BuildView }) {
  const waiting = build?.phase === "waiting"
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      {build && !waiting && <WorkSpinner className="size-6" />}
      <p className="text-lg font-semibold">
        {waiting
          ? "The plan waits for your OK"
          : build
            ? "Building the first version…"
            : "Nothing published yet"}
      </p>
      <p className="max-w-xs text-sm text-muted-foreground">
        {waiting
          ? "Approve it in Change it, or type there to change the plan."
          : build
            ? "It goes live once it passes its checks."
            : "Ask for a change to build its first version."}
      </p>
    </div>
  )
}

/** A seeded canvas's page, as the bot might have written it: its numbers, a week of bars, its rows. */
export function DrawnPage({ title, hue, drawn }: { title: string; hue: number; drawn: Drawn }) {
  const phone = useDevice() === "phone"
  return (
    <div className={cn("mx-auto flex w-full max-w-[880px] flex-col gap-4", phone ? "p-4" : "p-8")}>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="grid grid-cols-3 gap-3">
        {drawn.kpis.map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-card p-3 ring-1 ring-border">
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className="truncate text-lg font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div data-part="bars" className="rounded-2xl bg-card p-4 ring-1 ring-border">
        <PageBars bars={drawn.bars} hue={hue} className="h-32" />
      </div>
      {drawn.rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-2xl bg-card px-4 ring-1 ring-border">
          {drawn.rows.map(([a, b]) => (
            <li key={a} className="flex justify-between py-3 text-[15px]">
              <span>{a}</span>
              <span className="text-muted-foreground">{b}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A build's steps: plan, build or draw the widget, then the checks on phone and tablet. */
export function BuildSteps({ build }: { build: BuildView }) {
  return (
    <StageList
      steps={stepsOf(build).map((s) => ({
        t: s.name,
        done: s.state === "done",
        now: s.state === "now",
      }))}
    />
  )
}

/** A plan that waits for your OK: what was asked, the bot's plan in its words, Approve and Stop. */
export function PlanCard({
  build,
  onApprove,
  onStop,
}: {
  build: BuildView
  onApprove: () => void
  onStop: () => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-[22px] p-4 ring-2 ring-info">
      <p className="text-sm font-semibold text-info-ink">Waiting for your OK</p>
      {build.ask && <p className="text-[15px] font-medium">{build.ask}</p>}
      {build.plan && <p className="text-[15px] text-foreground/80">{build.plan}</p>}
      <div className="flex gap-2">
        <PillButton size={44} dark className="flex-1" onClick={onApprove}>
          Approve
        </PillButton>
        <PillButton size={44} className="flex-1" onClick={onStop}>
          Stop
        </PillButton>
      </div>
      <p className="text-[13px] text-muted-foreground">Type below to change the plan.</p>
    </div>
  )
}

/** The versions: each one's line, the live one marked, and Go back to this on the rest. */
export function VersionList({
  versions,
  live,
  onRestore,
}: {
  versions: VersionView[]
  live: number
  onRestore: (version: number) => void
}) {
  if (!versions.length) return null
  return (
    <section aria-label="Versions" className="flex flex-col gap-1">
      <h3 className="text-[15px] font-semibold">Versions</h3>
      <ul className="flex flex-col divide-y divide-border">
        {versions.map((v) => (
          <li key={v.version} className="flex items-center gap-3 py-2.5">
            <span className="w-8 text-sm font-semibold tabular-nums">v{v.version}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{v.line}</span>
              <span className="block text-xs text-muted-foreground">
                {[
                  v.when,
                  v.version === live ? "Live" : undefined,
                  v.checked ? "checked" : undefined,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {v.version !== live && (
              <PillButton
                size={44}
                label={`Go back to v${v.version}`}
                onClick={() => onRestore(v.version)}
              >
                <RotateCcwIcon aria-hidden className="size-3.5" />
                Go back
              </PillButton>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The box under the changes: say what to change, or point at a part of the page first. */
export function ChangeBox({
  value,
  onChange,
  onSend,
  planning,
  pointAt,
  onPoint,
  onUnpoint,
  onAdd,
  onPasteFiles,
  files,
  label,
}: {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  /** The plan waits, so what's typed changes the plan. */
  planning?: boolean
  /** The part pointed at, as its label. */
  pointAt?: string
  onPoint?: () => void
  onUnpoint?: () => void
  /** Adds images or files to go with the ask, a sample to copy or data to show. */
  onAdd?: () => void
  onPasteFiles?: (files: File[]) => void
  files?: { name: string; onRemove: () => void }[]
  /** The box's words where neither Change it nor Change the plan fits. */
  label?: string
}) {
  const chips = (
    <>
      {pointAt && (
        <span className="inline-flex h-9 max-w-full items-center gap-1.5 self-start rounded-full bg-info/15 pr-1 pl-3 text-xs font-medium text-info-ink">
          <CrosshairIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{pointAt}</span>
          <button
            type="button"
            aria-label="Stop pointing"
            onClick={onUnpoint}
            className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full before:absolute before:-inset-2 before:content-[''] hover:bg-info/20"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        </span>
      )}
      {files?.map((f, i) => (
        <span
          key={`${f.name}-${i}`}
          className="inline-flex h-9 max-w-[220px] items-center gap-1.5 rounded-full bg-background pr-1 pl-3 text-xs font-medium shadow-sm"
        >
          <FileIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate">{f.name}</span>
          <button
            type="button"
            aria-label={`Remove ${f.name}`}
            onClick={f.onRemove}
            className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground before:absolute before:-inset-2 before:content-[''] hover:bg-accent hover:text-foreground"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        </span>
      ))}
    </>
  )
  return (
    <ComposerBox files={pointAt || files?.length ? chips : undefined}>
      <PromptForm
        multiline
        value={value}
        onChange={onChange}
        onSend={onSend}
        onPasteFiles={onPasteFiles}
        label={label ?? (planning ? "Change the plan…" : "Change it…")}
        before={
          onPoint || onAdd ? (
            <>
              {onAdd && (
                <button
                  type="button"
                  aria-label="Add images or files"
                  onClick={onAdd}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
                >
                  <PlusIcon aria-hidden className="size-5" />
                </button>
              )}
              {onPoint && (
                <button
                  type="button"
                  aria-label="Point at a part of the page"
                  onClick={onPoint}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
                >
                  <CrosshairIcon aria-hidden className="size-5" />
                </button>
              )}
            </>
          ) : undefined
        }
        after={(typed) => <SendButton typed={typed} />}
      />
    </ComposerBox>
  )
}

/**
 * The changes beside a page, or over it on a phone: the plan waiting for your OK or the build's
 * steps, then the versions, with the box at the foot.
 */
export function ChangesPanel({
  canvas,
  botName,
  versions,
  onClose,
  onApprove,
  onStop,
  onRestore,
  box,
  note,
}: {
  canvas: CanvasView
  botName: string
  versions: VersionView[]
  onClose: () => void
  onApprove: () => void
  onStop: () => void
  onRestore: (version: number) => void
  box: ReactNode
  /** A line from the host, such as why the last build stopped. */
  note?: string
}) {
  const phone = useDevice() === "phone"
  const build = canvas.build
  return (
    <aside
      aria-label="Changes"
      className={cn(
        "flex min-h-0 flex-col bg-background",
        phone ? "absolute inset-0 z-20" : "w-[380px] shrink-0 border-l border-border",
      )}
    >
      <header className="flex items-center gap-2 px-4 pt-3 pb-2">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">Changes</span>
          <span className="block truncate text-xs text-muted-foreground">
            {canvas.title} · {botName}
          </span>
        </span>
        <button
          type="button"
          aria-label="Close the changes"
          onClick={onClose}
          className="inline-flex size-11 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-1 pb-4">
        {build?.phase === "waiting" ? (
          <PlanCard build={build} onApprove={onApprove} onStop={onStop} />
        ) : build ? (
          <>
            {build.ask && <p className="text-[15px] font-medium">{build.ask}</p>}
            <BuildSteps build={build} />
          </>
        ) : null}
        {note && (
          <p className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive-ink">{note}</p>
        )}
        <VersionList versions={versions} live={canvas.version} onRestore={onRestore} />
        {!build && !versions.length && !note && (
          <p className="text-sm text-muted-foreground">
            Say what to change. Each change is checked, then goes live as a new version.
          </p>
        )}
      </div>
      <div className="border-t border-border p-3">{box}</div>
    </aside>
  )
}
