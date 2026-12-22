/**
 * The bot's tabs in your own Chrome, as the app draws them: the open tabs on its profile's Browser
 * tab, one tab's picture with your finger on it, and the card a stuck bot leaves in the chat. Each
 * takes what it draws and says what was pressed; `browse-page.tsx` is where the host comes in.
 */
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowRightToLineIcon,
  CornerDownLeftIcon,
  DeleteIcon,
  GlobeIcon,
  HandIcon,
  RotateCwIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react"
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react"

import {
  addressOf,
  clampView,
  dragView,
  fitView,
  pointIn,
  siteOf,
  tabName,
  zoomView,
  type BrowseAction,
  type BrowseField,
  type BrowseFrame,
  type BrowseTab,
  type Size,
  type View,
} from "@/lib/browse"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { SettingsRow, SettingsSection } from "./profile-parts"
import { Button } from "./ui/button"
import { Input } from "./ui/input"

/** The open tabs, the ones the bot is stuck in first, as its host lists them. */
export function OpenTabs({
  name,
  tabs,
  closing,
  onOpen,
  onClose,
}: {
  name: string
  tabs: BrowseTab[]
  /** The tab whose close is on its way. */
  closing?: number
  onOpen: (tab: BrowseTab) => void
  onClose: (tab: BrowseTab) => void
}) {
  if (!tabs.length)
    return (
      <SettingsSection title="Open tabs">
        <p className="px-4 py-5 text-muted-foreground">{name} has no tabs open in your Chrome.</p>
      </SettingsSection>
    )
  return (
    <SettingsSection title="Open tabs">
      {tabs.map((tab) => (
        <div key={tab.id} className="flex items-center gap-1 pr-2">
          <div className="min-w-0 flex-1">
            <SettingsRow
              icon={tab.waiting || tab.held ? HandIcon : GlobeIcon}
              accent={Boolean(tab.waiting)}
              title={tabName(tab)}
              value={tab.held ? "You’re using it" : tab.waiting?.message}
              sub={[siteOf(tab.url), tab.lent ? "Lent by you" : ""].filter(Boolean).join(" · ")}
              onClick={() => onOpen(tab)}
            />
          </div>
          {/* A tab of yours is taken back in Chrome, not closed from here. */}
          {!tab.lent && (
            <button
              type="button"
              aria-label={`Close ${tabName(tab)}`}
              disabled={closing === tab.id}
              onClick={() => onClose(tab)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent disabled:opacity-50"
            >
              <XIcon className="size-5" />
            </button>
          )}
        </div>
      ))}
    </SettingsSection>
  )
}

/** The card a bot leaves in the chat when only you can go on: what it needs, and the way to that tab. */
export function StuckCard({
  bot,
  message,
  onOpen,
}: {
  bot: Bot
  message: string
  /** Missing once the chat has moved on, when there is nothing left to do in the tab. */
  onOpen?: () => void
}) {
  return (
    <figure
      data-stuck-card=""
      aria-label={`${bot.name} needs you in Chrome: ${message}`}
      className={cn(
        "m-0 flex w-full max-w-[520px] flex-col gap-3 self-start rounded-[20px] bg-card px-3.5 pt-3 pb-3.5 ring-1 ring-border",
        !onOpen && "opacity-85",
      )}
    >
      <header className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <CoinFace coin={bot} size={20} /> {bot.name} {onOpen ? "needs" : "needed"} you in Chrome
      </header>
      <p className="m-0 text-[15px] leading-[21px] font-semibold break-words">{message}</p>
      {onOpen && (
        <Button className="h-11 self-start bg-(--hub) px-5 hover:bg-(--hub)/85" onClick={onOpen}>
          Open tab
        </Button>
      )}
    </figure>
  )
}

/** One tab: what the bot needs there, the page itself, and the controls for whoever is driving. */
export function BrowseView({
  name,
  frame,
  notice,
  field,
  busy,
  onHold,
  onAct,
}: {
  name: string
  frame: BrowseFrame
  /** What went wrong with the newest picture, over the last one that came. */
  notice?: ReactNode
  /** The field the last tap landed in. */
  field?: BrowseField
  /** A take-over or hand-back is on its way. */
  busy?: boolean
  onHold: (held: boolean) => void
  /** Answers whether the page took it. */
  onAct: (action: BrowseAction) => Promise<boolean>
}) {
  const { held, waiting } = frame
  return (
    <div className="flex flex-col gap-3">
      {waiting && (
        <div className="flex items-start gap-3 rounded-[20px] bg-(--hub-soft) px-4 py-3">
          <HandIcon className="mt-0.5 size-5 shrink-0 text-(--hub-fg)" aria-hidden />
          <p className="m-0 min-w-0 font-medium break-words">{waiting.message}</p>
        </div>
      )}
      <AddressBar key={frame.url} url={frame.url} onAct={onAct} />
      {notice}
      <PagePicture
        key={held ? "held" : "watched"}
        frame={frame}
        roomy={held}
        onAct={held ? onAct : undefined}
      />
      {held ? (
        <>
          <TypeBar key={field ? `${field.label}:${field.secret}` : ""} field={field} onAct={onAct} />
          <Button
            className="h-12 bg-(--hub) text-base hover:bg-(--hub)/85"
            disabled={busy}
            onClick={() => onHold(false)}
          >
            Give back to {name}
          </Button>
        </>
      ) : (
        <div className="flex gap-2">
          {waiting && (
            <Button
              variant="secondary"
              className="h-12 flex-1 text-base"
              disabled={busy}
              onClick={() => onHold(false)}
            >
              I’m done
            </Button>
          )}
          <Button
            className="h-12 flex-1 bg-(--hub) text-base hover:bg-(--hub)/85"
            disabled={busy}
            onClick={() => onHold(true)}
          >
            Take over
          </Button>
        </div>
      )}
    </div>
  )
}

const ROUND =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent disabled:opacity-50"

function AddressBar({
  url,
  onAct,
}: {
  url: string
  onAct: (action: BrowseAction) => Promise<boolean>
}) {
  const [draft, setDraft] = useState<string>()
  const address = addressOf(draft ?? "")
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Go back a page"
        className={ROUND}
        onClick={() => void onAct({ type: "back" })}
      >
        <ArrowLeftIcon className="size-5" />
      </button>
      <button
        type="button"
        aria-label="Reload the page"
        className={ROUND}
        onClick={() => void onAct({ type: "reload" })}
      >
        <RotateCwIcon className="size-5" />
      </button>
      <form
        className="min-w-0 flex-1"
        onSubmit={(event) => {
          event.preventDefault()
          if (!address) return
          void onAct({ type: "go", url: address })
          setDraft(undefined)
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        }}
      >
        <Input
          aria-label="Address"
          inputMode="url"
          enterKeyHint="go"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={draft ?? siteOf(url)}
          onFocus={(event) => {
            const box = event.currentTarget
            setDraft(url)
            requestAnimationFrame(() => box.select())
          }}
          onBlur={() => setDraft(undefined)}
          onChange={(event) => setDraft(event.target.value)}
          className="h-11"
        />
      </form>
    </div>
  )
}

/** A box narrower than this draws a desktop page too small to press. */
const NARROW_PX = 600

/** What a finger that moved this little did is a tap. */
const TAP_PX = 8

function PagePicture({
  frame,
  roomy,
  onAct,
}: {
  frame: BrowseFrame
  /** On a narrow screen a page is a thin strip, so while you drive it there is room to come closer. */
  roomy: boolean
  /** Missing while the bot drives: the picture can be looked at closely, and not touched. */
  onAct?: (action: BrowseAction) => Promise<boolean>
}) {
  const ref = useRef<HTMLDivElement>(null)
  const page: Size = { width: frame.width || 1280, height: frame.height || 800 }
  const [box, setBox] = useState<Size>()
  /** Where a finger left the picture; undefined is the whole page, however big its box is. */
  const [view, setView] = useState<View>()
  const [mark, setMark] = useState<{ x: number; y: number; at: number }>()
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(false)
  const fits = box && fitView(box, page)
  const shown = box && view ? clampView(view, box, page) : fits
  const tall = roomy && Boolean(box && box.width < NARROW_PX)
  const zoomed = Boolean(shown && fits && shown.scale > fits.scale * 1.01)

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const measure = () => {
      // Nothing is measured while the page it stands on is hidden.
      if (node.clientWidth && node.clientHeight)
        setBox({ width: node.clientWidth, height: node.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const at = (event: { clientX: number; clientY: number }) => {
    const edge = ref.current!.getBoundingClientRect()
    return { x: event.clientX - edge.left, y: event.clientY - edge.top }
  }
  const scroll = (where: { x: number; y: number }, dy: number) => {
    const point = shown && pointIn(shown, where, page)
    if (onAct && point && Math.abs(dy) >= 1) void onAct({ type: "scroll", ...point, dy })
  }
  const wheel = useEffectEvent((event: WheelEvent) => {
    if (!onAct) return
    event.preventDefault()
    scroll(at(event), event.deltaY)
  })
  useEffect(() => {
    const node = ref.current
    if (!node) return
    // React listens passively for wheel, and the app's own page would scroll under this one.
    const turned = (event: WheelEvent) => wheel(event)
    node.addEventListener("wheel", turned, { passive: false })
    return () => node.removeEventListener("wheel", turned)
  }, [])

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.size) moved.current = false
    fingers.current.set(event.pointerId, at(event))
    if (fingers.current.size > 1) moved.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = fingers.current.get(event.pointerId)
    if (!from || !box || !shown) return
    const to = at(event)
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      const before = Math.hypot(from.x - other.x, from.y - other.y)
      const after = Math.hypot(to.x - other.x, to.y - other.y)
      const middle = { x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 }
      if (before > 0) setView(zoomView(shown, (shown.scale * after) / before, middle, box, page))
    } else {
      if (!moved.current && Math.hypot(to.x - from.x, to.y - from.y) < TAP_PX) return
      moved.current = true
      const dragged = dragView(shown, to.x - from.x, to.y - from.y, box, page)
      setView(dragged.view)
      scroll(to, dragged.scroll)
    }
    fingers.current.set(event.pointerId, to)
  }
  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.delete(event.pointerId) || moved.current || !onAct || !shown) return
    const where = at(event)
    const point = pointIn(shown, where, page)
    if (!point) return
    setMark({ ...where, at: event.timeStamp })
    void onAct({ type: "click", ...point })
  }
  return (
    <div className="relative">
      <div
        ref={ref}
        role="img"
        aria-label={tabName(frame)}
        data-browse-page=""
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(event) => fingers.current.delete(event.pointerId)}
        style={{ aspectRatio: tall ? "4 / 5" : `${page.width} / ${page.height}` }}
        className={cn(
          "relative w-full overflow-hidden rounded-[20px] bg-muted ring-1 ring-border select-none",
          // A finger that only looks may still scroll the app past the picture.
          onAct || zoomed ? "touch-none" : "touch-pan-y",
          onAct && "ring-2 ring-(--hub)",
        )}
      >
        {shown && frame.image && (
          <img
            src={frame.image}
            alt=""
            draggable={false}
            className="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left"
            style={{
              width: page.width,
              height: page.height,
              transform: `translate(${shown.x}px, ${shown.y}px) scale(${shown.scale})`,
            }}
          />
        )}
        {mark && (
          <span
            key={mark.at}
            aria-hidden
            onAnimationEnd={() => setMark(undefined)}
            style={{ left: mark.x - 16, top: mark.y - 16 }}
            className="pointer-events-none absolute size-8 animate-ping rounded-full bg-(--hub)/50 [animation-iteration-count:1] motion-reduce:hidden"
          />
        )}
      </div>
      <button
        type="button"
        aria-label={zoomed ? "Show the whole page" : "Zoom in"}
        onClick={() => {
          if (!box || !fits) return
          const middle = { x: box.width / 2, y: box.height / 2 }
          setView(zoomed ? undefined : zoomView(fits, fits.scale * 2.2, middle, box, page))
        }}
        className="absolute right-2 bottom-2 inline-flex size-11 items-center justify-center rounded-full bg-card shadow-md ring-1 ring-border hover:bg-accent"
      >
        {zoomed ? <ZoomOutIcon className="size-5" /> : <ZoomInIcon className="size-5" />}
      </button>
    </div>
  )
}

/** Typing into the page: a line of words sent at once, and the keys a phone's keyboard hasn't got. */
function TypeBar({
  field,
  onAct,
}: {
  field?: BrowseField
  onAct: (action: BrowseAction) => Promise<boolean>
}) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const label = field?.label || "Type into the page"
  const key = (name: "Tab" | "Backspace" | "Enter", words: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={words}
      title={words}
      className={ROUND}
      onClick={() => void onAct({ type: "key", key: name })}
    >
      {icon}
    </button>
  )
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault()
        if (!text || sending) return
        setSending(true)
        void onAct({ type: "text", text }).then((took) => {
          setSending(false)
          if (took) setText("")
        })
      }}
    >
      <div className="relative min-w-0 flex-1">
        <Input
          aria-label={label}
          placeholder={label}
          type={field?.secret ? "password" : "text"}
          // A tap in the page landed in a field, so the keyboard is what comes next.
          autoFocus={Boolean(field)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={4000}
          enterKeyHint="send"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-11 pr-12"
        />
        <button
          type="submit"
          aria-label="Type it"
          disabled={!text || sending}
          className="absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-full text-(--hub-fg) disabled:text-muted-foreground disabled:opacity-50"
        >
          <ArrowRightIcon className="size-5" />
        </button>
      </div>
      {key("Backspace", "Delete a letter", <DeleteIcon className="size-5" />)}
      {key("Tab", "Next field", <ArrowRightToLineIcon className="size-5" />)}
      {key("Enter", "Press Enter", <CornerDownLeftIcon className="size-5" />)}
    </form>
  )
}
