/**
 * The box at the bottom of a chat, and what sits on its top edge. The mic stays beside one action
 * button: Send once there is text, and Stop while the bot works. While the bot is busy and you
 * type, the edge asks how to send it: Next joins the host's queue, Right now is today's steer.
 */
import { ArrowUpIcon, FileIcon, MicIcon, PlusIcon, SquareIcon } from "lucide-react"
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react"

import { cn } from "@/lib/utils"
import { reducedMotion } from "@/lib/motion"
import { MODE_WORDS, type SessionMode } from "@/lib/session-work"
import { ModeBadge } from "./mode-badge"
import { Layer, Presence } from "./presence"
import { keyboardClick } from "@/lib/keyboard-click"

interface ComposerProps {
  botName: string
  value: string
  onChange?: (value: string) => void
  onSend?: () => void
  onStop?: () => void
  onPlus?: () => void
  /** The + button, which the add menu hangs from on a wider screen. */
  plusAnchor?: RefObject<HTMLButtonElement | null>
  /** Whether the add menu is open, for the + button's state. */
  plusOpen?: boolean
  busy?: boolean
  /** While busy: what's typed goes into the reply now, rather than after it. */
  steer?: boolean
  /** The mic, from the keyboard or a story: talk, where the app can hear you. */
  onTalk?: () => void
  /** The mic under a finger or pointer: a tap starts a take, a hold talks until you let go. */
  onTalkPress?: (event: PointerEvent<HTMLButtonElement>) => void
  /** The words field, for a caller that reads the caret or puts it back after a take. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>
  /** The mic is listening: the button stops it. */
  listening?: boolean
  /** The host can't hear you yet: the mic is greyed, and pressing it says why. */
  micOff?: boolean
  /** Takes the box's place while you talk: the voice bar. */
  voice?: ReactNode
  placeholder?: string
  /** What sits on the box's top edge: the busy choice, or a note the app has for you. */
  edge?: ReactNode
  /**
   * What a message carries, inside the box above the words: the staged files and the host files it
   * quotes. A chip stands on the box's own top edge rather than a row above it, so the surface that
   * sends a message is the surface that holds it.
   */
  files?: ReactNode
  /** What sits inside the box beside +, such as a coding session's mode. */
  tools?: ReactNode
  /**
   * When the tools are drawn: with the box, or only once its words have a line of their own. The
   * level chip is the second kind: a collapsed row is +, the words, the mic and Send, and the chip
   * arrives with the row that has room for it.
   */
  toolsWhen?: "always" | "spread"
  /** A coding session's mode: drawn as a badge on + and spoken in its label. */
  mode?: SessionMode
  /**
   * The `/` or `@` menu, opened over the box rather than pushing the chat up, so typing past it or
   * taking the sign out never moves the page.
   */
  menu?: ReactNode
  /** Something other than words can be sent: files picked for the message. */
  ready?: boolean
  /** The `/skill` words and `@reference` names to accent in the field. */
  marks?: FieldMark[]
  className?: string
}

/** Where a matched `/skill` or `@reference` sits in the field's words. */
export interface FieldMark {
  start: number
  end: number
}

/**
 * The form inside every box that asks a bot for something: the words, sent with Enter or the send
 * button only once there is text, and Escape for whoever wants it. A chat's box and the Behind the
 * scenes box are this form with their own buttons around it.
 */
export function PromptForm({
  value,
  onChange,
  onSend,
  onEscape,
  label,
  ariaLabel,
  before,
  after,
  ready,
  className,
  inputClassName,
  fieldClassName,
  multiline,
  fieldRef,
  marks,
  active,
  onSpread,
}: {
  value: string
  /** Sendable with no words: files are there. */
  ready?: boolean
  onChange?: (value: string) => void
  onSend?: () => void
  /** Escape in the box, told whether anything is typed. */
  onEscape?: (typed: boolean) => void
  label: string
  /** The accessible name, where it differs from the placeholder. */
  ariaLabel?: string
  before?: ReactNode
  /** What follows the words, told whether anything is typed: the send, stop or talk button. */
  after: (typed: boolean) => ReactNode
  className?: string
  inputClassName?: string
  /** Inset on the words' own field, for a box with no leading control. */
  fieldClassName?: string
  /** The words field, handed out for a caller that needs its caret. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>
  /**
   * The words wrap onto as many lines as they take, up to eight, then scroll. On a keyboard Enter
   * sends and Shift+Enter starts a line; on a touch screen Enter starts a line and the button sends.
   */
  multiline?: boolean
  /** The `/skill` and `@reference` ranges to accent in the words. */
  marks?: FieldMark[]
  /**
   * Whether the box is in use: something in it holds the focus. A box in use is two rows — the words
   * on their own line, the controls under them — and folds back to one row when it is left with
   * nothing in it.
   */
  active?: boolean
  /** Told when the words take their own line, so a caller draws only there what only fits there. */
  onSpread?: (spread: boolean) => void
}) {
  const typed = value.trim().length > 0 || Boolean(ready)
  const box = useRef<HTMLTextAreaElement>(null)
  const fieldBox = useRef<HTMLDivElement>(null)
  const mirror = useRef<HTMLDivElement>(null)
  const attachMirror = useCallback((node: HTMLDivElement | null) => {
    mirror.current = node
    if (node && box.current) node.scrollTop = box.current.scrollTop
  }, [])
  const attachBox = useCallback(
    (node: HTMLTextAreaElement | null) => {
      box.current = node
      if (fieldRef) fieldRef.current = node
    },
    [fieldRef],
  )
  /**
   * Whether the words have moved to the line above the controls, because they no longer fit beside
   * them. The room is measured afresh from the box and its controls' own widths, so a resize or a
   * control changing its words moves them back when they fit again.
   */
  const [stacked, setStacked] = useState(false)
  const flips = useRef<Animation[]>([])
  const restore = useRef<() => void>(() => {})
  const flip = useRef<{
    form: DOMRect
    field: DOMRect
    paddingLeft: number
    paddingRight: number
    controls: DOMRect[]
  } | null>(null)
  const measure = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const run = () => {
      const form = el.form
      if (!multiline || !form) {
        fitBox(el)
        return
      }
      const field = fieldBox.current ?? el
      const controls = [...form.children].filter(
        (child): child is HTMLElement => child instanceof HTMLElement && child !== field,
      )
      const style = getComputedStyle(form)
      const fieldStyle = getComputedStyle(field)
      const before = {
        form: form.getBoundingClientRect(),
        field: field.getBoundingClientRect(),
        paddingLeft: parseFloat(fieldStyle.paddingLeft) || 0,
        paddingRight: parseFloat(fieldStyle.paddingRight) || 0,
        controls: controls.map((child) => child.getBoundingClientRect()),
      }
      fitBox(el)
      const chrome = controls.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0)
      const room =
        form.clientWidth -
        (parseFloat(style.paddingLeft) || 0) -
        (parseFloat(style.paddingRight) || 0) -
        chrome -
        (parseFloat(style.columnGap) || 0) * controls.length
      const wide = active || value.includes("\n") || (room > 0 && wordWidth(el, value) > room)
      if (wide !== stacked) {
        for (const one of flips.current) one.cancel()
        flips.current = []
        restore.current()
        restore.current = () => {}
        flip.current =
          !reducedMotion() &&
          typeof form.animate === "function" &&
          typeof field.animate === "function"
            ? before
            : null
        setStacked(wide)
        return
      }
      const pending = flip.current
      flip.current = null
      if (pending) {
        const wrapped = animateWrap(form, field, el, controls, pending)
        flips.current = wrapped.anims
        restore.current = wrapped.restore
        void Promise.all(wrapped.anims.map((one) => one.finished))
          .catch(() => {})
          .finally(() => {
            if (flips.current !== wrapped.anims) return
            flips.current = []
            restore.current()
            restore.current = () => {}
          })
      }
    }
    measure.current = run
    run()
  }, [value, multiline, stacked, active])
  // A box drawn wider or narrower wraps its words afresh, so it fits them again; a control that
  // grows or shrinks changes the room beside it, and the box's own change of height is no reason to.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === "undefined") return
    const form = el.form
    const field = fieldBox.current ?? el
    const watch = new ResizeObserver(() => measure.current())
    watch.observe(el)
    if (field !== el) watch.observe(field)
    if (form) {
      watch.observe(form)
      for (const child of form.children) if (child !== field) watch.observe(child)
    }
    return () => watch.disconnect()
  }, [multiline])
  const wasSpread = useRef(false)
  useEffect(() => {
    if (wasSpread.current === stacked) return
    wasSpread.current = stacked
    onSpread?.(stacked)
  }, [stacked, onSpread])
  const pieces = splitMarks(value, marks)
  const marked = pieces.some((one) => one.mark)
  if (multiline)
    return (
      <form
        className={cn(className, stacked && "flex-wrap")}
        onSubmit={(e) => {
          e.preventDefault()
          if (typed) onSend?.()
        }}
      >
        {before}
        <div
          ref={fieldBox}
          data-slot="composer-field"
          className={cn(
            "relative min-w-0 flex-1",
            stacked ? "order-first w-full flex-none px-4 pt-2.5 pb-0.5" : "py-2.5",
            fieldClassName,
          )}
        >
          <div className="relative">
            <textarea
              ref={attachBox}
              rows={1}
              value={value}
              onChange={(e) => onChange?.(e.target.value)}
              onScroll={(e) => {
                if (mirror.current) mirror.current.scrollTop = e.currentTarget.scrollTop
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") onEscape?.(typed)
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !enterSends())
                  return
                e.preventDefault()
                if (typed) onSend?.()
              }}
              placeholder={label}
              aria-label={ariaLabel ?? label}
              className={cn(
                "block max-h-[192px] w-full min-w-0 resize-none overflow-y-auto bg-transparent text-base leading-6 outline-none placeholder:text-muted-foreground",
                marked && "text-transparent caret-foreground",
                inputClassName,
              )}
            />
            {marked && (
              <div
                ref={attachMirror}
                aria-hidden="true"
                data-slot="composer-marks"
                className={cn(
                  "pointer-events-none absolute inset-0 overflow-hidden text-base leading-6 break-words whitespace-pre-wrap",
                  inputClassName,
                )}
              >
                {pieces.map((one, i) =>
                  one.mark ? (
                    <span key={i} data-pick="" className="text-(--hub-fg)">
                      {one.text}
                    </span>
                  ) : (
                    one.text
                  ),
                )}
              </div>
            )}
          </div>
        </div>
        <span className={cn("flex shrink-0 items-center gap-0.5", stacked && "ml-auto")}>
          {after(typed)}
        </span>
      </form>
    )
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault()
        if (typed) onSend?.()
      }}
    >
      {before}
      <input
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onEscape?.(typed)
        }}
        placeholder={label}
        aria-label={ariaLabel ?? label}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground",
          inputClassName,
        )}
      />
      {after(typed)}
    </form>
  )
}

/**
 * The tallest the words grow before they scroll: eight 24px lines. The field's own padding sits on
 * its wrapper (10px top and bottom inline, 10px and 2px stacked) so the eight lines are its whole.
 */
const MAX_BOX = 192

/** Sets the box as tall as its words, up to `MAX_BOX`. An empty box keeps its one line: Chrome
 * counts a wrapped placeholder in its scrollHeight, so measuring it would grow the field. */
function fitBox(el: HTMLTextAreaElement) {
  el.style.height = "auto"
  if (!el.value) return
  if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, MAX_BOX)}px`
}

/** Splits the field's words at the marked ranges, so the mirror can accent just those words. */
function splitMarks(value: string, marks: FieldMark[] = []) {
  const pieces: { text: string; mark: boolean }[] = []
  let at = 0
  for (const mark of marks) {
    if (mark.start < at || mark.end <= mark.start || mark.end > value.length) continue
    if (mark.start > at) pieces.push({ text: value.slice(at, mark.start), mark: false })
    pieces.push({ text: value.slice(mark.start, mark.end), mark: true })
    at = mark.end
  }
  if (at < value.length) pieces.push({ text: value.slice(at), mark: false })
  return pieces
}

/**
 * Slides the wrapped box from where it was to the line above: the box grows, the field slides left
 * and widens, and the controls step down to the bottom row. Everything is already in its new place;
 * each piece starts at the offset of its old one and travels home.
 */
function animateWrap(
  form: HTMLFormElement,
  field: HTMLElement,
  scroller: HTMLTextAreaElement,
  controls: HTMLElement[],
  from: {
    form: DOMRect
    field: DOMRect
    paddingLeft: number
    paddingRight: number
    controls: DOMRect[]
  },
) {
  const formTo = form.getBoundingClientRect()
  const fieldTo = field.getBoundingClientRect()
  const controlsTo = controls.map((one) => one.getBoundingClientRect())
  const fieldStyle = getComputedStyle(field)
  const rootStyle = getComputedStyle(document.documentElement)
  const duration = parseFloat(rootStyle.getPropertyValue("--arrive")) || 250
  const easing =
    rootStyle.getPropertyValue("--ease-glide").trim() || "cubic-bezier(0.22, 1, 0.36, 1)"
  const timing: KeyframeAnimationOptions = { duration, easing }
  const wasOverflow = scroller.style.overflowY
  scroller.style.overflowY = "hidden"
  const anims = [
    form.animate([{ height: `${from.form.height}px` }, { height: `${formTo.height}px` }], timing),
    field.animate(
      [
        {
          transform: `translate(${from.field.left - fieldTo.left}px, ${from.field.top - fieldTo.top}px)`,
          width: `${from.field.width}px`,
          height: `${from.field.height}px`,
          paddingLeft: `${from.paddingLeft}px`,
          paddingRight: `${from.paddingRight}px`,
        },
        {
          transform: "translate(0px, 0px)",
          width: `${fieldTo.width}px`,
          height: `${fieldTo.height}px`,
          paddingLeft: fieldStyle.paddingLeft,
          paddingRight: fieldStyle.paddingRight,
        },
      ],
      timing,
    ),
    ...controls.map((one, i) =>
      one.animate(
        [
          {
            transform: `translate(${from.controls[i].left - controlsTo[i].left}px, ${from.controls[i].top - controlsTo[i].top}px)`,
          },
          { transform: "translate(0px, 0px)" },
        ],
        timing,
      ),
    ),
  ]
  return { anims, restore: () => (scroller.style.overflowY = wasOverflow) }
}

let ruler: CanvasRenderingContext2D | null | undefined

/** How wide the words are in the field's own font: its widest line, when they span more than one. */
function wordWidth(el: HTMLTextAreaElement, text: string) {
  if (!text) return 0
  const context =
    ruler === undefined ? (ruler = document.createElement("canvas").getContext("2d")) : ruler
  if (!context) return 0
  const style = getComputedStyle(el)
  context.font = `${style.fontStyle || "normal"} ${style.fontWeight || "400"} ${style.fontSize || "16px"} ${style.fontFamily || "sans-serif"}`
  return Math.max(...text.split("\n").map((line) => context.measureText(line).width))
}

/** Whether Enter sends: on a screen driven by a mouse and keyboard, not on a touch screen. */
const enterSends = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches

export function Composer({
  botName,
  value,
  onChange,
  onSend,
  onStop,
  onPlus,
  plusAnchor,
  plusOpen,
  busy,
  steer,
  onTalk,
  onTalkPress,
  listening,
  micOff,
  voice,
  placeholder,
  edge,
  files,
  tools,
  toolsWhen = "always",
  mode,
  menu,
  marks,
  ready,
  className,
  fieldRef,
}: ComposerProps) {
  const words = placeholder ?? (busy ? "Add to it, or ask something next" : `Message ${botName}`)
  /** Whether something in the box holds the focus: what makes it two rows. */
  const [inUse, setInUse] = useState(false)
  /** Whether the words have taken their own line: the row the tools wait for. */
  const [spread, setSpread] = useState(false)
  const micButton = (
    <button
      type="button"
      aria-label={micOff ? "Talk, not available yet" : listening ? "Stop listening" : "Talk"}
      aria-pressed={listening ?? undefined}
      onPointerDown={onTalkPress}
      onClick={(event) => {
        // A pointer's press already started the take; a key's click has no pointer.
        if (!onTalkPress || keyboardClick(event)) onTalk?.()
      }}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        "inline-flex size-11 shrink-0 touch-none items-center justify-center rounded-full select-none",
        listening
          ? "bg-(--hub) text-primary-foreground motion-safe:animate-pulse"
          : micOff
            ? "text-muted-foreground opacity-50"
            : "text-muted-foreground hover:bg-accent",
      )}
    >
      <MicIcon className="size-5" />
    </button>
  )
  return (
    <div className={cn("relative flex flex-col gap-2 px-4", className)}>
      <Presence>
        {menu && (
          <Layer className="absolute inset-x-4 bottom-full z-20 mb-2">
            <div className="m-card origin-bottom">{menu}</div>
          </Layer>
        )}
      </Presence>
      {edge}
      {voice ?? (
        <div
          data-slot="composer-box"
          // The box counts as in use while anything in it has the focus, so pressing its own
          // controls — the chip above the words, the +, the mic — never folds it under the finger.
          onFocus={() => setInUse(true)}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null
            if (event.currentTarget.contains(next)) return
            // A control of the box can open a popup of its own — the thinking chip's card above it,
            // the + menu — and that popup is focusable and drawn outside this element, so a press on
            // one is still the box being used, not the reader leaving it.
            if (
              next instanceof Element &&
              next.closest('[role="menu"],[role="dialog"],[data-popup-form]')
            )
              return
            setInUse(false)
          }}
          className={cn(
            "flex flex-col rounded-[26px] bg-muted",
            // A box holding files pads its top so the chips sit on its own edge, not on its rim.
            files && "pt-2",
          )}
        >
          {files && (
            <div data-slot="composer-files" className="flex flex-wrap gap-1.5 px-3">
              {files}
            </div>
          )}
          <PromptForm
            multiline
            fieldRef={fieldRef}
            active={inUse}
            onSpread={setSpread}
            className="flex min-h-[52px] items-end gap-1 py-1 pr-1.5 pl-1"
            value={value}
            onChange={onChange}
            onSend={onSend}
            ready={ready}
            marks={marks}
            onEscape={() => busy && onStop?.()}
            label={words}
            before={
              <>
                <button
                  ref={plusAnchor}
                  type="button"
                  aria-label={
                    mode
                      ? `Add a photo, file or skill. Mode: ${MODE_WORDS[mode]}`
                      : "Add a photo, file or skill"
                  }
                  aria-haspopup="dialog"
                  aria-expanded={plusOpen ?? undefined}
                  onClick={onPlus}
                  className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
                >
                  <PlusIcon className="size-5" />
                  {mode && <ModeBadge mode={mode} />}
                </button>
                {tools && (toolsWhen === "always" || spread) && (
                  // Pulled in against +: the button is 44px with its glyph in the middle, so the
                  // pill's own inset is most of the space a reader reads as a gap.
                  <span className="mr-1 -ml-1.5 flex shrink-0 items-center">
                    <Presence>{tools}</Presence>
                  </span>
                )}
              </>
            }
            after={(typed) => (
              <>
                {micButton}
                {busy && !typed ? (
                  <button
                    type="button"
                    aria-label={`Stop ${botName}`}
                    onClick={onStop}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
                  >
                    <SquareIcon className="size-3.5 fill-current" />
                  </button>
                ) : (
                  // Send is always in the box's row, so the control a message goes by never appears
                  // from nowhere: muted until there is something to send, the bot's colour once
                  // there is, and the same press either way.
                  <button
                    type="submit"
                    aria-label={busy ? (steer ? "Send now" : "Send next") : "Send"}
                    disabled={!typed}
                    className={cn(
                      "inline-flex size-11 shrink-0 items-center justify-center rounded-full",
                      typed
                        ? "bg-(--hub) text-primary-foreground"
                        : "bg-muted-foreground/25 text-background",
                    )}
                  >
                    <ArrowUpIcon className="size-5" />
                  </button>
                )}
              </>
            )}
          />
        </div>
      )}
    </div>
  )
}

/** Next or Right now, shown only while the bot works and you have typed something. */
export function SendChoice({
  botName,
  now,
  onChange,
}: {
  botName: string
  now: boolean
  onChange?: (now: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-2 px-1 text-sm">
      <span id={id} className="text-muted-foreground">
        {botName} is busy. Send it
      </span>
      <div role="radiogroup" aria-labelledby={id} className="flex rounded-full bg-muted p-0.5">
        {[
          ["Next", false],
          ["Right now", true],
        ].map(([label, value]) => (
          <button
            key={String(label)}
            type="button"
            role="radio"
            aria-checked={now === value}
            onClick={() => onChange?.(value as boolean)}
            className={cn(
              "h-11 rounded-full px-3 text-sm font-medium whitespace-nowrap",
              now === value ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** A line on the box's edge for an away host: the app's own words. */
export function EdgeNote({ children }: { children: ReactNode }) {
  return (
    <p className="self-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
      {children}
    </p>
  )
}

/** What this chat made, one tap from the box. */
export function MadeChip({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="inline-flex h-11 items-center gap-1.5 self-start rounded-full bg-muted px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
    >
      <FileIcon className="size-3.5" /> {label}
    </button>
  )
}
