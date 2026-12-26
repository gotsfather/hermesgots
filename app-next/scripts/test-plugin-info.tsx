import assert from "node:assert/strict"
import test from "node:test"

import { forgetPluginInfo, hostSpeaks, pluginInfo, updateTarget } from "@/lib/plugin-info"

test("pluginInfo reads optional runtime claude or codex and ignores absent or unknown values", async () => {
  const realFetch = globalThis.fetch
  const cases = [
    { key: "claude", body: { features: ["sync_host"], runtime: "claude" }, expected: "claude" },
    { key: "codex", body: { features: ["sync_host"], runtime: "codex" }, expected: "codex" },
    { key: "absent", body: { features: ["sync_host"] }, expected: undefined },
    { key: "unknown", body: { features: ["sync_host"], runtime: "other" }, expected: undefined },
  ]
  try {
    for (const one of cases) {
      forgetPluginInfo()
      globalThis.fetch = (async () =>
        new Response(JSON.stringify(one.body), {
          status: 200,
          headers: { "content-type": "application/json" },
        })) as typeof fetch
      const info = await pluginInfo({ baseUrl: `https://${one.key}.example/v1`, apiKey: "k" })
      assert.equal(info?.runtime, one.expected, `runtime case ${one.key}`)
    }
  } finally {
    forgetPluginInfo()
    globalThis.fetch = realFetch
  }
})

test("an update notice names gots on a Gots CLI host and the Gots plugin on Hermes", () => {
  assert.equal(updateTarget({ runtime: "claude" }), "gots")
  assert.equal(updateTarget({ runtime: "codex" }), "gots")
  assert.equal(updateTarget({}), "the Gots plugin")
  assert.equal(
    updateTarget(undefined),
    "the Gots plugin",
    "a host not yet read is taken for Hermes",
  )
})

test("a Gots CLI host offers no read-aloud or call, a Hermes host does, and an unknown host still does", async () => {
  const realFetch = globalThis.fetch
  try {
    const read = async (key: string, body: object) => {
      forgetPluginInfo()
      globalThis.fetch = (async () =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        })) as typeof fetch
      return pluginInfo({ baseUrl: `https://${key}.example/v1`, apiKey: "k" })
    }
    assert.equal(
      hostSpeaks(await read("cli", { features: ["sync_host"], runtime: "claude" })),
      false,
    )
    assert.equal(hostSpeaks(await read("hermes", { features: ["sync_host"] })), true)
    assert.equal(hostSpeaks(undefined), true)
    assert.equal(hostSpeaks(null), true)
  } finally {
    forgetPluginInfo()
    globalThis.fetch = realFetch
  }
})
