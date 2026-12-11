/**
 * The read status as it travels between the account's devices (ADR 0188): a read on one device
 * clears the marker on another, the device's own marks never ride the account's document, and the
 * point a dot measures is the later of the two facts.
 *
 * One device is this process's stores; another device is a pull — `adoptReadState` with the moments
 * the account's `reads` document answered. Every case draws the sidebar over a seeded device, so the
 * row is read where a reader reads it.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter } from "react-router"

import { ConversationList } from "@/components/conversation-list"
import { db, getSettings, type Conversation } from "@/lib/db"
import { useReadPoint } from "@/lib/read-point"
import { forgetRead, markRead, readMark, readMarksSnapshot } from "@/lib/read-marks"
import { acknowledgeRead, adoptReadState, forgetReadState, readAt } from "@/lib/read-state"
import { readPointOf, type ReadPoint } from "@/lib/session-work"
import { localReads } from "@/lib/sync"

import { botProfile, json, mount, seedSettings, settle, until } from "./component-kit.tsx"

const bot = botProfile("read-status", { id: "bot-1", name: "Statuses" })
const CHAT = "read-status-chat"

/**
 * A chat drawn by the list, said in at 600: a read at 500 is behind it, and so is the moment this
 * device's screen renders it to.
 */
const chat = (): Conversation =>
  ({
    id: CHAT,
    profileId: bot.id,
    title: "A chat",
    hermesSessionId: `gots-${CHAT}`,
    createdAt: 1,
    updatedAt: 600,
    changedAt: 1,
  }) as Conversation

/** The sidebar over an empty screen, which is the whole of what a case reads. */
const screen = () => (
  <MemoryRouter initialEntries={["/"]}>
    <ConversationList />
  </MemoryRouter>
)

/** The Chat row, and the mark it wears while a chat it leads to holds news. */
const chatRow = () => document.querySelector('a[href="/chat"]')
const dotted = () => Boolean(chatRow()?.querySelector("[data-unread]"))

/** A device with one bot and its chat, and neither of the read stores holding the chat. */
async function reset() {
  // A write a case reported lands after it, so it is let through before the settings row is seeded.
  await settle()
  forgetRead(CHAT)
  forgetReadState(CHAT)
  await seedSettings({ activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.conversations.clear()
  await db.conversations.put(chat())
  await db.messages.clear()
  await db.drafts.clear()
  await db.roomLog.clear()
  globalThis.fetch = async () => json({})
}

test("a read on one device clears the other's marker, and no device's marks are in the document", async () => {
  await reset()
  // This device read the chat up to its first turn, a while ago.
  acknowledgeRead(CHAT, 500)
  const mine = readMarksSnapshot()[CHAT]
  assert.equal(mine, 500, "the read here wrote this device's mark")
  await mount(screen(), async () => {
    await until(dotted, "the dot before the account's read")
    // The phone read the chat up to its newest turn; the account's reads document comes back.
    await act(async () => adoptReadState({ [CHAT]: 600 }))
    await until(async () => !dotted(), "the dot to clear on the account's read")
    assert.equal(readAt(CHAT), 600, "the account's moment is the status this device holds")
    assert.equal(readMarksSnapshot()[CHAT], mine, "a pulled status is never adopted into the marks")
    assert.equal(
      readPointOf(readMark(CHAT), readAt(CHAT)),
      600,
      "so the read point is the later of the two facts",
    )
    // The document is the statuses and nothing else: the pull wrote no mark into it, and a mark
    // only this device made rides nowhere.
    const doc = await localReads()
    assert.equal(doc[CHAT]?.at, 600, "the document carries the account's later moment")
    assert.equal(readMarksSnapshot()[CHAT], mine, "which is not the mark this device holds")
    markRead("device-only", 900)
    assert.equal(
      "device-only" in (await localReads()),
      false,
      "a mark with no status rides nothing",
    )
  })
})

test("this device's own later mark clears the row the account's status still draws", async () => {
  await reset()
  acknowledgeRead(CHAT, 500)
  await mount(screen(), async () => {
    await until(dotted, "the dot the account's status draws")
    // The thread rendered here up to its newest turn, on this device's clock: a mark, not a status.
    await act(async () => markRead(CHAT, 600))
    await until(async () => !dotted(), "the row to clear on this device's own mark")
    // A pull of a moment behind that mark never moves the point back, whatever the account says.
    await act(async () => adoptReadState({ [CHAT]: 550 }))
    assert.equal(readAt(CHAT), 550, "the status moved forward with the pull")
    assert.equal(readMarksSnapshot()[CHAT], 600, "and the mark stands where this device wrote it")
    await settle()
    assert.equal(dotted(), false, "a stale status leaves the read row bare")
  })
})

test("a read stamps the clock the settings fingerprint watches", async () => {
  await reset()
  const before = (await getSettings()).readsAt ?? 0
  // A read of a moment older than anything this row has held is still a read: it must ask for a pass.
  acknowledgeRead(CHAT, 5)
  await until(
    async () => ((await getSettings()).readsAt ?? 0) > before,
    "the settings row's read clock",
  )
  const stamped = (await getSettings()).readsAt ?? 0
  acknowledgeRead("another-chat", 1)
  await until(
    async () => ((await getSettings()).readsAt ?? 0) > stamped,
    "the clock to move again on a second read",
  )
})

test("a mark that raises no read point leaves the lookup the same", async () => {
  await reset()
  // The account read the chat; this device's own mark is behind that status.
  adoptReadState({ [CHAT]: 600 })
  let drawn = 0
  let lookup: ReadPoint | undefined
  /** A screen that holds the lookup, as a list holding rows does. */
  function Probe() {
    drawn += 1
    lookup = useReadPoint()
    return <span>{lookup(CHAT) ?? "none"}</span>
  }
  await mount(<Probe />, async () => {
    await settle()
    const before = lookup
    const renders = drawn
    // This device's screen had the chat up to 550: the mark moves, and the read point does not.
    await act(async () => markRead(CHAT, 550))
    await settle()
    assert.equal(readMarksSnapshot()[CHAT], 550, "the mark moved on this device")
    assert.ok(drawn > renders, "the screen holding the lookup drew again")
    assert.equal(lookup, before, "and the lookup it was handed is the same function")
    assert.equal(lookup?.(CHAT), 600, "still answering the account's later moment")
  })
})

test("a read of an item older than five hundred newer statuses still reaches the document", async () => {
  await reset()
  // The account holds a status for five hundred items, every one of them newer than the read below.
  // A bound over this store would drop the read the moment it was written, before any pass could
  // carry it — so the marker would never clear on the device that read the item, and each pass would
  // pull it again only to drop it again.
  adoptReadState(
    Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`item-${i}`, 1_000 + i])),
  )
  acknowledgeRead("an-older-item", 1)
  assert.equal(readAt("an-older-item"), 1, "the read is a status this device holds")
  const doc = await localReads()
  assert.equal(doc["an-older-item"]?.at, 1, "and the document carries it, however old it is")
  const held = ["an-older-item", ...Array.from({ length: 500 }, (_, i) => `item-${i}`)].filter(
    (id) => id in doc,
  ).length
  assert.equal(held, 501, "the store drops none of the statuses it holds")
})

test("the document carries only what no host took", async () => {
  await reset()
  // One bot whose host keeps a read itself, one whose plugin is from before it, and a read with no
  // bot in hand at all — a tray's press, whose item this device cannot route.
  const taking = botProfile("doc-takes", { id: "bot-takes", botId: "bot-takes" })
  const legacy = botProfile("doc-legacy", { id: "bot-legacy", botId: "bot-legacy" })
  await db.profiles.put(taking)
  await db.profiles.put(legacy)
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost:3000")
    const features = url.host.startsWith("doc-takes") ? ["chats", "read_sync"] : ["chats"]
    return json({ version: "0.60.0", features })
  }) as typeof fetch

  acknowledgeRead("taken-by-the-host", 1_000, { profileId: taking.id, kind: "mission" })
  acknowledgeRead("kept-in-the-document", 2_000, { profileId: legacy.id, kind: "mission" })
  acknowledgeRead("unrouted", 3_000)

  const doc = await localReads()
  assert.equal(
    "taken-by-the-host" in doc,
    false,
    "a status the host holds is not carried to the account as well",
  )
  assert.equal(doc["kept-in-the-document"]?.at, 2_000, "a host with no place for it still carries it")
  assert.equal(doc.unrouted?.at, 3_000, "and so does a read this device cannot route at all")
})
