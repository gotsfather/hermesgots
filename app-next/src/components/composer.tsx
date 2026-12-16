/**
 * The box at the bottom of a chat, and what sits on its top edge. One button does three jobs: it
 * talks while the box is empty, sends once there is text, and stops the bot while it works. While the
 * bot is busy and you type, the edge asks how to send it: Next joins the host's queue, Right now is
 * today's steer.
 */
import { ArrowUpIcon, FileIcon, MicIcon, PlusIcon, SquareIcon } from "lucide-react"
import { useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { Layer, Presence } from "./presence"
import { keyboardClick } from "@/lib/keyboard-click"

interface ComposerProps {
  botName: string
  value: string
  onChange?: (value: string) => void
  onSend?: () => void
  onStop?: () => void
  onPlus?: () => void
  busy?: boolean
  /** While busy: what's typed goes into the reply now, rather than after it. */
  steer?: boolean
  /** The mic, from the keyboard or a story: talk, where the app can hear you. */
  onTalk?: () => void
  /** The mic under a finger or pointer: a tap starts a take, a hold talks until you let go. */
  onTalkPress?: (event: PointerEvent<HTMLButtonElement>) => void
  /** The mic is listening: the button stops it. */
  listening?: boolean
  /** The host can't hear you yet: the mic is greyed, and pressing it says why. */
  micOff?: boolean
  /** Takes the box's place while you talk: the voice bar. */
  voice?: ReactNode
  placeholder?: string
  /** What sits on the box's top edge: the busy choice, an offline note, or the files chip. */
  edge?: ReactNode
  /** What sits inside the box beside +, such as a coding session's mode. */
  tools?: ReactNode
  /**
   * The `/` or `@` menu, opened over the box rather than pushing the chat up, so typing past it or
   * taking the sign out never moves the page.
   */
  menu?: ReactNode
  /** Something other than words can be sent: files picked for the message. */
  ready?: boolean
  className?: string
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
  before,
  after,
  ready,
  className,
  inputClassName,
  multiline,
}: {
  value: string
  /** Sendable with no words: files are there. */
  ready?: boolean
  onChange?: (value: string) => void
  onSend?: () => void
  /** Escape in the box, told whether anything is typed. */
  onEscape?: (typed: boolean) => void
  label: string
  before?: ReactNode
  /** What follows the words, told whether anything is typed: the send, stop or talk button. */
  after: (typed: boolean) => ReactNode
  className?: string
  inputClassName?: string
  /**
   * The words wrap onto as many lines as they take, up to eight, then scroll. On a keyboard Enter
   * sends and Shift+Enter starts a line; on a touch screen Enter starts a line and the button sends.
   */
  multiline?: boolean
}) {
  const typed = value.trim().length > 0 || Boolean(ready)
  const box = useRef<HTMLTextAreaElement>(null)
  /**
   * Whether the words have moved to the line above the controls, because they no longer fit beside
   * them. They keep the room they had there, moved by any change of the box's own width, so a
   * rotation cannot flip them back and forth as the row they sit on changes width.
   */
  const [stacked, setStacked] = useState(false)
  const inlineRoom = useRef(0)
  const formWidth = useRef(0)
  const measure = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const run = () => {
      fitBox(el)
      if (!multiline) return
      const form = el.form
      if (!form) return
      if (stacked) {
        const delta = form.clientWidth - formWidth.current
        if (delta) inlineRoom.current = Math.max(0, inlineRoom.current + delta)
      } else {
        inlineRoom.current = el.clientWidth
      }
      formWidth.current = form.clientWidth
      const wide =
        value.includes("\n") ||
        (inlineRoom.current > 0 && wordWidth(el, value) > inlineRoom.current)
      if (wide !== stacked) setStacked(wide)
    }
    measure.current = run
    run()
  }, [value, multiline, stacked])
  // A box drawn wider or narrower wraps its words afresh, so it fits them again; its own change of
  // height is not a reason to.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === "undefined") return
    const form = el.form
    let width = el.clientWidth
    let outer = form?.clientWidth ?? 0
    const watch = new ResizeObserver(() => {
      const nextOuter = form?.clientWidth ?? outer
      if (el.clientWidth === width && nextOuter === outer) return
      width = el.clientWidth
      outer = nextOuter
      measure.current()
    })
    watch.observe(el)
    if (form) watch.observe(form)
    return () => watch.disconnect()
  }, [multiline])
  if (multiline) {
    const field = (
      <textarea
        ref={box}
        rows={1}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onEscape?.(typed)
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !enterSends()) return
          e.preventDefault()
          if (typed) onSend?.()
        }}
        placeholder={label}
        aria-label={label}
        className={cn(
          "max-h-[212px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2.5 text-base leading-6 outline-none placeholder:text-muted-foreground",
          stacked && "w-full flex-none px-4",
          inputClassName,
        )}
      />
    )
    return (
      <form
        className={cn(className, stacked && "flex-col items-stretch")}
        onSubmit={(e) => {
          e.preventDefault()
          if (typed) onSend?.()
        }}
      >
        {stacked ? (
          <>
            {field}
            <div className="flex min-h-11 items-center gap-1">
              {before}
              <span aria-hidden className="flex-1" />
              {after(typed)}
            </div>
          </>
        ) : (
          <>
            {before}
            {field}
            {after(typed)}
          </>
        )}
      </form>
    )
  }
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
        aria-label={label}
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
 * The tallest the box grows before its words scroll: eight 24px lines and its 20px of padding
 * (`max-h-[212px]`), as the height is the box's whole.
 */
const MAX_BOX = 212

/** Sets the box as tall as its words, up to `MAX_BOX`. */
function fitBox(el: HTMLTextAreaElement) {
  el.style.height = "auto"
  if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, MAX_BOX)}px`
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
  busy,
  steer,
  onTalk,
  onTalkPress,
  listening,
  micOff,
  voice,
  placeholder,
  edge,
  tools,
  menu,
  ready,
  className,
}: ComposerProps) {
  const words = placeholder ?? (busy ? "Add to it, or ask something next" : `Message ${botName}`)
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
        <PromptForm
          multiline
          className="flex min-h-[52px] items-end gap-1 rounded-[26px] bg-muted py-1 pr-1.5 pl-1"
          value={value}
          onChange={onChange}
          onSend={onSend}
          ready={ready}
          onEscape={() => busy && onStop?.()}
          label={words}
          before={
            <>
              <button
                type="button"
                aria-label="Add a photo, file or skill"
                onClick={onPlus}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
              >
                <PlusIcon className="size-5" />
              </button>
              {tools && <span className="mr-2 ml-1 flex shrink-0 items-center">{tools}</span>}
            </>
          }
          after={(typed) =>
            typed ? (
              <button
                type="submit"
                aria-label={busy ? (steer ? "Send now" : "Send next") : "Send"}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-(--hub) text-primary-foreground"
              >
                <ArrowUpIcon className="size-5" />
              </button>
            ) : busy ? (
              <button
                type="button"
                aria-label={`Stop ${botName}`}
                onClick={onStop}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
              >
                <SquareIcon className="size-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                aria-label={
                  micOff ? "Talk, not available yet" : listening ? "Stop listening" : "Talk"
                }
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
          }
        />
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
