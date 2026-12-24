import assert from "node:assert/strict"
import test from "node:test"
import { VoiceBoundary } from "@/lib/continuous-talk-audio"
import { wireCommentary } from "@/lib/continuous-talk-realtime"
import { socketUrl } from "@/lib/continuous-talk-socket"
import { ContinuousTalkSurface, type TalkJob } from "@/components/continuous-talk"
import { BOTS } from "@/components/bots"
import { click, mount } from "./component-kit"

test("silent PCM never opens a speech session; pre-roll preserves speech before the VAD trigger", () => {
  const events: string[] = []
  const parts: Float32Array[] = []
  const vad = new VoiceBoundary({
    begin: () => events.push("begin"),
    samples: (part) => parts.push(part),
    end: () => events.push("end"),
    cancel: () => events.push("cancel"),
    level: () => {},
  })
  const quiet = new Float32Array(1600)
  const loud = new Float32Array(1600).fill(0.06)
  for (let i = 0; i < 30; i++) vad.push(quiet)
  assert.deepEqual(events, [])
  for (let i = 0; i < 5; i++) vad.push(loud)
  for (let i = 0; i < 9; i++) vad.push(quiet)
  assert.deepEqual(events, ["begin", "end"])
  assert.ok(parts[0].length >= 3200)
  vad.push(loud)
  vad.reset()
  assert.equal(events.at(-1), "cancel")
})

test("live voice credential stays on its approved secure vendor endpoint", () => {
  assert.equal(
    socketUrl("grok-live", { token: "ephemeral", url: "wss://api.x.ai/v1/realtime" }),
    "wss://api.x.ai/v1/realtime",
  )
  assert.match(
    socketUrl("gemini-live", {
      token: "ephemeral",
      ws_url: "wss://generativelanguage.googleapis.com/ws/example",
    }),
    /access_token=ephemeral/,
  )
  assert.throws(() =>
    socketUrl("elevenlabs-live", { token: "ephemeral", url: "wss://untrusted.invalid/" }),
  )
  assert.throws(() => socketUrl("grok-live", { token: "ephemeral", url: "ws://api.x.ai/" }))
  const text = "hello 😀".repeat(150),
    messages = wireCommentary("frameless_bidi", "d1", text)
  assert.ok(messages.length > 1)
  assert.ok(
    messages.every(
      (frame) => frame.type === "delegation.context.append" && frame.delegation_item_id === "d1",
    ),
  )
  assert.equal(
    messages.map((frame) => (frame.content as { text: string }[])[0].text).join(""),
    text,
  )
  assert.equal(wireCommentary("live", "d1", "Hello")[0].type, "session.commentary.append")
})

test("a real call surface never approves a waiting session; tapping opens the work", async () => {
  const job: TalkJob = { id: "owned", title: "Code task", kind: "code", status: "needs_you" }
  let picked: TalkJob | undefined,
    compact = false
  await mount(
    <ContinuousTalkSurface
      bot={BOTS[0]}
      signal="listening"
      elapsed="00:04"
      compact={false}
      onCompact={(v) => {
        compact = v
      }}
      onMute={() => {}}
      onEnd={() => {}}
      onRetry={() => {}}
      onClose={() => {}}
      onWork={(v) => {
        picked = v
      }}
      jobs={[job]}
      lines={[]}
    />,
    async () => {
      const row = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Code task needs you"),
      )
      assert.ok(row)
      await click(row)
      assert.equal(picked, job)
      assert.equal(compact, true)
      assert.ok(!document.querySelector('[aria-label="Allow once"]'))
    },
  )
})
