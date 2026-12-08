/**
 * The Browser tab of a bot's profile: the sessions the bot's host opened a browser for, newest
 * first, each one opening the browser page for *that* bot — and the pane for a host that can't show
 * a browser at all, or one too old to list its sessions.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter } from "react-router"

import { BrowserTab } from "@/components/bot-profile/browser"
import type { Profile } from "@/lib/db"

import { botProfile, find, findAll, json, missing, mount, until, wordsOf } from "./component-kit.tsx"

const bot = (name: string): Profile => botProfile(name, { id: `bot-${name}` })

/** A host answering its `info` and the sessions it has opened a browser for. */
function host(features: string[], sessions: Record<string, unknown>[] = []) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/info")) return json({ name: "gots", features })
    if (url.pathname.endsWith("/plugins/gots/browser/sessions"))
      return json({ object: "gots.browser.sessions", sessions })
    return json({})
  }) as typeof fetch
}

const rows = () => findAll("[data-browser-session]")

/** The tab as the profile mounts it, inside the router its rows link through. */
const view = (profile: Profile) => (
  <MemoryRouter>
    <BrowserTab profile={profile} />
  </MemoryRouter>
)

test("the sessions stand newest first, and each one opens this bot's browser", async () => {
  const one = bot("sessions")
  host(["browser", "browser_sessions"], [
    {
      id: "task-2",
      at: "2026-12-08T09:30:00+00:00",
      url: "https://example.com/two",
      title: "Second page",
    },
    {
      id: "task-1",
      at: "2026-12-08T08:00:00+00:00",
      url: "https://example.com/one",
      title: "First page",
    },
  ])
  await mount(view(one), async () => {
    await until(async () => rows().length === 2, "both sessions")
    assert.deepEqual(
      rows().map((row) => row.getAttribute("data-browser-session")),
      ["task-2", "task-1"],
      "the host's order stands: newest first",
    )
    assert.match(wordsOf(rows()[0]), /Second page/, "the page the session was on")
    for (const row of rows())
      assert.equal(
        row.getAttribute("href"),
        `/browser?bot=${one.id}`,
        "a row opens the browser page for this bot, and no other",
      )
  })
})

test("a bot that has not browsed yet says so, and offers the browser", async () => {
  const one = bot("fresh")
  host(["browser", "browser_sessions"], [])
  await mount(view(one), async () => {
    await until(
      async () => wordsOf(find('[data-profile-empty="browser"]')) === "The bot hasn't browsed yet.",
      "the tab saying there is nothing to open",
    )
    assert.equal(
      find("[data-profile-browser-open]")?.getAttribute("href"),
      `/browser?bot=${one.id}`,
      "and one door to the browser",
    )
  })
})

test("a host that can't show one says why, in its words", async () => {
  const one = bot("refused")
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["chats"], browser_reason: "no Chromium on this host" })
    return json({})
  }) as typeof fetch
  await mount(view(one), async () => {
    await until(async () => Boolean(find("[data-browser-why]")), "the host's reason")
    assert.match(
      wordsOf(find('[data-slot="browser-empty"]')),
      /can't show a browser\./,
      "the sentence stands alone",
    )
    assert.equal(
      wordsOf(find("[data-browser-why]")),
      "no Chromium on this host",
      "and the host's words follow as subtext",
    )
    assert.doesNotMatch(
      wordsOf(find('[data-slot="browser-empty"]')),
      /refused\.test/,
      "with no address under them",
    )
    assert.equal(rows().length, 0, "and no rows for a browser this host can't show")
  })
})

test("a host too old to list sessions still offers the browser", async () => {
  const one = bot("older")
  host(["browser"])
  await mount(view(one), async () => {
    await until(async () => Boolean(find("[data-profile-browser-open]")), "the door")
    assert.equal(rows().length, 0, "no rows a host from before the list would answer empty")
    assert.equal(
      find("[data-profile-browser-open]")?.getAttribute("href"),
      `/browser?bot=${one.id}`,
      "and the door is the bot's own page",
    )
    // A host from before the list says so, rather than claiming the bot has not browsed.
    await until(
      () => wordsOf(find('[data-profile-empty="browser"]')),
      "This bot's host doesn't list its browser sessions.",
    )
  })
})

test("a session the bot starts while the tab is open appears when the reader comes back", async () => {
  const one = bot("grown")
  const held: Record<string, unknown>[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["browser", "browser_sessions"] })
    if (url.pathname.endsWith("/plugins/gots/browser/sessions"))
      return json({ object: "gots.browser.sessions", sessions: [...held] })
    return json({})
  }) as typeof fetch

  await mount(view(one), async () => {
    await until(
      async () => wordsOf(find('[data-profile-empty="browser"]')) === "The bot hasn't browsed yet.",
      "the tab with nothing to open",
    )
    // The bot browses in a chat, while this tab sits behind it: the reader comes back to it.
    held.push({
      id: "task-9",
      at: "2026-12-08T10:00:00+00:00",
      url: "https://example.com/hired",
      title: "A page it opened",
    })
    document.dispatchEvent(new Event("visibilitychange"))
    await until(async () => rows().length === 1, "the session the bot started")
    assert.match(wordsOf(rows()[0]), /A page it opened/, "and the page it was on")
  })
})

test("a host that can't show a browser is told so in the tab", async () => {
  host(["chats", "context"])
  await mount(view(bot("no-browser")), async () => {
    await until(
      async () => wordsOf(find('[data-slot="browser-empty"]')).includes("can't show a browser"),
      "the pane saying so",
    )
    assert.doesNotMatch(
      wordsOf(find('[data-slot="browser-empty"]')),
      /no-browser\.test/,
      "and no address stands under it",
    )
    missing("[data-profile-browser-open]", "and no door to a browser there is none of")
  })
})
