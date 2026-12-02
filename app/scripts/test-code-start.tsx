/**
 * New session, as a screen of its own at `/code/new`: the bot picked above the composer, with that
 * bot's face and line over it — and nothing written. The send that starts the session is a later
 * step's, so a press here is held in the field rather than making a draft session.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter } from "react-router"

import { NewSessionScreen } from "@/components/new-session-screen"
import { db } from "@/lib/db"
import {
  botProfile,
  composerField,
  find,
  json,
  mount,
  seedSettings,
  sendPress,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

const bot = botProfile("code-start", { id: "bot-start", name: "Starter" })

test("New session draws a bot pill and a composer, and typing into it writes nothing", async () => {
  await seedSettings({ developer: true, activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.messages.clear()
  await db.conversations.clear()
  await db.drafts.clear()
  // A bot that answers: its face and line are drawn and its composer is the one to type in.
  globalThis.fetch = async () => json({})
  await mount(
    <MemoryRouter initialEntries={["/code/new"]}>
      <NewSessionScreen slot="route" />
    </MemoryRouter>,
    async () => {
      await until(async () => Boolean(composerField()), "the composer")
      const pill = find('[data-slot="composer-slot"] button[aria-label^="Bot:"]')
      assert.equal(
        pill?.getAttribute("aria-label"),
        "Bot: Starter",
        "the composer's own bot pill, naming the bot the session would go to",
      )
      assert.ok(
        find('[data-slot="header-title"]') &&
          wordsOf(find('[data-slot="header-title"]')) === "New session",
        "the bar names the screen an address can be reloaded at",
      )

      await type(composerField(), "Fix the flaky test")
      await sendPress()
      assert.equal(await db.conversations.count(), 0, "typing and a send write no session")
    },
  )
})
