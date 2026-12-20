/**
 * Arranging the ten places from the phone's home row: a hold opens the two rows, a drag or arrow
 * key moves a place between them, the device keeps the order, and each place's header control
 * follows the row it sits in.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { BOTS } from "@/components/bots"
import { Hub } from "@/components/hub"
import { DeviceProvider } from "@/components/responsive"
import { db, type Profile } from "@/lib/db"
import { getSettings, saveSettings } from "@/lib/device-settings"
import { DEFAULT_PLACE_ORDER, movePlace, type HubPlaceId } from "@/lib/place-order"
import { BotHubScreen } from "@/screens/bot-hub"
import { click, find, mount, pressDown, settle, until } from "./component-kit"

const hermes = BOTS[0]

const drawn = async (element: React.ReactNode, body: () => Promise<void>) =>
  mount(<DeviceProvider device="phone">{element}</DeviceProvider>, body)

const namesIn = (selector: string) =>
  [...(find(selector)?.querySelectorAll("button") ?? [])].map((b) => b.getAttribute("aria-label"))

const profile = (id: string, name: string, createdAt: number): Profile => ({
  id,
  name,
  baseUrl: `https://${id}.invalid/v1`,
  apiKey: "own",
  model: "",
  botId: id,
  createdAt,
  updatedAt: createdAt,
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

const realFetch = globalThis.fetch

const withHub = async (body: () => Promise<void>) => {
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    body,
  )
}

async function waitForOrder(wanted: readonly HubPlaceId[]) {
  let stored: unknown
  for (let i = 0; i < 80; i += 1) {
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)))
    stored = (await getSettings()).placeOrder
    if (JSON.stringify(stored) === JSON.stringify(wanted)) return
  }
  assert.deepEqual(stored, wanted, "the device settings keep the new order")
}

test("a hold opens the boxed two rows with a 75% separator and a dimmer sidebar row", async () => {
  let calls = 0
  let went: HubPlaceId | null = null
  await drawn(
    <Hub
      bot={hermes}
      place="chat"
      order={DEFAULT_PLACE_ORDER}
      onOrder={() => {
        calls += 1
      }}
      onGo={(id: HubPlaceId) => {
        went = id
      }}
    />,
    async () => {
      const tile = find('nav[aria-label="Places"] button[aria-label="Chat"]')
      await pressDown(tile)
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 500))
      })
      await settle()
      assert.deepEqual(namesIn('[data-places-row="home"]'), [
        "Chat",
        "Canvas",
        "Research",
        "Meetings",
        "Shelf",
      ])
      assert.deepEqual(namesIn('[data-places-row="sidebar"]'), [
        "Threads",
        "Projects",
        "Code",
        "Routines",
        "Rooms",
      ])
      assert.equal(find('button[aria-label="Done editing places"]'), null, "there is no Done button")
      const separator = find('[data-places-separator]')
      assert.ok(separator, "a separator divides the two rows")
      assert.match(
        separator?.getAttribute("class") ?? "",
        /w-3\/4/,
        "the separator is 75% of the width",
      )
      assert.doesNotMatch(separator?.getAttribute("class") ?? "", /w-full/, "not full width")
      assert.match(
        find('[data-places-row="home"] button')?.getAttribute("class") ?? "",
        /bg-muted text-foreground/,
        "the page-row tiles keep the box background",
      )
      assert.match(
        find('[data-places-row="sidebar"] button')?.getAttribute("class") ?? "",
        /bg-muted\/70 text-muted-foreground/,
        "the sidebar row is a little dimmer",
      )
      assert.match(
        find('[data-places-row="home"] button')?.getAttribute("class") ?? "",
        /rounded-2xl/,
        "the box keeps its rounded shape",
      )
      assert.match(
        find('[data-places-row="home"] button')?.getAttribute("class") ?? "",
        /animate-\[wiggle_/,
        "the editor tiles jiggle",
      )
      assert.equal(calls, 0, "holding alone writes nothing")

      await act(async () => {
        document.body.dispatchEvent(
          new window.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
        )
      })
      await settle()
      assert.equal(find('[data-places-row="sidebar"]'), null, "a press outside leaves the editor")
      assert.deepEqual(namesIn('nav[aria-label="Places"]'), [
        "Chat",
        "Canvas",
        "Research",
        "Meetings",
        "Shelf",
      ])

      await act(async () => {
        find('nav[aria-label="Places"] button[aria-label="Chat"]')?.dispatchEvent(
          new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
        )
      })
      await settle()
      assert.ok(find('[data-places-row="sidebar"]'), "the menu key opens the editor too")
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
      })
      await settle()
      assert.equal(find('[data-places-row="sidebar"]'), null, "Escape leaves the editor")

      await act(async () => {
        find('nav[aria-label="Places"] button[aria-label="Chat"]')?.dispatchEvent(
          new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
        )
      })
      await settle()
      await act(async () => {
        document.body.dispatchEvent(
          new window.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
        )
      })
      await settle()
      assert.equal(find('[data-places-row="sidebar"]'), null, "a press outside leaves the editor")

      await click(find('nav[aria-label="Places"] button[aria-label="Canvas"]'))
      await settle()
      assert.equal(went, "canvas", "the first tap after closing opens the place")
    },
  )
})

test("a drag puts a place in another slot of the ten", async () => {
  let latest: HubPlaceId[] | undefined
  const wasRect = HTMLElement.prototype.getBoundingClientRect
  await drawn(
    <Hub
      bot={hermes}
      place="chat"
      order={DEFAULT_PLACE_ORDER}
      onOrder={(next) => {
        latest = next
      }}
      onGo={() => undefined}
    />,
    async () => {
      try {
        await act(async () => {
          find('nav[aria-label="Places"] button[aria-label="Chat"]')?.dispatchEvent(
            new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
          )
        })
        await settle()
        const tiles = [...document.querySelectorAll("[data-places-row] button")]
        const boxes = new Map<Element, DOMRect>()
        tiles.forEach((tile, index) => {
          const col = index % 5
          const row = Math.floor(index / 5)
          boxes.set(tile, {
            left: col * 80,
            top: row * 60,
            width: 70,
            height: 50,
            right: col * 80 + 70,
            bottom: row * 60 + 50,
            x: col * 80,
            y: row * 60,
            toJSON: () => ({}),
          } as DOMRect)
        })
        HTMLElement.prototype.getBoundingClientRect = function () {
          return boxes.get(this) ?? wasRect.call(this)
        }
        await act(async () => {
          tiles[0].dispatchEvent(
            new window.PointerEvent("pointerdown", {
              bubbles: true,
              pointerType: "touch",
              pointerId: 7,
              clientX: 35,
              clientY: 25,
            }),
          )
        })
        await settle()
        await act(async () => {
          window.dispatchEvent(
            new window.PointerEvent("pointermove", {
              bubbles: true,
              pointerType: "touch",
              pointerId: 7,
              clientX: 195,
              clientY: 25,
            }),
          )
        })
        await settle()
        await act(async () => {
          window.dispatchEvent(
            new window.PointerEvent("pointerup", {
              bubbles: true,
              pointerType: "touch",
              pointerId: 7,
              clientX: 195,
              clientY: 25,
            }),
          )
        })
        await settle()
        assert.deepEqual(latest, movePlace(DEFAULT_PLACE_ORDER, "chat", 2))
        assert.deepEqual(namesIn('[data-places-row="home"]'), [
          "Canvas",
          "Research",
          "Chat",
          "Meetings",
          "Shelf",
        ])
      } finally {
        HTMLElement.prototype.getBoundingClientRect = wasRect
      }
    },
  )
})

test("an arrow key moves a place across rows, writes the device order, and every row follows", async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes("/api/plugins/gots/info")) return json({ features: [] })
    if (url.includes("/api/jobs")) return json({ jobs: [] })
    return new Promise(() => undefined)
  }) as typeof fetch
  await db.profiles.bulkPut([{ ...profile("p1", "Hermes", 1) }])
  const wanted = movePlace(DEFAULT_PLACE_ORDER, "canvas", 6)
  try {
    await withHub(async () => {
      await until(
        () => Boolean(find('nav[aria-label="Places"] button[aria-label="Chat"]')),
        "the hub draws its row",
      )
      const tile = find('nav[aria-label="Places"] button[aria-label="Canvas"]')
      await act(async () => {
        tile?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
      })
      await settle()
      const editCanvas = find('[data-places-row="home"] button[aria-label="Canvas"]')
      await act(async () => {
        editCanvas?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
        )
      })
      await settle()
      assert.deepEqual(namesIn('[data-places-row="home"]'), [
        "Chat",
        "Research",
        "Meetings",
        "Shelf",
        "Threads",
      ])
      assert.deepEqual(namesIn('[data-places-row="sidebar"]'), [
        "Projects",
        "Canvas",
        "Code",
        "Routines",
        "Rooms",
      ])
      await waitForOrder(wanted)
      await act(async () => {
        document.body.dispatchEvent(
          new window.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
        )
      })
      await settle()
      await until(
        () =>
          JSON.stringify(namesIn('nav[aria-label="Places"]')) ===
          JSON.stringify(["Chat", "Research", "Meetings", "Shelf", "Threads"]),
        "the home row shows the stored order",
      )
      await click(find('button[aria-label="Menu"]'))
      await until(() => Boolean(find('aside[aria-label="Menu"]')), "the drawer opens")
      const panel = find('aside[aria-label="Menu"] [role="group"]')
      assert.equal(
        panel?.getAttribute("aria-label"),
        "Pinned: Projects, Canvas, Code, Routines and Rooms",
      )
      const tiles = [...(panel?.querySelectorAll("button") ?? [])].map((b) =>
        b.getAttribute("aria-label"),
      )
      assert.deepEqual(tiles, ["Projects", "Canvas", "Code", "Routines", "Rooms"])
    })
  } finally {
    globalThis.fetch = realFetch
    await db.settings.clear()
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("a place in the sidebar row draws Back with no places row; one on the page row draws the hamburger", async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes("/api/plugins/gots/info")) return json({ features: [] })
    if (url.includes("/api/jobs")) return json({ jobs: [] })
    return new Promise(() => undefined)
  }) as typeof fetch
  const order = movePlace(movePlace(DEFAULT_PLACE_ORDER, "rooms", 0), "chat", 9)
  await saveSettings({ placeOrder: order })
  await db.profiles.bulkPut([{ ...profile("pzone", "Hermes", 1) }])
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/pzone/chat"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(() => Boolean(find('button[aria-label^="Back"]')), "Chat opens with Back")
        assert.equal(find('button[aria-label="Menu"]'), null, "no hamburger on a sidebar place")
        assert.equal(find('nav[aria-label="Places"]'), null, "no home row on a sidebar place")
      },
    )
    await mount(
      <MemoryRouter initialEntries={["/bot/pzone/rooms"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(() => Boolean(find('nav[aria-label="Places"]')), "Rooms opens with the home row")
        assert.deepEqual(namesIn('nav[aria-label="Places"]'), [
          "Rooms",
          "Canvas",
          "Research",
          "Meetings",
          "Shelf",
        ])
        assert.ok(find('button[aria-label="Menu"]'), "the hamburger shows on the page row")
        assert.equal(find('button[aria-label^="Back"]'), null, "no Back on the page row")
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.settings.clear()
    await db.conversations.clear()
    await db.profiles.clear()
  }
})
