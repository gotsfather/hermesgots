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
import { CHAT, HEADER, MENU, PROFILE, THREADS, type Detail } from "@/components/redesign/details"
import { HeaderRosterScreen } from "@/components/redesign/header-roster-screen"
import { MenuScreen } from "@/components/redesign/menu-screen"
import { ProfileScreen } from "@/components/redesign/profile-screen"
import { ThreadsScreen } from "@/components/redesign/threads-screen"
import { BOTS } from "@/components/redesign/bots"
import { FaceButton } from "@/components/redesign/face-button"
import { HOLD_MS } from "@/lib/press-hold"
import { act, isValidElement } from "react"

import * as chatStories from "@/components/redesign/redesign-screen-chat.stories"
import * as headerStories from "@/components/redesign/redesign-screen-header.stories"
import * as menuStories from "@/components/redesign/redesign-screen-menu.stories"
import * as profileStories from "@/components/redesign/redesign-screen-profile.stories"
import * as threadsStories from "@/components/redesign/redesign-screen-threads.stories"

import { click, mount, pressDown } from "./component-kit.tsx"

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
]

/** The words a few frames exist to show, as the boards write them. */
const SAYS: Record<string, string> = {
  "Detail 3 empty": "No threads with Hermes yet.",
  "Detail 3 readonly": "This session is read-only.",
  "Detail 3 resolved": "This session is resolved.",
  "Detail 3 pinfull": "Five pins is the most the app holds.",
  "Detail 3 select": "2 selected",
  "Detail 3 archived": "Visa photos",
  "Detail 4 nobrowser": "This bot’s host can’t show a browser.",
  "Detail 4 delete": "Delete Hermes?",
  "Detail 4 file": "Bins go out on Tuesday evenings.",
  "Detail 4 upcoming": "Tuesdays at 19:30",
  "Detail 4 advanced": "Model settings",
}

/** The drawn screen with React's generated ids taken out, so two mounts of one state compare equal. */
const drawn = () =>
  document.body.innerHTML
    .replace(/«[^»]*»/g, "")
    .replace(/_r_[0-9a-z]+_/g, "")
    .replace(/:r[0-9a-z]+:/g, "")

BOARDS.forEach(({ detail, draw }, i) => {
  const seen = new Map<string, string>()
  for (const row of detail.rows)
    for (const frame of row.frames)
      test(`${detail.title}: ${frame.label} draws its own moment`, async () => {
        await mount(draw(frame.start, frame.bots), async () => {
          const text = document.body.textContent ?? ""
          assert.ok(text.length > 0, `${frame.start} drew nothing`)
          const words = SAYS[`Detail ${i + 1} ${frame.start}`]
          if (words) assert.ok(text.includes(words), `${frame.start} does not say “${words}”`)
          const html = drawn()
          const twin = seen.get(html)
          assert.equal(twin, undefined, `${frame.start} draws exactly what ${twin} draws`)
          seen.set(html, frame.start)
        })
      })
})

interface FramedProps {
  frame?: { start: string; bots?: number }
  children?: ReactNode
}

/** The frame one story names, after checking its screen starts there with the frame's bots. */
const frameStartOf = (name: string, story: unknown): string | null => {
  if (typeof story !== "object" || story === null || !("render" in story)) return null
  if (typeof story.render !== "function") return null
  const framed: unknown = story.render()
  assert.ok(isValidElement<FramedProps>(framed), `${name} renders no element`)
  const { frame, children } = framed.props
  if (!frame) return null
  assert.ok(isValidElement<{ start?: string; bots?: number }>(children), `${name} frames no screen`)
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
  return frame.start
}

BOARDS.forEach(({ detail, stories }) => {
  test(`${detail.title}: every frame has one Screens story, and every story one frame`, () => {
    const framed = detail.rows.flatMap((row) => row.frames.map((frame) => frame.start))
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
    assert.ok(!says("Discard changes?") && document.querySelector("textarea"))
    await leave()
    await click(button("Discard"))
    assert.equal(document.querySelector("textarea"), null, "Discard left the file open")
  })
})
