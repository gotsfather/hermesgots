import { useCallback, useEffect, useRef, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { ArrowLeftIcon, BotIcon, Globe, HandIcon, KeyboardIcon, RotateCwIcon } from "lucide-react"

import { BackButton } from "@/components/back-button"
import { ChatHeader } from "@/components/chat/chat-header"
import { ControlFab } from "@/components/control-fab"
import { EmptyPane } from "@/components/empty-pane"
import { HeaderMenu } from "@/components/header-menu"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { botProfileTabPath } from "@/lib/bot-tabs"
import { pageAddress } from "@/lib/browser-address"
import { serverConfig } from "@/lib/connection"
import { db } from "@/lib/db"
import { usePluginBrowserReason, usePluginFeature, usePluginSettled } from "@/lib/features"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import {
  holdBrowser,
  openBrowser,
  readBrowser,
  sendBrowserInput,
  type BrowserAction,
  type BrowserField,
  type BrowserState,
} from "@/lib/hermes"
import { PAGE_BODY } from "@/lib/layout"
import { useNav } from "@/lib/nav"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"

/** How often the page's address and holder are read while the screen is open. */
const POLL_MS = 1500
/**
 * How often the frame is asked for again. The page is 16:9 at 720p, 3.4× the pixels a phone's frame
 * had, so 2.5 a second keeps roughly the bandwidth the smaller page cost at four.
 */
const FRAME_MS = 400
/** A launch is the slow part of opening the screen, so it waits longer than a read does. */
const OPEN_TIMEOUT_MS = 30_000

/**
 * What the pane says when the host answered without the feature, and when it never answered at all.
 * The second is not a refusal: a host that is away has said nothing about whether it can, and a
 * host that can't says why in its own words, on a line under the sentence.
 */
const NO_BROWSER = "This bot's host can't show a browser."
const NO_ANSWER = "This bot's host didn't answer whether it can show a browser."

const message = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "The browser didn't answer."

/**
 * One bot's browser, on the phone: the page the bot is on, drawn from a frame, with an address, a
 * tap, a scroll, text and a key going back to the same browser. The address is the reader's own way
 * anywhere: without one the field that sends text types into the page, which on a page with nothing
 * focused does nothing at all. Taking over holds the browser — the bot's own browser tools are
 * refused until it is handed back — so two drivers never fight over one page.
 *
 * The bot rides the address (`?bot=`), since a browser is one bot's and the only way in is that bot's
 * Browser tab (ADR 0226): a page opened for the wrong bot would hold and drive somebody else's.
 */
export function BrowserPage({ botId }: { botId: string }) {
  const { root } = useNav()
  const profile = useLiveQuery(() => db.profiles.get(botId), [botId])
  const config = serverConfig(profile)
  const answer = usePluginFeature(config, "browser")
  /** The host's own words for why it can't, where it gave any (ADR 0225). */
  const why = usePluginBrowserReason(config)
  const supported = answer === "yes"
  /** Whether the host's read has ended at all: until it has, nobody has said it can't browse. */
  const settled = usePluginSettled(config)
  /** The bot's server as the app calls it, so the pane can say which host was asked. */
  const [page, setPage] = useState<BrowserState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [opening, setOpening] = useState(true)
  const [tick, setTick] = useState(0)
  /** The field a tap landed in, and the dialog it opened: the phone's one way to type into a page. */
  const [field, setField] = useState<BrowserField | null>(null)
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState("")
  /** The address in the field: the page's own, until the reader starts typing another. */
  const [where, setWhere] = useState("")
  const editing = useRef(false)
  const picture = useRef<HTMLImageElement>(null)
  const press = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null)
  const bot = profile?.id
  /** Who holds the browser: the bot until the reader takes it over, and the page waits for them. */
  const took = page?.control === "human"

  useEffect(() => {
    if (!bot || !supported) return
    let live = true
    const stop = new AbortController()
    setOpening(true)
    void openBrowser(config, AbortSignal.any([stop.signal, AbortSignal.timeout(OPEN_TIMEOUT_MS)]))
      .then((next) => {
        if (!live) return
        setPage(next)
        setError(null)
      })
      .catch((failed) => {
        if (live) setError(message(failed))
      })
      .finally(() => {
        if (live) setOpening(false)
      })
    return () => {
      live = false
      stop.abort()
    }
    // The bot's id is what a reopen depends on: `config` is made fresh off it every render.
  }, [bot, supported]) // eslint-disable-line react-hooks/exhaustive-deps

  // The page's address and who holds it, while the screen is open and the app is in front.
  useEffect(() => {
    if (!bot || !supported) return
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return
      void readBrowser(config, AbortSignal.timeout(READ_TIMEOUT_MS))
        .then((next) => setPage(next))
        .catch(() => undefined)
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [bot, supported]) // eslint-disable-line react-hooks/exhaustive-deps

  // The frame itself: the same address again with a new stamp, so the browser fetches a new one.
  useEffect(() => {
    if (!page?.alive) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setTick((count) => count + 1)
    }, FRAME_MS)
    return () => clearInterval(timer)
  }, [page?.alive])

  // Where the page has got to, unless the reader is typing an address of their own: the bot's own
  // navigation moves the field with it, and a half-typed address is never replaced under a thumb.
  useEffect(() => {
    if (!page?.url || editing.current) return
    setWhere(page.url)
  }, [page?.url])

  /** Opens the typing dialog, for the field a tap landed in or for the page at large. */
  const typeIntoField = (found: BrowserField | null) => {
    setField(found)
    setText("")
    setTyping(true)
  }

  const closeTyping = () => {
    setTyping(false)
    setField(null)
    setText("")
  }

  const send = useCallback(
    async (action: BrowserAction) => {
      try {
        const answer = await sendBrowserInput(
          config,
          action,
          AbortSignal.timeout(READ_TIMEOUT_MS),
        )
        setPage(await readBrowser(config, AbortSignal.timeout(READ_TIMEOUT_MS)))
        setError(null)
        // A tap that landed in something text goes into is the phone's own way to type: the page
        // has focused the field, and what is missing is a keyboard this screen does not have.
        if (action.type === "click" && answer.focus) typeIntoField(answer.focus)
      } catch (failed) {
        setError(message(failed))
      }
    },
    [bot], // eslint-disable-line react-hooks/exhaustive-deps
  )

  /**
   * The page's own input — a thumb, a scroll, a word, a key — which waits while the bot is driving
   * (ADR 0228). A tap that reached the bot's page mid-turn would move a page the bot is reading and
   * send it somewhere its own work did not ask for, so the reader is asked to take the browser over
   * first: one press of the FAB, and the bot's own tools stand down for them. The bar's own
   * controls are not the page's: an address or a refresh is the reader's, whatever the bot is doing.
   */
  const pageInput = async (action: BrowserAction) => {
    if (!took) {
      tell.info("Take the browser over to use the page.")
      return
    }
    await send(action)
  }

  /** Sends what was typed, and the Return a form's own field often waits for, in that order. */
  const commitText = async (enter: boolean) => {
    const words = text
    closeTyping()
    await pageInput({ type: "text", text: words })
    if (enter) await pageInput({ type: "key", key: "Enter" })
  }

  const give = useCallback(
    async (control: "bot" | "human") => {
      try {
        const holder = await holdBrowser(config, control, AbortSignal.timeout(READ_TIMEOUT_MS))
        setPage((current) => (current ? { ...current, control: holder } : current))
        // The FAB says the mode once it has landed; the toast is what a thumb that covered the FAB
        // reads, and what tells the reader the bot's own tools are waiting (ADR 0228).
        tell.info(holder === "human" ? "You have control" : "The bot is in control")
      } catch (failed) {
        setError(message(failed))
      }
    },
    [bot], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const close = () => root(botProfileTabPath(botId, "browser"))

  /** Where the page's pixels actually are inside the box `object-contain` gives the picture. */
  const drawn = () => {
    const image = picture.current
    if (!image) return null
    const rect = image.getBoundingClientRect()
    const natural = { w: image.naturalWidth || rect.width, h: image.naturalHeight || rect.height }
    const scale = Math.min(rect.width / natural.w, rect.height / natural.h)
    const w = natural.w * scale
    const h = natural.h * scale
    return { left: rect.left + (rect.width - w) / 2, top: rect.top + (rect.height - h) / 2, w, h }
  }

  /**
   * A press on the picture, as it moves: where it started, and how far it has gone on each axis. A
   * sideways drag is the phone's own scroll over a 16:9 page, so only the vertical movement becomes a
   * scroll the page is sent — and a press that moves neither way is a tap.
   */
  const onDown = (event: React.PointerEvent<HTMLImageElement>) => {
    press.current = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const onMove = (event: React.PointerEvent<HTMLImageElement>) => {
    if (!press.current) return
    press.current.dx = press.current.x - event.clientX
    press.current.dy = press.current.y - event.clientY
  }

  const onUp = (event: React.PointerEvent<HTMLImageElement>) => {
    const started = press.current
    press.current = null
    if (!started) return
    const { dx, dy } = started
    if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
      void pageInput({ type: "scroll", dy: Math.round(dy) })
      return
    }
    // A sideways drag panned the phone's view (or meant to): the page is not sent anything for it.
    if (Math.abs(dx) > 8) return
    const area = drawn()
    if (!area) return
    const x = (event.clientX - area.left) / area.w
    const y = (event.clientY - area.top) / area.h
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    void pageInput({ type: "click", x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  }

  const frame = page?.frame_url ? `${page.frame_url}&f=${tick}` : ""
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ChatHeader
        pinned
        title={page?.title || "Browser"}
        leading={<BackButton label="Back" onClick={close} />}
        middle={
          supported ? (
            /*
              The bar is a browser's: back, then the address with its refresh inside it, then the
              menu. What the address sends is a page to open, so it is the reader's way anywhere —
              typing into the page itself is the `…` menu's, and a tap on a field's.
            */
            <form
              data-browser-address
              className="min-w-0 flex-1"
              onSubmit={(event) => {
                event.preventDefault()
                const address = pageAddress(where)
                if (!address) {
                  setError(
                    "That isn't an address a browser opens. Try example.com or localhost:5173.",
                  )
                  return
                }
                setWhere(address)
                setError(null)
                void send({ type: "go", url: address })
              }}
            >
              <InputGroup className="h-12 rounded-full bg-input/30">
                <InputGroupInput
                  value={where}
                  onChange={(event) => setWhere(event.target.value)}
                  onFocus={() => {
                    editing.current = true
                  }}
                  onBlur={() => {
                    editing.current = false
                  }}
                  placeholder="example.com"
                  aria-label="Address"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-12 px-4"
                />
                {/* The refresh a browser keeps at its bar's end, holding the page's address. */}
                <InputGroupAddon align="inline-end" className="pr-1">
                  <InputGroupButton
                    size="icon-sm"
                    className="size-11 rounded-full"
                    aria-label="Reload"
                    data-browser-reload
                    onClick={() => void send({ type: "reload" })}
                  >
                    <RotateCwIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
          ) : undefined
        }
        actions={
          supported ? (
            <HeaderMenu label="Browser options">
              <DropdownMenuItem
                className="min-h-11"
                data-browser-menu="back"
                onClick={() => void send({ type: "back" })}
              >
                <ArrowLeftIcon />
                Back a page
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                data-browser-menu="type"
                onClick={() => typeIntoField(null)}
              >
                <KeyboardIcon />
                Type into the page
              </DropdownMenuItem>
            </HeaderMenu>
          ) : undefined
        }
      />
      {answer === "unknown" && !settled ? (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      ) : !supported ? (
        <EmptyPane icon={Globe} slot="browser-empty">
          {answer === "no" ? NO_BROWSER : NO_ANSWER}
          {answer === "no" && why ? (
            <span className="mt-1 block text-xs text-muted-foreground/80" data-browser-why>
              {why}
            </span>
          ) : null}
        </EmptyPane>
      ) : opening && !page ? (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      ) : error && !page ? (
        <p className={cn(PAGE_BODY, "py-4 text-sm text-muted-foreground")}>{error}</p>
      ) : (
        <>
          {error ? (
            <p data-browser-error className="border-b px-3 py-2 text-xs text-muted-foreground">
              {error}
            </p>
          ) : null}
          {/*
            The page is 16:9 and a phone is not: the frame is drawn at the box's full height and as
            wide as its own aspect makes it, so the reader scrolls the phone's view sideways over it
            rather than shrinking a 1280px page into 390. A sideways drag pans that view natively; a
            vertical one still scrolls the page itself.

            The FAB stands on the frame's foot, out of the page's way: it says who is driving and is
            the one press that hands the browser over, so the screen's accent is where the thumb
            already is rather than in a row of controls the page has to make room for.
          */}
          <div className="relative flex min-h-0 flex-1 p-2">
            <div
              data-browser-frame
              className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden rounded-lg border border-border bg-muted shadow-sm"
            >
              {frame ? (
                // A page narrower than the box is centred in it; a wider one starts at the box's left
                // edge, since centring an overflowing flex row strands its own start out of reach.
                <div className="flex h-full w-max min-w-full items-center justify-center">
                  <img
                    ref={picture}
                    src={frame}
                    alt=""
                    draggable={false}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={() => {
                      press.current = null
                    }}
                    onError={() => setTick((count) => count + 1)}
                    className="block h-full w-auto max-w-none touch-pan-x select-none"
                    style={{
                      aspectRatio: `${page?.viewport.w} / ${page?.viewport.h}`,
                      // The page's own height is its ceiling: a taller box centres it, a shorter one
                      // caps the height and scrolls sideways.
                      maxHeight: page?.viewport.h,
                    }}
                  />
                </div>
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Spinner />
                </div>
              )}
            </div>
            {/*
              The toast that says which way the switch went rises above this button rather than over
              it, or the reader could not press it again while the words were up.
            */}
            <ControlFab
              state={took ? "human" : "bot"}
              icon={took ? HandIcon : BotIcon}
              label={took ? "You" : "Bot"}
              description={
                took
                  ? "You have control — give the browser back to the bot"
                  : "The bot has control — take the browser over"
              }
              onPress={() => void give(took ? "bot" : "human")}
            />
          </div>
        </>
      )}
      {/*
        The keyboard a phone does not have. A tap that landed in a field opens this on that field's
        name; the `…` menu opens it for the page at large, since a page can want text in a place this
        screen cannot see (a canvas, a frame inside the page). Typing goes to whatever the page has
        focused, which is the field the reader tapped.
      */}
      <Popup
        open={typing}
        onOpenChange={(open) => {
          if (!open) closeTyping()
        }}
      >
        <PopupContent>
          <PopupHeader>
            <PopupTitle>
              {field?.label ? `Type into ${field.label}` : "Type into the page"}
            </PopupTitle>
          </PopupHeader>
          <form
            data-browser-typing
            className="flex flex-col gap-3 px-4 pb-4 sm:px-6"
            onSubmit={(event) => {
              event.preventDefault()
              if (!text.trim()) return
              void commitText(false)
            }}
          >
            <Field>
              <FieldLabel htmlFor="browser-text">Text</FieldLabel>
              {field?.multiline ? (
                <Textarea
                  id="browser-text"
                  autoFocus
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="The words the page takes"
                />
              ) : (
                <Input
                  id="browser-text"
                  className="h-11"
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="The words the page takes"
                />
              )}
            </Field>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeTyping}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={!text.trim()}
                aria-label="Send the text and press Enter"
                onClick={() => void commitText(true)}
              >
                Enter
              </Button>
              <Button type="submit" disabled={!text.trim()}>
                Send
              </Button>
            </div>
          </form>
        </PopupContent>
      </Popup>
    </div>
  )
}
