/**
 * Every frame on the redesign's boards draws its own moment, and every moment has one Screens story.
 * A Screens story is the live screen started at a moment's `start`, laid out for whatever width
 * Storybook's Viewport toolbar sets, so a start that no longer seeds its screen (a renamed thread, a
 * seed emptied by mistake) would leave a story that falls back to the screen's default, or throws, in
 * Storybook and nowhere else.
 *
 * Five checks catch that. Each board's frames are typed against its screen's own start union
 * (`Detail<ChatStart>` …), so `tsc` refuses an unknown start. Each frame, drawn on the device the board
 * drew it on, must draw something no other frame on its board draws, so a seed that falls back to
 * another frame's state fails. The frames that exist to show particular words must say them. Each
 * moment must also draw at the widths the board never drew it at, since the Viewport toolbar can set
 * any. And each board's moments and its Screens stories must be the same set, each story named and
 * tagged as its moment: a moment with no story, a story whose moment is gone, a story that notes one
 * moment and starts its screen at another, or a tag that says the wrong thing all fail here.
 *
 * Every moment at every width also keeps its button text on one line. A button of a set height (a
 * pill, a tab, a tile) that let its words wrap would spill out of itself, so each one's words must be
 * kept to one line, by `whitespace-nowrap` or `truncate`, on the button or around the words.
 */
import assert from "node:assert/strict"
import test from "node:test"
import type { ReactNode } from "react"

import { ChatScreen } from "@/components/redesign/chat-screen"
import { CodeScreen } from "@/components/redesign/code-screen"
import {
  CHAT,
  CODE,
  HEADER,
  MEETINGS,
  MENU,
  PROFILE,
  PROJECTS,
  RESEARCH,
  ROUTINES,
  THREADS,
  deviceOf,
  momentsOf,
  type Detail,
  type Moment,
} from "@/components/redesign/details"
import { FACT_TAG } from "@/components/redesign/facts"
import { HeaderRosterScreen } from "@/components/redesign/header-roster-screen"
import { MeetingsScreen } from "@/components/redesign/meetings-screen"
import { MenuScreen } from "@/components/redesign/menu-screen"
import { ProfileScreen } from "@/components/redesign/profile-screen"
import { ProjectsScreen } from "@/components/redesign/projects-screen"
import { ResearchScreen } from "@/components/redesign/research-screen"
import { deviceFor, DeviceProvider, type Device } from "@/components/redesign/responsive"
import { RoutinesScreen } from "@/components/redesign/routines-screen"
import { Screen } from "@/components/redesign/screen-story"
import { ThreadsScreen } from "@/components/redesign/threads-screen"
import { BOTS } from "@/components/redesign/bots"
import { FaceButton } from "@/components/redesign/face-button"
import { HOLD_MS } from "@/lib/press-hold"
import { act, isValidElement } from "react"

import * as chatStories from "@/components/redesign/redesign-screen-chat.stories"
import * as codeStories from "@/components/redesign/redesign-screen-code.stories"
import * as headerStories from "@/components/redesign/redesign-screen-header.stories"
import * as meetingsStories from "@/components/redesign/redesign-screen-meetings.stories"
import * as menuStories from "@/components/redesign/redesign-screen-menu.stories"
import * as profileStories from "@/components/redesign/redesign-screen-profile.stories"
import * as projectsStories from "@/components/redesign/redesign-screen-projects.stories"
import * as researchStories from "@/components/redesign/redesign-screen-research.stories"
import * as routinesStories from "@/components/redesign/redesign-screen-routines.stories"
import * as threadsStories from "@/components/redesign/redesign-screen-threads.stories"

import { absent, click, missing, mount, pressDown } from "./component-kit.tsx"

const DEVICES: Device[] = ["phone", "tablet", "desktop"]

interface Board {
  detail: Detail
  draw: (start: string, bots?: number) => ReactNode
  stories: Record<string, unknown>
}

/** Pairs a board with its screen, keeping the start's type the screen's own until it is stored. */
const board = <S extends string>(
  detail: Detail<S>,
  draw: (start: S, bots?: number) => ReactNode,
  stories: Record<string, unknown>,
): Board => ({ detail, draw: draw as Board["draw"], stories })

const BOARDS: Board[] = [
  board(HEADER, (start, bots) => <HeaderRosterScreen start={start} bots={bots} />, headerStories),
  board(CHAT, (start) => <ChatScreen start={start} />, chatStories),
  board(THREADS, (start) => <ThreadsScreen start={start} />, threadsStories),
  board(PROFILE, (start) => <ProfileScreen start={start} />, profileStories),
  board(MENU, (start) => <MenuScreen start={start} />, menuStories),
  board(PROJECTS, (start) => <ProjectsScreen start={start} />, projectsStories),
  board(CODE, (start) => <CodeScreen start={start} />, codeStories),
  board(ROUTINES, (start) => <RoutinesScreen start={start} />, routinesStories),
  board(MEETINGS, (start) => <MeetingsScreen start={start} />, meetingsStories),
  board(RESEARCH, (start) => <ResearchScreen start={start} />, researchStories),
]

/** The words a few frames exist to show, as the boards write them, by board and start. */
const SAYS = new Map<Detail, Record<string, string>>([
  [
    THREADS,
    {
      empty: "No threads with Hermes yet",
      readonly: "This session is read-only.",
      resolved: "This session is resolved.",
      pinfull: "Five pins is the most the app holds.",
      select: "2 selected",
      archived: "Visa photos",
    },
  ],
  [
    PROFILE,
    {
      nobrowser: "Hermes’s host can’t show a browser.",
      delete: "Delete Hermes?",
      file: "Bins go out on Tuesday evenings.",
      upcoming: "Tuesdays at 19:30",
      advanced: "Model settings",
    },
  ],
  [
    PROJECTS,
    {
      empty: "Give Hermes something to build",
      cloning: "Cloning 1 of 2 repositories",
      merged: "Merged #212 just now",
    },
  ],
  [
    CODE,
    {
      approval: "Allow this command?",
      plan: "The plan is ready",
      empty: "Nothing is being built",
      finish: "Discard",
    },
  ],
  [
    ROUTINES,
    {
      failing: "Connection refused",
      empty: "Nothing runs on its own yet",
      home: "Next up: Watch Lisbon fares at 09:00.",
      delete: "Delete “Watch Lisbon fares”?",
      super: "Everyone’s routines",
    },
  ],
  [
    MEETINGS,
    {
      home: "7 to-dos from your meetings. 1 stopped, 1 being written up.",
      failed: "the speech model ran out of memory",
      ending: "Stop recording?",
      transcript: "The transcript doesn’t say who spoke.",
      empty: "No meetings yet",
      super: "Everyone’s meetings",
    },
  ],
  [
    RESEARCH,
    {
      empty: "No finished research yet",
      brief: "Nothing is read until you confirm it.",
      scope: "Start reading",
      failed: "Something went wrong: the web search tool didn’t answer.",
      missed: "Research these",
      share: "Read-only, for anyone with the link",
    },
  ],
])

/** The drawn screen with React's generated ids taken out, so two mounts of one state compare equal. */
const drawn = () =>
  document.body.innerHTML
    .replace(/«[^»]*»/g, "")
    .replace(/_r_[0-9a-z]+_/g, "")
    .replace(/:r[0-9a-z]+:/g, "")

const ONE_LINE = /(^|\s)(whitespace-nowrap|text-nowrap|truncate)(\s|$)/
const SET_HEIGHT = /(^|\s)h-(\d|\[)/

/** Whether an element or anything around it, up to the page, keeps its words to one line. */
const oneLine = (el: Element | null): boolean => {
  for (let at = el; at; at = at.parentElement)
    if (ONE_LINE.test(at.getAttribute("class") ?? "")) return true
  return false
}

/** Every element inside one, however deep, with the words it holds itself, not its children's. */
const ownWords = (el: Element): [Element, string][] =>
  [
    [
      el,
      [...el.childNodes]
        .filter((n) => n.nodeType === n.TEXT_NODE)
        .map((n) => n.textContent)
        .join("")
        .trim(),
    ] as [Element, string],
  ].concat([...el.children].flatMap(ownWords))

/**
 * The buttons of a set height whose words could wrap onto a second line, named by their words. Words
 * can only wrap at a space inside one element; an element's words are safe when it, or something
 * around it, keeps to one line.
 */
const wrapping = (): string[] => {
  const found: string[] = []
  const buttons = document.body.querySelectorAll(
    "button, a, [role=button], [role=tab], [role=menuitem], [role=radio]",
  )
  for (const b of buttons) {
    if (!SET_HEIGHT.test(b.getAttribute("class") ?? "")) continue
    const loose = ownWords(b).find(([el, words]) => /\s/.test(words) && !oneLine(el))
    if (loose) found.push(`“${loose[1]}”`)
  }
  return found
}

/** A moment's screen as it lays out at one device's width. */
const at = (device: Device, screen: ReactNode) => (
  <DeviceProvider device={device}>{screen}</DeviceProvider>
)

BOARDS.forEach(({ detail, draw }) => {
  const seen = new Map<string, string>()
  for (const row of detail.rows)
    for (const frame of row.frames) {
      const device = deviceOf(frame)
      const name = `${frame.start} on a ${device}`
      test(`${detail.title}: ${frame.label} on a ${device} draws its own moment`, async () => {
        await mount(at(device, draw(frame.start, frame.bots)), async () => {
          const text = document.body.textContent ?? ""
          assert.ok(text.length > 0, `${name} drew nothing`)
          const words = SAYS.get(detail)?.[frame.start]
          if (words) assert.ok(text.includes(words), `${name} does not say “${words}”`)
          assert.deepEqual(wrapping(), [], `${name} lets button text wrap`)
          const html = drawn()
          const twin = seen.get(html)
          assert.equal(twin, undefined, `${name} draws exactly what ${twin} draws`)
          seen.set(html, name)
        })
      })
    }
})

BOARDS.forEach(({ detail, draw }) => {
  test(`${detail.title}: every moment draws at every width`, async () => {
    for (const moment of momentsOf(detail)) {
      const drawnOn = moment.drawn.map(deviceOf)
      for (const device of DEVICES.filter((d) => !drawnOn.includes(d)))
        await mount(at(device, draw(moment.start, moment.bots)), async () => {
          const text = document.body.textContent ?? ""
          assert.ok(text.length > 0, `${moment.start} on a ${device} drew nothing`)
          assert.deepEqual(wrapping(), [], `${moment.start} on a ${device} lets button text wrap`)
        })
    }
  })
})

interface ScreenProps {
  moment?: Moment
  children?: ReactNode
}

interface StoryShape {
  name?: string
  tags?: string[]
  render?: () => unknown
}

/**
 * The moment one story draws, after checking the story is named and tagged as that moment and starts
 * its screen there with the moment's bots. Null for a story that draws no moment, like Spec.
 */
const momentOfStory = (key: string, story: unknown): Moment | null => {
  if (typeof story !== "object" || story === null) return null
  const { name, tags, render } = story as StoryShape
  if (typeof render !== "function") return null
  const element: unknown = render()
  assert.ok(isValidElement<ScreenProps>(element), `${key} renders no element`)
  if (element.type !== Screen) return null
  const { moment, children } = element.props
  assert.ok(moment, `${key} draws a screen with no moment`)
  assert.ok(isValidElement<{ start?: string; bots?: number }>(children), `${key} draws no screen`)
  const screen = children.props
  assert.equal(
    screen.start,
    moment.start,
    `${key} notes ${moment.start} but starts ${screen.start}`,
  )
  assert.equal(screen.bots, moment.bots, `${key} draws ${screen.bots} bots, not ${moment.bots}`)
  assert.equal(name, moment.label, `${key} is not named as its moment`)
  assert.deepEqual(tags, [FACT_TAG[moment.fact]], `${key} is not tagged as its moment`)
  return moment
}

BOARDS.forEach(({ detail, stories }) => {
  test(`${detail.title}: every moment has one Screens story, and every story one moment`, () => {
    const moments = momentsOf(detail).map((m) => m.start)
    const storied: string[] = []
    for (const [key, story] of Object.entries(stories)) {
      if (key === "default") continue
      const moment = momentOfStory(key, story)
      if (moment) storied.push(moment.start)
    }
    const twice = storied.filter((start, i) => storied.indexOf(start) !== i)
    assert.deepEqual(twice, [], `more than one story draws ${twice.join(", ")}`)
    assert.deepEqual(
      moments.filter((start) => !storied.includes(start)),
      [],
      "moments on the board with no story",
    )
    assert.deepEqual(
      storied.filter((start) => !moments.includes(start)),
      [],
      "stories with no moment on the board",
    )
  })
})

/* The frames are live prototypes, so their controls do what the board says. */

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
  ) ?? null

const says = (words: string) => (document.body.textContent ?? "").includes(words)

test("a screen's width picks its layout: a tablet from 1024 px, a desktop from 1280 px", () => {
  const at = [1023, 1024, 1279, 1280].map(deviceFor)
  assert.deepEqual(at, ["phone", "tablet", "tablet", "desktop"])
})

test("a face that goes away mid-press never opens Roster afterwards", async () => {
  let held = 0
  await mount(<FaceButton bot={BOTS[0]} others={0} onHold={() => held++} />, async () => {
    await pressDown(document.querySelector("button"))
  })
  await new Promise((done) => setTimeout(done, HOLD_MS + 100))
  assert.equal(held, 0)
})

test("Pin pins a thread while there is room, and refuses only at five", async () => {
  await mount(<ThreadsScreen start="menu" />, async () => {
    await click(button("Pin"))
    assert.ok(!says("Five pins is the most"), "Pin refused with only two pins")
    assert.ok(says("3 of 5"), "the pinned band does not count the new pin")
  })
  await mount(<ThreadsScreen start="pinfull" />, async () => {
    assert.ok(says("Five pins is the most"))
  })
})

test("Delete asks once, and a room asks to disband", async () => {
  await mount(<ThreadsScreen start="menu" />, async () => {
    await click(button("Delete"))
    assert.ok(says("Delete “Car insurance renewal”?") && says("can’t be undone"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1) ?? null)
    assert.ok(!says("Delete “Car insurance renewal”?"))
  })
})

test("the empty list's box starts the first thread", async () => {
  await mount(<ThreadsScreen start="empty" />, async () => {
    const box = document.querySelector<HTMLInputElement>('input[aria-label^="Start a new thread"]')
    assert.ok(box)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        box,
        "Fix the tap",
      )
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await click(button("Send"))
    assert.ok(!says("No threads with Hermes yet"), "sending started no thread")
  })
})

test("the profile's controls each have one owner, and Delete opens its question", async () => {
  await mount(<ProfileScreen start="rename" />, async () => {
    const saves = [...document.querySelectorAll("button")].filter((b) => b.textContent === "Save")
    assert.equal(saves.length, 1, "the rename frame draws more than one Save")
    await click(saves[0])
    assert.ok(says("Renamed"))
  })
  await mount(<ProfileScreen start="bottom" />, async () => {
    await click(button("Delete Hermes"))
    assert.ok(says("Delete Hermes?"))
  })
  await mount(<ProfileScreen start="picture" />, async () => {
    const shuffles = [...document.querySelectorAll("button")].filter((b) =>
      b.textContent?.includes("Shuffle"),
    )
    assert.equal(shuffles.length, 1, "the picture sheet draws more than one Shuffle")
  })
})

test("leaving an edited file asks to discard, and Keep editing stays", async () => {
  await mount(<ProfileScreen start="file" />, async () => {
    const box = document.querySelector("textarea")
    assert.ok(box)
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
      set?.call(box, "Bins go out on Monday evenings.")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const leave = async () =>
      act(async () => {
        box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
      })
    await leave()
    assert.ok(says("Discard changes?"))
    await click(button("Keep editing"))
    assert.ok(!says("Discard changes?") && !missing("textarea"), "Keep editing closed the file")
    await leave()
    await click(button("Discard"))
    absent("textarea", "Discard left the file open")
  })
})
