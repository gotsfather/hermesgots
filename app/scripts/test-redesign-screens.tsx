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
import { CHAT, HEADER, MENU, PROFILE, THREADS, type Detail } from "@/components/redesign/details"
import { HeaderRosterScreen } from "@/components/redesign/header-roster-screen"
import { MenuScreen } from "@/components/redesign/menu-screen"
import { ProfileScreen } from "@/components/redesign/profile-screen"
import { ThreadsScreen } from "@/components/redesign/threads-screen"
import { mount } from "./component-kit.tsx"

/* The screens take their own start types; a board's frames are its source of truth, so they are
   passed through as the board spells them and checked here rather than narrowed by hand. */
const BOARDS: [Detail, (start: string, bots?: number) => ReactNode][] = [
  [HEADER, (start, bots) => <HeaderRosterScreen start={start as never} bots={bots} />],
  [CHAT, (start) => <ChatScreen start={start as never} />],
  [THREADS, (start) => <ThreadsScreen start={start as never} />],
  [PROFILE, (start) => <ProfileScreen start={start as never} />],
  [MENU, (start) => <MenuScreen start={start as never} />],
]

/** The words a few frames exist to show, as the boards write them. */
const SAYS: Record<string, string> = {
  "Detail 3 empty": "No threads with Hermes yet.",
  "Detail 3 readonly": "This session is read-only.",
  "Detail 3 resolved": "This session is resolved.",
  "Detail 3 pinfull": "Five pins is the most the app holds.",
  "Detail 4 nobrowser": "This bot’s host can’t show a browser.",
  "Detail 4 delete": "Delete Hermes?",
}

BOARDS.forEach(([detail, draw], i) => {
  for (const row of detail.rows)
    for (const frame of row.frames)
      test(`${detail.title}: ${frame.label} draws`, async () => {
        await mount(draw(frame.start, frame.bots), async () => {
          const text = document.body.textContent ?? ""
          assert.ok(text.length > 0, `${frame.start} drew nothing`)
          const words = SAYS[`Detail ${i + 1} ${frame.start}`]
          if (words) assert.ok(text.includes(words), `${frame.start} does not say “${words}”`)
        })
      })
})
