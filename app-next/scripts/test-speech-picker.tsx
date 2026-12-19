/**
 * The speech-to-text picker the profile's Models card opens: every provider the host offers, Local
 * first, with what the host says of each model — the download, this machine's own timing and
 * whether it is the one in play — and a provider whose key the host doesn't hold taking no press.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { SpeechPicker } from "@/components/speech-picker"
import { speechOf } from "@/lib/speech-host"
import { click, find, mount, settle } from "./component-kit"

const ANSWER = {
  speech: {
    model: "base",
    models: [
      {
        name: "tiny",
        size_mb: 75,
        downloaded: true,
        in_use: false,
        downloading: false,
        measured: { realtime: 21.4, at: "2026-12-18T09:00:00Z" },
        keeps_up: true,
        recommended: false,
      },
      {
        name: "base",
        size_mb: 145,
        downloaded: true,
        in_use: true,
        downloading: false,
        measured: { realtime: 12.5, at: "2026-12-18T09:00:00Z" },
        keeps_up: true,
        recommended: true,
      },
      {
        name: "small",
        size_mb: 484,
        downloaded: false,
        in_use: false,
        downloading: false,
        measured: null,
        keeps_up: null,
        recommended: false,
      },
    ],
    provider: { name: "local", cloud: false, explicit: null, reason: null },
    stt: {
      values: {},
      defaults: { "stt.local.model": "base" },
      provider: { name: "local", explicit: null, reason: null },
      providers: [{ name: "groq", key_set: false }],
      choices: [{ name: "local" }, { name: "groq", key_set: false }],
      models: { local: [], groq: ["whisper-large-v3-turbo"] },
    },
  },
}

const read = speechOf(ANSWER)

test("the picker draws every provider, and only the one in play is chosen", async () => {
  const picked: string[][] = []
  await mount(
    <SpeechPicker
      name="Hermes"
      read={{ state: "read", value: read }}
      onPick={(provider, model) => picked.push([provider, model])}
      onClose={() => undefined}
    />,
    async () => {
      await settle()
      const text = document.body.textContent ?? ""
      assert.match(text, /Local/, "the local provider heads its models")
      assert.match(text, /145 MB · 13× realtime · In use/, "the model in play says so")
      assert.match(text, /484 MB/, "a model nobody timed still shows its download")
      assert.doesNotMatch(text, /Not measured/, "a row with no timing says nothing about it")
      assert.equal(
        find('[aria-pressed="true"][aria-label="Choose base on Local"]') !== null,
        true,
        "the model hearing takes now is the chosen one",
      )
      assert.equal(
        find('[aria-pressed="true"][aria-label="Choose tiny on Local"]'),
        null,
        "a model beside it is offered, not chosen",
      )
      assert.match(text, /This host holds no key for it\./, "a keyless provider says so")
      const keyless = find('[aria-label="Choose whisper-large-v3-turbo on Groq"]')
      assert.ok(keyless?.hasAttribute("disabled"), "and takes no press")
      await click(find('[aria-label="Choose small on Local"]'))
      assert.deepEqual(picked, [["local", "small"]], "a press picks that provider's model")
    },
  )
})

test("a pick already in play is drawn as chosen and a read still owed says whose it is", async () => {
  const picked: string[][] = []
  await mount(
    <SpeechPicker
      name="Hermes"
      read={{ state: "reading" }}
      onPick={(provider, model) => picked.push([provider, model])}
      onClose={() => undefined}
    />,
    async () => {
      await settle()
      assert.match(document.body.textContent ?? "", /Reading Hermes’s speech models…/)
      assert.equal(find('[aria-label^="Choose "]'), null, "nothing is offered before it lands")
    },
  )
  await mount(
    <SpeechPicker
      name="Hermes"
      read={{ state: "failed", said: "Hermes’s host didn’t answer." }}
      onPick={(provider, model) => picked.push([provider, model])}
      onClose={() => undefined}
    />,
    async () => {
      await settle()
      assert.match(document.body.textContent ?? "", /Hermes’s host didn’t answer\./)
    },
  )
})
