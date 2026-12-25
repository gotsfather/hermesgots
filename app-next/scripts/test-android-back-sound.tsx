/** Android back enters through Capacitor, not through the button click that Tonette listens for. */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { setMuted } from "tonette"

import { click, find, mount, settle } from "./component-kit"
import { started } from "./sound-kit"

type Callback = (data?: { progress?: number }) => void
const listeners = new Map<string, Callback>()
const headers = ["App", "PredictiveBack"].map((name) => ({
  name,
  methods: [
    { name: "addListener", rtype: "callback" },
    { name: "minimizeApp", rtype: "promise" },
  ],
}))
let exits = 0
Object.assign(globalThis, {
  androidBridge: {},
  Capacitor: {
    Plugins: {},
    PluginHeaders: headers,
    nativeCallback: (plugin: string, method: string, opts: { eventName: string }, cb: Callback) => {
      assert.equal(method, "addListener")
      listeners.set(plugin + "." + opts.eventName, cb)
      return opts.eventName
    },
    nativePromise: (plugin: string, method: string) => {
      if (plugin === "App" && method === "minimizeApp") exits++
      return Promise.resolve()
    },
  },
})

const emit = (event: string, progress?: number) => {
  const callback = listeners.get(event)
  assert.ok(callback, event + " is wired to Android")
  callback({ progress })
}
const detail = () => history.pushState({ idx: 1 }, "", "/bot/demo/settings/appearance")
const popped = () =>
  new Promise<void>((resolve) =>
    window.addEventListener("popstate", () => resolve(), { once: true }),
  )

test("both Android back callbacks use the header's tap only when back lands", async () => {
  const { handleBackButton } = await import("@/lib/native")
  const { Capacitor } = await import("@capacitor/core")
  const { hush, play } = await import("@/lib/sounds")
  const { AppSounds } = await import("@/components/app-sounds")
  const { BackButton } = await import("@/components/page-frame")
  const { registerOverlay } = await import("@/lib/overlay-back")
  handleBackButton()
  await settle()
  assert.equal(listeners.has("App.backButton"), false, "only one Android bridge is active")
  setMuted(false)
  const initial = started
  play("tap")
  const tap = started - initial
  assert.ok(tap > 0)

  // Use the production listener, not Tonette’s localhost tuning panel.
  const mode = process.env.NODE_ENV
  process.env.NODE_ENV = "production"
  // jsdom event targets need the DOM realm’s AbortSignal.
  const realAbort = globalThis.AbortController
  globalThis.AbortController = window.AbortController
  try {
    await mount(
      <>
        <AppSounds />
        <BackButton onClick={() => history.back()} />
      </>,
      async () => {
        history.replaceState({ idx: 0 }, "", "/bot/demo/settings")
        detail()
        const back = find('button[aria-label="Back"]')!
        let before = started
        let landed = popped()
        back.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
        await click(back)
        await landed
        assert.equal(started - before, tap, "the page's own Back still plays exactly one tap")

        detail()
        before = started
        emit("PredictiveBack.start", 0)
        emit("PredictiveBack.progress", 0.3)
        emit("PredictiveBack.progress", 0.9)
        emit("PredictiveBack.cancel")
        await settle()
        assert.equal(location.pathname, "/bot/demo/settings/appearance")
        assert.equal(started, before, "progress and cancellation are silent")
        landed = popped()
        emit("PredictiveBack.commit")
        await landed
        assert.equal(location.pathname, "/bot/demo/settings")
        assert.equal(started - before, tap)

        // A bridge commit is not itself proof the WebView moved.
        detail()
        before = started
        const goBack = history.back
        try {
          history.back = () => {}
          emit("PredictiveBack.commit")
        } finally {
          history.back = goBack
        }
        window.dispatchEvent(new window.PopStateEvent("popstate", { state: history.state }))
        assert.equal(started, before, "a refused traversal stays silent")
        landed = popped()
        history.back()
        await landed
        assert.equal(started, before, "another history pop doesn't inherit the refused press")

        // An overlay's token unwinds history too; it's not another navigation sound.
        let closed = 0
        const layer = registerOverlay(() => {
          closed++
          layer.detach()
        })
        before = started
        landed = popped()
        emit("PredictiveBack.commit")
        await landed
        assert.equal(location.pathname, "/bot/demo/settings")
        assert.equal(closed, 1)
        assert.equal(started - before, tap)

        const available = Capacitor.isPluginAvailable
        try {
          Capacitor.isPluginAvailable = (name) => name !== "PredictiveBack" && available(name)
          handleBackButton()
          await settle()
          for (const mode of ["normal", "muted", "mic"] as const) {
            detail()
            if (mode === "muted") setMuted(true)
            let release = () => {}
            if (mode === "mic")
              await act(() => {
                release = hush()
              })
            before = started
            landed = popped()
            emit("App.backButton")
            await landed
            assert.equal(location.pathname, "/bot/demo/settings")
            assert.equal(started - before, mode === "normal" ? tap : 0, mode)
            await act(release)
            setMuted(false)
          }
        } finally {
          Capacitor.isPluginAvailable = available
        }

        before = started
        play("info")
        const toast = started - before
        before = started
        emit("PredictiveBack.commit")
        emit("PredictiveBack.commit")
        await settle()
        assert.equal(started - before, toast, "only the existing exit toast sounds at the root")
        assert.equal(exits, 1)
      },
    )
  } finally {
    if (mode === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = mode
    globalThis.AbortController = realAbort
    setMuted(false)
  }
})
