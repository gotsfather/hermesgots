/**
 * A take's pieces as the host gets them: a retried piece keeps its own length, and a take that fails
 * says why in the host's own sentence where the host gave one.
 */
import assert from "node:assert/strict"
import test, { afterEach } from "node:test"

import { Take } from "@/chat-next/take"

const connection = { server: "https://h.invalid/v1", key: "k" }
const realFetch = globalThis.fetch
const realNow = Date.now
const realMedia = Object.getOwnPropertyDescriptor(navigator, "mediaDevices")
const realRecorder = (globalThis as { MediaRecorder?: unknown }).MediaRecorder
afterEach(() => {
  globalThis.fetch = realFetch
  Date.now = realNow
  if (realMedia) Object.defineProperty(navigator, "mediaDevices", realMedia)
  else delete (navigator as { mediaDevices?: unknown }).mediaDevices
  ;(globalThis as { MediaRecorder?: unknown }).MediaRecorder = realRecorder
})

class FakeRecorder {
  static isTypeSupported = (type: string) => type === "audio/webm"
  state = "inactive"
  mimeType = "audio/webm"
  ondataavailable?: (event: { data: Blob }) => void
  onstop?: () => void
  private listeners: (() => void)[] = []
  start() {
    this.state = "recording"
  }
  stop() {
    this.state = "inactive"
    this.ondataavailable?.({ data: new Blob(["voice"], { type: "audio/webm" }) })
    this.onstop?.()
    for (const one of this.listeners) one()
  }
  addEventListener(_: string, listener: () => void) {
    this.listeners.push(listener)
  }
}

/** A device with a mic, a clock that moves 4 s a read, and a host that answers as `answer` says. */
function device(answer: (url: string) => Response) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) },
  })
  ;(globalThis as { MediaRecorder?: unknown }).MediaRecorder = FakeRecorder
  let clock = 1_000_000
  Date.now = () => (clock += 4000)
  const pieces: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes("/piece?")) pieces.push(new URL(url).search)
    return answer(url)
  }) as typeof fetch
  return pieces
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

test("a piece the host asks for again goes with its own length", async () => {
  let confirms = 0
  const pieces = device((url) => {
    if (url.endsWith("/confirm"))
      return ++confirms === 1 ? json({ missing: [0] }, 409) : json({ text: "hello" })
    return json({})
  })
  const take = new Take(connection)
  await take.start()
  assert.equal((await take.finish()).text, "hello")
  assert.equal(pieces.length, 2)
  assert.equal(pieces[1], pieces[0], "the retry carries the first send's ms")
  assert.match(pieces[0], /ms=\d+/)
})

test("a take the host heard answers the row its History keeps", async () => {
  device((url) =>
    url.endsWith("/confirm")
      ? json({
          text: "Move the meeting to Friday.",
          heard: "um move the meeting to Friday",
          level: "medium",
          cleaned: true,
          provider: "groq",
          model: "whisper-large-v3",
          ms: 5400,
        })
      : json({}),
  )
  const take = new Take(connection)
  await take.start()
  const result = await take.finish()
  assert.equal(result.text, "Move the meeting to Friday.")
  assert.equal(result.heard, "um move the meeting to Friday", "the row keeps the words as heard")
  assert.equal(result.level, "medium")
  assert.equal(result.cleaned, true)
  assert.equal(result.provider, "groq")
  assert.equal(result.model, "whisper-large-v3")
  assert.equal(result.ms, 5400, "the host's own spoken length, not the pieces' clock")
})

test("a take the host refused fails with the host's own sentence", async () => {
  device((url) => {
    if (url.endsWith("/confirm")) return json({ missing: [0] }, 409)
    if (url.includes("/piece?")) return json({ error: "This bot is already hearing a take." }, 409)
    return json({})
  })
  const take = new Take(connection)
  await take.start()
  await assert.rejects(take.finish(), { message: "This bot is already hearing a take." })
})