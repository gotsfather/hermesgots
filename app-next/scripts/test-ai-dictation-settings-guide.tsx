import assert from "node:assert/strict"
import test from "node:test"
import { Capacitor } from "@capacitor/core"
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router"
import { SettingsGuides, GuidesCard } from "@/components/settings-guides"
import { BotHubScreen } from "@/screens/bot-hub"
import { LineupScreen } from "@/screens/lineup-hub"
import { db, type Profile } from "@/lib/db"
import { setLayout } from "@/lib/layout-choice"
import { rememberAIDictationSetup } from "@/lib/ai-dictation-setup"
import { liveHoldBridge } from "@/lib/desktop-dictation"
import { liveLocalModelBridge } from "@/lib/local-model-bridge"
import { START_FRAMES } from "@/lib/hold-frame"
import { click, find, mount, settle, until } from "./component-kit"

const row = (title: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(title)) ??
  null
const guide = () => row("AI Dictation")
const dialog = () => find('[role="alertdialog"][aria-label$="AI Dictation?"]')
const shell = globalThis as { __TAURI_INTERNALS__?: unknown }
const profile: Profile = {
  id: "ada",
  name: "Ada",
  baseUrl: "https://ada.invalid/v1",
  apiKey: "",
  model: "",
  botId: "ada",
  createdAt: 1,
  updatedAt: 1,
}

test("AI Dictation is alphabetized and independent of both bot guides", async () => {
  const actions: string[] = []
  await mount(
    <GuidesCard
      onAIDictation={() => actions.push("ai")}
      onTalk={() => actions.push("calls")}
      onHostStt={() => actions.push("stt")}
      disabled
    />,
    async () => {
      const rows = [...document.querySelectorAll("button")]
      assert.equal(rows.length, 3)
      assert.match(rows[0].textContent ?? "", /^AI Dictation/)
      assert.match(rows[1].textContent ?? "", /^Calls/)
      assert.match(rows[2].textContent ?? "", /^Speech-to-text/)
      await click(rows[0])
      assert.deepEqual(actions, ["ai"])
      assert.ok(rows[2].disabled, "the native guide is independent of host availability")
    },
  )
})

test("native guide discovery requires supported local dictation, never bot membership", async () => {
  const saved = shell.__TAURI_INTERNALS__
  const originalNative = Capacitor.isNativePlatform
  const originalAvailable = Capacitor.isPluginAvailable
  const originalHold = liveHoldBridge.availability
  let launches = 0
  const list = () => (
    <SettingsGuides
      profiles={[]}
      onAIDictation={() => launches++}
      onHostStt={() => assert.fail("not a host guide")}
    />
  )
  try {
    delete shell.__TAURI_INTERNALS__
    Capacitor.isNativePlatform = () => false
    await mount(list(), async () => {
      assert.equal(guide(), null, "browser lacks native dictation")
    })
    Capacitor.isNativePlatform = () => true
    Capacitor.isPluginAvailable = (name) => name === "Bubble"
    await mount(list(), async () => {
      assert.equal(guide(), null, "older Android without model plugin")
    })
    Capacitor.isPluginAvailable = (name) => name === "Bubble" || name === "LocalStt"
    await mount(list(), async () => {
      await click(guide())
      assert.equal(launches, 1)
      assert.equal(find('[aria-label="Choose a bot"]'), null)
    })
    shell.__TAURI_INTERNALS__ = { invoke: async () => undefined }
    Capacitor.isNativePlatform = () => false
    liveHoldBridge.availability = async () => ({ available: false, problem: "Unsupported Mac" })
    await mount(list(), async () => {
      await settle()
      assert.equal(guide(), null, "Mac hardware can't run native dictation")
    })
    liveHoldBridge.availability = async () => ({ available: true })
    await mount(list(), async () => {
      await until(() => Boolean(guide()), "supported Mac")
      await click(guide())
      assert.equal(launches, 2)
      assert.equal(find('[aria-label="Choose a bot"]'), null)
    })
  } finally {
    Capacitor.isNativePlatform = originalNative
    Capacitor.isPluginAvailable = originalAvailable
    liveHoldBridge.availability = originalHold
    if (saved) shell.__TAURI_INTERNALS__ = saved
    else delete shell.__TAURI_INTERNALS__
  }
})

function Address() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-address={location.pathname} data-replay={location.state?.replayGuide ?? ""} />
      <button data-browser-back onClick={() => navigate(-1)}>
        Browser back
      </button>
    </>
  )
}
const address = () => find("[data-address]")?.getAttribute("data-address")
const app = (path: string) => (
  <MemoryRouter initialEntries={[path]}>
    <Address />
    <Routes>
      <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      <Route path="/all/*" element={<LineupScreen />} />
    </Routes>
  </MemoryRouter>
)

for (const layout of ["spotlight", "lineup"] as const) {
  test(`${layout}: Settings guide replays a configured native device on its own page`, async () => {
    const savedShell = shell.__TAURI_INTERNALS__
    const savedHold = { ...liveHoldBridge }
    const savedModel = { ...liveLocalModelBridge }
    const fetch = globalThis.fetch
    const writes: string[] = []
    const blocked = () => {
      writes.push("native mutation")
      throw new Error("No mutation permitted")
    }
    try {
      globalThis.fetch = () => new Promise(() => undefined)
      shell.__TAURI_INTERNALS__ = { invoke: async () => undefined }
      Object.assign(liveHoldBridge, {
        available: () => true,
        availability: async () => ({ available: true }),
        settings: async () => ({
          enabled: true,
          key: ["AltRight"],
          look: "dune",
          localTranscription: true,
        }),
        permissions: async () => ({ accessibility: true, inputMonitoring: true }),
        frames: async () => START_FRAMES,
        onFrames: async () => () => undefined,
        setSettings: blocked,
        request: blocked,
        recording: blocked,
        setFrame: blocked,
        restart: blocked,
      })
      Object.assign(liveLocalModelBridge, {
        available: () => true,
        state: async () => ({
          recommended: "lite",
          selected: "lite",
          cleanup: "normal",
          models: [{ id: "lite", phase: "ready" }],
        }),
        download: blocked,
        select: blocked,
        remove: blocked,
        setCleanup: blocked,
        transcribe: blocked,
      })
      await db.settings.clear()
      await db.profiles.bulkPut([profile, { ...profile, id: "ben", name: "Ben", botId: "ben" }])
      await rememberAIDictationSetup()
      setLayout(layout)
      const base = layout === "spotlight" ? "/bot/ada/settings" : "/all/settings"
      await mount(app(base), async () => {
        await until(() => address() === base && Boolean(guide()), "native guide in Settings")
        await click(guide())
        await until(
          () => address() === `${base}/dictation` && Boolean(dialog()),
          "replay opens the actual Dictation page directly",
        )
        await until(
          () => Boolean(find('[role="alertdialog"][aria-label="Try AI Dictation?"]')),
          "configured guide",
        )
        assert.equal(find('[aria-label="Choose a bot"]'), null)
        assert.equal(
          find("[data-address]")?.getAttribute("data-replay"),
          "",
          "the replay intent is consumed",
        )
        assert.deepEqual(writes, [], "no automatic native write/audio on launch")
        // Exiting an explicit replay returns to its entry, not a cut-down Dictation page.
        await click(
          [...document.querySelectorAll("button")].find(
            (button) => button.textContent?.trim() === "Use current setup",
          ) ?? null,
        )
        await until(() => Boolean(find("[data-setup-tip]")), "practice is open without recording")
        const close = find("[data-setup-tip] button[aria-label]")
        assert.ok(close)
        await click(close)
        await until(() => address() === base && Boolean(guide()), "returns to Settings")
        await click(row("Dictation"))
        await until(() => address() === `${base}/dictation`, "ordinary Dictation visit")
        await settle()
        assert.equal(dialog(), null, "a regular visit never replays")
        assert.deepEqual(writes, [])
      })
    } finally {
      globalThis.fetch = fetch
      Object.assign(liveHoldBridge, savedHold)
      Object.assign(liveLocalModelBridge, savedModel)
      if (savedShell) shell.__TAURI_INTERNALS__ = savedShell
      else delete shell.__TAURI_INTERNALS__
      await db.settings.clear()
      await db.profiles.clear()
    }
  })
}
