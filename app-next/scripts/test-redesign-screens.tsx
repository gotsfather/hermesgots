/**
 * Every moment in the screen specs (`docs/specs/*.md`) draws its own state, and every moment has one
 * Screens story. A Screens story is the live screen started at a moment's `start`, laid out for
 * whatever width Storybook's Viewport toolbar sets, so a start that no longer seeds its screen (a
 * renamed thread, a seed emptied by mistake) would leave a story that falls back to the screen's
 * default, or throws, in Storybook and nowhere else.
 *
 * Four checks catch that. Each frame a spec lists, drawn on the device it names, must draw something
 * no other frame of its screen draws, so a seed that falls back to another frame's state fails. The
 * frames that exist to show particular words must say them. Each moment must also draw at the widths
 * its spec never drew it at, since the Viewport toolbar can set any. And each spec's moments and its
 * screen's stories must be the same set, each story named and tagged as its moment's line: a moment
 * with no story, a story whose moment is gone, or a tag that says the wrong thing all fail here. A
 * story's `start` is typed by its screen, so `tsc` refuses a start the screen does not know.
 *
 * Every moment at every width also keeps its button text on one line. A button of a set height (a
 * pill, a tab, a tile) that let its words wrap would spill out of itself, so each one's words must be
 * kept to one line, by `whitespace-nowrap` or `truncate`, on the button or around the words.
 */
import assert from "node:assert/strict"
import test from "node:test"
import type { ReactNode } from "react"

import { ChatScreen } from "@/components/chat-screen"
import { chatSeed } from "@/components/chat-seed"
import { CodeScreen } from "@/components/code-screen"
import { FACT_TAG } from "@/components/facts"
import { DictationScreen } from "@/components/dictation-screen"
import { HeaderRosterScreen } from "@/components/header-roster-screen"
import { HostsScreen } from "@/components/hosts-screen"
import { MeetingsScreen } from "@/components/meetings-screen"
import { PlacesNavigationScreen } from "@/components/places-navigation-screen"
import { MenuScreen } from "@/components/menu-screen"
import { ProfileScreen } from "@/components/profile-screen"
import { ProjectsScreen } from "@/components/projects-screen"
import { ResearchScreen } from "@/components/research-screen"
import { CompareWorkspace } from "@/components/research-compare-workspace"
import { LearnWorkspace } from "@/components/research-learn-workspace"
import { ResearchSegments } from "@/components/research-parts"
import { CONTENT } from "@/components/research-data"
import { CanvasScreen } from "@/components/canvas-screen"
import { PreviewerScreen } from "@/components/previewer-screen"
import { ShelfScreen } from "@/components/shelf-screen"
import { deviceFor, DeviceProvider, type Device } from "@/components/responsive"
import { RoutinesScreen } from "@/components/routines-screen"
import { Screen } from "@/components/screen-story"
import { ThreadsScreen } from "@/components/threads-screen"
import { BOTS } from "@/components/bots"
import { FaceButton } from "@/components/face-button"
import { setResearchReferences, forgetResearchReferences } from "@/lib/research-references"
import { HOLD_MS } from "@/lib/press-hold"
import { act, isValidElement, useState } from "react"

import * as chatStories from "@/components/redesign-screen-chat.stories"
import * as dictationStories from "@/components/redesign-screen-dictation.stories"
import * as codeStories from "@/components/redesign-screen-code.stories"
import * as headerStories from "@/components/redesign-screen-header.stories"
import * as hostsStories from "@/components/redesign-screen-hosts.stories"
import * as meetingsStories from "@/components/redesign-screen-meetings.stories"
import * as placesNavigationStories from "@/components/redesign-screen-places-navigation.stories"
import * as menuStories from "@/components/redesign-screen-menu.stories"
import * as profileStories from "@/components/redesign-screen-profile.stories"
import * as projectsStories from "@/components/redesign-screen-projects.stories"
import * as researchStories from "@/components/redesign-screen-research.stories"
import * as canvasStories from "@/components/redesign-screen-canvas.stories"
import * as previewerStories from "@/components/redesign-screen-previewer.stories"
import * as shelfStories from "@/components/redesign-screen-shelf.stories"
import * as routinesStories from "@/components/redesign-screen-routines.stories"
import * as threadsStories from "@/components/redesign-screen-threads.stories"

import { absent, click, leave as playedOut, missing, mount, pressDown } from "./component-kit.tsx"
import { screenSpecs, type Moment, type ScreenSpec } from "./screen-specs.ts"

const DEVICES: Device[] = ["phone", "tablet", "desktop"]

interface Board {
  spec: ScreenSpec
  draw: (start: string, bots?: number) => ReactNode
  stories: Record<string, unknown>
}

const SPECS = screenSpecs()

/** Pairs a screen's spec with its screen and its stories. */
const board = <S extends string>(
  name: string,
  draw: (start: S, bots?: number) => ReactNode,
  stories: Record<string, unknown>,
): Board => {
  const spec = SPECS.get(name)
  assert.ok(spec, `docs/specs/${name}.md is missing`)
  return { spec, draw: draw as Board["draw"], stories }
}

const BOARDS: Board[] = [
  board("header", (start, bots) => <HeaderRosterScreen start={start} bots={bots} />, headerStories),
  board("chat", (start) => <ChatScreen start={start} />, chatStories),
  board("threads", (start) => <ThreadsScreen start={start} />, threadsStories),
  board("profile", (start) => <ProfileScreen start={start} />, profileStories),
  board("menu", (start) => <MenuScreen start={start} />, menuStories),
  board(
    "places-navigation",
    (start) => <PlacesNavigationScreen start={start} />,
    placesNavigationStories,
  ),
  board("projects", (start) => <ProjectsScreen start={start} />, projectsStories),
  board("code", (start) => <CodeScreen start={start} />, codeStories),
  board("routines", (start) => <RoutinesScreen start={start} />, routinesStories),
  board("meetings", (start) => <MeetingsScreen start={start} />, meetingsStories),
  board("research", (start) => <ResearchScreen start={start} />, researchStories),
  board("canvas", (start) => <CanvasScreen start={start} />, canvasStories),
  board("previewer", (start) => <PreviewerScreen start={start} />, previewerStories),
  board("shelf", (start) => <ShelfScreen start={start} />, shelfStories),
  board("dictation", (start) => <DictationScreen start={start} />, dictationStories),
  board("hosts", (start) => <HostsScreen start={start} />, hostsStories),
]

test("every screen spec belongs to a screen these tests draw", () => {
  const drawn = BOARDS.map((b) => b.spec.name)
  assert.deepEqual(
    [...SPECS.keys()].filter((name) => !drawn.includes(name)),
    [],
  )
})

/** The words a few frames exist to show, as the boards write them, by board and start. */
const SAYS = new Map<string, Record<string, string>>([
  [
    "chat",
    {
      copy: "restic backup ~/Pictures --limit-upload 2048",
    },
  ],
  [
    "threads",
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
    "profile",
    {
      nobrowser: "Hermes’s host can’t show a browser.",
      delete: "Delete Hermes?",
      file: "Bins go out on Tuesday evenings.",
      upcoming: "Tuesdays at 19:30",
      advanced: "Subagent limits and approvals",
      settings: "Subagent model",
      settingspick: "Applies when its Hermes restarts.",
      settingsedit: "Use default",
      settingsfailed: "Couldn’t reach Hermes’s host.",
      settingsnone: "Hermes’s host doesn’t keep delegation settings.",
    },
  ],
  [
    "projects",
    {
      empty: "Give Hermes something to build",
      cloning: "Cloning 1 of 2 repositories",
    },
  ],
  [
    "code",
    {
      new: "gotsfather/hermesgots",
      file: "withViewport",
      approval: "Allow this command?",
      plan: "The plan is ready",
      empty: "Nothing is being built",
      finish: "Discard",
    },
  ],
  [
    "routines",
    {
      failing: "Connection refused",
      empty: "Nothing runs on its own yet",
      home: "Next up: Watch Lisbon fares.",
      delete: "Delete “Watch Lisbon fares”?",
      super: "Everyone’s routines",
    },
  ],
  [
    "meetings",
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
    "research",
    {
      empty: "No finished research yet",
      brief: "Nothing is read until you confirm it.",
      scope: "Start reading",
      failed: "Something went wrong: the web search tool didn’t answer.",
      missed: "Research these",
      share: "Read-only, for anyone with the link",
      compare: "Close call: 4 points ahead of SQLite + sync",
      shared: "Shared from Gots",
    },
  ],
  [
    "canvas",
    {
      make: "makes it, you OK the plan",
      plan: "Waiting for your OK",
      point: "Tap a part of the page",
      makewidget: "No widget yet. Say what it should show.",
      newwidget: "Say what it shows",
      picker: "Choose a widget",
      foreign: "Runs locked down until you trust it.",
      everyone: "Every bot’s canvases",
      widget: "Home screen widgets are in the Android app.",
    },
  ],
  [
    "previewer",
    {
      image: "site/assets - 2048 × 1365 - 1.8 MB",
      write: "2 lines changed",
      discard: "Discard changes?",
      file: "The app can’t show this kind of file.",
      failed: "Couldn’t reach Hermes’s host.",
    },
  ],
  [
    "shelf",
    {
      home: "Got some time?",
      saving: "Save to Shelf",
      chat: "Saved to Shelf",
      item: "Why you saved it",
      pick: "Hermes plugin guide",
      shared: "Everyone",
      ask: "Searched 7 · used 2",
      reading: "It shows up on your shelf when it’s ready.",
      failed: "Use your Chrome",
      empty: "Save it once. Your bots read it and can answer from it.",
      super: "Everyone’s shelf",
    },
  ],
  [
    "dictation",
    {
      off: "Android needs 4 permissions",
      setup: "Step 4 of 4",
      on: "Hears your recordings",
      pick: "Bot for the Bubble",
      local: "Local model for transcription",
      empty: "Not selected",
      missing: "Faster, good for everyday use",
      models: "Slower, more accurate transcription",
      smart: "Cleans up filler words and punctuation.",
    },
  ],
])

test("a board's ages are distances back from the moment it is drawn, never a fixed hour", () => {
  // A story sits open on a desk for hours: an age seeded as an absolute time reads "12h ago" there,
  // while the moment it names says five minutes.
  const items = chatSeed("copy", "Hermes").items
  const ages = items.flatMap((item) => ("ago" in item && item.ago !== undefined ? [item.ago] : []))
  assert.deepEqual(
    ages,
    [6 * 60_000, 5 * 60_000],
    "the moment's two messages stay six and five minutes old",
  )
  assert.deepEqual(
    items.filter((item) => "at" in item),
    [],
    "no seed pins a moment to an absolute time",
  )
})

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

BOARDS.forEach(({ spec, draw }) => {
  const seen = new Map<string, string>()
  for (const frame of spec.frames) {
    const { device } = frame
    const name = `${frame.start} on a ${device}`
    test(`${spec.title}: ${frame.label} on a ${device} draws its own moment`, async () => {
      await mount(at(device, draw(frame.start, frame.bots)), async () => {
        const text = document.body.textContent ?? ""
        assert.ok(text.length > 0, `${name} drew nothing`)
        const words = SAYS.get(spec.name)?.[frame.start]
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

BOARDS.forEach(({ spec, draw }) => {
  test(`${spec.title}: every moment draws at every width`, async () => {
    for (const moment of spec.moments) {
      const drawnOn = moment.drawn.map((frame) => frame.device)
      for (const device of DEVICES.filter((d) => !drawnOn.includes(d)))
        await mount(at(device, draw(moment.start, moment.bots)), async () => {
          const text = document.body.textContent ?? ""
          assert.ok(text.length > 0, `${moment.start} on a ${device} drew nothing`)
          assert.deepEqual(wrapping(), [], `${moment.start} on a ${device} lets button text wrap`)
        })
    }
  })
})

interface StoryShape {
  name?: string
  tags?: string[]
  render?: () => unknown
}

/**
 * The moment one story draws, after checking the story is named and tagged as that moment and starts
 * its screen there with the moment's bots. Null for a story that draws no screen.
 */
const momentOfStory = (spec: ScreenSpec, key: string, story: unknown): Moment | null => {
  if (typeof story !== "object" || story === null) return null
  const { name, tags, render } = story as StoryShape
  if (typeof render !== "function") return null
  const element: unknown = render()
  assert.ok(isValidElement<{ children?: ReactNode }>(element), `${key} renders no element`)
  if (element.type !== Screen) return null
  const { children } = element.props
  assert.ok(isValidElement<{ start?: string; bots?: number }>(children), `${key} draws no screen`)
  const screen = children.props
  const moment = spec.moments.find((m) => m.start === screen.start)
  assert.ok(moment, `${key} starts at ${screen.start}, a moment docs/specs/${spec.name}.md lacks`)
  assert.equal(screen.bots, moment.bots, `${key} draws ${screen.bots} bots, not ${moment.bots}`)
  assert.equal(name, moment.label, `${key} is not named as its moment`)
  assert.deepEqual(tags, [FACT_TAG[moment.fact]], `${key} is not tagged as its moment`)
  return moment
}

BOARDS.forEach(({ spec, stories }) => {
  test(`${spec.title}: every moment has one Screens story, and every story one moment`, () => {
    const moments = spec.moments.map((m) => m.start)
    const storied: string[] = []
    for (const [key, story] of Object.entries(stories)) {
      if (key === "default") continue
      const moment = momentOfStory(spec, key, story)
      if (moment) storied.push(moment.start)
    }
    const twice = storied.filter((start, i) => storied.indexOf(start) !== i)
    assert.deepEqual(twice, [], `more than one story draws ${twice.join(", ")}`)
    assert.deepEqual(
      moments.filter((start) => !storied.includes(start)),
      [],
      "moments in the spec with no story",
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

test("on a desktop, the header's open Roster sits beside the sidebar with no notch", async () => {
  await mount(at("desktop", <HeaderRosterScreen start="open" bots={3} />), async () => {
    assert.ok(document.querySelector('[data-roster-at="side"]'), "beside the sidebar")
    assert.equal(document.querySelector("[data-roster-notch]"), null, "with no notch")
    assert.equal(
      document.querySelector('[data-live-pill="idle"]')?.textContent,
      "Hermes",
      "the wide chat face carries the bot's name pill",
    )
  })
})

test("the Chat board's status pill shows the bot name while idle and the call while working", async () => {
  await mount(at("phone", <ChatScreen start="talk" />), async () => {
    assert.equal(
      document.querySelector('[data-live-pill="idle"]')?.textContent,
      "Hermes",
      "the phone chat names the idle bot under its face",
    )
  })
  await mount(at("phone", <ChatScreen start="working" />), async () => {
    const pill = document.querySelector('[data-live-pill="working"]')!
    assert.ok(pill, "the working chat draws its live pill")
    assert.equal(pill.textContent, "Running a command", "it names the call in the continuous")
  })
  await mount(at("desktop", <ChatScreen start="talk" />), async () => {
    assert.equal(
      document.querySelector('[data-live-pill="idle"]')?.textContent,
      "Hermes",
      "the wide chat carries the pill under its face",
    )
  })
})

test("the header board's open Roster folds the bot's name pill away", async () => {
  await mount(at("phone", <HeaderRosterScreen start="open" bots={3} />), async () => {
    const fold = document.querySelector(".status-pill-away")
    assert.ok(fold?.hasAttribute("data-away"), "the open moment folds the name away under the coin")
    assert.ok(fold?.hasAttribute("inert"), "the folded name takes no press")
  })
})

test("the menu board's Roster has no profile row", async () => {
  await mount(at("desktop", <MenuScreen start="roster" />), async () => {
    const dialog = document.querySelector('[role="dialog"][aria-label="Switch bots"]')!
    assert.ok(dialog, "Roster opens from the card")
    assert.doesNotMatch(dialog.textContent ?? "", /profile/i, "no profile row above the bots")
  })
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
    const box = document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label^="Start a new thread"]',
    )
    assert.ok(box)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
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
    // The question leaves as every sheet does, so it is gone once its motion has played out.
    await playedOut()
    assert.ok(!says("Discard changes?") && !missing("textarea"), "Keep editing closed the file")
    await leave()
    await click(button("Discard"))
    absent("textarea", "Discard left the file open")
  })
})

test("the Code board's prototype draws its composer", async () => {
  await mount(<CodeScreen start="home" />, async () => {
    assert.ok(
      document.querySelector('textarea[aria-label="Start a code session"]'),
      "the board draws the composer",
    )
  })
})

test("answering a prototype question draws a receipt card, not the old answer line", async () => {
  for (const screen of ["chat", "threads"] as const) {
    await mount(
      screen === "chat" ? <ChatScreen start="question" /> : <ThreadsScreen start="waiting" />,
      async () => {
        await click(button("Next"))
        await click(button("Yes, as a draft"))
        const text = document.body.textContent ?? ""
        assert.ok(document.querySelector("[data-asked-card]"), `${screen} draws a receipt card`)
        assert.doesNotMatch(text, /You picked/)
      },
    )
  }
})

test("Learn proposal: an answer leads back to its evidence and guide section", async () => {
  await mount(at("phone", <ResearchScreen start="learn-practice" />), async () => {
    const byText = (words: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === words) ?? null
    await click(byText("Skip the rest of the sentence"))
    assert.match(document.body.textContent ?? "", /1 of 3 answered · 0 correct/)
    assert.match(document.body.textContent ?? "", /Not quite/)
    await click(byText("View evidence"))
    assert.match(document.body.textContent ?? "", /The Illustrated Transformer/)
    await click(byText("Read Attention"))
    assert.match(
      document.querySelector('[aria-label="Current chapter"]')?.textContent ?? "",
      /Attention/,
    )
    await click(byText("Practice"))
    assert.match(document.body.textContent ?? "", /1 of 3 answered · 0 correct/)
    await click(byText("Try again"))
    assert.match(document.body.textContent ?? "", /0 of 3 answered · 0 correct/)
  })
})

test("Learn proposal: the phone tabs span the width and guide begins with TL;DR", async () => {
  for (const device of ["phone", "tablet", "desktop"] as const) {
    await mount(at(device, <ResearchScreen start="learn-proposal" />), async () => {
      const tabs = document.querySelector('[aria-label="Learning workspace"]')
      assert.ok(tabs)
      assert.equal(tabs.classList.contains("w-full"), device === "phone")
      const items = [...tabs.querySelectorAll('[role="tab"]')]
      assert.equal(items.length, device === "phone" ? 3 : 2)
      assert.ok(items.every((tab) => tab.classList.contains("flex-1") === (device === "phone")))
      assert.ok(items.every((tab) => tab.classList.contains("h-11")))
      assert.ok(button("Key terms")?.classList.contains("min-h-11"))
      const details = document.querySelector('[aria-label="Mission details"]')
      assert.equal(details?.querySelector("h1")?.textContent, "How transformers work")
      assert.doesNotMatch(
        document.querySelector("header")?.textContent ?? "",
        /How transformers work/,
      )
      assert.match(
        details?.textContent ?? "",
        /Learn & understand.*How transformers work.*Understand attention.*Hermes/,
      )
      assert.equal(
        details?.querySelector("h1")?.nextElementSibling?.textContent,
        "Understand attention, layers and where transformers struggle.",
      )
      assert.doesNotMatch(details?.textContent ?? "", /Your learning goal/)
      assert.match(document.body.textContent ?? "", /TL;DR/)
      assert.doesNotMatch(document.body.textContent ?? "", /Start here|Put it into practice/)
      assert.match(document.body.textContent ?? "", /Go deeper/)
      if (device !== "phone") {
        const sidebar = document.querySelector('[aria-label="Sources sidebar"]')?.closest("aside")
        assert.equal(sidebar?.querySelector("h2")?.textContent, "Go deeper")
      }
      assert.equal(
        Boolean(document.querySelector('[aria-label="Sources sidebar"]')),
        device !== "phone",
      )
      await click(button("Practice"))
      assert.equal(
        Boolean(document.querySelector('[aria-label="Sources sidebar"]')),
        device !== "phone",
      )
      if (device === "phone") {
        await click(button("Sources"))
        const ledger = document.querySelector('[aria-label="Evidence ledger"]')
        assert.ok(ledger)
        assert.doesNotMatch(ledger.textContent ?? "", /Open a claim to see the passage behind it/)
        assert.ok(ledger.textContent?.includes("Research further"))
        assert.ok(ledger.querySelector("button")?.textContent?.includes("Research further"))
      }
    })
  }
})

test("shared research segments preserve punctuation and warn when nothing is sourced", async () => {
  for (const references of [false, true]) {
    const opened: string[] = []
    await mount(
      <p data-segments>
        <ResearchSegments
          segs={[
            ["Hello", "c1"],
            [", world.", "missing", ["c2", "c2"]],
            ["Uncited.", "missing"],
          ]}
          claims={{ c1: ["Hello", "s1"], c2: ["World", "s2"] }}
          references={references}
          onClaim={(id) => opened.push(id)}
        />
      </p>,
      async () => {
        const paragraph = document.querySelector("[data-segments]")!
        assert.equal(
          paragraph.textContent,
          references ? "Hello1, world.2 Uncited.No source" : "Hello, world. Uncited.No source",
        )
        assert.ok(
          paragraph.querySelector(".rounded-full.bg-warning\\/16"),
          "both layouts use the warning pill",
        )
        const chips = paragraph.querySelectorAll("button")
        assert.equal(chips.length, references ? 2 : 0)
        if (references) {
          await click(chips[1])
          assert.deepEqual(opened, ["c2"])
        }
      },
    )
  }
})

test("Learn long title story uses the page heading without truncating the navigation bar", async () => {
  for (const device of DEVICES) {
    await mount(at(device, <ResearchScreen start="learn-long-title" />), async () => {
      const title = document.querySelector('[aria-label="Mission details"] h1')
      assert.match(title?.textContent ?? "", /handle the limits of modern language models/)
      assert.ok(title?.classList.contains("wrap-anywhere"))
      assert.doesNotMatch(
        document.querySelector("header")?.textContent ?? "",
        /How transformers use attention/,
      )
    })
  }
})

test("Learn proposal: the mission menu toggles inline references independently of the sources sidebar", async () => {
  for (const device of ["phone", "desktop"] as const) {
    await mount(at(device, <ResearchScreen start="learn-proposal" />), async () => {
      assert.equal(document.querySelector('[aria-label="Claim 5"]'), null)
      await click(button("Mission options"))
      const toggle = document.querySelector('[role="menuitemcheckbox"]')
      assert.equal(toggle?.getAttribute("aria-checked"), "false")
      assert.equal(toggle?.textContent?.trim(), "Show references")
      await click(toggle)
      assert.ok(document.querySelector('[aria-label="Claim 5"]'))
      await click(button("Mission options"))
      const again = document.querySelector('[role="menuitemcheckbox"]')
      assert.equal(again?.getAttribute("aria-checked"), "true")
      await click(again)
      assert.equal(document.querySelector('[aria-label="Claim 5"]'), null)
    })
  }
})

test("the saved Research preference also controls Compare and Verify mission references", async () => {
  forgetResearchReferences()
  try {
    for (const kind of ["compare", "verify"] as const) {
      await mount(at("phone", <ResearchScreen start={kind} />), async () => {
        assert.equal(document.querySelector('button[aria-label^="Claim "]'), null)
        await act(async () => setResearchReferences(true))
        assert.ok(document.querySelector('button[aria-label^="Claim "]'))
        await act(async () => setResearchReferences(false))
        assert.equal(document.querySelector('button[aria-label^="Claim "]'), null)
      })
    }
  } finally {
    forgetResearchReferences()
  }
})

test("Learn practice retains answers while a version is pending, then clears them on delivery", async () => {
  function HostDelivery() {
    const [stage, setStage] = useState(0)
    return (
      <>
        <button onClick={() => setStage((old) => old + 1)}>Advance test host</button>
        <LearnWorkspace
          content={CONTENT.r1!}
          missionId="test"
          initialMode="Practice"
          made={["Guide", "Quiz"]}
          pending={stage === 1 ? "Reading for your questions." : undefined}
          revision={stage < 2 ? 1 : 2}
          onMake={() => {}}
          onClaim={() => {}}
        />
      </>
    )
  }
  await mount(at("phone", <HostDelivery />), async () => {
    await click(button("Skip the rest of the sentence"))
    assert.match(document.body.textContent ?? "", /1 of 3 answered/)
    await click(button("Advance test host"))
    assert.match(document.body.textContent ?? "", /1 of 3 answered/)
    await click(button("Advance test host"))
    assert.match(document.body.textContent ?? "", /0 of 3 answered/)
  })
})

test("Compare proposal reweights existing scores, keeps original verdict, opens evidence and resets", async () => {
  for (const device of ["phone", "desktop"] as const) {
    await mount(at(device, <ResearchScreen start="compare-proposal" />), async () => {
      const tabs = document.querySelector('[aria-label="Comparison workspace"]')
      assert.equal(tabs?.querySelectorAll('[role="tab"]').length, device === "phone" ? 3 : 2)
      assert.equal(tabs?.classList.contains("w-full"), device === "phone")
      assert.match(document.body.textContent ?? "", /Research recommendation.*Postgres/)
      assert.equal(document.querySelector('[aria-label="Claim 3"]'), null)
      await click(button("Mission options"))
      const toggle = document.querySelector('[role="menuitemcheckbox"]')
      assert.equal(toggle?.getAttribute("aria-checked"), "false")
      await click(toggle)
      assert.ok(document.querySelector('button[aria-label^="Claim "]'))
      assert.doesNotMatch(document.body.textContent ?? "", /Adjust priorities/)
      await click(button("Scorecard"))
      const criteria = document.querySelector('[aria-label="Criteria and scores"]')
      assert.equal(criteria?.firstElementChild?.textContent, "Criteria and scores")
      const byLabel = (label: string) => document.querySelector(`button[aria-label="${label}"]`)
      await click(byLabel("Increase Works offline importance"))
      await click(byLabel("Decrease Effort to run importance"))
      await click(byLabel("Decrease Effort to run importance"))
      await click(byLabel("Decrease Fits your stack importance"))
      assert.match(
        document.body.textContent ?? "",
        /What-if ranking · original research unchangedSQLite \+ sync/,
      )
      assert.equal(criteria?.firstElementChild?.textContent, "Criteria and scores")
      await click(byLabel("SQLite + sync, Works offline: 9 of 10"))
      assert.match(document.body.textContent ?? "", /The phone holds the main copy/)
      assert.ok(document.querySelector('[role="dialog"] button[aria-label^="Claim "]'))
      await click(button("Keeping the main copy on the device lets an app work fully offline."))
      assert.match(document.body.textContent ?? "", /Local-first software/)
      await click(byLabel("Close"))
      await click(button("Decision"))
      assert.match(document.body.textContent ?? "", /Research recommendation.*Postgres/)
      assert.match(
        document.body.textContent ?? "",
        /What-if ranking · original research unchangedSQLite \+ sync/,
      )
      await click(button("Reset"))
      assert.doesNotMatch(document.body.textContent ?? "", /What-if ranking/)
      if (device === "phone") await click(button("Sources"))
      assert.ok(document.querySelector('[aria-label="Comparison sources"]'))
    })
  }
})

test("Compare workspace shows exclusions, missing scores and all-out states without inventing a winner", async () => {
  const content = CONTENT.r2!
  const memo = structuredClone(content.memo!)
  const opened: string[] = []
  memo.out = [{ option: 2, row: 0, claim: "c2" }]
  memo.rows[0]!.cells[0]!.score = null
  await mount(
    at(
      "phone",
      <CompareWorkspace memo={memo} content={content} onClaim={(id) => opened.push(id)} />,
    ),
    async () => {
      assert.match(document.body.textContent ?? "", /Ruled out/)
      await click(button("View evidence"))
      assert.deepEqual(opened, ["c2"])
      await click(button("Scorecard"))
      await click(document.querySelector('button[aria-label="Decrease Cost importance"]'))
      assert.match(document.body.textContent ?? "", /Not enough scores to rank/)
    },
  )
  const allOut = {
    ...memo,
    best: -1,
    close: -1,
    out: memo.opts.map((_, option) => ({ option, row: 0, claim: "c2" })),
  }
  await mount(
    at("desktop", <CompareWorkspace memo={allOut} content={content} onClaim={() => {}} />),
    async () => {
      assert.match(document.body.textContent ?? "", /Every option is ruled out/)
      await click(button("Scorecard"))
      await click(document.querySelector('button[aria-label="Decrease Cost importance"]'))
      assert.match(document.body.textContent ?? "", /Every option is ruled out/)
    },
  )
})

test("Unified places opens attention-sorted More with live status and instant per-bot pinning", async () => {
  await mount(at("phone", <PlacesNavigationScreen start="phone" />), async () => {
    const quick = () =>
      [...document.querySelectorAll("[data-quick-place]")].map((b) =>
        b.getAttribute("data-quick-place"),
      )
    const more = () => document.querySelector('button[aria-label^="More"]')
    assert.deepEqual(quick(), ["chat", "canvas", "research", "meetings"])
    await click(more())
    const sheet = document.querySelector('[aria-label="More"]:not(button)')
    assert.ok(sheet)
    assert.equal(sheet.querySelector("p")?.textContent, "More")
    assert.doesNotMatch(sheet.textContent ?? "", /Hermes|More places/)
    // Attention-sorted: failing routine first, then waiting/unread places, then quiet ones.
    const moreIds = [...document.querySelectorAll("[data-more-place]")].map((b) =>
      b.getAttribute("data-more-place"),
    )
    assert.equal(moreIds[0], "routines")
    assert.equal(moreIds.length, 6)
    assert.match(
      document.querySelector('[data-more-place="routines"]')?.textContent ?? "",
      /1 failing/,
    )
    assert.match(
      document.querySelector('[data-more-place="code"]')?.textContent ?? "",
      /3 need you/,
    )
    assert.match(document.querySelector('[data-more-place="shelf"]')?.textContent ?? "", /4 unread/)
    await click(document.querySelector('[data-more-place="code"]'))
    assert.match(document.querySelector("main")?.textContent ?? "", /Code/)
    assert.equal(more()?.getAttribute("data-more-active"), "true")
    await click(more())
    assert.equal(
      document.querySelector('[data-more-place="code"]')?.getAttribute("aria-current"),
      "page",
    )
    await click(document.querySelector('[aria-label="Edit places"]'))
    // No explanatory helper copy; bottom dock remains visible and updates live on pin.
    assert.doesNotMatch(document.body.textContent ?? "", /Drag to reorder|For this bot only/)
    assert.equal(
      document.querySelector('[aria-label="Pinned"]')?.querySelectorAll("[data-edit-place]").length,
      4,
    )
    assert.equal(quick().length, 4)
    await click(document.querySelector('[data-edit-place="code"]'))
    assert.deepEqual(quick(), ["chat", "canvas", "research", "code"])
    await click(button("Done"))
    assert.deepEqual(quick(), ["chat", "canvas", "research", "code"])
    const switchFace = () =>
      [...document.querySelectorAll("button")].find((b) =>
        /switch bots/i.test(b.getAttribute("aria-label") ?? ""),
      ) ?? null
    await click(switchFace())
    const coder =
      [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Coder")) ?? null
    await click(coder)
    assert.deepEqual(quick(), ["chat", "threads", "code", "projects"])
    await click(switchFace())
    const hermes =
      [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Hermes")) ??
      null
    await click(hermes)
    assert.deepEqual(quick(), ["chat", "canvas", "research", "code"])
  })
})

test("Unified places expands More inline on desktop and uses an anchored pop-up on tablet rail", async () => {
  await mount(at("desktop", <PlacesNavigationScreen start="coding" />), async () => {
    assert.equal(document.querySelector('[aria-label="Quick places"]'), null)
    const list = document.querySelector('[aria-label="Places"]')
    const names = [...list!.querySelectorAll("button")].map((b) => b.textContent?.trim() ?? "")
    assert.ok(names.some((x) => x.startsWith("Chat")))
    assert.ok(!names.some((x) => x.startsWith("Rooms")))
    await click(document.querySelector('button[aria-label^="More"]'))
    assert.ok(document.querySelector('[aria-label="More destinations"]'))
    // Inline inside the sidebar (no floating dialog popup on desktop).
    assert.equal(document.querySelector('[aria-label="More"]:not(button)'), null)
    assert.equal(document.querySelectorAll("[data-more-place]").length, 6)
    await click(document.querySelector('[data-more-place="rooms"]'))
    assert.match(document.querySelector("main")?.textContent ?? "", /Rooms/)
    assert.equal(
      document.querySelector('button[aria-label^="More"]')?.getAttribute("data-more-active"),
      "true",
    )
    // More remains collapsible even when the current destination is inside it.
    const toggle = document.querySelector('button[aria-label^="More"]')
    await click(toggle)
    assert.equal(toggle?.getAttribute("aria-expanded"), "false")
    assert.equal(document.querySelectorAll("[data-more-place]").length, 0)
    await click(toggle)
    assert.equal(toggle?.getAttribute("aria-expanded"), "true")
    await click(document.querySelector('button[aria-label="Edit places"]'))
    assert.ok(document.querySelector('[data-edit-place="rooms"]'))
    // Entire Places section transforms in place: 10 edit rows + Reset + Done, no duplicate pinned rows.
    assert.equal(list!.querySelectorAll("[data-edit-place]").length, 10)
    assert.equal(list!.querySelectorAll("button").length, 12)
    const done = button("Done")!
    assert.ok(done.classList.contains("min-h-11"))
    assert.ok(list!.querySelector('[aria-label="Reset places to default"]')?.classList.contains("min-h-11"))
    // Coding bot starts customized, so Reset restores the shipped default order.
    await click(document.querySelector('button[aria-label="Reset places to default"]'))
    await click(button("Done"))
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const edit = list!.querySelector<HTMLButtonElement>('[aria-label="Edit places"]')!
    assert.equal(document.activeElement, edit)
    await click(edit)
    const tile = list!.querySelector<HTMLButtonElement>("[data-edit-place]")!
    tile.focus()
    await act(async () => {
      tile.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    })
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    assert.equal(list!.querySelectorAll("[data-edit-place]").length, 0)
    assert.equal(document.activeElement, list!.querySelector('[aria-label="Edit places"]'))
    const resetNames = [...list!.querySelectorAll("button")].map((b) => b.textContent?.trim() ?? "")
    assert.ok(resetNames.some((x) => x.startsWith("Canvas")))
    assert.ok(resetNames.some((x) => x.startsWith("Research")))
  })

  await mount(at("tablet", <PlacesNavigationScreen start="coding" />), async () => {
    assert.equal(document.querySelector('[aria-label="Quick places"]'), null)
    await click(document.querySelector('button[aria-label^="More"]'))
    const popup = document.querySelector('[aria-label="More"]:not(button)')
    assert.ok(popup)
    assert.equal(popup.querySelector("p")?.textContent, "More")
    assert.equal(document.querySelectorAll("[data-more-place]").length, 6)
    await click(document.querySelector('[data-more-place="rooms"]'))
    assert.match(document.querySelector("main")?.textContent ?? "", /Rooms/)
    assert.equal(
      document.querySelector('button[aria-label^="More"]')?.getAttribute("data-more-active"),
      "true",
    )
    await click(document.querySelector('button[aria-label^="More"]'))
    await click(document.querySelector('button[aria-label="Edit places"]'))
    assert.ok(document.querySelector('[aria-label="Pinned"]'))
  })
})

test("Alternative navigation proposals reach all places and pin instantly per bot", async () => {
  for (const variant of ["launcher", "dock", "selected"] as const) {
    for (const device of ["phone", "tablet", "desktop"] as const) {
      await mount(
        at(device, <PlacesNavigationScreen start="more" variant={variant} />),
        async () => {
          const desktopInline = device === "desktop" && variant === "selected"
          const inline = device === "phone" && variant !== "launcher"
          assert.ok(document.querySelector('[aria-label="More destinations"]'))
          assert.equal(document.querySelectorAll("[data-more-place]").length, 6)
          if (!desktopInline) {
            const panel = document.querySelector('[aria-label="More"]:not(button)')
            assert.ok(panel)
            assert.equal(panel.querySelector("p")?.textContent, "More")
            assert.equal(panel.id === "places-expanded-dock", inline)
            const grid = panel.querySelector('[aria-label="More destinations"]')
            assert.ok(
              grid?.classList.contains(
                variant === "launcher"
                  ? "grid-cols-3"
                  : variant === "dock" && !inline
                    ? "grid-cols-1"
                    : "grid-cols-2",
              ),
            )
            if (inline) {
              assert.equal(document.querySelectorAll("[data-quick-place]").length, 4)
              const toggle = document.querySelector('button[aria-label^="More"]')
              await click(toggle)
              assert.equal(document.querySelector("#places-expanded-dock"), null)
              await click(toggle)
              assert.ok(document.querySelector("#places-expanded-dock"))
            }
          }
          await click(document.querySelector('[aria-label="Edit places"]'))
          if (inline) assert.equal(document.querySelectorAll("[data-quick-place]").length, 4)
          await click(document.querySelector('[data-edit-place="code"]'))
          await click(button("Done"))
          const more = document.querySelector('button[aria-label^="More"]')
          await click(more)
          assert.equal(document.querySelector('[data-more-place="code"]'), null)
          assert.ok(document.querySelector('[data-more-place="meetings"]'))
          await click(document.querySelector('[data-more-place="rooms"]'))
          assert.match(document.querySelector("main")?.textContent ?? "", /Rooms/)
          assert.equal(more?.getAttribute("data-more-active"), "true")
        },
      )
    }
  }
})
