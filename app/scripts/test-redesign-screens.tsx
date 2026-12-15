/**
 * Every frame on the redesign's boards draws its own moment. A Screens frame story is the live
 * screen started at that frame's `start`, so a start that no longer seeds its screen (a renamed
 * thread, a seed emptied by mistake) would leave a story that falls back to the screen's default,
 * or throws, in Storybook and nowhere else.
 *
 * Four checks catch that. Each board's frames are typed against its screen's own start union
 * (`Detail<ChatStart>` …), so `tsc` refuses an unknown start. Each frame must draw something no other
 * frame on its board draws, so a seed that falls back to another frame's state fails. The frames
 * that exist to show particular words must say them. And each board's frames and its Screens stories
 * must be the same set: a frame with no story, a story whose frame is gone, or a story that frames one
 * moment and starts its screen at another all fail here rather than in Storybook.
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
  type Detail,
  type FrameSpec,
} from "@/components/redesign/details"
import { HeaderRosterScreen } from "@/components/redesign/header-roster-screen"
import { MeetingsScreen } from "@/components/redesign/meetings-screen"
import { MenuScreen } from "@/components/redesign/menu-screen"
import { ProfileScreen } from "@/components/redesign/profile-screen"
import { ProjectsScreen } from "@/components/redesign/projects-screen"
import { ResearchScreen } from "@/components/redesign/research-screen"
import { RoutinesScreen } from "@/components/redesign/routines-screen"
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

type Device = FrameSpec["device"]

interface Board {
  detail: Detail
  draw: (start: string, bots?: number, device?: Device) => ReactNode
  stories: Record<string, unknown>
}

/** Pairs a board with its screen, keeping the start's type the screen's own until it is stored. */
const board = <S extends string>(
  detail: Detail<S>,
  draw: (start: S, bots?: number, device?: Device) => ReactNode,
  stories: Record<string, unknown>,
): Board => ({ detail, draw: draw as Board["draw"], stories })

const BOARDS: Board[] = [
  board(HEADER, (start, bots) => <HeaderRosterScreen start={start} bots={bots} />, headerStories),
  board(CHAT, (start) => <ChatScreen start={start} />, chatStories),
  board(THREADS, (start) => <ThreadsScreen start={start} />, threadsStories),
  board(PROFILE, (start) => <ProfileScreen start={start} />, profileStories),
  board(MENU, (start) => <MenuScreen start={start} />, menuStories),
  board(PROJECTS, (start, _, device) => <ProjectsScreen start={start} device={device} />, projectsStories),
  board(CODE, (start, _, device) => <CodeScreen start={start} device={device} />, codeStories),
  board(ROUTINES, (start, _, device) => <RoutinesScreen start={start} device={device} />, routinesStories),
  board(MEETINGS, (start, _, device) => <MeetingsScreen start={start} device={device} />, meetingsStories),
  board(RESEARCH, (start, _, device) => <ResearchScreen start={start} device={device} />, researchStories),
]

/** The words a few frames exist to show, as the boards write them, by board and start. */
const SAYS = new Map<Detail, Record<string, string>>([
  [
    THREADS,
    {
      empty: "No threads with Hermes yet.",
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
      nobrowser: "This bot’s host can’t show a browser.",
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
      home: "7 to do from your meetings. 1 stopped, 1 being written up.",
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
      brief: "Change anything, then confirm it.",
      scope: "Approve and start reading",
      failed: "Something went wrong: the web search tool didn’t answer.",
      missed: "Research these",
      share: "A read-only page anyone with the link can open",
    },
  ],
])

/** " on a phone", or nothing for a board that draws each moment once. */
const on = (device: Device) => (device ? ` on a ${device}` : "")

/** The drawn screen with React's generated ids taken out, so two mounts of one state compare equal. */
const drawn = () =>
  document.body.innerHTML
    .replace(/«[^»]*»/g, "")
    .replace(/_r_[0-9a-z]+_/g, "")
    .replace(/:r[0-9a-z]+:/g, "")

BOARDS.forEach(({ detail, draw }) => {
  const seen = new Map<string, string>()
  for (const row of detail.rows)
    for (const frame of row.frames)
      test(`${detail.title}: ${frame.label}${on(frame.device)} draws its own moment`, async () => {
        await mount(draw(frame.start, frame.bots, frame.device), async () => {
          const text = document.body.textContent ?? ""
          const name = frame.start + on(frame.device)
          assert.ok(text.length > 0, `${name} drew nothing`)
          const words = SAYS.get(detail)?.[frame.start]
          if (words) assert.ok(text.includes(words), `${name} does not say “${words}”`)
          const html = drawn()
          const twin = seen.get(html)
          assert.equal(twin, undefined, `${name} draws exactly what ${twin} draws`)
          seen.set(html, name)
        })
      })
})

interface FramedProps {
  frame?: { start: string; bots?: number; device?: Device }
  children?: ReactNode
}

/**
 * The frame one story names, as its start and any device, after checking its screen starts there
 * with the frame's bots and, where the screen takes one, on the frame's device.
 */
const frameStartOf = (name: string, story: unknown): string | null => {
  if (typeof story !== "object" || story === null || !("render" in story)) return null
  if (typeof story.render !== "function") return null
  const framed: unknown = story.render()
  assert.ok(isValidElement<FramedProps>(framed), `${name} renders no element`)
  const { frame, children } = framed.props
  if (!frame) return null
  assert.ok(
    isValidElement<{ start?: string; bots?: number; device?: Device }>(children),
    `${name} frames no screen`,
  )
  const screen = children.props
  assert.equal(
    screen.start,
    frame.start,
    `${name} frames ${frame.start} but starts ${screen.start}`,
  )
  assert.equal(
    screen.bots,
    frame.bots,
    `${name} draws ${screen.bots} bots in a ${frame.bots} frame`,
  )
  if ("device" in screen)
    assert.equal(screen.device, frame.device, `${name} draws a ${screen.device} in a ${frame.device} frame`)
  return frame.start + on(frame.device)
}

BOARDS.forEach(({ detail, stories }) => {
  test(`${detail.title}: every frame has one Screens story, and every story one frame`, () => {
    const framed = detail.rows.flatMap((row) =>
      row.frames.map((frame) => frame.start + on(frame.device)),
    )
    const storied: string[] = []
    for (const [name, story] of Object.entries(stories)) {
      if (name === "default") continue
      const start = frameStartOf(name, story)
      if (start) storied.push(start)
    }
    const twice = storied.filter((start, i) => storied.indexOf(start) !== i)
    assert.deepEqual(twice, [], `more than one story draws ${twice.join(", ")}`)
    assert.deepEqual(
      framed.filter((start) => !storied.includes(start)),
      [],
      "frames on the board with no story",
    )
    assert.deepEqual(
      storied.filter((start) => !framed.includes(start)),
      [],
      "stories with no frame on the board",
    )
  })
})

/* The frames are live prototypes, so their controls do what the board says. */

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
  ) ?? null

const says = (words: string) => (document.body.textContent ?? "").includes(words)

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
    assert.ok(says("Delete this thread?") && says("can’t be undone"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1) ?? null)
    assert.ok(!says("Delete this thread?"))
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
    assert.ok(!says("No threads with Hermes yet."), "sending started no thread")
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
