/**
 * The hub with real bots: it opens on the bot in the address, a hold on the face (or the menu key)
 * opens Roster, a pick there switches bots, and a tap on the face opens the bot's profile. Chat and Threads are built, and the whole shell is there: the row of
 * places, search and Workshop each open a page that says it isn't built yet.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes, useNavigationType } from "react-router"

import { db, type Profile } from "@/lib/db"
import { hubBot } from "@/lib/hub-bots"
import { BotHubScreen } from "@/screens/bot-hub"
import { absent, click, find, leave, mount, settle } from "./component-kit"

/** Opens Roster the way a keyboard does: the menu key on the face, which a long press matches. */
async function openRoster(face: Element | null) {
  assert.ok(face, "the face is on screen")
  await act(async () => {
    face.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
  })
  await settle()
}

const profile = (id: string, name: string, createdAt: number): Profile => ({
  id,
  name,
  baseUrl: `https://${id}.invalid/v1`,
  apiKey: "",
  model: "",
  botId: id,
  createdAt,
  updatedAt: createdAt,
})

// Hosts that never answer, so a test doesn't wait on the network.
globalThis.fetch = () => new Promise(() => undefined)

test("switches bots from Roster on a phone", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  await mount(
    // No layout here, so the hub measures 0 px wide and draws a phone.
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      assert.ok(find('input[aria-label="Message Hermes"]'), "Hermes's chat is open")
      assert.ok(find('nav[aria-label="Places"]'), "the row of places is there")
      assert.ok(find('[aria-label="Search Hermes"]'), "so is search")
      const face = find('[aria-label^="Hermes,"]')
      assert.match(face?.getAttribute("aria-label") ?? "", /Tap for its profile\. Hold/)
      await openRoster(face)
      assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster opens")
      const words = [...document.querySelectorAll('[role="dialog"] button')].map(
        (b) => b.textContent,
      )
      assert.ok(words.includes("Profile"), "Profile is there")
      assert.ok(!words.includes("Manage"), "Manage isn't built yet")
      await click(find('[data-bot-id="p2"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Scout"]'), "Scout's chat is open")
      await leave()
      absent('[role="dialog"][aria-label="Switch bots"]', "Roster closes on a pick")
    },
  )
  await db.profiles.clear()
})

/** Writes how the address last changed, so a test can tell a push from a replace. */
function NavigationType() {
  return <output data-nav={useNavigationType()} />
}

test("a switch replaces the address, so back leaves the app rather than stepping bots", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await openRoster(find('[aria-label^="Hermes,"]'))
      await click(find('[data-bot-id="p2"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Scout"]'), "Scout's chat is open")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE")
    },
  )
  await db.profiles.clear()
})

test("a place not built yet opens and says so, and Chat is back where it was", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('nav[aria-label="Places"] button[aria-label="Research"]'))
      assert.match(find("main")?.textContent ?? "", /ResearchNot in this build yet\./)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "pushed over Chat")
      absent('input[aria-label="Message Hermes"]', "no box on a page that isn't Chat")
      await click(find('nav[aria-label="Places"] button[aria-label="Canvas"]'))
      assert.match(find("main")?.textContent ?? "", /Canvas/)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE")
      await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Hermes"]'), "back on Hermes's chat")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "POP", "by going back")
    },
  )
  await db.profiles.clear()
})

test("the phone's menu has search and Workshop, and a tile opens its page", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('button[aria-label="Menu"]'))
      const menu = find('aside[aria-label="Menu"]')
      assert.ok(menu, "the menu opens")
      assert.match(menu?.textContent ?? "", /Search Hermes/)
      const tiles = [...(menu?.querySelectorAll('[aria-label="Workshop"] button') ?? [])]
      assert.deepEqual(
        tiles.map((t) => t.getAttribute("aria-label")),
        ["Projects", "Code", "Routines", "Rooms"],
        "four quiet tiles, with no counts made up",
      )
      await click(tiles[0])
      await leave()
      absent('aside[aria-label="Menu"]', "the menu goes")
      assert.match(find("main")?.textContent ?? "", /ProjectsNot in this build yet\./)
      absent('nav[aria-label="Places"]', "a Workshop screen sits off the hub, with no row")
    },
  )
  await db.profiles.clear()
})

test("a host that doesn't answer reads as Offline, with no last-seen time made up", () => {
  assert.equal(hubBot(profile("p1", "Hermes", 1), false).status, "Offline")
  assert.equal(hubBot(profile("p1", "Hermes", 1), true).status, undefined)
})

/** The hub on Hermes, with Roster's New bot pressed. */
function newBotHub() {
  return (
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>
  )
}

test("New bot makes a bot on one of your linked hosts, as today's app does", async () => {
  const keyed = (p: Profile) => ({ ...p, apiKey: "k" })
  await db.profiles.bulkPut([
    keyed(profile("p1", "Hermes", 1)),
    keyed({ ...profile("p2", "Scout", 2), baseUrl: "https://p1.invalid/p/scout/v1" }),
    keyed(profile("p3", "Ada", 3)),
  ])
  const asked: { url: string; body: unknown }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (init?.method === "POST" && url.endsWith("/api/plugins/gots/profiles")) {
      asked.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify({ name: "researcher", linked: true }))
    }
    return new Promise(() => undefined)
  }) as typeof fetch
  try {
    await mount(newBotHub(), async () => {
      await openRoster(find('[aria-label^="Hermes,"]'))
      await click(find("[data-new-bot]"))
      await settle()
      const sheet = find('[role="dialog"][aria-label="New bot"]')
      assert.ok(sheet, "New bot opens")
      assert.doesNotMatch(sheet?.textContent ?? "", /npx|Run this/, "no bot is linked on its own")
      const hosts = [...document.querySelectorAll('[role="radio"]')].map((one) => one.textContent)
      assert.deepEqual(hosts, ["p1.invalid", "p3.invalid"], "one row a host, not a bot")
      const name = sheet!.querySelector("input") as HTMLInputElement
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          name,
          "researcher",
        )
        name.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await click(find('[role="radio"]:nth-of-type(2)'))
      await act(async () => {
        find('[role="dialog"] form')!.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        )
      })
      await settle()
      assert.deepEqual(asked, [
        { url: "https://p3.invalid/api/plugins/gots/profiles", body: { name: "researcher" } },
      ])
    })
  } finally {
    globalThis.fetch = realFetch
  }
  await db.profiles.clear()
})

test("with no linked host, New bot shows how to link one", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(newBotHub(), async () => {
    await openRoster(find('[aria-label^="Hermes,"]'))
    await click(find("[data-new-bot]"))
    await settle()
    assert.ok(find('[role="dialog"][aria-label="Link a host"]'), "it offers to link a host")
  })
  await db.profiles.clear()
})

const chat = (id: string, fields: Record<string, unknown>) => ({
  id,
  profileId: "p1",
  hermesSessionId: `gots-${id}`,
  title: "New chat",
  // Something was said in it, so it is a row.
  createdAt: Date.now() - 120_000,
  updatedAt: Date.now() - 60_000,
  changedAt: 1,
  ...fields,
})

test("Threads lists the bot's side chats and sessions, without its Chat, and tidies them", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([
    chat("main", { main: true, title: "Bot Chat" }),
    chat("car", {
      title: "Car insurance renewal",
      lastLine: "The cheaper quote leaves out cover.",
    }),
    chat("login", { title: "Fix the login bug", projectId: "proj" }),
    chat("old", { title: "Old flat move", archived: true }),
    chat("canvas", { title: "A canvas's own chat", canvasId: "c1" }),
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/threads"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Done today/, "Today opens first")
      assert.match(main(), /Car insurance renewal/)
      assert.match(main(), /The cheaper quote leaves out cover\./, "with its last line")
      assert.doesNotMatch(main(), /Bot Chat/, "Chat is no thread")
      assert.doesNotMatch(main(), /canvas's own/, "nor is a canvas's chat")
      await click(find('[role="tab"][aria-selected="false"]'))
      assert.match(main(), /Fix the login bug/)
      assert.doesNotMatch(main(), /Old flat move/, "archived rows wait under Archived")

      const row = find('button[aria-label^="Chat, Car insurance renewal"]')
      await act(async () => {
        row!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
      })
      assert.ok(find('[role="toolbar"][aria-label="1 selected"]'), "a hold starts selecting")
      assert.ok(
        find('[role="toolbar"] button[aria-label="Resolve"]')?.hasAttribute("disabled"),
        "Resolve is for sessions only",
      )
      await click(find('[role="toolbar"] button[aria-label="Archive"]'))
      await settle()
      assert.equal((await db.conversations.get("car"))?.archived, true, "archived here")
      assert.doesNotMatch(main(), /Car insurance renewal/)

      await click(find('button[aria-label^="Coding session, Fix the login bug"]'))
      await settle()
      assert.match(find("h2")?.textContent ?? "", /Fix the login bug/, "the thread opens")
      assert.ok(find('input[aria-label="Message Hermes"]'), "with its own box")
      assert.ok((await db.conversations.get("login"))?.readAt, "and is read")
      await click(find('button[aria-label="Back to threads"]'))
      assert.match(main(), /Fix the login bug/, "back on the list")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("a thread opened over Chat goes back to the list, and Chat is still a step back", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('button[aria-label="Menu"]'))
      const row = [...document.querySelectorAll('aside[aria-label="Menu"] button')].find((b) =>
        b.textContent?.includes("Car insurance renewal"),
      )
      await click(row ?? null)
      await settle()
      assert.match(find("h2")?.textContent ?? "", /Car insurance renewal/, "the thread opens")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "pushed over Chat")
      await click(find('button[aria-label="Back to threads"]'))
      await settle()
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE", "the list takes its place")
      await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Hermes"]'), "Chat opens, not the thread")
      absent("h2", "with no thread's header")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "POP", "by going back")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("on a Workshop page, the menu's bot card still opens Roster", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('[aria-label="Menu"]'))
      await click(find('[aria-label^="Projects"]'))
      await leave()
      assert.equal(find('input[aria-label="Message Hermes"]'), null, "Projects is open")
      await click(find('[aria-label="Menu"]'))
      await click(find('[aria-label$="Switch bots"]'))
      await leave()
      assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster opens")
      await click(find('[data-bot-id="p2"]'))
      await settle()
      await leave()
      absent('[role="dialog"][aria-label="Switch bots"]', "Roster closes on a pick")
      absent('button[aria-label="Close"]', "nothing is left over the page")
    },
  )
  await db.profiles.clear()
})

test("a tap on the face opens its profile: files and models as the host offers, mute, and a new face", async () => {
  // Its own host and key, so no earlier test's unanswered /info stands in for this one.
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://profile.invalid/v1", apiKey: "own" },
  ])
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(
        JSON.stringify({ features: ["profile_files", "host_model", "fallbacks"] }),
      )
    if (url.endsWith("/api/plugins/gots/profile-files"))
      return new Response(
        JSON.stringify({
          files: [{ id: "soul", path: "SOUL.md", text: "Be brief.", modified: Date.now() }],
        }),
      )
    if (url.endsWith("/api/plugins/gots/fallbacks"))
      return new Response(JSON.stringify({ fallbacks: [] }))
    return new Promise(() => undefined)
  }) as typeof fetch
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await click(find('[aria-label^="Hermes,"]'))
        await settle()
        const main = () => find("main")?.textContent ?? ""
        assert.ok(find('[aria-label="Profile sections"]'), "the profile opens on its tabs")
        assert.match(main(), /Its files/)
        assert.match(main(), /Edited today/, "the soul file says when it changed")
        assert.match(main(), /Not written yet/, "a file the host hasn't written says so")
        assert.match(main(), /Fallback model/)
        const remove = [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Delete Hermes"),
        )
        assert.ok(remove?.hasAttribute("disabled"), "the only bot can't be deleted")
        assert.match(remove?.textContent ?? "", /It’s your only bot/)

        await click(find('[role="switch"][aria-label="Mute Hermes"]'))
        await settle()
        assert.equal((await db.profiles.get("p1"))?.muted, true, "muted here")

        await click(find('[aria-label="Change Hermes’s picture"]'))
        assert.ok(find('[role="radiogroup"][aria-label="Eyes"]'), "the face maker opens")
        const save = [...document.querySelectorAll("button")].find((b) => b.textContent === "Save")
        assert.ok(save?.hasAttribute("disabled"), "Save waits for a change")
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
  }
})

test("a profile holds its fallback row until the chain is read, and keeps a bot on another host to move to", async () => {
  await db.profiles.bulkPut([
    {
      ...profile("p1", "Hermes", 1),
      baseUrl: "https://held.invalid/v1",
      apiKey: "own",
      hostId: "h1",
    },
    {
      ...profile("p2", "Scout", 2),
      baseUrl: "https://held.invalid/v1",
      apiKey: "own",
      hostId: "h1",
    },
  ])
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["fallbacks"] }))
    // The chain never comes: the row must not offer a choice made over nothing.
    return new Promise(() => undefined)
  }) as typeof fetch
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/profile"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        const row = (start: string) =>
          [...document.querySelectorAll("main button")].find((b) =>
            b.textContent?.startsWith(start),
          )
        assert.ok(row("Fallback model")?.hasAttribute("disabled"), "no chain read, no chooser")
        const remove = row("Delete Hermes")
        assert.ok(remove?.hasAttribute("disabled"), "unlinking would take every bot")
        assert.match(remove?.textContent ?? "", /All your bots are on this host/)
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
  }
})

test("Advanced settings opens a host's settings page from its schema, and a switch writes there", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://settings.invalid/v1", apiKey: "own" },
  ])
  const general = (compress: boolean) => ({
    general: {
      fields: [
        { key: "timezone", kind: "string", section: "" },
        { key: "compression.enabled", kind: "boolean", section: "compression" },
        { key: "display.skin", kind: "select", section: "display", options: ["default", "ares"] },
      ],
      values: { "compression.enabled": compress },
      defaults: { timezone: "", "display.skin": "default" },
    },
  })
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["general_page"] }))
    if (url.endsWith("/api/plugins/gots/general")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        wrote.push(body)
        return new Response(JSON.stringify(general(body.value)))
      }
      return new Response(JSON.stringify(general(true)))
    }
    return new Promise(() => undefined)
  }) as typeof fetch
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/profile"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const row = [...document.querySelectorAll("main button")].find(
        (b) => b.textContent === "Advanced settings",
      )
      await click(row ?? null)
      const page = [...document.querySelectorAll('[role="dialog"] button')].find((b) =>
        b.textContent?.startsWith("General"),
      )
      await click(page ?? null)
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Timezone/)
      assert.match(main(), /Compression/, "a section gets its caption")
      assert.match(main(), /Skin/)
      assert.ok(find('[role="switch"][aria-label="Enabled"]'), "a boolean is a switch")
      await click(find('[role="switch"][aria-label="Enabled"]'))
      await settle()
      assert.deepEqual(wrote, [{ key: "compression.enabled", value: false }])
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Delegation leads with the Subagent model, and a pick writes the host's delegation", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://delegation.invalid/v1", apiKey: "own" },
  ])
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(
        JSON.stringify({ features: ["delegation_page", "delegation_model", "host_model"] }),
      )
    if (url.endsWith("/api/plugins/gots/delegation-settings"))
      return new Response(
        JSON.stringify({
          delegation: {
            fields: [{ key: "delegation.max_iterations", kind: "number", section: "" }],
            values: { "delegation.max_iterations": 250 },
            defaults: {},
          },
        }),
      )
    if (url.endsWith("/api/plugins/gots/delegation")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        wrote.push(body)
        return new Response(JSON.stringify({ delegation: body.delegation }))
      }
      return new Response(JSON.stringify({ delegation: null, custom: false }))
    }
    if (url.includes("/api/model/options"))
      return new Response(
        JSON.stringify({
          model: "main-model",
          provider: "acme",
          providers: [{ slug: "acme", name: "Acme", models: ["main-model", "small-model"] }],
        }),
      )
    return new Promise(() => undefined)
  }) as typeof fetch
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/profile"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const row = [...document.querySelectorAll("main button")].find(
        (b) => b.textContent === "Advanced settings",
      )
      await click(row ?? null)
      const page = [...document.querySelectorAll('[role="dialog"] button')].find((b) =>
        b.textContent?.startsWith("Delegation"),
      )
      await click(page ?? null)
      await settle()
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "a page is a step in")
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Subagent model\s*Same as Model/, "no pick reads as the bot's own")
      assert.ok(main().indexOf("Subagent model") < main().indexOf("Max iterations"), "it leads")
      const subagent = [...document.querySelectorAll("main button")].find((b) =>
        b.textContent?.startsWith("Subagent model"),
      )
      await click(subagent ?? null)
      await settle()
      const acme = [...document.querySelectorAll('[role="dialog"] button')].find((b) =>
        b.textContent?.includes("Acme"),
      )
      await click(acme ?? null)
      const small = [...document.querySelectorAll('[role="dialog"] button')].find((b) =>
        b.textContent?.includes("small-model"),
      )
      assert.ok(small, "the chooser lists the host's models")
      await click(small ?? null)
      await settle()
      assert.deepEqual(wrote, [{ delegation: { provider: "acme", model: "small-model" } }])
      assert.match(main(), /Subagent model\s*small-model/)
      await click(find('main [aria-label="Back"]'))
      await settle()
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "POP", "Back steps out of it")
      assert.match(main(), /Advanced settings/)
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})
