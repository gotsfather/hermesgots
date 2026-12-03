/**
 * A `browser_vault` call that left a password manager locked draws the card that unlocks it from
 * the app: the managers read from the host, the master password typed into the card's own field
 * and sent on one request to the bot's plugin, never into the composer, and a refusal shown in the
 * host's words with the field emptied. A host whose plugin predates the route says so, and a call
 * that asked for nothing draws no card.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { MessageItem } from "@/components/chat/message-item"
import { AgentsContext } from "@/lib/agents"
import type { Message, ToolEvent } from "@/lib/db"
import type { HermesConfig } from "@/lib/hermes"
import {
  type Call,
  click,
  connection,
  find,
  json,
  missing,
  mount,
  text,
  type,
  until,
} from "./component-kit.tsx"

const LOCKED = JSON.stringify({
  success: false,
  error_type: "unlock_unavailable",
  error:
    "Bitwarden is locked and this session cannot prompt for the master password (headless/cron/API).",
})

function vaultCall(result: string): ToolEvent {
  return {
    toolCallId: "call-vault",
    tool: "browser_vault",
    label: "unlock",
    status: "completed",
    startedAt: 1_000,
    endedAt: 2_000,
    result,
  }
}

const reply = (tools: ToolEvent[]): Message => ({
  id: "m-1",
  conversationId: "c-1",
  role: "assistant",
  content: "Bitwarden is locked.",
  status: "done",
  createdAt: 2,
  tools,
})

function host({ features = ["vault_unlock"] }: { features?: string[] } = {}) {
  const calls: Call[] = []
  const state = { unlocked: false }
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = (init?.method ?? "GET").toUpperCase()
    const body = init?.body ? JSON.parse(String(init.body)) : null
    calls.push({ method, path: url.pathname, body })
    if (url.pathname.endsWith("/api/plugins/gots/info"))
      return json({ name: "gots", version: "0.137.0", features })
    if (url.pathname.endsWith("/api/plugins/gots/vault/unlock")) {
      if (body?.password !== "correct horse")
        return json(
          {
            error: {
              message: "Bitwarden unlock failed: Invalid master password.",
              code: "vault_unlock_failed",
            },
          },
          400,
        )
      state.unlocked = true
      return json({ object: "gots.vault_unlock", name: "bitwarden", unlocked: true })
    }
    if (url.pathname.endsWith("/api/plugins/gots/vault"))
      return json({
        object: "gots.vault",
        sources: [
          {
            name: "onepassword",
            display_name: "1Password",
            enabled: false,
            installed: false,
            unlocked: false,
          },
          {
            name: "bitwarden",
            display_name: "Bitwarden",
            enabled: true,
            installed: true,
            unlocked: state.unlocked,
          },
        ],
      })
    return json({ error: { message: "Not Found" } }, 404)
  }
  return { calls, state, fetch: fetch as unknown as typeof globalThis.fetch }
}

function drawn(server: HermesConfig, tools: ToolEvent[], body: () => Promise<void>) {
  return mount(
    <AgentsContext.Provider value={{ agents: [], server }}>
      <MessageItem message={reply(tools)} showStats={false} />
    </AgentsContext.Provider>,
    body,
  )
}

const card = () => find("[data-slot='vault-unlock-card']")
const button = (words: string) =>
  [...document.querySelectorAll("button")].find((one) => one.textContent?.includes(words)) ?? null
const field = () => find("input[type='password']") as HTMLInputElement | null

test("a locked manager is unlocked from the card, the password going only to the plugin", async () => {
  const fake = host()
  globalThis.fetch = fake.fetch
  await drawn(connection("vault-unlock"), [vaultCall(LOCKED)], async () => {
    await until(async () => button("Unlock Bitwarden") !== null, "the locked manager's button")
    assert.doesNotMatch(text(), /1Password/, "a manager that isn't turned on is not offered")
    await click(button("Unlock Bitwarden"))
    await until(async () => field() !== null, "the masked field")
    assert.equal(field()?.getAttribute("autocomplete"), "off")

    await type(field(), "wrong")
    await click([...document.querySelectorAll("button[type='submit']")][0])
    await until(async () => /Invalid master password/.test(text()), "the host's refusal")
    assert.equal(field()?.value, "", "the field is emptied after a try")

    await type(field(), "correct horse")
    await click([...document.querySelectorAll("button[type='submit']")][0])
    await until(
      async () => /Password manager unlocked/.test(card()?.textContent ?? ""),
      "the card's new state",
    )
    assert.match(card()?.textContent ?? "", /Ask the bot to try again/)

    const unlocks = fake.calls.filter((call) => call.path.endsWith("/vault/unlock"))
    assert.deepEqual(
      unlocks.map((call) => call.body),
      [
        { name: "bitwarden", password: "wrong" },
        { name: "bitwarden", password: "correct horse" },
      ],
    )
    assert.equal(
      fake.calls.filter((call) => JSON.stringify(call.body ?? "").includes("correct horse")).length,
      1,
      "the password rode the one unlock request and nothing else",
    )
    assert.doesNotMatch(text(), /correct horse/, "and is drawn nowhere")
  })
})

test("a plugin that predates the route says how to get it", async () => {
  globalThis.fetch = host({ features: [] }).fetch
  await drawn(connection("vault-old-plugin"), [vaultCall(LOCKED)], async () => {
    await until(
      async () => /Update this bot's Gots plugin/.test(card()?.textContent ?? ""),
      "the note",
    )
  })
})

test("a call that asked for nothing draws no card", async () => {
  const fake = host()
  globalThis.fetch = fake.fetch
  await drawn(
    connection("vault-nothing"),
    [vaultCall(JSON.stringify({ success: true, backend: "bitwarden" }))],
    async () => {
      assert.ok(missing("[data-slot='vault-unlock-card']"), "no card is drawn")
      assert.equal(fake.calls.filter((call) => call.path.endsWith("/vault")).length, 0)
    },
  )
})
