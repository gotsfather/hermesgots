/**
 * The composer's model picker, behind its Developer switch (ADR 0193). On, a chat's pill names the
 * pick its row holds and a send names it; off, no pill is drawn, the send names nothing, and the
 * screens that report a model name the one Hermes runs. The switch writes nothing: a pick a row
 * already holds stays there, dormant, and the pill draws it again when the switch comes back.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { db, saveSettings } from "@/lib/db"

import { fakeHost } from "./chat-next-host.ts"
import {
  botProfile,
  chatScreen,
  click,
  composerField,
  find,
  findAll,
  missing,
  mount,
  seedChats,
  settle,
  shutSheet,
  type,
  until,
} from "./component-kit.tsx"

const PICK = { provider: "anthropic", model: "claude-sonnet-5-5" }
/** The model Hermes runs for this bot: whichever one its host last reported. */
const HOST_MODEL = { provider: "openai", model: "gpt-5" }

/** A chat holding a pick, on a bot whose host runs another model, with the switch as asked. */
async function onChatNext(id: string, { picker }: { picker: boolean }) {
  const bot = { ...botProfile("hermes"), baseUrl: `http://${id}.test/v1`, hostModel: HOST_MODEL }
  await seedChats([{ id, title: "Sky colours" }], {
    bots: [bot],
    settings: { developer: true, composerModelPicker: picker },
  })
  // The chat's row holds the pick; the pill's own write is today's and is not what this asks about.
  await db.conversations.update(id, { modelChoice: PICK })
  return { host: fakeHost(`gots-${id}`) }
}

const modelPill = () => find('button[aria-label^="Model: "]')

async function sendFromComposer(text: string) {
  await until(async () => Boolean(composerField()), "the app's composer is drawn")
  await type(composerField(), text)
  await click(find('button[aria-label="Send"]'))
}

/** The Usage sheet's Current Model line. */
function currentModel() {
  const label = findAll("span").find((one) => (one.textContent ?? "").trim() === "Current Model")
  return (label?.nextElementSibling?.textContent ?? "").trim()
}

test("a pick in the pill is the model the chat's next run names", async () => {
  const { host } = await onChatNext("c-picker-on", { picker: true })
  await mount(chatScreen("c-picker-on"), async () => {
    await until(async () => Boolean(modelPill()), "the composer's model pill")
    assert.match(
      modelPill()?.textContent ?? "",
      /claude-sonnet-5-5/,
      "the pill names the pick the chat holds",
    )
    await sendFromComposer("Why is the sky blue?")
    await until(async () => host.asked.runs === 1, "the host was asked to run the message")
    assert.equal(host.latest.body?.model, PICK.model, "the run names the chat's pick")
    assert.equal(host.latest.body?.provider, PICK.provider, "and its provider")
  })
})

test("with the picker off a stored pick is dormant, and comes back when the switch does", async () => {
  const { host } = await onChatNext("c-picker-off", { picker: false })
  await mount(chatScreen("c-picker-off"), async () => {
    // The screen's own read of the switch has answered once the sheet names the model Hermes runs.
    await until(
      async () => Boolean(find('button[aria-label^="Context"]')),
      "the header's context ring",
    )
    await click(find('button[aria-label^="Context"]'))
    await until(
      async () => currentModel() === "openai/gpt-5",
      "the Usage sheet names the model Hermes runs, not the dormant pick",
    )
    await shutSheet(() => find("[data-popup-form]"))
    assert.ok(missing('button[aria-label^="Model: "]'), "no model pill in the composer")

    await sendFromComposer("Why is the sky blue?")
    await until(async () => host.asked.runs === 1, "the host was asked to run the message")
    assert.equal(host.latest.body?.model, undefined, "the run names no model")
    assert.equal(host.latest.body?.provider, undefined, "and no provider")
    assert.deepEqual(
      (await db.conversations.get("c-picker-off"))?.modelChoice,
      PICK,
      "and the row keeps the pick, written by nothing",
    )

    // The turn ends, so the next send starts a turn of its own rather than joining this one.
    host.latest.run?.finish("Rayleigh scattering.")
    await until(async () => !find('button[aria-label="Stop"]'), "the first turn is over")
    await settle()

    await saveSettings({ composerModelPicker: true })
    await until(async () => Boolean(modelPill()), "the pill the switch brings back")
    assert.match(
      modelPill()?.textContent ?? "",
      /claude-sonnet-5-5/,
      "the pill names the pick the row kept",
    )
    await sendFromComposer("Where does the sky end?")
    await until(async () => host.asked.runs === 2, "the second turn was sent")
    assert.equal(host.latest.body?.model, PICK.model, "a send names the pick again")
    assert.equal(host.latest.body?.provider, PICK.provider, "and its provider")

    await saveSettings({ composerModelPicker: false })
    await until(async () => modelPill() === null, "the pill the switch takes away")
    assert.deepEqual(
      (await db.conversations.get("c-picker-off"))?.modelChoice,
      PICK,
      "turning it off writes nothing to the chat",
    )
  })
})
