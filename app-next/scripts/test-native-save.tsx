/**
 * A native Android save asks where the file goes through the app's SaveFile plugin, rather than
 * the web anchor click an Android WebView drops.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { click, find, mount, settle, until } from "./component-kit"

// Make the app's own platform check read this webview as Android before its modules load, with
// the save plugin registered as the APK's MainActivity registers it.
;(globalThis as { androidBridge?: Record<string, never> }).androidBridge = {}
const saved: { plugin: string; method: string; options?: Record<string, unknown> }[] = []
let saveAnswer: { saved: boolean } = { saved: true }
;(globalThis as { Capacitor?: unknown }).Capacitor = {
  Plugins: {},
  PluginHeaders: [
    { name: "SaveFile", methods: [{ name: "save", rtype: "promise" }] },
    { name: "Toast", methods: [{ name: "show", rtype: "promise" }] },
  ],
  nativePromise: async (plugin: string, method: string, options?: Record<string, unknown>) => {
    saved.push({ plugin, method, options })
    if (plugin === "SaveFile" && method === "save") return saveAnswer
    return {}
  },
}

const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#335"/></svg>`,
)}`

const files = [
  {
    key: "harbor",
    name: "harbor-sunset.png",
    type: "image/png",
    width: 300,
    height: 200,
    size: 1_887_437,
    where: "site/assets",
    src: PICTURE,
  },
]

const toasts = () =>
  saved
    .filter((one) => one.plugin === "Toast" && one.method === "show")
    .map((one) => String(one.options?.text ?? ""))

test("a native Download hands the bytes to the Android save plugin", async () => {
  const { Previewer } = await import("@/components/previewer")
  const { DeviceProvider } = await import("@/components/responsive")
  const realFetch = globalThis.fetch
  const make = URL.createObjectURL
  const anchorProto = Object.getPrototypeOf(document.createElement("a")) as HTMLAnchorElement
  const wasClick = anchorProto.click
  let clicked = 0
  URL.createObjectURL = (() => "blob:none") as typeof URL.createObjectURL
  anchorProto.click = function () {
    clicked += 1
  }
  globalThis.fetch = (async () =>
    new Response("png bytes", { headers: { "Content-Type": "image/png" } })) as typeof fetch
  try {
    saved.length = 0
    saveAnswer = { saved: false }
    await mount(
      <DeviceProvider device="phone">
        <Previewer files={files} index={0} onIndex={() => {}} onClose={() => {}} />
      </DeviceProvider>,
      async () => {
        await click(find('[role="dialog"] button[aria-label="Download"]'))
        await until(
          () => saved.some((one) => one.plugin === "SaveFile" && one.method === "save"),
          "the native save asks the Android plugin",
        )
        const call = saved.find((one) => one.plugin === "SaveFile")!
        assert.equal(call.options?.name, "harbor-sunset.png", "the file keeps its own name")
        assert.equal(call.options?.type, "image/png", "the file keeps its picture type")
        assert.equal(call.options?.dataBase64, "cG5nIGJ5dGVz", "the bytes cross as base64")
        assert.equal(clicked, 0, "the browser anchor is not clicked on Android")
        await settle()
        assert.equal(
          toasts().some((text) => text.includes("Saved harbor-sunset.png")),
          false,
          "a cancelled save shows no Saved toast",
        )

        saveAnswer = { saved: true }
        await click(find('[role="dialog"] button[aria-label="Download"]'))
        await until(
          () => toasts().some((text) => text.includes("Saved harbor-sunset.png")),
          "a written file shows its Saved toast",
        )
      },
    )
  } finally {
    globalThis.fetch = realFetch
    URL.createObjectURL = make
    anchorProto.click = wasClick
  }
})
