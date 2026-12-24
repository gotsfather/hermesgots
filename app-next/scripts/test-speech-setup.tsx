import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Routes, Route } from "react-router"
import { BotHubScreen } from "@/screens/bot-hub"
import { db, speechSetupKey, deleteProfile } from "@/lib/db"
import { setLayout } from "@/lib/layout-choice"
import { applySpeechSetup, speechSetupOf } from "@/lib/speech-setup"
import { SpeechSetupFlow } from "@/components/speech-setup"
import { click, find, mount, settle, until } from "./component-kit"

setLayout("spotlight")
const host = { baseUrl: "https://speech-setup.invalid/v1", apiKey: "test-host-key" }
const botId = "speech-setup-test"
const answer = {
  speech: {
    model: "base",
    models: [{ name: "base", in_use: true }],
    provider: { name: "none", cloud: false },
    stt: {
      choices: [
        { name: "local" },
        { name: "openai", key_set: true },
        { name: "groq", key_set: false },
      ],
      values: { "stt.provider": "openai" },
      defaults: { "stt.openai.model": "gpt-4o-transcribe", "stt.groq.model": "whisper-large-v3" },
      models: { openai: ["gpt-4o-transcribe"], groq: ["whisper-large-v3"] },
      providers: [
        {
          name: "openai",
          env: "OPENAI_API_KEY",
          masked: "sk-t***demo",
          key_set: true,
          base_url: "",
        },
        { name: "groq", env: "GROQ_API_KEY", key_set: false },
      ],
    },
  },
}
const catalog = speechSetupOf(answer)
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) ?? null
const matching = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) ?? null
const stt = (on: boolean) => ({
  config: {
    fields: [{ key: "stt.enabled", kind: "boolean", section: "" }],
    values: { "stt.enabled": on },
    defaults: {},
  },
})

function fakeHost() {
  let enabled = false
  let provider = "none"
  const writes: { url: string; body: Record<string, unknown> }[] = []
  const before = globalThis.fetch
  globalThis.fetch = (async (input, init) => {
    const url = String(input)
    if (!url.startsWith("https://speech-setup.invalid/")) return new Promise(() => undefined)
    if (init?.method === "POST" && /\/(speech|stt(?:\/key|\/base-url)?|config\/stt)$/.test(url)) {
      const body = JSON.parse(String(init.body))
      writes.push({ url, body })
      if (url.endsWith("/stt") && body.key === "stt.provider") provider = body.value
      if (url.endsWith("/config/stt")) {
        enabled = body.value === true
        return json(stt(enabled))
      }
      if (url.endsWith("/speech")) return json(answer)
      return json({ stt: answer.speech.stt })
    }
    if (url.endsWith("/info"))
      return json({
        features: ["speech_model", "stt_page", "stt_settings", "stt_keys"],
        dictation: { ready: enabled, provider: { name: provider } },
      })
    if (url.endsWith("/config/stt")) return json(stt(enabled))
    if (url.endsWith("/speech")) return json(answer)
    return new Promise(() => undefined)
  }) as typeof fetch
  return {
    writes,
    restore: () => {
      globalThis.fetch = before
    },
  }
}
test("setup reads the host catalogue and masked preconfigured keys; local explicitly selects its route", async () => {
  const mock = fakeHost()
  try {
    assert.equal(catalog.preferred, "openai")
    assert.equal(catalog.credentials.find((p) => p.name === "openai")?.masked, "sk-t***demo")
    let enabled = false
    await applySpeechSetup(host, { provider: "local", model: "base", key: "" }, catalog, () => {
      enabled = true
    })
    assert.equal(enabled, true)
    assert.deepEqual(
      mock.writes.map((w) => w.body),
      [
        { model: "base" },
        { key: "stt.provider", value: "local" },
        { key: "stt.enabled", value: true },
      ],
    )
  } finally {
    mock.restore()
  }
})

test("existing key is retained; new key is only written for the selected provider", async () => {
  const mock = fakeHost()
  try {
    await applySpeechSetup(
      host,
      { provider: "openai", model: "gpt-4o-transcribe", key: "", address: "" },
      catalog,
      () => {},
    )
    assert.deepEqual(
      mock.writes.map((w) => w.body),
      [
        { key: "stt.openai.model", value: "gpt-4o-transcribe" },
        { key: "stt.provider", value: "openai" },
        { key: "stt.enabled", value: true },
      ],
    )
    mock.writes.length = 0
    await applySpeechSetup(
      host,
      { provider: "groq", model: "whisper-large-v3", key: "fixture-key" },
      catalog,
      () => {},
    )
    assert.deepEqual(
      mock.writes.map((w) => w.body),
      [
        { provider: "groq", key: "fixture-key" },
        { key: "stt.groq.model", value: "whisper-large-v3" },
        { key: "stt.provider", value: "groq" },
        { key: "stt.enabled", value: true },
      ],
    )
  } finally {
    mock.restore()
  }
})
test("first-run profile opens wizard, enables only after explicit choice, and returns to a normal switch", async () => {
  await db.profiles.put({
    id: botId,
    botId,
    name: "Hermes",
    ...host,
    model: "",
    createdAt: 1,
    updatedAt: 1,
  })
  const mock = fakeHost()
  try {
    await mount(
      <MemoryRouter initialEntries={[`/bot/${botId}/profile`]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(() => !!matching("Set up Host STT"), "first-run entry appears")
        await click(matching("Set up Host STT"))
        await until(() => !!button("Get started"), "lazy setup opens")
        assert.equal(mock.writes.length, 0)
        await click(button("Get started"))
        await until(() => !!matching("On Hermes host"), "host catalogue appears")
        assert.equal(
          matching("On this device"),
          null,
          "native choice belongs to the separate AI Dictation wizard",
        )
        await click(button("Continue"))
        assert.match(document.body.textContent ?? "", /Configured · sk-t\*\*\*demo/)
        assert.equal(mock.writes.length, 0)
        await click(button("Enable & test"))
        await until(
          () => !!find('[aria-label="Record practice take"]'),
          "actual recorder is offered",
        )
        assert.equal(mock.writes.filter((w) => w.url.endsWith("/config/stt")).length, 1)
        assert.ok(!mock.writes.some((w) => w.url.endsWith("/stt/key")))
        await click(button("Skip test"))
        await click(button("Skip test"))
        assert.match(document.body.textContent ?? "", /0 of 2 practice takes completed/)
        await click(button("Done"))
        await until(
          () => !!find('[role="switch"][aria-label="Host STT"]'),
          "returning user gets normal switch",
        )
        assert.equal(
          find('[role="switch"][aria-label="Host STT"]')?.getAttribute("aria-checked"),
          "true",
        )
        assert.equal((await db.settings.get(speechSetupKey(botId)))?.value, true)
        await click(find('[role="switch"][aria-label="Host STT"]'))
        await click(find('[role="switch"][aria-label="Host STT"]'))
        assert.equal(
          find('[role="switch"][aria-label="Host STT"]')?.getAttribute("aria-checked"),
          "true",
        )
        assert.ok(!button("Get started"))
      },
    )
  } finally {
    mock.restore()
    await deleteProfile(botId)
  }
  assert.equal(await db.settings.get(speechSetupKey(botId)), undefined)
})
test("missing key requires entry; two practice results are counted without submitting a message", async () => {
  let choice: unknown
  await mount(
    <SpeechSetupFlow
      name="Hermes"
      read={{ state: "read", value: catalog }}
      keyWrites
      start="configure"
      initialProvider="groq"
      onRetry={() => {}}
      onClose={() => {}}
      onApply={async (v) => {
        choice = v
      }}

      renderPractice={(index, result) => (
        <button onClick={() => result(index ? "Two" : "One")}>Simulate heard words</button>
      )}
    />,
    async () => {
      const enable = () => button("Enable & test") as HTMLButtonElement
      assert.ok(enable().disabled)
      const input = find('input[type="password"]') as HTMLInputElement
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
          input,
          "fake-key",
        )
        input.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await settle()
      assert.equal(enable().disabled, false)
      await click(enable())
      assert.deepEqual(choice, {
        provider: "groq",
        model: "whisper-large-v3",
        key: "fake-key",
        address: undefined,
      })
      await click(button("Simulate heard words"))
      await click(button("Next test"))
      await click(button("Simulate heard words"))
      await click(button("Finish"))
      assert.match(document.body.textContent ?? "", /2 of 2 practice takes completed/)
    },
  )
})
