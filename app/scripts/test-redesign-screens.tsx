/**
 * Every frame on the redesign's boards draws. A Screens story is one frame, the live screen started
 * at that frame's moment, so a start that no longer seeds its screen (a renamed thread, a frame added
 * to a board with no case for it) would leave a story that throws in Storybook and nowhere else. This
 * mounts each one and checks it says the words its frame is about.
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
  MENU,
  PROFILE,
  PROJECTS,
  ROUTINES,
  THREADS,
  type Detail,
  type FrameSpec,
} from "@/components/redesign/details"
import { HeaderRosterScreen } from "@/components/redesign/header-roster-screen"
import { MenuScreen } from "@/components/redesign/menu-screen"
import { ProfileScreen } from "@/components/redesign/profile-screen"
import { ProjectsScreen } from "@/components/redesign/projects-screen"
import { RoutinesScreen } from "@/components/redesign/routines-screen"
import { ThreadsScreen } from "@/components/redesign/threads-screen"
import { mount } from "./component-kit.tsx"

/* The screens take their own start types; a board's frames are its source of truth, so they are
   passed through as the board spells them and checked here rather than narrowed by hand. */
type Draw = (start: string, bots: number | undefined, device: FrameSpec["device"]) => ReactNode
const BOARDS: [Detail, Draw][] = [
  [HEADER, (start, bots) => <HeaderRosterScreen start={start as never} bots={bots} />],
  [CHAT, (start) => <ChatScreen start={start as never} />],
  [THREADS, (start) => <ThreadsScreen start={start as never} />],
  [PROFILE, (start) => <ProfileScreen start={start as never} />],
  [MENU, (start) => <MenuScreen start={start as never} />],
  [PROJECTS, (start, _, device) => <ProjectsScreen start={start as never} device={device} />],
  [CODE, (start, _, device) => <CodeScreen start={start as never} device={device} />],
  [ROUTINES, (start, _, device) => <RoutinesScreen start={start as never} device={device} />],
]

/** The words a few frames exist to show, as the boards write them. */
const SAYS: Record<string, string> = {
  "Detail 3 empty": "No threads with Hermes yet.",
  "Detail 3 readonly": "This session is read-only.",
  "Detail 3 resolved": "This session is resolved.",
  "Detail 3 pinfull": "Five pins is the most the app holds.",
  "Detail 4 nobrowser": "This bot’s host can’t show a browser.",
  "Detail 4 delete": "Delete Hermes?",
  "Detail 6 empty": "Give Hermes something to build",
  "Detail 6 cloning": "Cloning 1 of 2 repositories",
  "Detail 6 merged": "Merged #212 just now",
  "Detail 7 approval": "Allow this command?",
  "Detail 7 plan": "The plan is ready",
  "Detail 7 empty": "Nothing is being built",
  "Detail 7 finish": "Discard",
  "Detail 8 failing": "Connection refused",
  "Detail 8 empty": "Nothing runs on its own yet",
  "Detail 8 home": "Next up: Watch Lisbon fares at 09:00.",
  "Detail 8 delete": "Delete “Watch Lisbon fares”?",
  "Detail 8 super": "Everyone’s routines",
}

BOARDS.forEach(([detail, draw], i) => {
  for (const row of detail.rows)
    for (const frame of row.frames)
      test(`${detail.title}: ${frame.label}${frame.device ? ` on a ${frame.device}` : ""} draws`, async () => {
        await mount(draw(frame.start, frame.bots, frame.device), async () => {
          const text = document.body.textContent ?? ""
          assert.ok(text.length > 0, `${frame.start} drew nothing`)
          const words = SAYS[`Detail ${i + 1} ${frame.start}`]
          if (words) assert.ok(text.includes(words), `${frame.start} does not say “${words}”`)
        })
      })
})
