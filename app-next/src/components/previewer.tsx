/**
 * The Previewer, as Panel draws it: a file opens beside what you were doing rather than over it. On
 * a phone it is a sheet that leaves the top of the screen showing; from 1024 px it is a panel at the
 * right edge, with the screen still there to its left. A picture is drawn whole, double tap to zoom,
 * with its details and the other files it came with. A note reads as the chat draws a reply, and
 * where the host can save it, Write edits its markdown, beside a live preview on a desktop. Any file
 * can be asked about, in the same chat, with the file.
 */
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  FileIcon,
  FileTextIcon,
  GlobeIcon,
  ImageIcon,
  MusicIcon,
  VideoIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"

import { swapTabs, swapTabsAcross, useClosing } from "@/lib/motion"
import { Skeleton } from "@/components/skeleton"
import { openLink } from "@/lib/open-link"
import {
  changedLines,
  changedWords,
  NOTE_DRAWN_MAX,
  previewSub,
  previewView,
  shapeOf,
  stepTo,
  type PreviewFile,
  type PreviewView,
} from "@/lib/preview-file"
import { words as saidBy } from "@/lib/profile-words"
import { previewerPage } from "@/lib/sandboxed-document"
import { tell } from "@/lib/tell"
import { whenOf } from "@/lib/threads"
import { cn } from "@/lib/utils"
import { PromptForm } from "./composer"
import { Markdown } from "./markdown"
import { SendButton } from "./page-frame"
import { Presence } from "./presence"
import { useDevice } from "./responsive"
import { AskOnce } from "./sheets"

export type { PreviewFile } from "@/lib/preview-file"

/** A picture's two tabs: its details, and the files it came with. */
export type PictureTab = "details" | "others"
/** A note's two tabs. Write shows only where the host can save the note. */
export type NoteTab = "read" | "write"

const PICTURE_TABS: readonly PictureTab[] = ["others", "details"]
const NOTE_TABS: readonly NoteTab[] = ["read", "write"]

const VIEW_ICON: Record<PreviewView, LucideIcon> = {
  image: ImageIcon,
  video: VideoIcon,
  audio: MusicIcon,
  note: FileTextIcon,
  page: GlobeIcon,
  file: FileIcon,
}

export interface PreviewerProps {
  files: PreviewFile[]
  index: number
  onIndex: (index: number) => void
  onClose: () => void
  /** The tab beside Details on a picture, which lists the files around it: Same chat, Same folder. */
  others?: string
  /**
   * Asks about the file in the same chat, with the file. No box where nothing can be asked. Says
   * whether the chat took it: one that can't yet keeps the words in the box.
   */
  onAsk?: (words: string) => boolean
  /** Saves a note's new words. Write shows only where this is given. */
  onSave?: (text: string) => Promise<void>
  /** Deletes a note the host can save, as a bot's own files can be. */
  onRemove?: () => Promise<void>
  /** Reads a file again that couldn't be read. */
  onRetry?: () => void
  /** A picture has painted, so the screen can keep a copy of it on this device. */
  onPainted?: (file: PreviewFile) => void
  /** Now, for the times the details print. */
  now?: number
  /** Where a moment opens: the tab, Write, its words typed, and Discard changes asked. */
  start?: { tab?: PictureTab; note?: NoteTab; draft?: string; leaving?: boolean }
}

export function Previewer(props: PreviewerProps) {
  const { files, index, onClose } = props
  const file = files[index]
  const device = useDevice()
  const view = file ? previewView(file.type, file.name) : "file"
  const [note, setNote] = useState<NoteTab>(props.start?.note ?? "read")
  const writing = view === "note" && note === "write" && Boolean(props.onSave)
  const [draft, setDraft] = useState<string | undefined>(props.start?.draft)
  // What the host holds once a save is through, ahead of the caller reading it back.
  const [saved, setSaved] = useState<string>()
  const content = useRef<HTMLDivElement>(null)
  const base = saved ?? file?.text ?? ""
  const words = draft ?? base
  const edited = draft !== undefined && draft !== base
  // Discard changes asked, and what it leaves for: closing, or the file a step goes to.
  const [leaving, setLeaving] = useState<"close" | number | undefined>(
    props.start?.leaving ? "close" : undefined,
  )
  const leave = () => (edited ? setLeaving("close") : onClose())

  // Another file drops what was typed in the last one, and opens on Read.
  const key = file?.key
  const [shown, setShown] = useState(key)
  if (shown !== key) {
    setShown(key)
    setDraft(undefined)
    setSaved(undefined)
    setNote("read")
  }

  if (!file) return null
  const goTo = (next: number, from: number) => {
    const dir: 1 | -1 = next > from ? 1 : -1
    swapTabs(() => props.onIndex(next), dir, content.current)
  }
  const step = (by: -1 | 1) => {
    const next = stepTo(index, files.length, by)
    if (next === undefined) return
    if (edited) setLeaving(next)
    else goTo(next, index)
  }

  return (
    <PanelFrame
      label={file.name}
      onClose={leave}
      onKeyDown={(e) => {
        if (writing || (e.target as HTMLElement).closest("input, textarea")) return
        if (e.key === "ArrowLeft") step(-1)
        if (e.key === "ArrowRight") step(1)
      }}
      width={
        writing && device === "desktop"
          ? "w-[min(880px,72%)]"
          : view === "image"
            ? "w-[min(720px,56%)]"
            : undefined
      }
    >
      <PanelHead
        file={file}
        view={view}
        sub={edited ? "Edited · not saved" : previewSub(file)}
        count={files.length}
        index={index}
        onStep={step}
        onClose={leave}
      />
      <div ref={content} className="flex min-h-0 flex-1 flex-col">
        <div className={cn("flex min-h-0 flex-1 flex-col", !file.loading && "m-loaded")}>
      {file.loading ? (
        <Middle>
          <div className="w-full">
            <Skeleton shape="rows" count={4} label={`Opening ${file.name}…`} />
          </div>
        </Middle>
      ) : file.failed ? (
        <Middle>
          <p className="max-w-72 text-center text-[15px] text-muted-foreground">{file.failed}</p>
          {props.onRetry && (
            <button
              type="button"
              onClick={props.onRetry}
              className="h-11 rounded-full bg-muted px-5 font-medium whitespace-nowrap hover:bg-accent"
            >
              Try again
            </button>
          )}
        </Middle>
      ) : view === "image" ? (
        <Picture
          file={file}
          files={files}
          index={index}
          others={props.others}
          start={props.start?.tab}
          now={props.now}
          onIndex={(next) => goTo(next, index)}
          onPainted={props.onPainted}
        />
      ) : view === "note" ? (
        <NoteBody
          file={file}
          tab={writing ? "write" : "read"}
          onTab={props.onSave ? setNote : undefined}
          words={words}
          onWords={setDraft}
          split={writing && device === "desktop"}
        />
      ) : view === "video" ? (
        <Middle>
          <video
            controls
            playsInline
            src={file.src}
            aria-label={file.name}
            className="max-h-full max-w-full rounded-[18px] bg-muted"
          />
        </Middle>
      ) : view === "audio" ? (
        <Middle>
          <span className="inline-flex size-20 items-center justify-center rounded-3xl bg-muted">
            <MusicIcon aria-hidden className="size-8 text-muted-foreground" />
          </span>
          <audio controls src={file.src} aria-label={file.name} className="w-full max-w-80" />
        </Middle>
      ) : view === "page" ? (
        <div className="min-h-0 flex-1 px-4 pb-3">
          <iframe
            title={file.name}
            sandbox="allow-scripts"
            srcDoc={previewerPage(file.text ?? "", file.folder)}
            className="size-full rounded-[18px] bg-background ring-1 ring-border"
          />
        </div>
      ) : (
        <Middle>
          <span className="inline-flex size-20 items-center justify-center rounded-3xl bg-muted">
            <FileIcon aria-hidden className="size-8 text-muted-foreground" />
          </span>
          <p className="text-center text-[15px] text-muted-foreground">
            The app can’t show this kind of file.
          </p>
          {file.src && (
            <button
              type="button"
              onClick={() => openLink(file.src!)}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-muted px-5 font-medium whitespace-nowrap hover:bg-accent"
            >
              <DownloadIcon aria-hidden className="size-4" />
              Download
            </button>
          )}
        </Middle>
      )}
        </div>
      </div>
      {writing ? (
        <WriteFoot
          lines={edited ? changedLines(base, words) : 0}
          onUndo={() => setDraft(undefined)}
          onSave={async () => {
            try {
              await props.onSave!(words)
              setSaved(words)
              setDraft(undefined)
              tell("Saved")
            } catch (error) {
              tell.error(saidBy(error, "Couldn’t save it."))
            }
          }}
          onRemove={props.onRemove}
          name={file.name}
        />
      ) : (
        props.onAsk &&
        !file.loading &&
        !file.failed && <AskAbout file={file} view={view} onAsk={props.onAsk} />
      )}
      <Presence>
        {leaving !== undefined && (
          <AskOnce
            title="Discard changes?"
            body={`What you typed in ${file.name} isn’t saved.`}
            yes="Discard"
            no="Keep editing"
            onYes={() => {
              setLeaving(undefined)
              setDraft(undefined)
              if (leaving === "close") onClose()
              else goTo(leaving, index)
            }}
            onNo={() => setLeaving(undefined)}
          />
        )}
      </Presence>
    </PanelFrame>
  )
}

/**
 * The Previewer's frame, for anything opened beside a screen rather than over it: a sheet on a phone
 * that leaves the top of the screen showing, a panel at the right edge from 1024 px. Escape closes it.
 */
export function PanelFrame({
  label,
  onClose,
  onKeyDown,
  width,
  children,
}: {
  label: string
  onClose: () => void
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void
  /** The panel's width from 1024 px, 460 px unless given. */
  width?: string
  children: ReactNode
}) {
  const wide = useDevice() !== "phone"
  const closing = useClosing()

  // Keys reach the panel only from inside it, so it takes focus as it opens and gives it back to
  // what had it as it goes. This runs before Write's box takes focus, so the box keeps it.
  const frame = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null
    frame.current?.focus({ preventScroll: true })
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])

  const panel = (
    <section
      ref={frame}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose()
        else onKeyDown?.(e)
      }}
      className={cn(
        "relative flex min-h-0 flex-col bg-popover text-popover-foreground outline-none",
        wide
          ? "m-panel pointer-events-auto h-full shadow-xl ring-1 ring-border"
          : "m-sheet h-full rounded-t-[28px] shadow-xl",
        wide && (width ?? "w-[460px]"),
      )}
    >
      {!wide && (
        <span aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border" />
      )}
      {children}
    </section>
  )

  // A phone's sheet stands on a dimmed screen that closes it; a wide panel leaves the screen as it
  // is, so you can read it beside the file. The panel's frame spans the screen, so its width can be
  // a share of it, and lets every tap outside the panel through.
  return wide ? (
    <div
      data-closing={closing || undefined}
      className="pointer-events-none absolute inset-0 z-30 flex justify-end overflow-clip pt-[var(--safe-top)]"
    >
      {panel}
    </div>
  ) : (
    <div
      data-closing={closing || undefined}
      className="absolute inset-0 z-30 flex flex-col justify-end overflow-clip"
    >
      <div aria-hidden className="m-scrim absolute inset-0 bg-black/32" onClick={onClose} />
      <div className="relative flex h-[calc(100%-var(--safe-top)-4.5rem)] flex-col">{panel}</div>
    </div>
  )
}

/** The panel's head: what the file is, its name, the line under it, the arrows and Close. */
function PanelHead({
  file,
  view,
  sub,
  count,
  index,
  onStep,
  onClose,
}: {
  file: PreviewFile
  view: PreviewView
  sub: string
  count: number
  index: number
  onStep: (by: -1 | 1) => void
  onClose: () => void
}) {
  const Icon = VIEW_ICON[view]
  return (
    <header className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-3">
      <span
        aria-hidden
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted"
      >
        <Icon className="size-5 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{file.name}</p>
        {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
      </div>
      {count > 1 && (
        <>
          <RoundButton
            label="Previous file"
            disabled={index === 0}
            onClick={() => onStep(-1)}
            icon={ChevronLeftIcon}
          />
          <RoundButton
            label="Next file"
            disabled={index === count - 1}
            onClick={() => onStep(1)}
            icon={ChevronRightIcon}
          />
        </>
      )}
      <RoundButton label="Close" onClick={onClose} icon={XIcon} />
    </header>
  )
}

export function RoundButton({
  label,
  icon: Icon,
  onClick,
  disabled,
}: {
  label: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent disabled:opacity-35 disabled:hover:bg-transparent"
    >
      <Icon aria-hidden className="size-5" />
    </button>
  )
}

/** What fills the panel when it isn't a picture or a note: one thing, centred. */
function Middle({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 pb-4">
      {children}
    </div>
  )
}

/** Two or three tabs in one pill: the picture's, or the note's Read and Write. */
function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string
  tabs: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex shrink-0 gap-1 rounded-full bg-muted p-1"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "h-9 flex-1 rounded-full px-4 text-sm font-medium whitespace-nowrap",
            value === tab.id
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

const ZOOM_MAX = 6

interface View {
  scale: number
  x: number
  y: number
}

/**
 * A picture drawn whole in a box that takes the room the details leave, never less than half the
 * screen. A wheel or a trackpad pinch zooms at the pointer, two fingers pinch on a touch screen,
 * a zoomed picture drags around, and a double tap or double click goes in or back to whole.
 */
function ZoomBox({
  src,
  name,
  onShape,
  onPainted,
}: {
  src: string
  name: string
  onShape: (w: number, h: number) => void
  onPainted?: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 })
  const now = useRef(view)
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  // Zooms by `by` with the point (x, y), from the box's centre, staying where it is.
  const zoomAt = (by: number, x: number, y: number) => {
    const el = box.current
    const was = now.current
    const scale = Math.min(ZOOM_MAX, Math.max(1, was.scale * by))
    const k = scale / was.scale
    set(el, { scale, x: x - (x - was.x) * k, y: y - (y - was.y) * k })
  }
  const set = (el: HTMLElement | null, next: View) => {
    // A picture never leaves the box: at whole size it sits centred, zoomed it pans to its edges.
    const w = el ? ((next.scale - 1) * el.clientWidth) / 2 : 0
    const h = el ? ((next.scale - 1) * el.clientHeight) / 2 : 0
    const view =
      next.scale <= 1
        ? { scale: 1, x: 0, y: 0 }
        : {
            scale: next.scale,
            x: Math.min(w, Math.max(-w, next.x)),
            y: Math.min(h, Math.max(-h, next.y)),
          }
    now.current = view
    setView(view)
  }
  const fromCentre = (clientX: number, clientY: number) => {
    const rect = box.current!.getBoundingClientRect()
    return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 }
  }

  // The wheel has to be held from the page, which React's own listener can't do.
  const wheel = useEffectEvent((e: WheelEvent) => {
    // A trackpad pinch comes as a wheel with Ctrl held, in smaller steps.
    const by = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))
    // Whole, a wheel down has nothing to zoom out of: let the details below scroll.
    if (!e.ctrlKey && now.current.scale <= 1 && by <= 1) return
    e.preventDefault()
    const at = fromCentre(e.clientX, e.clientY)
    zoomAt(by, at.x, at.y)
  })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const listen = (e: WheelEvent) => wheel(e)
    el.addEventListener("wheel", listen, { passive: false })
    return () => el.removeEventListener("wheel", listen)
  }, [])

  const zoomed = view.scale > 1
  return (
    <div
      ref={box}
      className={cn(
        "relative min-h-[clamp(240px,50dvh,640px)] flex-1 overflow-hidden rounded-[18px] bg-muted",
        // Whole, a drag scrolls the details; zoomed, it moves the picture.
        zoomed ? "cursor-grab touch-none active:cursor-grabbing" : "touch-pan-y",
      )}
      onDoubleClick={(e) => {
        const at = fromCentre(e.clientX, e.clientY)
        if (zoomed) set(box.current, { scale: 1, x: 0, y: 0 })
        else zoomAt(2.5, at.x, at.y)
      }}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const all = pointers.current
        const last = all.get(e.pointerId)
        if (!last) return
        const before = [...all.values()]
        all.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (all.size === 2) {
          const after = [...all.values()]
          const gap = (p: { x: number; y: number }[]) =>
            Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y)
          const mid = fromCentre((after[0]!.x + after[1]!.x) / 2, (after[0]!.y + after[1]!.y) / 2)
          if (gap(before) > 0) zoomAt(gap(after) / gap(before), mid.x, mid.y)
        } else if (all.size === 1 && now.current.scale > 1) {
          const was = now.current
          set(box.current, { ...was, x: was.x + e.clientX - last.x, y: was.y + e.clientY - last.y })
        }
      }}
      onPointerUp={(e) => pointers.current.delete(e.pointerId)}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
    >
      <img
        src={src}
        alt={name}
        draggable={false}
        onLoad={(e) => {
          onShape(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)
          onPainted?.()
        }}
        className="absolute inset-0 size-full object-contain select-none"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
      />
    </div>
  )
}

/** A picture, whole, then its details or the files it came with. Double tap zooms in, or back to whole. */
function Picture({
  file,
  files,
  index,
  others = "Same chat",
  start,
  now,
  onIndex,
  onPainted,
}: {
  file: PreviewFile
  files: PreviewFile[]
  index: number
  others?: string
  start?: PictureTab
  now?: number
  onIndex: (index: number) => void
  onPainted?: (file: PreviewFile) => void
}) {
  const [tab, setTab] = useState<PictureTab>(start ?? "others")
  const body = useRef<HTMLDivElement>(null)
  const pickTab = (next: PictureTab) => {
    if (next === tab) return
    swapTabsAcross(PICTURE_TABS, tab, next, () => setTab(next), body.current)
  }
  const [shape, setShape] = useState<{ key: string; w: number; h: number }>()
  const around = files.length > 1
  const rows: [string, string][] = [
    ...(file.width && file.height
      ? [["Shape", shapeOf(file.width, file.height)] as [string, string]]
      : shape?.key === file.key
        ? [["Shape", shapeOf(shape.w, shape.h)] as [string, string]]
        : []),
    ...(file.at !== undefined && now !== undefined
      ? [["When", whenOf(file.at, now)] as [string, string]]
      : []),
    ...(file.where ? [["Where", file.where] as [string, string]] : []),
  ]
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3">
      {file.src ? (
        <ZoomBox
          // Zoom belongs to the picture it was set on: the next one opens whole.
          key={file.key}
          src={file.src}
          name={file.name}
          onShape={(w, h) => setShape({ key: file.key, w, h })}
          onPainted={onPainted ? () => onPainted(file) : undefined}
        />
      ) : (
        <div className="flex min-h-[clamp(240px,50dvh,640px)] flex-1 items-center justify-center rounded-[18px] bg-muted">
          <ImageIcon aria-hidden className="size-10 text-muted-foreground" />
        </div>
      )}
      {around && (
        <Tabs
          label={file.name}
          value={tab}
          onChange={pickTab}
          tabs={[
            { id: "others", label: `${others} (${files.length})` },
            { id: "details", label: "Details" },
          ]}
        />
      )}
      <div ref={body}>
        {tab === "details" || !around ? (
          rows.length > 0 && (
            <dl className="flex flex-col">
              {rows.map(([term, value]) => (
                <div
                  key={term}
                  className="flex min-h-11 items-center justify-between gap-4 border-b border-border text-sm last:border-b-0"
                >
                  <dt className="text-muted-foreground">{term}</dt>
                  <dd className="truncate font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          )
        ) : (
          <ul className="grid grid-cols-3 gap-2">
            {files.map((one, at) => {
              const view = previewView(one.type, one.name)
              const Icon = VIEW_ICON[view]
              return (
                <li key={one.key}>
                  <button
                    type="button"
                    aria-label={one.name}
                    aria-current={at === index || undefined}
                    onClick={() => at !== index && onIndex(at)}
                    className={cn(
                      "flex aspect-square w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl bg-muted p-2",
                      at === index && "ring-2 ring-(--hub) ring-offset-2 ring-offset-popover",
                    )}
                  >
                    {view === "image" && one.src ? (
                      <img
                        src={one.src}
                        alt=""
                        onLoad={() => onPainted?.(one)}
                        className="size-full rounded-xl object-cover"
                      />
                    ) : (
                      <>
                        <Icon aria-hidden className="size-5 text-muted-foreground" />
                        <span className="w-full truncate text-center text-xs">{one.name}</span>
                      </>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

/** A note: Read draws it as a reply is drawn; Write is its markdown, with a preview on a desktop. */
function NoteBody({
  file,
  tab,
  onTab,
  words,
  onWords,
  split,
}: {
  file: PreviewFile
  tab: NoteTab
  onTab?: (tab: NoteTab) => void
  words: string
  onWords: (words: string) => void
  split: boolean
}) {
  const phone = useDevice() === "phone"
  const body = useRef<HTMLDivElement>(null)
  const pickTab = (next: NoteTab) => {
    if (!onTab || next === tab) return
    swapTabsAcross(NOTE_TABS, tab, next, () => onTab(next), body.current)
  }
  const read =
    words.length > NOTE_DRAWN_MAX ? (
      <pre className="font-sans text-base whitespace-pre-wrap">{words}</pre>
    ) : words.trim() ? (
      <Markdown text={words} className="text-base" />
    ) : (
      <p className="text-[15px] text-muted-foreground">Nothing written yet</p>
    )
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-3">
      {onTab && (
        <Tabs
          label={file.name}
          value={tab}
          onChange={pickTab}
          tabs={[
            { id: "read", label: "Read" },
            { id: "write", label: "Write" },
          ]}
        />
      )}
      <div ref={body} className="flex min-h-0 flex-1 flex-col gap-3">
        {tab === "read" ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-1">{read}</div>
        ) : (
          <div className={cn("flex min-h-0 flex-1 gap-4", split && "grid grid-cols-2")}>
            <Source label={file.name} words={words} onWords={onWords} wrap={phone} />
            {split && (
              <div
                aria-label="Preview"
                className="min-h-0 overflow-y-auto rounded-2xl px-4 py-3 ring-1 ring-border"
              >
                {read}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * A note's markdown. On a tablet or a desktop, line numbers run down its side and a long line
 * scrolls rather than wraps; a phone wraps it, since nothing there scrolls sideways, and leaves the
 * numbers out, which would no longer sit beside their lines.
 */
function Source({
  label,
  words,
  onWords,
  wrap,
}: {
  label: string
  words: string
  onWords: (words: string) => void
  wrap: boolean
}) {
  const lines = words.split("\n").length
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    box.current?.focus({ preventScroll: true })
  }, [])
  // A wrapped line takes rows the count of lines doesn't know, so the box grows to its words.
  useLayoutEffect(() => {
    const el = box.current
    if (!wrap || !el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [wrap, words])
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 rounded-2xl bg-muted font-code leading-6",
        wrap ? "overflow-x-hidden overflow-y-auto" : "overflow-auto",
      )}
    >
      {!wrap && (
        <div
          aria-hidden
          className="sticky left-0 shrink-0 bg-muted py-3 pr-3 pl-3 text-right text-[13px] text-muted-foreground/70 select-none"
        >
          {Array.from({ length: lines }, (_, at) => (
            <div key={at}>{at + 1}</div>
          ))}
        </div>
      )}
      <textarea
        ref={box}
        aria-label={label}
        value={words}
        onChange={(e) => onWords(e.target.value)}
        rows={lines}
        wrap={wrap ? "soft" : "off"}
        spellCheck={false}
        className={cn(
          "min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-3 pr-4 text-base leading-6 outline-none",
          wrap ? "pl-4 break-words whitespace-pre-wrap" : "whitespace-pre",
        )}
      />
    </div>
  )
}

/** Under Write: how much changed, Undo and Save; with nothing changed, Delete file where it can be. */
function WriteFoot({
  lines,
  name,
  onUndo,
  onSave,
  onRemove,
}: {
  lines: number
  name: string
  onUndo: () => void
  onSave: () => Promise<void>
  onRemove?: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-border px-4 pt-3 pb-[max(1rem,var(--safe-bottom))]">
      {lines > 0 ? (
        <>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {changedWords(lines)}
          </span>
          <button
            type="button"
            onClick={onUndo}
            className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
          >
            Undo
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onSave()
              } finally {
                setBusy(false)
              }
            }}
            className="h-11 rounded-full bg-(--hub) px-5 font-semibold whitespace-nowrap text-primary-foreground disabled:opacity-50"
          >
            Save
          </button>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">No changes</span>
          {onRemove && (
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
            >
              Delete file
            </button>
          )}
        </>
      )}
      <Presence>
        {asking && onRemove && (
          <AskOnce
            title={`Delete ${name}?`}
            body="The bot starts it again from nothing."
            yes="Delete"
            no="Cancel"
            onYes={async () => {
              setAsking(false)
              try {
                await onRemove()
                tell(`${name} deleted`)
              } catch (error) {
                tell.error(saidBy(error, `Couldn’t delete ${name}.`))
              }
            }}
            onNo={() => setAsking(false)}
          />
        )}
      </Presence>
    </div>
  )
}

/** Ask about this: the words go to the same chat, with the file. */
function AskAbout({
  file,
  view,
  onAsk,
}: {
  file: PreviewFile
  view: PreviewView
  onAsk: (words: string) => boolean
}) {
  const [words, setWords] = useState("")
  const Icon = VIEW_ICON[view]
  return (
    <div className="shrink-0 px-3 pt-1 pb-[max(1rem,var(--safe-bottom))]">
      <PromptForm
        className="flex h-14 items-center gap-1.5 rounded-[28px] bg-muted pr-2 pl-2 shadow-sm ring-1 ring-border"
        inputClassName="px-1"
        value={words}
        onChange={setWords}
        onSend={() => {
          if (onAsk(words.trim())) setWords("")
        }}
        label={view === "note" ? "Ask about this note" : "Ask about this"}
        before={
          <span
            aria-hidden
            className="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-background"
          >
            {view === "image" && file.src ? (
              <img src={file.src} alt="" className="size-full object-cover" />
            ) : (
              <Icon className="size-4 text-muted-foreground" />
            )}
          </span>
        }
        after={(typed) => <SendButton typed={typed} label="Ask" />}
      />
    </div>
  )
}
