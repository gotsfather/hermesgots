/**
 * New chat is a screen of its own, at `/new-chat`: the bot picked above the composer the way New
 * room has one (G2), its face and line following the pick (G4), and the bot it opens on the last one
 * picked — or, on a first run, the first bot the picker lists (G5). Nothing is written until the
 * first send, which makes one chat of the bot on screen and hands the message to its thread.
 *
 * The cases draw the app's own route table, so the address is what is under test: a build with no
 * `/new-chat` lands on the chat screen's fallback and the picker is nowhere.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter } from "react-router"

import { AppRoutes } from "@/App"
import { BOTS, DEFAULT_BOT_ID, botIdOf } from "@/components/bots"
import { SETUP_COPY } from "@/components/chat/empty-states"
import { NEW_CHAT_PATH } from "@/lib/chat-layout"
import { db, getSettings, type Profile } from "@/lib/db"
import { fakeHost } from "./chat-next-host.ts"
import {
  Nav,
  Path,
  botProfile,
  click,
  composerField,
  find,
  findAll,
  missing,
  mount,
  nav,
  path,
  seedChats,
  text,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

/** Two bots of one picker: `Alpha` is linked second, so the oldest record on the device is `Zeta`. */
const alpha = botProfile("alpha", {
  id: "bot-alpha",
  botId: "crumb",
  name: "Alpha",
  createdAt: 2,
})
const zeta = botProfile("zeta", { id: "bot-zeta", botId: "pixel", name: "Zeta", createdAt: 1 })
/** A bot with no server at all: nothing can be sent to it, so its new chat is the setup copy. */
const kiwi = {
  ...botProfile("kiwi", { id: "bot-kiwi", botId: "bubble", name: "Kiwi", createdAt: 3 }),
  baseUrl: "",
  apiKey: "",
}

/**
 * The device `bots` is read over, with `active` as the bot it last picked — `null` for a device that
 * has never picked one. The drafts go too: the words a case types are its own.
 */
async function seed(bots: Profile[], active: string | null = null) {
  await seedChats([], { bots, active: active ?? "" })
  await db.drafts.clear()
}

/** The screen's picker: the pill above the composer, named for the bot it shows. */
const picker = () => find('[data-slot="composer-slot"] button[aria-label^="Bot: "]')
const pickerSays = () => picker()?.getAttribute("aria-label") ?? ""
/** The bots the picker offers, in its own order. */
const offered = () => findAll('[role="menuitemradio"]').map((row) => wordsOf(row))
/**
 * The empty chat's pane — the block the bot's face and its line stand in, above the composer
 * (`EmptyChatState`). The face announces the character the bot is drawn as; the last line is what
 * it says, the greeting being the line above it when one is said at all.
 */
const pane = () => find("[data-blank] .pt-24")
const face = () => pane()?.querySelector('[role="img"]')?.getAttribute("aria-label") ?? null
const line = () => wordsOf(pane()?.querySelector("p:last-of-type") ?? null)
/** The lines a bot says on an empty chat, as the app ships them. */
const linesOf = (bot: Profile) =>
  (
    BOTS.find((one) => one.id === botIdOf(bot.botId)) ?? BOTS.find((one) => one.id === DEFAULT_BOT_ID)!
  ).lines

/** A pick from the picker: the pill opens the bots, and the row pressed is the one named. */
async function pickBot(name: string) {
  await click(picker())
  await until(async () => offered().length > 0, "the picker's bots")
  await click(findAll('[role="menuitemradio"]').find((row) => wordsOf(row) === name) ?? null)
}

/** The app's own routing at New chat's address: both the screen and the chat a send opens are real. */
const screen = () => (
  <MemoryRouter initialEntries={[NEW_CHAT_PATH]}>
    <Path />
    <Nav />
    <AppRoutes />
  </MemoryRouter>
)

/**
 * A Hermes that answers for any session: the chat New chat's first send makes takes the session id
 * the app mints, so no case can seed it ahead of time.
 */
function anySession() {
  const hosts = new Map<string, ReturnType<typeof fakeHost>>()
  const hostFor = (session: string) => {
    let found = hosts.get(session)
    if (!found) hosts.set(session, (found = fakeHost(session)))
    return found
  }
  const named = (pathname: string) => /\/sessions\/([^/]+)\/?/.exec(pathname)?.[1] ?? undefined
  const dispatch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const pathname = decodeURIComponent(new URL(String(input)).pathname)
    // A run names the session it starts in its body, and its own routes name the run alone.
    const started =
      pathname === "/v1/runs" && init?.method === "POST"
        ? (JSON.parse(String(init.body ?? "{}")).session_id as string | undefined)
        : undefined
    const host = hostFor(named(pathname) ?? started ?? "")
    // A host installs itself as the process's fetch when it is made, so the dispatcher goes back.
    globalThis.fetch = dispatch as typeof fetch
    return host.handle(input, init)
  }
  globalThis.fetch = dispatch as typeof fetch
  return { hostFor }
}

/** The thread's own requests, as the chat screen draws them. */
const requests = () =>
  findAll('[data-chat-next] [data-message-id$="-u"] [data-slot="bubble-content"]').map(
    (one) => one.textContent ?? "",
  )

test("New chat opens on the last bot picked, its face over its composer", async () => {
  await seed([alpha, zeta], zeta.id)
  await mount(screen(), async () => {
    await until(async () => Boolean(picker()), "the picker above the composer")
    assert.equal(path(), NEW_CHAT_PATH, "the address the screen is drawn at")
    assert.equal(pickerSays(), "Bot: Zeta", "the picker names the bot the device last picked")
    assert.equal(face(), "Pixel", "whose face stands over the composer")
    assert.ok(linesOf(zeta).includes(line()), "and one of its own lines is said under it")
    assert.ok(
      findAll('[data-slot="header-title"]').some((one) => wordsOf(one) === "New chat"),
      "the bar names the screen an address can be reloaded at",
    )
  })
})

test("a first run opens on the first bot the picker lists, not the oldest record", async () => {
  // `Zeta` was linked first, so the oldest enabled bot — what the app's active-bot fallback answers
  // — is the one this case must not draw: the first bot in the picker's order is `Alpha`.
  await seed([alpha, zeta], null)
  await mount(screen(), async () => {
    await until(async () => Boolean(picker()), "the picker above the composer")
    await click(picker())
    await until(async () => offered().length === 2, "the picker's bots")
    assert.deepEqual(offered(), ["Alpha", "Zeta"], "the bots by name, Alpha first")
    assert.equal(pickerSays(), "Bot: Alpha", "and the one New chat opens on is that first bot")
    assert.equal(face(), "Crumb", "whose face is drawn")
    assert.ok(linesOf(alpha).includes(line()), "with one of its own lines")
  })
})

test("a device that has never picked a bot still draws New chat", async () => {
  // A settings row with no `activeProfileId` key at all: a device that has bots and has never picked
  // one. Its read must not be mistaken for a read that has not answered, or the screen waits forever.
  await seed([alpha, zeta], null)
  const row = await db.settings.get("settings")
  if (row) {
    delete row.activeProfileId
    await db.settings.put(row)
  }
  await mount(screen(), async () => {
    await until(async () => Boolean(picker()), "the picker above the composer")
    assert.equal(pickerSays(), "Bot: Alpha", "the first bot the picker lists")
    assert.equal(face(), "Crumb", "whose face is drawn")
  })
})

test("a stored pick since turned off falls to the first bot the picker lists", async () => {
  await seed([alpha, { ...zeta, disabled: true }], zeta.id)
  await mount(screen(), async () => {
    await until(async () => Boolean(picker()), "the picker above the composer")
    assert.equal(pickerSays(), "Bot: Alpha", "a bot nothing can be picked from is no default")
    assert.equal(face(), "Crumb", "so the first bot in the list is the one drawn")
    await click(picker())
    await until(async () => offered().length === 1, "the picker's bots")
    assert.deepEqual(offered(), ["Alpha"], "and the bot turned off is offered nowhere")
  })
})

test("a pick swaps the face, the line and the field, and the first bot's words come back", async () => {
  await seed([alpha, zeta], alpha.id)
  await mount(screen(), async () => {
    await until(async () => pickerSays() === "Bot: Alpha", "Alpha's new chat")
    await type(composerField(), "half a thought for Alpha")
    const said = line()
    assert.ok(linesOf(alpha).includes(said), "Alpha's own line")

    await pickBot("Zeta")
    await until(async () => pickerSays() === "Bot: Zeta", "the picker on the bot picked")
    assert.equal(face(), "Pixel", "the face the pick draws")
    assert.ok(linesOf(zeta).includes(line()), "its line under it, in place of the last one")
    assert.notEqual(line(), said, "which is no line the last bot says")
    assert.equal(composerField()?.value, "", "and the field is that bot's own, empty")
    assert.equal((await getSettings()).activeProfileId, zeta.id, "the pick is the device's bot now")

    await pickBot("Alpha")
    await until(async () => pickerSays() === "Bot: Alpha", "the picker back on Alpha")
    assert.equal(face(), "Crumb", "Alpha's face again")
    await until(
      async () => composerField()?.value === "half a thought for Alpha",
      "the words typed for Alpha, under its own draft key",
    )
  })
})

test("nothing is written before the first send, and one send makes one chat of the bot on screen", async () => {
  await seed([alpha, zeta], zeta.id)
  const host = anySession()
  await mount(screen(), async () => {
    await until(async () => pickerSays() === "Bot: Zeta", "Zeta's new chat")
    assert.equal(await db.conversations.count(), 0, "opening New chat makes nothing")
    // The pick is held on the screen, so a send that follows at once is the new bot's chat — the
    // device's own write of it is not what the send reads.
    await pickBot("Alpha")
    await until(async () => pickerSays() === "Bot: Alpha", "the pick")
    assert.equal(await db.conversations.count(), 0, "and a pick makes nothing either")

    await type(composerField(), "Where do I start?")
    await click(find('button[aria-label="Send"]'))
    await until(async () => (await db.conversations.count()) === 1, "the chat the send made")
    const [chat] = await db.conversations.toArray()
    assert.equal(chat.profileId, alpha.id, "one chat, of the bot on screen rather than the one left")
    await until(
      async () => nav() === `REPLACE:/c/${chat.id}`,
      "the address replaced by the chat's own",
    )
    const session = host.hostFor(chat.hermesSessionId)
    await until(async () => session.asked.runs === 1, "the thread sent the message as a turn")
    assert.deepEqual(
      session.latest.body?.input,
      [{ role: "user", content: "Where do I start?" }],
      "the message handed over, on the chat's own session",
    )
    await until(async () => requests().length > 0, "the turn drawn")
    assert.deepEqual(requests(), ["Where do I start?"], "as the chat's first turn")
  })
})

test("a bot with no server keeps the picker above the setup copy, and no composer", async () => {
  await seed([kiwi, zeta], kiwi.id)
  await mount(screen(), async () => {
    await until(async () => text().includes(SETUP_COPY), "the setup copy")
    assert.equal(pickerSays(), "Bot: Kiwi", "the picker still names the bot it opened on")
    assert.equal(face(), "Bubble", "and its face stands over the copy")
    assert.ok(missing('textarea[aria-label="Message"]'), "with no field to type in")
    assert.ok(missing('button[aria-label="Send"]'), "and nothing to send")

    // A bot that answers is one pick away, and brings its own face, line and composer with it.
    await pickBot("Zeta")
    await until(async () => Boolean(composerField()), "the composer of a bot that answers")
    assert.equal(face(), "Pixel", "the face the pick draws")
    assert.ok(linesOf(zeta).includes(line()), "with its own line")
  })
})
