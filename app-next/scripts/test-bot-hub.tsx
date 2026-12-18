/**
 * The hub with real bots: it opens on the bot in the address, a hold on the face (or the menu key)
 * opens Roster, a pick there switches bots, and a tap on the face opens the bot's profile. Chat and Threads are built, and the whole shell is there: the row of
 * places, search and Workshop each open a page that says it isn't built yet.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useState } from "react"
import { MemoryRouter, Route, Routes, useNavigate, useNavigationType } from "react-router"

import { db, type Conversation, type Profile } from "@/lib/db"
import { saveSettings } from "@/lib/device-settings"
import { hubBot, visitBot } from "@/lib/hub-bots"
import { NO_RUNS } from "@/lib/live-runs"
import { threadsOf } from "@/lib/threads"
import { DeviceProvider } from "@/components/responsive"
import { ALL, TODAY } from "@/components/menu-data"
import { ThreadGroups, ThreadSideList } from "@/components/sidebar"
import { ThreadsScreen } from "@/components/threads-screen"
import type { Thread } from "@/components/threads-data"
import { PANEL_LABEL } from "@/components/workshop"
import { BotHubScreen } from "@/screens/bot-hub"
import {
  absent,
  click,
  find,
  installViewTransitions,
  leave,
  mount,
  settle,
  until,
} from "./component-kit"

/** Opens Roster the way a keyboard does: the menu key on the face, which a long press matches. */
async function openRoster(face: Element | null) {
  assert.ok(face, "the face is on screen")
  await act(async () => {
    face.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
  })
  await settle()
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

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
      assert.ok(find('textarea[aria-label="Message Hermes"]'), "Hermes's chat is open")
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
      assert.ok(find('textarea[aria-label="Message Scout"]'), "Scout's chat is open")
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

/** A phone's system back, as the router receives it. */
function StepBack() {
  const navigate = useNavigate()
  return (
    <button type="button" data-step-back onClick={() => navigate(-1)}>
      Step back
    </button>
  )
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
      assert.ok(find('textarea[aria-label="Message Scout"]'), "Scout's chat is open")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE")
    },
  )
  await db.profiles.clear()
})

test("a place opens over Chat, the next replaces it, and Chat is back where it was", async () => {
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
      await click(find('nav[aria-label="Places"] button[aria-label="Canvas"]'))
      assert.equal(find("main h1")?.textContent, "Canvas", "the built Canvas place opened")
      assert.doesNotMatch(find("main")?.textContent ?? "", /not in this build/)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "pushed over Chat")
      absent('textarea[aria-label="Message Hermes"]', "no box on a page that isn't Chat")
      await click(find('nav[aria-label="Places"] button[aria-label="Research"]'))
      assert.match(find("main")?.textContent ?? "", /Research/)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE")
      await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
      await settle()
      assert.ok(find('textarea[aria-label="Message Hermes"]'), "back on Hermes's chat")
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
      const row = [...document.querySelectorAll('nav[aria-label="Places"] button')]
      assert.deepEqual(
        row.map((b) => b.getAttribute("aria-label")),
        ["Chat", "Threads", "Canvas", "Research", "Meetings"],
        "the row under the box keeps its five places",
      )
      await click(find('button[aria-label="Menu"]'))
      const menu = find('aside[aria-label="Menu"]')
      assert.ok(menu, "the menu opens")
      assert.match(menu?.textContent ?? "", /Search Hermes/)
      assert.match(
        menu?.querySelector('nav[aria-label="Places"]')?.textContent ?? "",
        /Shelf/,
        "Shelf lives in the menu",
      )
      const tiles = [...(menu?.querySelectorAll(`[aria-label="${PANEL_LABEL}"] button`) ?? [])]
      assert.deepEqual(
        tiles.map((t) => t.getAttribute("aria-label")),
        ["Projects", "Code", "Routines", "Rooms"],
        "four quiet tiles, with no counts made up",
      )
      await click(tiles[3])
      await leave()
      absent('aside[aria-label="Menu"]', "the menu goes")
      assert.match(find("main")?.textContent ?? "", /RoomsNot in this build yet\./)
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
    keyed({ ...profile("p3", "Ada", 3), hostId: "host-3" }),
  ])
  localStorage.setItem(
    "gots-next:sync-server",
    JSON.stringify({ url: "https://p3.invalid", key: "k", group: "group-1" }),
  )
  localStorage.setItem("gots-next:legacy-import-done", "1")
  const asked: { url: string; body: unknown }[] = []
  const docs = new Map<string, { etag: string; data: Record<string, unknown> }>()
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (method === "POST" && url.endsWith("/api/plugins/gots/profiles")) {
      asked.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(
        JSON.stringify({
          name: "researcher",
          linked: true,
          base_url: "https://p3.invalid/p/researcher",
          api_key: "new-key",
        }),
      )
    }
    if (url.includes("/sync/docs/")) {
      const doc = decodeURIComponent(url.split("/sync/docs/")[1])
      if (method === "GET") {
        const held = docs.get(doc)
        return held ? json(held) : new Response(null, { status: 404 })
      }
      if (method === "POST" || method === "PUT") {
        const body = JSON.parse(String(init?.body ?? "{}"))
        const etag = `e${docs.size + 1}`
        docs.set(doc, { etag, data: body.data })
        return json({ etag })
      }
      if (method === "DELETE") return new Response(null, { status: 204 })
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
      for (
        let tries = 0;
        tries < 100 && !(await db.profiles.get("host:https://p3.invalid/p/researcher"));
        tries += 1
      ) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10))
        })
      }
      assert.equal(find('[role="alert"]'), null, "no error alert is shown")
      const saved = await db.profiles.get("host:https://p3.invalid/p/researcher")
      assert.ok(saved, "the new bot row is saved locally")
      assert.equal(saved.baseUrl, "https://p3.invalid/p/researcher/v1")
      assert.equal(saved.apiKey, "new-key")
      assert.equal(saved.name, "researcher")
      assert.equal(saved.hermesProfile, "researcher")
      assert.equal(saved.hostId, "host-3")
      const bots = docs.get("bots")?.data as Record<string, { value?: { name?: string } }> | undefined
      assert.equal(bots?.[saved.id]?.value?.name, "researcher", "the bots document gets the row")
    })
  } finally {
    globalThis.fetch = realFetch
    localStorage.removeItem("gots-next:sync-server")
    localStorage.removeItem("gots-next:legacy-import-done")
    await db.profiles.clear()
  }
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

test("a nav destination fades through and a drill-down keeps its slide", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  const root = document.documentElement
  const vt = installViewTransitions()
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await click(find('nav[aria-label="Places"] button[aria-label="Canvas"]'))
        assert.equal(root.dataset.page, "top", "a nav destination fades through")
        await click(find('nav[aria-label="Places"] button[aria-label="Threads"]'))
        await click(find('button[aria-label^="Chat, Car insurance renewal"]'))
        assert.equal(root.dataset.page, "forward", "a drill-down keeps its forward slide")
      },
    )
    await vt.endAll()
    delete root.dataset.page
    const before = vt.started
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await click(find('button[aria-label="Menu"]'))
        const tiles = [
          ...(find(`aside[aria-label="Menu"] [aria-label="${PANEL_LABEL}"]`)?.querySelectorAll(
            "button",
          ) ?? []),
        ]
        await click(tiles[0])
        assert.equal(root.dataset.page, undefined, "the drawer path leaves the flag alone")
        assert.equal(vt.started, before, "the drawer path starts no transition")
      },
    )
  } finally {
    vt.restore()
    delete root.dataset.page
    root.style.removeProperty("--page-dir")
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("tabs and the bot switch slide in unison", async () => {
  await db.profiles.bulkPut([profile("ta", "Hermes", 1), profile("tb", "Scout", 2)])
  const root = document.documentElement
  const vt = installViewTransitions()
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/ta/profile"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        const upcoming = [
          ...document.querySelectorAll(
            '[role="tablist"][aria-label="Profile sections"] [role="tab"]',
          ),
        ].find((tab) => tab.textContent?.startsWith("Upcoming"))
        await click(upcoming ?? null)
        assert.equal(root.dataset.swap, "tabs", "a profile tab slides the body laterally")
        assert.equal(root.style.getPropertyValue("--swap-dir"), "1", "in the tab order's direction")
        const named = document.querySelector(".m-tab")
        assert.ok(named, "the tab body carries the swap name")
        if (!named) return
        assert.ok(
          named.closest("main") && named.classList.contains("flex-col"),
          "the named element is the profile tab body inside the page",
        )
        assert.ok(!named.closest('[role="tablist"]'), "not the tab pill itself")
        await vt.endAll()
        assert.equal(root.dataset.swap, undefined, "the swap flag resets when the transition ends")
        assert.equal(document.querySelector(".m-tab"), null, "and the body name is removed")
      },
    )

    await mount(
      <MemoryRouter initialEntries={["/bot/ta/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await openRoster(find('[aria-label^="Hermes,"]'))
        await click(find('[data-bot-id="tb"]'))
        assert.equal(root.dataset.swap, "bot", "a bot switch fades the list and page through")
        absent('[role="dialog"][aria-label="Switch bots"]', "Roster leaves the tap to the switch")
        assert.ok(
          !(find("main")?.innerHTML ?? "").includes("animate-in"),
          "the new page does not run its own mount fade behind the switch",
        )
        assert.equal(
          root.style.getPropertyValue("--swap-dir"),
          "",
          "a bot switch has no lateral direction",
        )
        await vt.endAll()
        assert.equal(root.dataset.swap, undefined, "the bot swap flag resets when it ends")
        await settle()
        await openRoster(find('[aria-label^="Scout,"]'))
        await click(find('[data-bot-id="ta"]'))
        assert.equal(
          root.style.getPropertyValue("--swap-dir"),
          "",
          "a switch back still has no lateral direction",
        )
        await vt.endAll()
      },
    )
  } finally {
    vt.restore()
    delete root.dataset.swap
    root.style.removeProperty("--swap-dir")
    await db.profiles.clear()
  }
})

test("Roster's order lists bots and Alt+1 opens its first bot, not created-at or name order", async () => {
  await db.profiles.bulkPut([
    profile("a", "Ant", 1),
    profile("c", "Cat", 2),
    profile("b", "Bee", 3),
    profile("d", "Dog", 4),
  ])
  visitBot("d")
  visitBot("b")
  const root = document.documentElement
  const vt = installViewTransitions()
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/b/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await openRoster(find('[aria-label^="Bee,"]'))
        const rows = [...document.querySelectorAll("[data-bot-id]")].map((el) =>
          el.getAttribute("data-bot-id"),
        )
        assert.deepEqual(
          rows,
          ["d", "a", "c"],
          "Roster lists the recent bot first, then the rest by name",
        )
        await click(find('[data-bot-id="d"]'))
        assert.equal(
          root.style.getPropertyValue("--swap-dir"),
          "",
          "the switch has no direction, whichever row was picked",
        )
        await vt.endAll()
      },
    )
  } finally {
    vt.restore()
    delete root.dataset.swap
    root.style.removeProperty("--swap-dir")
    await db.profiles.clear()
  }
})

test("Alt+1 opens the first bot in Roster's order", async () => {
  await db.profiles.bulkPut([
    profile("a", "Ant", 1),
    profile("c", "Cat", 2),
    profile("b", "Bee", 3),
    profile("d", "Dog", 4),
  ])
  visitBot("d")
  visitBot("b")
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({
      width: 1400,
      height: 900,
      top: 0,
      left: 0,
      right: 1400,
      bottom: 900,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/b/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await act(async () => {
          window.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "1",
              code: "Digit1",
              altKey: true,
              bubbles: true,
              cancelable: true,
            }),
          )
        })
        await settle()
        assert.ok(
          find('textarea[aria-label="Message Dog"]'),
          "Alt+1 opens Dog, first in Roster's recent-first order",
        )
      },
    )
  } finally {
    HTMLElement.prototype.getBoundingClientRect = wasRect
    await db.profiles.clear()
  }
})

test("a canvas card morphs into the canvas", async () => {
  const canvas = {
    id: "c1",
    title: "Plant log",
    session_id: "s1",
    chat_id: "",
    version: 3,
    pinned: false,
    archived: false,
    vault: false,
    mark: "leaf",
    builds: true,
    foreign: false,
    at: Date.now() - 5 * 60_000,
    docs_at: 0,
    has_widget: false,
    widget: null,
  }
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://canvas-morph.invalid/v1", apiKey: "own" },
  ])
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (path === "/info") return new Response(JSON.stringify({ features: ["canvas"] }))
    if (path === "/canvases") return new Response(JSON.stringify({ canvases: [canvas] }))
    if (path.startsWith("/canvases/"))
      return new Response(
        JSON.stringify({
          canvas: { ...canvas, html: "<p>Ok</p>", tools: [], grants: [] },
          builds: [],
        }),
      )
    return new Promise(() => undefined)
  }) as typeof fetch
  const root = document.documentElement
  const vt = installViewTransitions()
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/canvas"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(
          () =>
            [...document.querySelectorAll('section[aria-label="Canvases"] button')].some((b) =>
              b.textContent?.includes("Plant log"),
            ),
          "the canvas card draws",
        )
        const card =
          [...document.querySelectorAll('section[aria-label="Canvases"] button')].find((b) =>
            b.textContent?.includes("Plant log"),
          ) ?? null
        assert.ok(card?.classList.contains("m-morph"), "the canvas card carries the shared class")
        await click(card)
        assert.equal(root.dataset.page, "morph", "a card opens with the morph pattern")
        const detail = find("main header")
        assert.ok(
          detail?.classList.contains("m-morph"),
          "the detail header carries the shared class",
        )
        await vt.endAll()
        await click(find('button[aria-label="Back to Canvas"]'))
        assert.equal(root.dataset.page, "back", "Back keeps the backward slide")
      },
    )
  } finally {
    vt.restore()
    delete root.dataset.page
    root.style.removeProperty("--page-dir")
    globalThis.fetch = realFetch
    await db.profiles.clear()
  }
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
      assert.match(main(), /needs? you · \d+ working/, "Today opens first")
      assert.match(main(), /Car insurance renewal/)
      assert.match(main(), /The cheaper quote leaves out cover\./, "with its last line")
      assert.doesNotMatch(main(), /Bot Chat/, "Chat is no thread")
      assert.doesNotMatch(main(), /canvas's own/, "nor is a canvas's chat")
      await click(find('[role="tab"][aria-selected="false"]'))
      await until(
        () => !document.querySelector('[data-thread-pane="today"]'),
        "the Threads slide lands",
      )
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
      assert.ok(find('textarea[aria-label="Message Hermes"]'), "with its own box")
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
      assert.equal(
        find("[data-nav]")?.getAttribute("data-nav"),
        "REPLACE",
        "the list takes its place",
      )
      await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
      await settle()
      assert.ok(find('textarea[aria-label="Message Hermes"]'), "Chat opens, not the thread")
      absent("h2", "with no thread's header")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "POP", "by going back")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("Chat opens on the first press after a thread was opened over Threads", async () => {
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
      await click(find('nav[aria-label="Places"] button[aria-label="Threads"]'))
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "Threads opened over Chat")
      await click(find('button[aria-label^="Chat, Car insurance renewal"]'))
      assert.match(find("h2")?.textContent ?? "", /Car insurance renewal/, "the thread opens")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "pushed over the list")
      await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
      await settle()
      assert.ok(find('textarea[aria-label="Message Hermes"]'), "Chat opens on the first press")
      absent("h2", "with no thread's header")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "POP", "by going back")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("the phone menu draws the Today and All threads switch and groups like the web sidebar", async () => {
  const now = Date.now()
  const today = now - 60_000
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  const archived = Array.from({ length: 6 }, (_, i) =>
    chat(`done${i + 1}`, {
      title: `Done row ${i + 1}`,
      archived: true,
      archivedAt: today + i,
      createdAt: now - 120_000,
      updatedAt: now - 240_000,
    }),
  )
  await db.conversations.bulkPut([
    chat("car", { title: "Car insurance renewal", updatedAt: today }),
    ...archived,
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('button[aria-label="Menu"]'))
      const menu = () => find('aside[aria-label="Menu"]')
      assert.ok(menu(), "the menu opens")
      const pill = menu()?.querySelector('[role="tablist"][aria-label="Which threads"]')
      assert.ok(pill, "the drawer draws the shared Today / All threads switch")
      const tabs = [...(pill?.querySelectorAll('button[role="tab"]') ?? [])]
      assert.deepEqual(
        tabs.map((b) => b.textContent),
        ["Today", "All threads"],
      )
      assert.equal(tabs[0]?.getAttribute("aria-selected"), "true", "Today opens first")
      assert.doesNotMatch(menu()?.textContent ?? "", /Pinned and recent/, "the flat list is gone")
      await until(
        () =>
          /Car insurance renewal/.test(
            menu()?.querySelector('section[aria-label="Idle"]')?.textContent ?? "",
          ),
        "today's live thread is in Idle",
      )
      const done = () => menu()?.querySelector('section[aria-label="Done"]')?.textContent ?? ""
      assert.equal(
        menu()?.querySelector('section[aria-label="Done"] h3')?.textContent?.replace(/\s+/g, ""),
        "Done6",
        "the Done heading counts every closed row",
      )
      assert.doesNotMatch(done(), /Done row 1/, "the sixth closed row waits behind Show more")
      const show = [...(menu()?.querySelectorAll("button") ?? [])].find(
        (b) => b.textContent?.trim() === "Show more",
      )
      await click(show ?? null)
      assert.match(done(), /Done row 1/, "Show more reveals the oldest closed row")
      await click(tabs[1] ?? null)
      assert.equal(tabs[1]?.getAttribute("aria-selected"), "true", "All threads is selected")
      const recent = () => menu()?.querySelector('section[aria-label="Recent"]')?.textContent ?? ""
      assert.match(recent(), /Car insurance renewal/, "All lists this bot's recent threads")
      assert.doesNotMatch(recent(), /Done row 1/, "closed threads stay out of All")

      const row = [...(menu()?.querySelectorAll("button") ?? [])].find((b) =>
        b.textContent?.includes("Car insurance renewal"),
      )
      await click(row ?? null)
      await settle()
      assert.match(find("h2")?.textContent ?? "", /Car insurance renewal/, "a drawer row opens it")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("the phone menu opens on All with no switch when nothing is for today", async () => {
  const lastWeek = Date.now() - 6 * 86_400_000
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([
    chat("trip", {
      title: "Trip to Lisbon",
      createdAt: lastWeek - 60_000,
      updatedAt: lastWeek,
    }),
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('button[aria-label="Menu"]'))
      const menu = () => find('aside[aria-label="Menu"]')
      assert.ok(menu(), "the menu opens")
      assert.equal(
        menu()?.querySelector('[role="tablist"][aria-label="Which threads"]'),
        null,
        "no Today and All switch",
      )
      assert.ok(menu()?.querySelector('section[aria-label="Recent"]'), "All is showing")
      assert.equal(menu()?.querySelector('section[aria-label="Idle"]'), null, "not Today")
      assert.match(menu()?.textContent ?? "", /Trip to Lisbon/, "with the bot's thread")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("the phone gear opens Settings as a screen of its own", async () => {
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
      await click(find('aside[aria-label="Menu"] button[aria-label="Settings"]'))
      await settle()
      assert.equal(find("h1")?.textContent, "Settings", "Settings draws as its own screen")
      await until(() => !find('aside[aria-label="Menu"]'), "the menu closes")
      const page = () => find("main")?.textContent ?? ""
      assert.match(page(), /Hosts/, "the Settings list is on screen")
      assert.match(page(), /Appearance/)
      await click(find('button[aria-label="Back"]'))
      await settle()
      assert.ok(find('textarea[aria-label="Message Hermes"]'), "Back returns to Chat")

      await click(find('button[aria-label="Menu"]'))
      await click(find('aside[aria-label="Menu"] button[aria-label="Settings"]'))
      await settle()
      await until(() => !find('aside[aria-label="Menu"]'), "the menu closes")
      const appearance = [...(find("main")?.querySelectorAll("button") ?? [])].find((b) =>
        b.textContent?.includes("Appearance"),
      )
      await click(appearance ?? null)
      await until(() => find("h1")?.textContent === "Appearance", "a section opens")
      await click(find('button[aria-label="Back"]'))
      await until(() => find("h1")?.textContent === "Settings", "Back returns to the Settings list")
      assert.equal(find('aside[aria-label="Menu"]'), null, "and not the menu")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("Settings list and each option are pages with a directional slide", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  const root = document.documentElement
  const vt = installViewTransitions()
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/settings"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        const appearance = [...(find("main")?.querySelectorAll("button") ?? [])].find((b) =>
          b.textContent?.includes("Appearance"),
        )
        await click(appearance ?? null)
        assert.equal(root.dataset.page, "settings", "Settings opens with its own page pattern")
        assert.equal(root.style.getPropertyValue("--page-dir"), "1", "forward comes from the right")
        await vt.endAll()

        await until(() => find("h1")?.textContent === "Appearance", "the option page")
        await click(find('main [aria-label^="Back"]'))
        assert.equal(root.dataset.page, "settings", "Back keeps the Settings page pattern")
        assert.equal(root.style.getPropertyValue("--page-dir"), "-1", "Back comes from the left")
        await vt.endAll()
      },
    )
  } finally {
    delete root.dataset.page
    root.style.removeProperty("--page-dir")
    await db.profiles.clear()
  }
})

test("a sidebar item is top level, including Settings", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  const root = document.documentElement
  const vt = installViewTransitions()
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 1400, height: 900, top: 0, left: 0, right: 1400, bottom: 900, x: 0, y: 0 }) as DOMRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        assert.ok(find('aside[aria-label="Sidebar"]'), "a desktop draws the sidebar")
        await click(find('aside[aria-label="Sidebar"] button[aria-label="Settings"]'))
        assert.equal(root.dataset.page, "top", "Settings opens as a top-level page")
        await vt.endAll()
        await until(() => find("h1")?.textContent === "Settings", "the Settings list")
        await click(find('main [aria-label^="Back"]'))
        assert.equal(root.dataset.page, "top", "Back to Chat is a top-level change")
        await vt.endAll()
      },
    )
  } finally {
    HTMLElement.prototype.getBoundingClientRect = wasRect
    vt.restore()
    delete root.dataset.page
    root.style.removeProperty("--page-dir")
    await db.profiles.clear()
  }
})

test("system back from Developer returns to the Settings list", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await saveSettings({ developer: true })
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <StepBack />
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await click(find('button[aria-label="Menu"]'))
        await click(find('aside[aria-label="Menu"] button[aria-label="Settings"]'))
        await until(() => find("h1")?.textContent === "Settings", "the Settings list")
        const developer = [...(find("main")?.querySelectorAll("button") ?? [])].find((b) =>
          b.textContent?.includes("Developer"),
        )
        await click(developer ?? null)
        await until(() => find("h1")?.textContent === "Developer", "the Developer page")
        await click(find("[data-step-back]"))
        await settle()
        assert.equal(
          find("h1")?.textContent,
          "Settings",
          "system back returns to the Settings list",
        )
        await click(find("[data-step-back]"))
        await settle()
        assert.ok(find('textarea[aria-label="Message Hermes"]'), "the next back returns to Chat")
      },
    )
  } finally {
    await db.profiles.clear()
    await db.settings.clear()
  }
})

test("Today's Done keeps threads resolved or archived today, on Threads and the sidebar", async () => {
  const now = Date.now()
  const today = now - 60_000
  const before = now - 2 * 86_400_000
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([
    chat("live", { title: "Car insurance renewal", updatedAt: today }),
    chat("arch", {
      title: "Archived today",
      archived: true,
      archivedAt: today,
      createdAt: before,
      updatedAt: before,
    }),
    chat("archOld", {
      title: "Archived before",
      archived: true,
      archivedAt: before,
      updatedAt: today,
    }),
    chat("res", {
      title: "Resolved today",
      projectId: "proj",
      resolvedAt: today,
      createdAt: before,
      updatedAt: before + 60_000,
    }),
    chat("resOld", {
      title: "Resolved before",
      projectId: "proj",
      resolvedAt: before,
      updatedAt: today,
    }),
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/threads"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      const idle = () => find('section[aria-label="Idle"]')?.textContent ?? ""
      const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
      assert.match(idle(), /Car insurance renewal/, "today's finished thread is in Idle")
      assert.doesNotMatch(done(), /Car insurance renewal/, "Done holds closed threads only")
      assert.match(done(), /Archived today/, "archived today is in Done")
      assert.match(done(), /Resolved today/, "resolved today is in Done")
      assert.doesNotMatch(main(), /Archived before/, "older archives stay out of Today")
      assert.doesNotMatch(main(), /Resolved before/, "older resolved rows stay out of Today")

      const row = () => find('button[aria-label^="Chat, Car insurance renewal"]')
      const hold = async (el: Element | null) =>
        act(async () => {
          el!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
        })
      await hold(row())
      await click(find('[role="toolbar"] button[aria-label="Archive"]'))
      assert.ok(
        (await db.conversations.get("live"))?.archivedAt,
        "archiving records when it happened",
      )
      await until(
        () => /Car insurance renewal/.test(done()),
        "what was archived today moves to Done",
      )
      await hold(row())
      await click(find('[role="toolbar"] button[aria-label="Unarchive"]'))
      assert.equal(
        (await db.conversations.get("live"))?.archivedAt,
        undefined,
        "unarchiving clears it",
      )
      await until(() => /Car insurance renewal/.test(idle()), "unarchiving returns it to Idle")
    },
  )
  const rows = threadsOf(await db.conversations.toArray(), NO_RUNS, now)
  await mount(<ThreadSideList rows={rows} view="today" onOpen={() => undefined} />, async () => {
    const text = document.body.textContent ?? ""
    assert.match(find('section[aria-label="Idle"]')?.textContent ?? "", /Car insurance renewal/)
    assert.match(find('section[aria-label="Done"]')?.textContent ?? "", /Archived today/)
    assert.match(find('section[aria-label="Done"]')?.textContent ?? "", /Resolved today/)
    assert.doesNotMatch(text, /Archived before|Resolved before/)
  })
  await db.conversations.clear()
  await db.profiles.clear()
})

test("Today orders Working, Idle and Done and counts them on Threads and the sidebar", async () => {
  const rows: Thread[] = [
    {
      id: "wait",
      kind: "chat",
      title: "Waiting thread",
      line: "",
      when: "",
      day: 0,
      state: "waiting",
      reason: "2 questions to answer",
    },
    {
      id: "work",
      kind: "chat",
      title: "Working thread",
      line: "",
      when: "",
      day: 0,
      state: "working",
    },
    { id: "idle1", kind: "chat", title: "Idle one", line: "", when: "", day: 0 },
    { id: "idle2", kind: "chat", title: "Idle two", line: "", when: "", day: 0 },
    {
      id: "done1",
      kind: "chat",
      title: "Done one",
      line: "",
      when: "",
      day: 0,
      archived: true,
      closedDay: 0,
    },
  ]

  await mount(
    <DeviceProvider device="phone">
      <ThreadsScreen start="today" />
    </DeviceProvider>,
    async () => {
      const sections = [...document.querySelectorAll("section[aria-label]")]
      const names = sections.map((s) => s.getAttribute("aria-label"))
      assert.deepEqual(names, ["Needs you", "Working", "Idle", "Later", "Done"])
      const heading = (name: string) =>
        find(`section[aria-label="${name}"] h3`)?.textContent?.replace(/\s+/g, "") ?? ""
      assert.equal(heading("Working"), "Working2")
      assert.equal(heading("Idle"), "Idle3")
      assert.equal(heading("Done"), "Done6")
      assert.doesNotMatch(document.body.textContent ?? "", /Working now/)
    },
  )

  await mount(
    <ThreadSideList
      rows={rows}
      view="today"
      later={[{ id: "bin", title: "Bin day", time: "19:30", line: "Every Tuesday" }]}
      onOpen={() => undefined}
    />,
    async () => {
      const sections = [...document.querySelectorAll("section[aria-label]")]
      assert.deepEqual(
        sections.map((s) => s.getAttribute("aria-label")),
        ["Needs you", "Working", "Idle", "Done", "Later"],
        "Later is drawn last in the DOM and placed before Done by flex order",
      )
      const heading = (name: string) =>
        find(`section[aria-label="${name}"] h3`)?.textContent?.replace(/\s+/g, "") ?? ""
      assert.equal(heading("Working"), "Working1")
      assert.equal(heading("Idle"), "Idle2")
      assert.equal(heading("Done"), "Done1")
      assert.equal(find('section[aria-label="Done"]')?.getAttribute("style"), "order: 2;")
      assert.equal(find('section[aria-label="Later"]')?.getAttribute("style"), "order: 1;")
      assert.doesNotMatch(document.body.textContent ?? "", /Working now|working/)
    },
  )
})

test("Done shows five recent rows and toggles the rest on Threads and the sidebar", async () => {
  await mount(
    <DeviceProvider device="phone">
      <ThreadsScreen start="today" />
    </DeviceProvider>,
    async () => {
      const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
      assert.match(done(), /Tidy the changelog/)
      assert.doesNotMatch(done(), /Old invoice/, "the sixth closed row waits behind Show more")
      const toggle = (label: string) =>
        [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) ??
        null
      await click(toggle("Show more"))
      assert.ok(find('button[aria-expanded="true"]'), "the toggle says it is open")
      assert.match(done(), /Old invoice/, "Show more reveals the rest")
      await click(toggle("Show less"))
      assert.doesNotMatch(done(), /Old invoice/, "Show less folds them back")
    },
  )

  const rows: Thread[] = Array.from({ length: 6 }, (_, i) => ({
    id: `done${i + 1}`,
    kind: "chat",
    title: `Done row ${i + 1}`,
    line: "",
    when: "",
    day: 0,
    archived: true,
    closedDay: 0,
    closedAt: 1_000 + i,
  }))
  await mount(<ThreadSideList rows={rows} view="today" onOpen={() => undefined} />, async () => {
    const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
    assert.equal(
      find('section[aria-label="Done"] h3')?.textContent?.replace(/\s+/g, ""),
      "Done6",
      "the heading still counts every closed row",
    )
    assert.match(done(), /Done row 6/, "newest closed first")
    assert.match(done(), /Done row 2/)
    assert.doesNotMatch(done(), /Done row 1/, "the sixth row waits behind Show more")
    const toggle = (label: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) ?? null
    await click(toggle("Show more"))
    assert.match(done(), /Done row 1/, "Show more reveals the oldest")
    await click(toggle("Show less"))
    assert.doesNotMatch(done(), /Done row 1/, "Show less folds it back")
  })
})

test("a row archived in the prototype leads Done and keeps the recent five", async () => {
  await mount(
    <DeviceProvider device="phone">
      <ThreadsScreen start="today" />
    </DeviceProvider>,
    async () => {
      const row = find('button[aria-label^="Chat, Letter from the dentist"]')
      assert.ok(row, "the row is in Idle")
      await act(async () => {
        row!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
      })
      await click(find('[role="toolbar"] button[aria-label="Archive"]'))
      const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
      assert.match(done(), /Letter from the dentist/, "the newly archived row shows in Done")
      assert.ok(
        done().indexOf("Letter from the dentist") < done().indexOf("Tidy the changelog"),
        "the newly archived row leads Done",
      )
      assert.doesNotMatch(done(), /Old invoice/, "Done still shows only the recent five")
    },
  )
})

test("Show more folds back when Today is left and reopened on the sidebar", async () => {
  const rows: Thread[] = Array.from({ length: 6 }, (_, i) => ({
    id: `done${i + 1}`,
    kind: "chat",
    title: `Done row ${i + 1}`,
    line: "",
    when: "",
    day: 0,
    archived: true,
    closedDay: 0,
    closedAt: 1_000 + i,
  }))
  function ViewHarness() {
    const [view, setView] = useState<"today" | "all">("today")
    return (
      <>
        <button type="button" onClick={() => setView(view === "today" ? "all" : "today")}>
          Switch view
        </button>
        <ThreadSideList rows={rows} view={view} onOpen={() => undefined} />
      </>
    )
  }
  await mount(<ViewHarness />, async () => {
    const toggle = (label: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) ?? null
    await click(toggle("Show more"))
    assert.match(find('section[aria-label="Done"]')?.textContent ?? "", /Done row 1/)
    await click(toggle("Switch view"))
    await click(toggle("Switch view"))
    const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
    assert.doesNotMatch(done(), /Done row 1/, "returning to Today folds the extra Done rows")
    assert.ok(toggle("Show more"), "with Show more offered again")
  })

  function GroupsHarness() {
    const [all, setAll] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setAll(!all)}>
          Switch groups
        </button>
        <ThreadGroups groups={all ? ALL : TODAY} />
      </>
    )
  }
  await mount(<GroupsHarness />, async () => {
    const toggle = (label: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) ?? null
    await click(toggle("Show more"))
    assert.match(find('section[aria-label="Done"]')?.textContent ?? "", /Old invoice/)
    await click(toggle("Switch groups"))
    await click(toggle("Switch groups"))
    const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
    assert.doesNotMatch(done(), /Old invoice/, "returning to Today folds the extra Done rows")
    assert.ok(toggle("Show more"), "with Show more offered again")
  })
})

test("the Threads box's + opens its add sheet in place without starting a thread; Today leaves out empty groups", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/threads"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      absent('section[aria-label="Needs you"]', "nothing needs you, so no group says so")
      absent('section[aria-label="Working"]', "nor is anything working")
      assert.doesNotMatch(main(), /Later today|Done today/, "the Today tab doesn't say today again")
      const plus = () => find('button[aria-label="Add a photo, file or skill"]')
      await click(plus())
      await settle()
      assert.ok(find('[role="dialog"][aria-label="Add to your message"]'), "the add sheet is up")
      assert.ok(
        find('textarea[aria-label="Start a new thread with Hermes"]'),
        "the Threads box is still there",
      )
      assert.equal(find("h2")?.textContent ?? "", "", "no new thread opened")
      assert.equal(
        [...document.querySelectorAll("button")].find(
          (b) => b.textContent?.trim() === "Start a code session",
        ) ?? null,
        null,
        "+ has no code session row",
      )
      assert.equal((await db.conversations.toArray()).length, 1, "no chat was made")
      assert.equal(plus()?.getAttribute("aria-expanded"), "true", "+ says the menu is open")
      await click(plus())
      await settle()
      assert.equal(
        find('[role="dialog"][aria-label="Add to your message"]'),
        null,
        "pressing + again closes it",
      )
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("the Threads box stages files and picks skills and mentions from + and / @ in place", async () => {
  const realFetch = globalThis.fetch
  const wrote: { url: string; body: unknown }[] = []
  const projects = [
    {
      id: "gots",
      name: "Gots",
      created_at: 1_760_000_000,
      status: "ready",
      folders: [{ path: "/w/hermesgots", git: true, repo: "gotsfather/hermesgots", branch: "main" }],
    },
  ]
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (init?.method === "POST" || init?.body) {
      wrote.push({
        url,
        body:
          typeof init?.body === "string"
            ? JSON.parse(init.body)
            : init?.body instanceof File
              ? init.body.name
              : {},
      })
      return new Response(JSON.stringify({ ok: true, id: "run-1" }))
    }
    if (path === "/info") return new Response(JSON.stringify({ features: ["sessions", "projects"] }))
    if (path === "/projects") return new Response(JSON.stringify({ projects }))
    if (path === "/skills")
      return new Response(
        JSON.stringify({
          data: [{ name: "plan", description: "Plans the work first", enabled: true }],
        }),
      )
    if (path === "/runs/live") return new Response(JSON.stringify({ sessions: {}, waiting: {} }))
    return new Response(JSON.stringify({}))
  }) as typeof fetch
  await db.profiles.bulkPut([
    {
      ...profile("p1", "Hermes", 1),
      baseUrl: "https://threads-compose.invalid/v1",
      apiKey: "own",
    },
  ])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await settle()
        await settle()
        const box = () =>
          find('textarea[aria-label="Start a new thread with Hermes"]') as HTMLTextAreaElement | null
        const type = async (next: string) => {
          const field = box()
          await act(async () => {
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
              field,
              next,
            )
            field?.dispatchEvent(new Event("input", { bubbles: true }))
          })
          await settle()
        }
        await click(find('button[aria-label="Add a photo, file or skill"]'))
        await settle()
        const sheet = find('[role="dialog"][aria-label="Add to your message"]')
        assert.ok(sheet, "the add sheet opens over the Threads list")
        const input = [...sheet!.querySelectorAll("label")]
          .find((label) => label.textContent?.trim() === "Files")
          ?.querySelector("input") as HTMLInputElement
        const file = new File(["hello"], "notes.txt", { type: "text/plain" })
        Object.defineProperty(input, "files", { value: [file], configurable: true })
        await act(async () => {
          input.dispatchEvent(new Event("change", { bubbles: true }))
        })
        await settle()
        assert.equal(
          find('[role="dialog"][aria-label="Add to your message"]'),
          null,
          "picking a file closes +",
        )
        assert.match(document.body.textContent ?? "", /notes\.txt/, "the file chip sits on the box")
        assert.equal(box()?.value, "", "the typed words stay empty for the file alone")
        await type("/")
        await until(
          () => Boolean(find('[role="listbox"][aria-label="Skills and commands"]')),
          "/ opens the skills menu in place",
        )
        await until(
          () => Boolean(find('[role="option"]')),
          "the skill row arrives",
        )
        await click(find('[role="option"]'))
        await settle()
        assert.equal(box()?.value, "/plan ")
        assert.equal(
          find('[data-slot="composer-marks"] [data-pick]')?.textContent,
          "/plan",
          "the picked skill is accented",
        )
        await type("ask @")
        await until(
          () =>
            [...document.querySelectorAll('[role="option"]')].some((one) =>
              one.textContent?.includes("Car insurance renewal"),
            ),
          "@ opens the mentions menu",
        )
        await click(
          [...document.querySelectorAll('[role="option"]')].find((one) =>
            one.textContent?.includes("Car insurance renewal"),
          ) ?? null,
        )
        await settle()
        assert.match(box()?.value ?? "", /ask @Car insurance renewal/)
        assert.equal(
          find('[data-slot="composer-marks"] [data-pick]')?.textContent,
          "@Car insurance renewal",
          "the mention is accented",
        )
        await act(async () => {
          find("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
        })
        await settle()
        await settle()
        await settle()
        const made = (await db.conversations.toArray()).find(
          (c: Conversation) => c.id !== "car",
        )
        assert.ok(made, "the first message starts the thread only once Send is pressed")
        assert.ok(
          wrote.some((w) => w.url.includes("/attachments?name=notes.txt")),
          "the staged file is saved with the message",
        )
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("the Threads box offers Thread and Code session, and starts in the picked project", async () => {
  const realFetch = globalThis.fetch
  const wrote: { url: string; body: unknown }[] = []
  const projects = [
    {
      id: "gots",
      name: "Gots",
      created_at: 1_760_000_000,
      status: "ready",
      folders: [{ path: "/w/hermesgots", git: true, repo: "gotsfather/hermesgots", branch: "main" }],
    },
    {
      id: "site",
      name: "Website",
      created_at: 1_759_999_900,
      status: "ready",
      folders: [{ path: "/w/site", git: true, repo: "gotsfather/site", branch: "main" }],
    },
  ]
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (init?.method === "POST" || init?.body) {
      wrote.push({ url: path, body: JSON.parse(String(init?.body ?? "{}")) })
      return new Response(JSON.stringify({ ok: true }))
    }
    if (path === "/info") return new Response(JSON.stringify({ features: ["sessions", "projects"] }))
    if (path === "/projects") return new Response(JSON.stringify({ projects }))
    if (path === "/runs/live") return new Response(JSON.stringify({ sessions: {}, waiting: {} }))
    return new Response(JSON.stringify({}))
  }) as typeof fetch
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://threads-start.invalid/v1" },
  ])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await settle()
        await settle()
        const radios = () => [
          ...document.querySelectorAll(
            '[role="radiogroup"][aria-label="What to start"] [role="radio"]',
          ),
        ]
        assert.deepEqual(
          radios().map((b) => b.textContent?.trim()),
          ["Thread", "Code session"],
        )
        const threadBox = find('textarea[aria-label="Start a new thread with Hermes"]')
        if (!(threadBox instanceof HTMLTextAreaElement)) throw new Error("the thread box is on screen")
        assert.equal(threadBox.placeholder, "Start a new thread with Hermes")
        await act(async () => {
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
            threadBox,
            "Build the site",
          )
          threadBox.dispatchEvent(new Event("input", { bubbles: true }))
        })
        await settle()
        await click(radios()[1])
        await settle()
        const codeBox = find('textarea[aria-label="Start a code session"]')
        if (!(codeBox instanceof HTMLTextAreaElement)) throw new Error("the code box is on screen")
        assert.equal(codeBox.placeholder, "What should it do?")
        assert.equal(codeBox.value, "Build the site", "what was typed moves across")
        assert.ok(
          find('button[aria-label="Project: Gots"]'),
          `the first ready project is on the chip: ${[
            ...document.querySelectorAll('button[aria-label^="Project:"]'),
          ].map((b) => b.getAttribute("aria-label"))}`,
        )
        const plus = () => find('button[aria-label^="Add a photo, file or skill"]')
        assert.equal(
          plus()?.getAttribute("aria-label"),
          "Add a photo, file or skill. Mode: Auto",
          "the Code session's + wears the Auto mode badge",
        )
        await click(plus())
        await settle()
        assert.ok(
          find('[role="dialog"][aria-label="Add to your message"]'),
          "the add sheet opens in place",
        )
        const modeTabs = [
          ...(find('[role="dialog"][aria-label="Add to your message"]')?.querySelectorAll(
            '[role="tablist"][aria-label="Mode"] [role="tab"]',
          ) ?? []),
        ] as HTMLElement[]
        assert.deepEqual(
          modeTabs.map((tab) => tab.textContent),
          ["Plan", "Accept edits", "Auto"],
          "the + sheet carries the Mode switch",
        )
        await click(modeTabs[0])
        await settle()
        assert.equal(
          plus()?.getAttribute("aria-label"),
          "Add a photo, file or skill. Mode: Plan",
          "picking Plan moves the badge",
        )
        assert.equal(radios()[1].getAttribute("aria-checked"), "true", "Code session stays picked")
        assert.ok(find('button[aria-label="Project: Gots"]'), "the project chip stays in the row")
        assert.equal(
          [...document.querySelectorAll("button")].find(
            (b) => b.textContent?.trim() === "Start a code session",
          ) ?? null,
          null,
          "no Start a code session row in +",
        )
        await click(plus())
        await settle()
        await click(find('button[aria-label="Project: Gots"]'))
        await settle()
        const sheet = find('[role="dialog"][aria-label="Select Project"]')
        assert.ok(sheet, "the project picker opens")
        const website = [...sheet!.querySelectorAll("button")].find(
          (b) => b.textContent?.trim() === "Website",
        )
        assert.ok(website, "a ready project is listed")
        await click(website ?? null)
        await settle()
        assert.ok(
          find('button[aria-label="Project: Website"]'),
          `the chip names the picked project: ${[
            ...document.querySelectorAll('button[aria-label^="Project:"]'),
          ].map((b) => b.getAttribute("aria-label"))}`,
        )
        const targetHidden = () =>
          find('button[aria-label="Project: Website"]')?.parentElement?.getAttribute("aria-hidden") ===
          "true"
        assert.equal(targetHidden(), false, "the picked project is in the row")
        await click(radios()[1])
        await settle()
        assert.equal(radios()[0].getAttribute("aria-checked"), "true", "Code session backs out")
        assert.equal(radios()[1].getAttribute("aria-hidden"), null)
        assert.equal(targetHidden(), true, "the project leaves with it")
        await click(radios()[1])
        await settle()
        assert.equal(radios()[1].getAttribute("aria-checked"), "true")
        assert.equal(radios()[0].getAttribute("aria-hidden"), "true")
        assert.equal(targetHidden(), false, "the project returns with the second step")
        const submit = find('form button[type="submit"]')
        assert.ok(submit, "the send button shows once there are words")
        await click(submit)
        await settle()
        await settle()
        const made = (await db.conversations.toArray()).find(
          (c: Conversation) => c.id !== "car",
        )
        assert.ok(made, "the first message makes the chat")
        assert.equal(made.projectId, "site", "in the picked project")
        assert.equal(made.mode, "plan", "in the mode picked in +")
        assert.ok(
          wrote.some(
            (w) =>
              w.url.endsWith("/workspace") &&
              (w.body as { mode?: string }).mode === "plan",
          ),
          "and asks the plugin for its worktree in that mode",
        )
        await click(find('button[aria-label="Back to threads"]'))
        await settle()
        await settle()
        assert.equal(radios()[0].getAttribute("aria-checked"), "true", "Thread is selected again")
        assert.equal(radios()[1].getAttribute("aria-checked"), "false")
        assert.ok(
          find('textarea[aria-label="Start a new thread with Hermes"]'),
          "and the thread box is back",
        )
        assert.equal(targetHidden(), true, "with no project chip hanging off it")
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
    localStorage.clear()
  }
})

test("the Threads box opens on Thread again after leaving the list", async () => {
  const realFetch = globalThis.fetch
  const projects = [
    {
      id: "gots",
      name: "Gots",
      created_at: 1_760_000_000,
      status: "ready",
      folders: [{ path: "/w/hermesgots", git: true, repo: "gotsfather/hermesgots", branch: "main" }],
    },
  ]
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (init?.method === "POST" || init?.body) return new Response(JSON.stringify({ ok: true }))
    if (path === "/info") return new Response(JSON.stringify({ features: ["sessions", "projects"] }))
    if (path === "/projects") return new Response(JSON.stringify({ projects }))
    if (path === "/runs/live") return new Response(JSON.stringify({ sessions: {}, waiting: {} }))
    return new Response(JSON.stringify({}))
  }) as typeof fetch
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://threads-leave.invalid/v1" },
  ])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await settle()
        await settle()
        const radios = () => [
          ...document.querySelectorAll(
            '[role="radiogroup"][aria-label="What to start"] [role="radio"]',
          ),
        ]
        await click(radios()[1])
        await settle()
        assert.equal(radios()[1].getAttribute("aria-checked"), "true", "Code session is picked")
        await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
        await settle()
        await click(find('nav[aria-label="Places"] button[aria-label="Threads"]'))
        await settle()
        await settle()
        assert.equal(radios()[0].getAttribute("aria-checked"), "true", "Thread is selected again")
        assert.equal(radios()[1].getAttribute("aria-checked"), "false")
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("the Threads box has no choice row where the host runs no sessions", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([chat("car", { title: "Car insurance renewal" })])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/threads"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      assert.equal(
        find('[role="radiogroup"][aria-label="What to start"]'),
        null,
        "one way in has no row",
      )
      assert.ok(find('textarea[aria-label="Start a new thread with Hermes"]'))
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("a page opens at its top, not where the last page was scrolled to", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const scroller = find("main")!
      let top = 600
      Object.defineProperty(scroller, "scrollTop", {
        configurable: true,
        get: () => top,
        set: (to: number) => void (top = to),
      })
      await click(find('[aria-label^="Hermes,"]'))
      await settle()
      assert.ok(find('[aria-label="Profile sections"]'), "the profile opens")
      assert.equal(top, 0, "at its top")
    },
  )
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
      assert.equal(find('textarea[aria-label="Message Hermes"]'), null, "Projects is open")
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
        JSON.stringify({
          features: ["profile_files", "host_model", "fallbacks", "skills", "mcps", "webbridge"],
        }),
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
        assert.doesNotMatch(main(), /Its files/, "the file tiles carry no caption")
        assert.match(main(), /Edited today/, "the soul file says when it changed")
        assert.doesNotMatch(main(), /From its MCP servers/, "Tools has no subtext")
        assert.doesNotMatch(main(), /It may open web pages/, "Browser has no subtext")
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

test("the face morphs into the profile and back to chat", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  const doc = document as Document & { startViewTransition?: unknown }
  const ends: (() => void)[] = []
  let calls = 0
  doc.startViewTransition = (update: () => void | Promise<void>) => {
    calls += 1
    update()
    return { finished: new Promise<void>((resolve) => ends.push(resolve)) }
  }
  const root = document.documentElement
  const finish = async () => {
    await act(async () => {
      ends.shift()?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        const faces = () => document.querySelectorAll("[data-bot-face]").length
        assert.equal(faces(), 1, "the chat header's face is marked")
        await click(find('button[aria-label*="Tap for its profile"]'))
        await settle()
        assert.ok(find('[aria-label="Profile sections"]'), "the profile opens")
        assert.equal(calls, 1, "opening the profile runs in a view transition")
        assert.equal(root.dataset.morph, "face", "the move is a face morph")
        assert.equal(faces(), 1, "the profile's face is the one marked face")
        await finish()
        assert.equal(root.dataset.morph, undefined, "the flag clears when the transition ends")

        await click(find('button[aria-label="Back"]'))
        await settle()
        assert.ok(find('button[aria-label*="Tap for its profile"]'), "back lands on chat")
        assert.equal(calls, 2, "back runs in a view transition")
        assert.equal(root.dataset.morph, "face", "back is a face morph too")
        assert.equal(faces(), 1, "the chat header's face is the one marked face")
        await finish()
        assert.equal(root.dataset.morph, undefined, "the flag clears after back")
      },
    )
  } finally {
    delete doc.startViewTransition
    delete root.dataset.morph
    await db.profiles.clear()
  }
})

test("the face morphs into the profile from Threads too", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  const doc = document as Document & { startViewTransition?: unknown }
  const ends: (() => void)[] = []
  let calls = 0
  doc.startViewTransition = (update: () => void | Promise<void>) => {
    calls += 1
    update()
    return { finished: new Promise<void>((resolve) => ends.push(resolve)) }
  }
  const root = document.documentElement
  const finish = async () => {
    await act(async () => {
      ends.shift()?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        const faces = () => document.querySelectorAll("[data-bot-face]").length
        assert.equal(faces(), 1, "the Threads header's face is marked")
        await click(find('button[aria-label*="Tap for its profile"]'))
        await settle()
        assert.ok(find('[aria-label="Profile sections"]'), "the profile opens")
        assert.equal(calls, 1, "opening the profile from Threads runs in a view transition")
        assert.equal(root.dataset.morph, "face", "the Threads face morphs into the profile too")
        assert.equal(faces(), 1, "the profile's face is the one marked face")
        await finish()
        assert.equal(root.dataset.morph, undefined, "the flag clears when the transition ends")

        await click(find('button[aria-label="Back"]'))
        await settle()
        assert.ok(find('button[aria-label*="Tap for its profile"]'), "back lands on chat")
        assert.equal(calls, 2, "back runs in a view transition")
        assert.equal(root.dataset.morph, "face", "back is a face morph too")
        await finish()
        assert.equal(root.dataset.morph, undefined, "the flag clears after back")
      },
    )
  } finally {
    delete doc.startViewTransition
    delete root.dataset.morph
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

test("Advanced settings is a page of its own, opened from the profile and stepping back to it", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://advanced.invalid/v1", apiKey: "own" },
  ])
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["general_page", "push_ntfy"] }))
    if (url.includes("/api/plugins/gots/push/ntfy"))
      return new Response(JSON.stringify({ configured: false, topic: null, token_set: false }))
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
      await click(
        [...document.querySelectorAll("main button")].find(
          (b) => b.textContent === "Advanced settings",
        ) ?? null,
      )
      await settle()
      const main = () => find("main")?.textContent ?? ""
      absent('[role="dialog"]', "Advanced settings is a page, not a popup")
      assert.match(main(), /Advanced settings/)
      const heading = find("main h1")
      assert.equal(heading?.textContent, "Advanced settings")
      assert.ok(
        heading?.parentElement?.querySelector(':scope > button[aria-label="Back"]'),
        "the title sits in the header bar beside Back",
      )
      assert.match(main(), /GotsntfyWhere it publishes for phones on ntfy/)
      assert.match(main(), /HermesGeneralLimits, session timeouts and updates/)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "a page is a step in")
      await click(find('main [aria-label="Back"]'))
      await settle()
      assert.equal(
        find("[data-nav]")?.getAttribute("data-nav"),
        "POP",
        "Back returns to the profile",
      )
      assert.ok(find('[aria-label="Profile sections"]'), "the Profile tab is back")
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("a deep-linked Advanced settings page still steps back through a page it opened", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://advanced-deep.invalid/v1", apiKey: "own" },
  ])
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["push_ntfy"] }))
    if (url.includes("/api/plugins/gots/push/ntfy"))
      return new Response(JSON.stringify({ configured: false, topic: null, token_set: false }))
    return new Promise(() => undefined)
  }) as typeof fetch
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/profile/advanced"]}>
      <StepBack />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Gotsntfy/, "a deep link opens Advanced settings")
      await click(
        [...document.querySelectorAll("main button")].find((b) => b.textContent?.startsWith("ntfy")) ??
          null,
      )
      await settle()
      assert.match(main(), /TopicNot set/, "ntfy opens from it")
      await click(find("[data-step-back]"))
      await settle()
      assert.match(main(), /Gotsntfy/, "the system back returns to Advanced settings")
      await click(find('main [aria-label="Back"]'))
      await settle()
      assert.ok(find('[aria-label="Profile sections"]'), "Back returns to the profile")
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("a page opened from Advanced settings names Advanced as its back target on a wide screen", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://advanced-wide.invalid/v1", apiKey: "own" },
  ])
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["push_ntfy"] }))
    if (url.includes("/api/plugins/gots/push/ntfy"))
      return new Response(JSON.stringify({ configured: false, topic: null, token_set: false }))
    return new Promise(() => undefined)
  }) as typeof fetch
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 1400, height: 900, top: 0, left: 0, right: 1400, bottom: 900, x: 0, y: 0 }) as DOMRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/profile/advanced"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await click(
          [...document.querySelectorAll("main button")].find((b) =>
            b.textContent?.startsWith("ntfy"),
          ) ?? null,
        )
        await settle()
        const back = find('[aria-label="Back to Advanced settings"]')
        assert.ok(back, "the back control names Advanced settings")
        await click(back)
        await settle()
        assert.match(find("main")?.textContent ?? "", /Gotsntfy/, "and returns to Advanced settings")
      },
    )
  } finally {
    HTMLElement.prototype.getBoundingClientRect = wasRect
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
      const page = [...document.querySelectorAll("main button")].find((b) =>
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

test("Skills lists a bot's skills by category, switches one, and opens its SKILL.md", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://skills.invalid/v1", apiKey: "own" },
  ])
  const skills = [
    { name: "pdf", description: "Reads PDFs", category: "documents", enabled: true },
    { name: "web-search", description: "Searches the web", category: "research", enabled: true },
    { name: "broken", category: "research", loadError: "missing SKILL.md", switchable: false },
  ]
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["skills", "skills_write", "skills_view"] }))
    if (url.endsWith("/api/plugins/gots/skills"))
      return new Response(JSON.stringify({ data: skills }))
    if (url.endsWith("/api/plugins/gots/skills/pdf/enabled")) {
      const body = JSON.parse(String(init?.body))
      wrote.push(body)
      return new Response(JSON.stringify({ data: { ...skills[0], enabled: body.enabled } }))
    }
    if (url.endsWith("/api/plugins/gots/skills/web-search"))
      return new Response(
        JSON.stringify({ data: { ...skills[1], content: "# Web search\nUse it." } }),
      )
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
      const row = [...document.querySelectorAll("main button")].find((b) =>
        b.textContent?.startsWith("Skills"),
      )
      await click(row ?? null)
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Documents/, "categories are captions")
      assert.match(main(), /Reads PDFs/)
      assert.match(main(), /Doesn’t load: missing SKILL\.md/)
      assert.equal(
        find('[role="switch"][aria-label="Use broken"]'),
        null,
        "no switch it can't honour",
      )
      await click(find('[role="switch"][aria-label="Use pdf"]'))
      await settle()
      assert.deepEqual(wrote, [{ enabled: false }])
      const open = [...document.querySelectorAll("main button")].find((b) =>
        b.textContent?.startsWith("web-search"),
      )
      await click(open ?? null)
      await settle()
      assert.match(find('[role="dialog"]')?.textContent ?? "", /Use it\./)
      assert.doesNotMatch(find('[role="dialog"]')?.textContent ?? "", /Remove skill/)
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Tools lists its MCP servers, switches its own, and adds one from the Catalogue with its values", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://tools.invalid/v1", apiKey: "own" },
  ])
  let servers = [
    { name: "github", state: "on", enabled: true, source: "config", tools: 12 },
    { name: "linear", state: "needs_access", enabled: true, source: "config" },
    { name: "memory", state: "plugin", enabled: true, source: "plugin", tools: 3 },
  ]
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const answer = (object: unknown) => new Response(JSON.stringify({ object }))
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(
        JSON.stringify({ features: ["mcps", "mcps_write", "mcps_catalogue", "mcps_add"] }),
      )
    if (url.endsWith("/api/plugins/gots/mcp")) return answer({ servers })
    if (url.endsWith("/api/plugins/gots/mcp/github/enabled")) {
      wrote.push(JSON.parse(String(init?.body)))
      return answer({ server: { ...servers[0], state: "off", enabled: false } })
    }
    if (url.endsWith("/api/plugins/gots/mcp/catalogue"))
      return answer({
        entries: [
          { name: "github", description: "GitHub", installed: true },
          { name: "notion", description: "Notion pages", installed: false },
        ],
      })
    if (url.endsWith("/api/plugins/gots/mcp/catalogue/notion"))
      return answer({
        entry: { name: "notion", values: [{ name: "NOTION_TOKEN", prompt: "Notion token" }] },
      })
    if (url.endsWith("/api/plugins/gots/mcp/install")) {
      wrote.push(JSON.parse(String(init?.body)))
      servers = [
        ...servers,
        { name: "notion", state: "connecting", enabled: true, source: "config" },
      ]
      return answer({ servers })
    }
    return new Promise(() => undefined)
  }) as typeof fetch
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/profile/tools"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /12 tools/)
      assert.match(main(), /Waiting for you to sign in to it/)
      assert.match(main(), /From Hermes plugins/)
      assert.equal(
        find('[role="switch"][aria-label="Use memory"]'),
        null,
        "a plugin's own can't switch",
      )
      assert.equal(
        [...document.querySelectorAll("main button")].some(
          (b) => b.textContent === "Remove server",
        ),
        false,
      )
      await click(find('[role="switch"][aria-label="Use github"]'))
      await settle()
      assert.match(main(), /Off/)
      const add = [...document.querySelectorAll("main button")].find(
        (b) => b.textContent === "Add a server",
      )
      await click(add ?? null)
      await settle()
      const notion = [...document.querySelectorAll('[role="dialog"] button')].find((b) =>
        b.textContent?.startsWith("notion"),
      )
      await click(notion ?? null)
      await settle()
      const submit = () =>
        [...document.querySelectorAll('[role="dialog"] button')].find(
          (b) => b.textContent === "Add",
        ) as HTMLButtonElement | undefined
      assert.equal(submit()?.disabled, true, "a required value has to be filled in")
      const field = find('[role="dialog"] input[type="password"]') as HTMLInputElement
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          field,
          "secret",
        )
        field.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await click(submit() ?? null)
      await settle()
      assert.deepEqual(wrote, [
        { enabled: false },
        { name: "notion", values: { NOTION_TOKEN: "secret" } },
      ])
      assert.match(main(), /Starting…/)
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Providers shows the keys it holds on the profile, and its page replaces and removes one", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://keys.invalid/v1", apiKey: "own" },
  ])
  const llm = (anthropic: string | null) => ({
    llm: {
      providers: [
        { slug: "anthropic", label: "Anthropic", env: "ANTHROPIC_API_KEY", masked: anthropic },
        { slug: "openai", label: "OpenAI", env: "OPENAI_API_KEY", base_url_env: "OPENAI_BASE_URL" },
      ],
      endpoints: [],
    },
  })
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["llm_providers"] }))
    if (url.endsWith("/api/plugins/gots/llm-providers"))
      return new Response(JSON.stringify(llm("sk-a...4f2a")))
    if (url.endsWith("/api/plugins/gots/llm-providers/key")) {
      wrote.push(JSON.parse(String(init?.body)))
      return new Response(JSON.stringify(llm("sk-a...9b1c")))
    }
    if (url.endsWith("/api/plugins/gots/llm-providers/key/anthropic")) {
      wrote.push(init?.method)
      return new Response(JSON.stringify(llm(null)))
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
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /AnthropicKey sk-a\.\.\.4f2a/, "a key it holds shows as its mask")
      assert.doesNotMatch(main(), /OpenAI/, "a provider with no key waits on the page")
      const every = [...document.querySelectorAll("main button")].find((b) =>
        b.textContent?.startsWith("Add new provider"),
      )
      await click(every ?? null)
      await settle()
      assert.match(main(), /OpenAINot set/)
      const anthropic = [...document.querySelectorAll("main button")].find((b) =>
        b.textContent?.startsWith("Anthropic"),
      )
      await click(anthropic ?? null)
      await settle()
      const save = () =>
        [...document.querySelectorAll('[role="dialog"] button')].find(
          (b) => b.textContent === "Save",
        ) as HTMLButtonElement | undefined
      const field = find('[role="dialog"] input[type="password"]') as HTMLInputElement
      const typeKey = async (text: string) =>
        act(async () => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
            field,
            text,
          )
          field.dispatchEvent(new Event("input", { bubbles: true }))
        })
      await typeKey("sk-a...4f2a")
      assert.equal(save()?.disabled, true, "its own mask is never sent back")
      await typeKey("sk-ant-new")
      await click(save() ?? null)
      await settle()
      assert.match(main(), /Key sk-a\.\.\.9b1c/)
      await leave()
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Anthropic"),
        ) ?? null,
      )
      await click(
        [...document.querySelectorAll('[role="dialog"] button')].find(
          (b) => b.textContent === "Remove key",
        ) ?? null,
      )
      await click(
        [...document.querySelectorAll('[role="alertdialog"] button')].find(
          (b) => b.textContent === "Remove",
        ) ?? null,
      )
      await settle()
      assert.deepEqual(wrote, [{ target: "anthropic", key: "sk-ant-new" }, "DELETE"])
      assert.match(main(), /AnthropicNot set/)
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Use Dictation on the profile is the host's own stt.enabled", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://hear.invalid/v1", apiKey: "own" },
  ])
  const stt = (on: boolean) => ({
    config: {
      fields: [{ key: "stt.enabled", kind: "boolean", section: "" }],
      values: { "stt.enabled": on },
      defaults: {},
    },
  })
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["stt_page"] }))
    if (url.endsWith("/api/plugins/gots/config/stt")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        wrote.push(body)
        return new Response(JSON.stringify(stt(body.value)))
      }
      return new Response(JSON.stringify(stt(true)))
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
      const toggle = () => find('[role="switch"][aria-label="Use Dictation"]')
      assert.equal(toggle()?.getAttribute("aria-checked"), "true")
      await click(toggle())
      await settle()
      assert.deepEqual(wrote, [{ key: "stt.enabled", value: false }])
      assert.equal(toggle()?.getAttribute("aria-checked"), "false")
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("ntfy opens from Advanced settings, says the token is set without showing it, and saves a topic", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://ntfy-page.invalid/v1", apiKey: "own" },
  ])
  let held: Record<string, unknown> = { configured: false, topic: null, token_set: true }
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["push_ntfy"] }))
    if (url.includes("/api/plugins/gots/push/ntfy")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        wrote.push(body)
        held = { ...held, ...body, configured: true }
      }
      return new Response(JSON.stringify(held))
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
      await click(
        [...document.querySelectorAll("main button")].find(
          (b) => b.textContent === "Advanced settings",
        ) ?? null,
      )
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("ntfy"),
        ) ?? null,
      )
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Access tokenSet/)
      assert.match(main(), /TopicNot set/)
      assert.match(main(), /https:\/\/ntfy\.sh/)
      await leave()
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Topic"),
        ) ?? null,
      )
      const field = find('[role="dialog"] input[aria-label="Topic"]') as HTMLInputElement
      assert.ok(field.value.length > 10, "a fresh topic is one nobody can guess")
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          field,
          "hermes-alerts",
        )
        field.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await click(
        [...document.querySelectorAll('[role="dialog"] button')].find(
          (b) => b.textContent === "Save",
        ) ?? null,
      )
      await settle()
      assert.deepEqual(wrote[0], { topic: "hermes-alerts" })
      assert.match(main(), /Topichermes-alerts/)
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Browser asks before handing the bot your Chrome, then shows WebBridge's rows", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://bridge.invalid/v1", apiKey: "own" },
  ])
  let held: Record<string, unknown> = { mode: "builtin", status: null }
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["webbridge"] }))
    if (url.endsWith("/api/plugins/gots/webbridge")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        wrote.push(body)
        held = { ...held, ...body, status: { state: "daemon_down" } }
      }
      return new Response(JSON.stringify(held))
    }
    return new Promise(() => undefined)
  }) as typeof fetch
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/profile/web-browser"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Browses withBuilt-in/)
      assert.doesNotMatch(main(), /Kimi WebBridge/)
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Browses with"),
        ) ?? null,
      )
      await click(find('[role="radio"][aria-checked="false"]'))
      await settle()
      assert.ok(find('[role="alertdialog"]'), "your Chrome is asked for first")
      assert.deepEqual(wrote, [])
      await click(
        [...document.querySelectorAll('[role="alertdialog"] button')].find(
          (b) => b.textContent === "Use Chrome",
        ) ?? null,
      )
      await settle()
      assert.deepEqual(wrote, [{ mode: "alongside" }])
      assert.match(main(), /WebBridge isn’t running on your computer/)
      assert.ok(find('[role="switch"][aria-label="Page scripts"]'))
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
      const page = [...document.querySelectorAll("main button")].find((b) =>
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
      assert.match(main(), /DelegationSubagent limits and approvals/, "it returns to Advanced")
      await click(find('main [aria-label="Back"]'))
      await settle()
      assert.ok(find('[aria-label="Profile sections"]'), "and Back again returns to the profile")
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Roster opens beside the sidebar without a notch", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 1400, height: 900, top: 0, left: 0, right: 1400, bottom: 900, x: 0, y: 0 }) as DOMRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        assert.ok(find('aside[aria-label="Sidebar"]'), "a desktop draws the sidebar")
        await click(find('aside[aria-label="Sidebar"] button[aria-haspopup="dialog"]'))
        assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster opens from the card")
        assert.ok(find('[data-roster-at="side"]'), "Roster opens beside the sidebar")
        absent("[data-roster-notch]", "no notch points at nothing")
        await click(find('main'))
        assert.ok(
          find('[role="dialog"][aria-label="Switch bots"]'),
          "Roster stays while it leaves",
        )
        await leave()
        absent('[role="dialog"][aria-label="Switch bots"]', "Roster closes after leaving")
      },
    )
  } finally {
    HTMLElement.prototype.getBoundingClientRect = wasRect
    await db.profiles.clear()
  }
})

test("a sidebar opening resized to a phone keeps Roster's notch", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  let width = 1400
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width, height: 900, top: 0, left: 0, right: width, bottom: 900, x: 0, y: 0 }) as DOMRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await click(find('aside[aria-label="Sidebar"] button[aria-haspopup="dialog"]'))
        assert.ok(find('[data-roster-at="side"]'), "Roster opens beside the sidebar")
        absent("[data-roster-notch]", "with no notch")
        width = 390
        const face = find("[data-device]")
        const watcher = (
          globalThis as unknown as {
            __resizeObservers: { watching: Element[]; report: () => void }[]
          }
        ).__resizeObservers.find((one) => one.watching.includes(face!))
        assert.ok(watcher, "the screen watches its own width")
        await act(async () => watcher!.report())
        await settle()
        assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster stays open")
        assert.ok(find("[data-roster-notch]"), "a phone shows the notch under its header face")
      },
    )
  } finally {
    HTMLElement.prototype.getBoundingClientRect = wasRect
    await db.profiles.clear()
  }
})

test("a hold on the Chat face opens Roster under it with the notch", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 1400, height: 900, top: 0, left: 0, right: 1400, bottom: 900, x: 0, y: 0 }) as DOMRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        const face = find('button[aria-label*="Tap for its profile"]')
        assert.ok(face, "the Chat face is on screen")
        await openRoster(face)
        assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster opens")
        const at = find('[data-roster-at="face"]')
        assert.ok(at, "Roster opens under the Chat face")
        assert.ok(at?.classList.contains("top-[94px]"), "12 px under the 70 px face")
        assert.ok(at?.parentElement?.contains(find("main")), "in the chat column, not beside the sidebar")
        assert.ok(find("[data-roster-notch]"), "with the top notch")
      },
    )
  } finally {
    HTMLElement.prototype.getBoundingClientRect = wasRect
    await db.profiles.clear()
  }
})

test("with nothing for today, Threads opens on All with no switch; the header's search finds threads", async () => {
  const lastWeek = Date.now() - 6 * 86_400_000
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await db.conversations.bulkPut([
    chat("trip", { title: "Trip to Lisbon", createdAt: lastWeek - 60_000, updatedAt: lastWeek }),
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/threads"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const main = () => find("main")?.textContent ?? ""
      absent('[role="tablist"][aria-label="Which threads"]', "no Today and All switch")
      assert.match(main(), /Trip to Lisbon/, "All is showing")
      assert.ok(find('[role="tablist"][aria-label="Filter threads"]'), "with its pills")
      absent('main input[type="search"]', "and no search box in the list")

      await click(find('button[aria-label="Search Hermes"]'))
      const box = find('input[aria-label="Search Hermes’s threads"]') as HTMLInputElement | null
      assert.ok(box, "the header's magnifier opens a field over the list")
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          box,
          "lisbon",
        )
        box!.dispatchEvent(new Event("input", { bubbles: true }))
      })
      assert.ok(find('section[aria-label="Found"]'), "and finds the thread")
      await click(find('button[aria-label="Close search"]'))
      absent('input[aria-label="Search Hermes’s threads"]', "Close puts the list back")
    },
  )
  await db.conversations.clear()
  await db.profiles.clear()
})

test("the profile lists speech-to-text keys under Providers, and its page writes a speech key", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://speech.invalid/v1", apiKey: "own" },
  ])
  let speechMask: string | null = "gsk-...7c11"
  const stt = () => ({
    providers: [
      { name: "groq", masked: speechMask, key_set: Boolean(speechMask), env: "GROQ_API_KEY" },
      { name: "openai", masked: null, key_set: false, env: "OPENAI_API_KEY", base_url: "" },
    ],
  })
  const wrote: unknown[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["llm_providers", "stt_keys"] }))
    if (url.endsWith("/api/plugins/gots/llm-providers"))
      return new Response(
        JSON.stringify({
          llm: {
            providers: [
              { slug: "groq", label: "Groq", env: "GROQ_API_KEY", masked: speechMask },
              { slug: "openai", label: "OpenAI", env: "OPENAI_API_KEY", masked: null },
            ],
            endpoints: [],
          },
        }),
      )
    if (url.endsWith("/api/plugins/gots/speech"))
      return new Response(JSON.stringify({ speech: { stt: stt() } }))
    if (url.endsWith("/api/plugins/gots/stt/key")) {
      const body = JSON.parse(String(init?.body))
      wrote.push(body)
      speechMask = "gsk-...9b1c"
      return new Response(JSON.stringify({ object: "gots.stt", stt: stt() }))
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
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /Groq \(speech-to-text\)Key gsk-\.\.\.7c11/, "a speech key shows under Providers")
      assert.ok(
        [...document.querySelectorAll("main button")].some((b) =>
          b.textContent?.startsWith("Add new provider"),
        ),
        "the adding row is named Add new provider",
      )
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Add new provider"),
        ) ?? null,
      )
      await settle()
      await settle()
      assert.match(main(), /Groq \(speech-to-text\)Key gsk-\.\.\.7c11/)
      assert.match(main(), /OpenAI \(speech-to-text\)Not set/)
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Groq (speech-to-text)"),
        ) ?? null,
      )
      await settle()
      const field = find('[role="dialog"] input[type="password"]') as HTMLInputElement
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          field,
          "gsk-new",
        )
        field.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await click(
        [...document.querySelectorAll('[role="dialog"] button')].find(
          (b) => b.textContent === "Save",
        ) ?? null,
      )
      await settle()
      assert.deepEqual(wrote, [{ provider: "groq", key: "gsk-new" }])
      assert.match(main(), /Groq \(speech-to-text\)Key gsk-\.\.\.9b1c/)
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("an upcoming routine on the profile opens its routine page", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://upcoming.invalid/v1", apiKey: "own" },
  ])
  const job = {
    id: "brief",
    name: "Morning brief",
    prompt: "Sum up my unread mail",
    skills: [],
    deliver: "gots",
    schedule: { kind: "cron", expr: "0 8 * * *", display: "0 8 * * *" },
    enabled: true,
    state: "scheduled",
    next_run_at: new Date(Date.now() + 3_600_000).toISOString(),
  }
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["cron_runs"] }))
    if (url.includes("/api/jobs")) return new Response(JSON.stringify({ jobs: [job] }))
    if (url.includes("/api/plugins/gots/cron/runs"))
      return new Response(JSON.stringify({ jobs: { brief: [] } }))
    return new Promise(() => undefined)
  }) as typeof fetch
  await mount(
  <MemoryRouter initialEntries={["/bot/p1/profile/upcoming"]}>
    <Routes>
      <Route path="/bot/:botId/*" element={<BotHubScreen />} />
    </Routes>
  </MemoryRouter>,
  async () => {
    await settle()
    await until(() => /Morning brief/.test(find("main")?.textContent ?? ""), "Upcoming lists the routine")
    await click(
      [...document.querySelectorAll("main button")].find((b) =>
        b.textContent?.startsWith("Morning brief"),
      ) ?? null,
    )
    await settle()
    await settle()
    assert.ok(find('section[aria-label="What it does"]'), "the routine's page opens")
    assert.match(find('section[aria-label="What it does"]')?.textContent ?? "", /Sum up my unread mail/)
    await click(find('button[aria-label="Back to Routines"]'))
    await settle()
    await settle()
    await until(
      () => Boolean(find('[aria-label="Profile sections"]')),
      "Back returns to the profile's Upcoming tab",
    )
    assert.match(find("main")?.textContent ?? "", /Morning brief/, "the Upcoming list is back")
  },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("Browser settings show a skeleton while loading, then open from the cache next time", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://browsercache.invalid/v1", apiKey: "own" },
  ])
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => (release = resolve))
  let reads = 0
  const record = {
    mode: "builtin",
    url: "http://127.0.0.1:10086",
    scripts: false,
    default_url: "http://127.0.0.1:10086",
    status: { state: "unknown", version: null, update: false },
  }
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["webbridge"] }))
    if (url.endsWith("/api/plugins/gots/webbridge")) {
      reads += 1
      await gate
      return new Response(JSON.stringify(record))
    }
    return new Promise(() => undefined)
  }) as typeof fetch
  const screen = () => (
    <MemoryRouter initialEntries={["/bot/p1/profile/web-browser"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>
  )
  try {
    await mount(screen(), async () => {
      await settle()
      assert.ok(find('[data-skeleton="rows"]'), "skeleton rows while its settings load")
      assert.doesNotMatch(find("main")?.textContent ?? "", /Browses with/, "nothing drawn before the answer")
      release()
      await until(() => /Browses with/.test(find("main")?.textContent ?? ""), "browser settings draw")
      assert.equal(reads, 1)
    })
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith("/api/plugins/gots/info"))
        return new Response(JSON.stringify({ features: ["webbridge"] }))
      if (url.endsWith("/api/plugins/gots/webbridge")) {
        reads += 1
        return new Promise(() => undefined)
      }
      return new Promise(() => undefined)
    }) as typeof fetch
    await mount(screen(), async () => {
      await settle()
      assert.match(find("main")?.textContent ?? "", /Browses withBuilt-in/, "cached settings draw at once")
      absent('[data-skeleton="rows"]', "no skeleton over cached settings")
      assert.equal(reads, 1, "no second read inside the window")
    })
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
  }
})

test("a host with speech keys but no model-provider feature still opens Providers", async () => {
  await db.profiles.bulkPut([
    { ...profile("p1", "Hermes", 1), baseUrl: "https://stt-only.invalid/v1", apiKey: "own" },
  ])
  let llmCalls = 0
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["stt_keys"] }))
    if (url.endsWith("/api/plugins/gots/llm-providers")) {
      llmCalls += 1
      return new Promise(() => undefined)
    }
    if (url.endsWith("/api/plugins/gots/speech"))
      return new Response(
        JSON.stringify({
          speech: {
            stt: {
              providers: [
                { name: "groq", masked: "gsk-...7c11", key_set: true, env: "GROQ_API_KEY" },
                { name: "openai", masked: null, key_set: false, env: "OPENAI_API_KEY" },
              ],
            },
          },
        }),
      )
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
      await settle()
      const main = () => find("main")?.textContent ?? ""
      assert.match(main(), /GroqKey gsk-\.\.\.7c11/)
      await click(
        [...document.querySelectorAll("main button")].find((b) =>
          b.textContent?.startsWith("Add new provider"),
        ) ?? null,
      )
      await settle()
      await settle()
      assert.equal(llmCalls, 0, "no model-provider read on a host without that feature")
      assert.match(main(), /OpenAINot set/, "the Providers page opens with speech rows")
      assert.ok(find('h1, header'), "the Providers page frame draws")
    },
  )
  globalThis.fetch = realFetch
  await db.profiles.clear()
})

test("an expired browser answer never hides a failed read", async () => {
  const held = {
    ...profile("stale", "Hermes", 1),
    baseUrl: "https://stale.invalid/v1",
    apiKey: "own",
  }
  await db.profiles.bulkPut([held])
  localStorage.setItem(
    "gots-next:webbridge:stale",
    JSON.stringify({
      baseUrl: held.baseUrl,
      at: 0,
      record: {
        mode: "builtin",
        url: "http://127.0.0.1:10086",
        scripts: false,
        default_url: "http://127.0.0.1:10086",
        status: { state: "unknown", version: null, update: false },
      },
    }),
  )
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/api/plugins/gots/info"))
      return new Response(JSON.stringify({ features: ["webbridge"] }))
    if (url.endsWith("/api/plugins/gots/webbridge")) throw new TypeError("Failed to fetch")
    return new Promise(() => undefined)
  }) as typeof fetch
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/stale/profile/web-browser"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await settle()
        const main = () => find("main")?.textContent ?? ""
        assert.match(main(), /Failed to fetch/, "the failed read is said, not hidden by the stale copy")
        assert.ok(find('button[aria-label="Try again"]'), "a retry is offered")
        assert.doesNotMatch(main(), /Browses with/, "the stale settings are not shown as current")
      },
    )
  } finally {
    globalThis.fetch = realFetch
    localStorage.removeItem("gots-next:webbridge:stale")
    await db.profiles.clear()
  }
})
