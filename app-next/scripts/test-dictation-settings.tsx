/**
 * Settings › Dictation, On this phone: the Bubble card's three states, the grant walk that skips
 * what is already allowed and starts the service once none is missing, the bot picker grouped by
 * host with each bot's speech line, and the History row.
 */
import assert from "node:assert/strict"
import test, { afterEach } from "node:test"
import { act } from "react"

import { BubbleSettings } from "@/components/bubble-settings"
import { DictationHistory } from "@/components/dictation-history"
import type { BubbleBridge } from "@/lib/bubble-bridge"
import type { BubbleState } from "@/lib/bubble-setup"
import { db, type Profile } from "@/lib/db"
import { SettingsList } from "@/screens/settings-place"
import { click, find, leave, mount, settle, until } from "./component-kit"

const realFetch = globalThis.fetch
afterEach(async () => {
  globalThis.fetch = realFetch
  await db.profiles.clear()
  await db.settings.clear()
})

function bot(id: string, name: string, host: string, createdAt: number): Profile {
  return {
    id,
    name,
    baseUrl: `https://${host}/v1`,
    apiKey: "k",
    model: "",
    botId: id,
    createdAt,
    updatedAt: createdAt,
  }
}

function fakeBridge(initial: BubbleState) {
  const state = { ...initial }
  const calls: string[] = []
  const returning = new Set<() => void>()
  const bridge: BubbleBridge = {
    available: () => true,
    state: async () => ({ ...state }),
    requestMicrophone: async () => {
      calls.push("requestMicrophone")
      return state.microphone
    },
    enable: async () => {
      calls.push("enable")
      state.enabled = true
      return { started: true }
    },
    disable: async () => {
      calls.push("disable")
      state.enabled = false
    },
    openOverlay: async () => {
      calls.push("openOverlay")
      return undefined
    },
    openAccessibility: async () => {
      calls.push("openAccessibility")
      return undefined
    },
    setBot: async (id) => {
      calls.push(`setBot:${id}`)
    },
    onReturn: (listener) => {
      returning.add(listener)
      return () => {
        returning.delete(listener)
      }
    },
  }
  return {
    bridge,
    state,
    calls,
    returning: (times = 1) => {
      assert.ok(returning.size > 0, "the return listener is registered while a screen is open")
      for (let round = 0; round < times; round++) {
        for (const listener of [...returning]) listener()
      }
    },
  }
}

const switchOf = () => document.querySelector('[role="switch"][aria-label="Bubble"]')

test("off shows the Bubble card and the three grants, each Allowed or Not yet", async () => {
  const { bridge } = fakeBridge({
    enabled: false,
    microphone: true,
    overlay: false,
    accessibility: false,
  })
  await mount(<BubbleSettings bridge={bridge} />, async () => {
    await until(() => Boolean(switchOf()), "the card draws once the phone answers")
    assert.match(
      document.body.textContent ?? "",
      /Talk into any app\. The bot floats over your keyboard\./,
    )
    assert.equal(switchOf()?.getAttribute("aria-checked"), "false")
    const words = document.body.textContent ?? ""
    assert.match(words, /Android needs 3 permissions/)
    const rows = [...document.querySelectorAll(".min-h-12")].map((row) => row.textContent?.trim())
    assert.deepEqual(rows, ["MicrophoneAllowed", "Float over appsNot yet", "Type into appsNot yet"])
  })
})

test("turning on walks the missing grants one at a time, skips allowed ones, and starts", async () => {
  const fake = fakeBridge({
    enabled: false,
    microphone: true,
    overlay: false,
    accessibility: false,
  })
  await mount(<BubbleSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(switchOf()), "the card is on screen")
    await click(switchOf())
    assert.match(document.body.textContent ?? "", /Step 2 of 3/)
    assert.match(document.body.textContent ?? "", /Float over other apps/)
    assert.deepEqual(fake.calls, [], "opening the first missing grant starts nothing by itself")

    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Open"))
    assert.deepEqual(fake.calls, ["openOverlay"])
    fake.state.overlay = true
    await act(async () => fake.returning())
    await settle()
    assert.match(document.body.textContent ?? "", /Step 3 of 3/)
    assert.match(document.body.textContent ?? "", /Type into other apps/)
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Open"))
    assert.deepEqual(fake.calls, ["openOverlay", "openAccessibility"])
    fake.state.accessibility = true
    await act(async () => fake.returning())
    await until(
      () => fake.calls.includes("enable"),
      "the service starts once all three are allowed",
    )
    await until(
      () => Boolean(document.body.textContent?.includes("Hears your recordings")),
      "the card draws its on rows",
    )
    assert.match(document.body.textContent ?? "", /Recordings from Gots and other apps/)
    assert.match(
      document.body.textContent ?? "",
      /Works with Gots closed\. To turn it off, drag it to the bottom or use the notification\./,
    )
  })
})

test("a press on the switch while walking the grants puts the walk away", async () => {
  const fake = fakeBridge({
    enabled: false,
    microphone: true,
    overlay: false,
    accessibility: false,
  })
  await mount(<BubbleSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(switchOf()), "the card is on screen")
    await click(switchOf())
    assert.match(document.body.textContent ?? "", /Step 2 of 3/)
    await click(switchOf())
    assert.match(document.body.textContent ?? "", /Android needs 3 permissions/)
    assert.deepEqual(fake.calls, [], "cancelling asks nothing of the phone")
  })
})

test("one return seen twice starts the Bubble once", async () => {
  const fake = fakeBridge({
    enabled: false,
    microphone: true,
    overlay: false,
    accessibility: false,
  })
  await mount(<BubbleSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(switchOf()), "the card is on screen")
    await click(switchOf())
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Open"))
    fake.state.overlay = true
    fake.state.accessibility = true
    await act(async () => fake.returning(2))
    await until(() => fake.calls.includes("enable"), "the service starts")
    await settle()
    assert.equal(
      fake.calls.filter((one) => one === "enable").length,
      1,
      "a resume and a tab shown again are one return",
    )
  })
})

test("a grant still missing after coming back stays on its step and starts nothing", async () => {
  const fake = fakeBridge({
    enabled: false,
    microphone: true,
    overlay: false,
    accessibility: false,
  })
  await mount(<BubbleSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(switchOf()), "the card is on screen")
    await click(switchOf())
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Open"))
    await act(async () => fake.returning())
    await settle()
    assert.match(document.body.textContent ?? "", /Step 2 of 3/)
    assert.equal(fake.calls.includes("enable"), false)
  })
})

test("Not now leaves the Bubble off and the grants list back", async () => {
  const fake = fakeBridge({
    enabled: false,
    microphone: true,
    overlay: false,
    accessibility: false,
  })
  await mount(<BubbleSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(switchOf()), "the card is on screen")
    await click(switchOf())
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "Not now"))
    assert.match(document.body.textContent ?? "", /Android needs 3 permissions/)
    assert.equal(fake.calls.includes("enable"), false)
  })
})

test("turning off keeps each grant Allowed, and its row opens History", async () => {
  const fake = fakeBridge({
    enabled: true,
    microphone: true,
    overlay: true,
    accessibility: true,
  })
  let histories = 0
  await db.profiles.put(bot("p1", "Hermes", "home.example", 1))
  await mount(
    <BubbleSettings bridge={fake.bridge} onOpenHistory={() => (histories += 1)} />,
    async () => {
      await until(
        () => Boolean(document.body.textContent?.includes("Hears your recordings")),
        "the on card draws",
      )
      await click(
        [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("History")),
      )
      assert.equal(histories, 1)
      await click(switchOf())
      await until(
        () => document.body.textContent?.includes("Android needs 3 permissions") === true,
        "the off card draws",
      )
      assert.deepEqual(fake.calls, ["disable"])
      const allowed = [...document.querySelectorAll(".min-h-12")].map((row) =>
        row.textContent?.includes("Allowed"),
      )
      assert.deepEqual(allowed, [true, true, true], "grants stay Allowed after turning off")
    },
  )
})

test("the bot sheet groups by host, shows each bot's speech line, and picks this phone's bot", async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    if (url.endsWith("/info"))
      return json({
        features: ["speech_model"],
        dictation: {
          ready: true,
          model: "whisper-large-v3",
          provider: { name: "local", cloud: false },
        },
      })
    if (url.endsWith("/speech"))
      return url.includes("home.example")
        ? json({ speech: { model: "whisper-large-v3" } })
        : json({ speech: { model: "" } })
    return json({}, 404)
  }) as typeof fetch
  const fake = fakeBridge({ enabled: true, microphone: true, overlay: true, accessibility: true })
  await db.profiles.bulkPut([
    bot("p1", "Hermes", "home.example", 1),
    bot("p2", "Scout", "work.example", 2),
  ])
  await mount(<BubbleSettings bridge={fake.bridge} />, async () => {
    await until(
      () => Boolean(document.body.textContent?.includes("Hears your recordings")),
      "the on card draws",
    )
    await click(document.querySelector('button[aria-label^="Bot, "]'))
    const sheet = document.querySelector('[role="dialog"][aria-label="Bot for the Bubble"]')
    assert.ok(sheet, "the bot sheet opens")
    await until(
      () => Boolean(sheet.textContent?.includes("local/whisper-large-v3")),
      "the host speech lines land",
    )
    assert.match(sheet.textContent ?? "", /This phone only\. Switching chats won’t change it\./)
    assert.ok(sheet.textContent?.includes("home.example"), "the host heads its bots")
    assert.ok(sheet.textContent?.includes("work.example"), "and so does the other host")
    assert.ok(sheet.textContent?.includes("local/whisper-large-v3"))
    assert.ok(sheet.textContent?.includes("Dictation off"))
    const scout = [...sheet.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Scout"),
    )
    assert.ok(scout, "Scout is listed")
    await click(scout)
    assert.deepEqual(fake.calls, ["setBot:p2"])
    await leave()
    assert.equal(find('[role="dialog"][aria-label="Bot for the Bubble"]'), null, "the sheet closes")
  })
})

test("History lists each bot's dictations newest first, or says there are none", async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    if (url.includes("empty.example")) return json({ dictations: [] })
    if (url.includes("home.example"))
      return json({
        dictations: [
          { id: "d1", text: "Older words", words: 2, ms: 10, at: 100, seenAt: 100 },
          { id: "d3", text: "Newest words", words: 2, ms: 10, at: 300, seenAt: 300 },
        ],
      })
    return json({ dictations: [] })
  }) as typeof fetch
  await db.profiles.bulkPut([
    bot("p1", "Hermes", "home.example", 1),
    bot("p2", "Scout", "empty.example", 2),
  ])
  await mount(<DictationHistory />, async () => {
    await until(() => Boolean(document.body.textContent?.includes("Newest words")), "the rows land")
    const rows = [...document.querySelectorAll(".whitespace-pre-wrap")].map(
      (row) => row.textContent,
    )
    assert.deepEqual(rows, ["Newest words", "Older words"])
    assert.match(document.body.textContent ?? "", /Hermes · 2 words/)
  })
  await db.profiles.clear()
  await db.profiles.put(bot("p3", "Solo", "empty.example", 3))
  await mount(<DictationHistory />, async () => {
    await until(
      () => Boolean(document.body.textContent?.includes("No dictations yet.")),
      "an empty log says so",
    )
  })
})

test("Settings lists Dictation next to Appearance, where the Bubble exists", async () => {
  const opened: string[] = []
  await mount(<SettingsList plain bubble onOpen={(id) => opened.push(id)} />, async () => {
    await settle()
    const rows = [...document.querySelectorAll('section[aria-label="Settings"] button')]
    const titles = rows.map((row) =>
      row.querySelector(".min-w-0")?.firstElementChild?.textContent?.trim(),
    )
    assert.deepEqual(titles, ["Account", "Appearance", "Dictation"])
    const dictation = rows.find((row) => row.textContent?.includes("Dictation"))
    await click(dictation)
    assert.deepEqual(opened, ["dictation"])
  })
})
