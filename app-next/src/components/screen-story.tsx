/**
 * How a redesign Screens story shows a board. Each moment is one story: the live screen started at
 * that moment, filling the canvas, laid out for whatever width Storybook's Viewport toolbar gives it
 * (`responsive.tsx`). Nothing is drawn around the screen, so what a story shows is what the app would.
 *
 * What the boards wrote beside each frame lives in three places instead:
 * - the moment's **name** is the story's name in the sidebar, and its **tag** (Works today, New in the
 *   app, Needs plugin work, Future) is a Storybook tag, so the sidebar's tag filter can show one kind;
 * - the **Notes** toolbar button lays a card over the screen with the name, the tag and the board's
 *   note for each device it drew the moment on;
 * - each board's **Spec** story lists every moment with its tag and notes, over the board's spec cards.
 */
import type { Decorator } from "@storybook/react-vite"
import { createContext, useContext, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { Detail, Moment, SpecCard } from "./details"
import { momentsOf } from "./details"
import { FactTag } from "./fact-tag"
import { Responsive, useDevice, type Device } from "./responsive"

const NotesOn = createContext(false)

/** Hands the Notes toolbar's setting to every screen in a story. */
export const withNotes: Decorator = function WithNotes(Story, context) {
  return (
    <NotesOn.Provider value={context.globals.notes === "show"}>
      <Story />
    </NotesOn.Provider>
  )
}

/** The parameters every Screens story file starts from: the screen fills the canvas, edge to edge. */
export const SCREEN_PARAMETERS = { layout: "fullscreen", screen: true } as const

/** One moment, as its story draws it: the screen filling the canvas, and the notes when asked for. */
export function Screen({ moment, children }: { moment: Moment; children: ReactNode }) {
  const notes = useContext(NotesOn)
  return (
    <Responsive className="h-dvh w-full overflow-hidden">
      {children}
      {notes && <MomentNotes moment={moment} />}
    </Responsive>
  )
}

const ON: Record<Device, string> = { phone: "On a phone", tablet: "On a tablet", desktop: "On a desktop" }

/** What the board wrote about a moment, laid over the screen's corner. */
function MomentNotes({ moment }: { moment: Moment }) {
  const device = useDevice()
  const devices = moment.drawn.map((d) => d.device ?? "phone")
  return (
    <aside
      aria-label="Notes"
      className="absolute right-3 bottom-3 z-50 flex max-h-[45%] w-[min(360px,calc(100%-24px))] flex-col gap-2 overflow-y-auto rounded-2xl bg-popover p-3 text-popover-foreground shadow-xl ring-1 ring-border"
    >
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">{moment.label}</h2>
        <FactTag fact={moment.fact} />
      </div>
      <DrawnNotes moment={moment} />
      {!devices.includes(device) && (
        <p className="text-xs text-muted-foreground">
          The board didn’t draw this moment at this width.
        </p>
      )}
    </aside>
  )
}

function DrawnNotes({ moment }: { moment: Moment }) {
  const one = moment.drawn.length === 1 && !moment.drawn[0].device
  return (
    <ul className="flex flex-col gap-1.5 text-sm text-pretty text-muted-foreground">
      {moment.drawn.map((d) => (
        <li key={`${d.device}-${d.label}`}>
          {!one && (
            <span className="font-medium text-foreground">
              {ON[d.device ?? "phone"]}
              {d.label !== moment.label && `, “${d.label}”`}:{" "}
            </span>
          )}
          {d.note}
        </li>
      ))}
    </ul>
  )
}

/** A board's own page: what it is, every moment with its tag and notes, then its spec cards. */
export function BoardSpec({ detail }: { detail: Detail }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{detail.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{detail.intro}</p>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          Each moment below is a story of its own. Set its width with the Viewport toolbar: below
          1024 px it draws as a phone, from 1024 px as a tablet, from 1280 px as a desktop. The
          Notes button lays these notes over the screen.
        </p>
      </div>
      <section aria-label="Moments" className="flex max-w-6xl flex-col gap-2">
        <h2 className="font-semibold">Moments</h2>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {momentsOf(detail).map((m) => (
            <li key={m.start} className="flex flex-col gap-2 rounded-2xl bg-card p-4 ring-1 ring-border">
              <div className="flex items-center gap-2">
                <h3 className="flex-1 font-semibold">{m.label}</h3>
                <FactTag fact={m.fact} />
              </div>
              <DrawnNotes moment={m} />
            </li>
          ))}
        </ul>
      </section>
      <SpecCards specs={detail.specs} />
    </div>
  )
}

/** A board's spec cards: sizes, gestures, what it needs, in the board's own words. */
export function SpecCards({ specs, className }: { specs: SpecCard[]; className?: string }) {
  return (
    <div className={cn("grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3", className)}>
      {specs.map((s) => (
        <section key={s.title} className="rounded-2xl bg-card p-4 ring-1 ring-border">
          <h3 className="mb-2 font-semibold">{s.title}</h3>
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted-foreground">
            {s.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
