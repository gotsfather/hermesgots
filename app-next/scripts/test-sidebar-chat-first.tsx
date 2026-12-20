/**
 * The sidebar the chat-first app draws: Pinned and Today with Done's five rows behind Show more, no
 * All threads row, a foot pairing New chat with Settings, and the Threads page that the tile opens.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { DeviceProvider } from "@/components/responsive"
import { NewChatButton, SidebarFoot, SidebarThreads, ThreadSideList } from "@/components/sidebar"
import { ThreadsScreen } from "@/components/threads-screen"
import type { Thread } from "@/components/threads-data"
import { click, find, mount, settle } from "./component-kit"

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({
  id,
  kind: "chat",
  title: id,
  line: "",
  when: "",
  day: 0,
  ...over,
})

const rows: Thread[] = [
  thread("pinned one", { pinned: true }),
  thread("waiting one", { state: "waiting", reason: "2 questions to answer" }),
  thread("working one", { state: "working" }),
  thread("idle one"),
  ...Array.from({ length: 6 }, (_, i) => thread(`done ${i + 1}`, { archived: true, closedDay: 0 })),
]

test("the sidebar lists Pinned and Today, and Done's sixth row waits behind Show more", async () => {
  await mount(<ThreadSideList rows={rows} onOpen={() => undefined} />, async () => {
    const names = [...document.querySelectorAll("section[aria-label]")].map((one) =>
      one.getAttribute("aria-label"),
    )
    assert.deepEqual(names, ["Pinned", "Needs you", "Working", "Idle", "Done"])
    const done = () => find('section[aria-label="Done"]')?.textContent ?? ""
    assert.match(done(), /done 5/)
    assert.doesNotMatch(done(), /done 6/, "the sixth closed row waits behind Show more")
    assert.equal(
      find('section[aria-label="Done"] h3')?.textContent,
      "Done6",
      "the heading counts what it holds, with no words about a page",
    )
    const more = [...document.querySelectorAll("button")].find(
      (one) => one.textContent?.trim() === "Show more",
    )
    await click(more ?? null)
    assert.match(done(), /done 6/, "Show more reveals the rest")
  })
})

test("the sidebar lists no All threads row", async () => {
  await mount(<SidebarThreads rows={rows} onOpen={() => undefined} />, async () => {
    assert.equal(find('button[aria-label="All threads"]'), null, "no row opens a separate list")
    assert.doesNotMatch(document.body.textContent ?? "", /All threads/, "and the words are gone")
  })
})

test("the foot is one row: Settings, the search field, then the plus", async () => {
  const went: string[] = []
  await mount(
    <DeviceProvider device="desktop">
      <SidebarFoot
        workshop={false}
        onNewThread={() => went.push("thread")}
        onNewCode={() => went.push("code")}
        onSettings={() => went.push("settings")}
        onSearch={() => went.push("search")}
      />
    </DeviceProvider>,
    async () => {
      const row = find('button[aria-label="Settings"]')?.parentElement
      const labels = [...(row?.querySelectorAll("button") ?? [])].map((one) =>
        one.getAttribute("aria-label") ?? (one.textContent ?? "").trim(),
      )
      assert.deepEqual(
        labels,
        ["Settings", "Search", "New thread or code session"],
        "Settings first, the search field in the middle, the plus at the end",
      )
      assert.equal(find('button[aria-label="Open the sidebar"]'), null, "nothing opens or folds")
      assert.equal(find('button[aria-label="Collapse the sidebar"]'), null, "no collapse in the foot")
      await click(find('button[aria-label="New thread or code session"]'))
      await settle()
      const items = [...document.querySelectorAll('[role="menuitem"]')].map((one) =>
        one.textContent?.trim(),
      )
      assert.deepEqual(items, ["New thread", "New code session"], "the plus drops both starts")
      await click(
        [...document.querySelectorAll('[role="menuitem"]')].find((one) =>
          /New code session/.test(one.textContent ?? ""),
        ) ?? null,
      )
      assert.ok(went.includes("code"), "New code session opens its picker")
    },
  )
})

for (const device of ["phone", "tablet", "desktop"] as const) {
  test(`New uses ${device === "phone" ? "a bottom sheet" : "a dropdown"} on ${device}`, async () => {
    let opened = ""
    await mount(
      <DeviceProvider device={device}>
        <NewChatButton onNewThread={() => { opened = "thread" }} onNewCode={() => { opened = "code" }} />
      </DeviceProvider>,
      async () => {
        await click(find('button[aria-label="New thread or code session"]'))
        const role = device === "phone" ? "dialog" : "menu"
        const popup = find(`[role="${role}"][aria-label="New"]`)
        if (!popup) throw new Error(`New has the ${role} surface`)
        assert.equal(find(`[role="${device === "phone" ? "menu" : "dialog"}"][aria-label="New"]`), null)
        let menu = popup
        if (device === "tablet") {
          assert.ok(popup.className.includes("left-[72px]"), "the tablet menu opens beside the rail")
          assert.ok(popup.className.includes("bottom-0"), "aligned with the rail's foot")
          assert.ok(popup.className.includes("w-[260px]"), "at the workshop menu's width")
          await click(find('button[aria-label="Close the menu"]') ?? null)
          assert.equal(find('[role="menu"][aria-label="New"]'), null, "the side panel closes on an outside press")
          await click(find('button[aria-label="New thread or code session"]'))
          const reopened = find('[role="menu"][aria-label="New"]')
          if (!reopened) throw new Error("the side panel reopens")
          menu = reopened
        } else if (device === "desktop") {
          assert.equal(popup.className.includes("left-[72px]"), false, "the desktop menu stays anchored")
        }
        assert.match(menu.textContent ?? "", /New thread.*New code session/)
        const code = [...menu.querySelectorAll('button, [role="menuitem"]')].find((one) => one.textContent?.trim() === "New code session")
        await click(code ?? null)
        assert.equal(opened, "code")
      },
    )
  })
}

test("the search row is gone from the top of the sidebar", async () => {
  await mount(<ThreadSideList rows={[thread("one")]} onOpen={() => undefined} />, async () => {
    assert.equal(find('input[aria-label*="Search"]'), null, "no field in the sidebar")
  })
})

test("Threads is a page of its own: a Back bar, its own search, no places row", async () => {
  await mount(
    <DeviceProvider device="phone">
      <ThreadsScreen start="all" />
    </DeviceProvider>,
    async () => {
      assert.equal(find("h1")?.textContent, "Threads", "the page names itself")
      assert.equal(
        find("h1")?.nextElementSibling?.textContent,
        "History & archive",
        "with a subtitle that names no bot",
      )
      assert.ok(find('button[aria-label="Back to Main chat"]'), "with a way back to Main chat")
      assert.equal(
        document.querySelector('nav[aria-label="Places"]'),
        null,
        "and no row of places: it is a step off the hub",
      )
      const field = find('input[aria-label="Search Hermes’s threads"]')
      assert.ok(field, "its own search field, always drawn")
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
      set?.call(field, "heat pump")
      field.dispatchEvent(new Event("input", { bubbles: true }))
      await settle()
      assert.match(document.body.textContent ?? "", /Heat pump quotes/, "and it filters the list")
    },
  )
})

test("an empty sidebar still names the day", async () => {
  await mount(<ThreadSideList rows={[]} onOpen={() => undefined} />, async () => {
    const heads = [...document.querySelectorAll("h3")].map((one) => one.textContent)
    assert.deepEqual(heads, ["Today"], "Today stands over the empty list")
    assert.match(document.body.textContent ?? "", /Nothing here yet/, "and says it is empty")
  })
})
