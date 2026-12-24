/** Continuous capture with local turn detection. Silence never opens a provider session.
 * The short pre-roll preserves the first syllable; only the chosen profile's existing STT receives audio.
 */
import {
  cancelTake,
  confirmTake,
  finishLiveDictation,
  openLiveDictation,
  pushLiveDictation,
  readDictation,
  uploadPiece,
  type Connection,
  type DictationReady,
} from "@/chat-next/api"
import { LOCAL_RATE, resample, resamplerFor, wavBytes } from "@/chat-next/local-audio"
import { randomId } from "./utils"

const PRE = LOCAL_RATE * 0.3
const MIN = LOCAL_RATE * 0.25
const SILENCE = LOCAL_RATE * 0.8
const MAX = LOCAL_RATE * 28
const FRAME = LOCAL_RATE / 4

export interface BoundaryCallbacks {
  begin(): void
  samples(part: Float32Array): void
  end(): void
  cancel(): void
  level(rms: number): void
}

/** Pure sample-count VAD, independent of browser timing and the selected speech provider. */
export class VoiceBoundary {
  private pre = new Float32Array()
  private quiet = 0
  private count = 0
  private voiced = 0
  private hits = 0
  private active = false
  private noise = 0.006
  private callbacks: BoundaryCallbacks
  constructor(callbacks: BoundaryCallbacks) {
    this.callbacks = callbacks
  }
  push(part: Float32Array) {
    if (!part.length) return
    let energy = 0
    for (const sample of part) energy += sample * sample
    const rms = Math.sqrt(energy / part.length)
    this.callbacks.level(Math.min(1, rms * 6))
    const loud = rms > Math.max(0.018, this.noise * 3)
    if (!this.active) {
      this.hits = loud ? this.hits + part.length : 0
      if (!loud) this.noise = Math.min(0.025, this.noise * 0.98 + rms * 0.02)
      const held = new Float32Array(Math.min(PRE, this.pre.length + part.length))
      const keep = Math.max(0, held.length - part.length)
      if (keep) held.set(this.pre.subarray(this.pre.length - keep), 0)
      held.set(part.subarray(Math.max(0, part.length - held.length)), keep)
      this.pre = held
      if (this.hits >= LOCAL_RATE * 0.09) {
        this.active = true
        this.count = held.length
        this.voiced = this.hits
        this.quiet = 0
        this.callbacks.begin()
        this.callbacks.samples(held)
        this.pre = new Float32Array()
      }
      return
    }
    this.count += part.length
    this.quiet = loud ? 0 : this.quiet + part.length
    if (loud) this.voiced += part.length
    this.callbacks.samples(part)
    if (this.quiet >= SILENCE || this.count >= MAX) {
      const enough = this.voiced >= MIN
      this.active = false
      this.hits = this.count = this.voiced = this.quiet = 0
      if (enough) this.callbacks.end()
      else this.callbacks.cancel()
    }
  }
  reset() {
    if (this.active) this.callbacks.cancel()
    this.active = false
    this.pre = new Float32Array()
    this.hits = this.count = this.voiced = this.quiet = 0
  }
}

/** An utterance begins streaming only after speech was detected, and keeps raw audio for same-provider fallback. */
export class PcmUtterance {
  private id = `talk-stt-${randomId()}`
  private parts: Float32Array[] = []
  private pending: number[] = []
  private chain = Promise.resolve()
  private frames = 0
  private queued = 0
  private failed = false
  private closed = false
  private opened = false
  private finished = false
  private connection: Connection
  private ready: DictationReady
  private partial: (text: string) => void
  constructor(
    connection: Connection,
    ready: DictationReady,
    partial: (text: string) => void,
    useLive: boolean,
  ) {
    this.connection = connection
    this.ready = ready
    this.partial = partial
    if (useLive && ready.live) {
      this.chain = openLiveDictation(connection, this.id, ready.live.provider).then(
        () => {
          this.opened = true
        },
        () => {
          this.failed = true
        },
      )
    } else this.failed = true
  }
  push(part: Float32Array) {
    if (this.closed || this.finished) return
    this.parts.push(part)
    if (this.failed) return
    for (const sample of part) this.pending.push(sample)
    while (this.pending.length >= FRAME && !this.failed) this.frame(FRAME)
  }
  private frame(count: number) {
    if (this.queued >= 16) {
      this.failed = true
      this.pending = []
      return
    }
    const frame = Float32Array.from(this.pending.splice(0, count))
    const index = this.frames++
    this.queued++
    this.chain = this.chain
      .then(async () => {
        if (this.closed || this.failed) return
        const bytes = wavBytes(frame).slice(44) as Uint8Array<ArrayBuffer>
        const text = await pushLiveDictation(this.connection, this.id, index, new Blob([bytes]))
        if (!this.closed) this.partial(text)
      })
      .catch(() => {
        this.failed = true
      })
      .finally(() => {
        this.queued--
      })
  }
  async finish(): Promise<string> {
    this.finished = true
    if (!this.failed && this.pending.length) this.frame(this.pending.length)
    await this.chain
    if (this.closed) return ""
    if (!this.failed && this.opened) {
      try {
        const answer = await finishLiveDictation(this.connection, this.id, this.frames)
        if (!this.closed && answer.provider === this.ready.live?.provider)
          return answer.heard?.trim() || answer.text.trim()
      } catch {
        this.failed = true
      }
    }
    if (this.ready.live) await cancelTake(this.connection, this.id)
    if (this.closed) return ""
    const current = await readDictation(this.connection)
    if (!current.ready || current.provider !== this.ready.provider)
      throw new Error("The speech-to-text provider changed. Start another call.")
    const count = this.parts.reduce((n, p) => n + p.length, 0)
    if (!count) return ""
    const samples = new Float32Array(count)
    let offset = 0
    for (const part of this.parts) {
      samples.set(part, offset)
      offset += part.length
    }
    const fallback = `talk-batch-${randomId()}`
    this.id = fallback
    try {
      await uploadPiece(
        this.connection,
        fallback,
        0,
        new Blob([wavBytes(samples) as Uint8Array<ArrayBuffer>], { type: "audio/wav" }),
        (count / LOCAL_RATE) * 1000,
      )
      if (this.closed) return ""
      const result = await confirmTake(this.connection, fallback, 1, this.ready.waitMs)
      if ("missing" in result) throw new Error("The recording did not reach your bot.")
      return this.closed ? "" : result.heard?.trim() || result.text.trim()
    } finally {
      if (this.closed) await cancelTake(this.connection, fallback)
    }
  }
  async cancel() {
    this.closed = true
    this.parts = []
    this.pending = []
    await Promise.all([cancelTake(this.connection, this.id), this.chain])
  }
}

/** One microphone stream while a conversation runs; no repeated OS permission prompt. */
export class ContinuousCapture {
  private source?: MediaStreamAudioSourceNode
  private processor?: ScriptProcessorNode
  private context?: AudioContext
  private boundary: VoiceBoundary
  private muted = false
  private stream: MediaStream
  constructor(stream: MediaStream, callbacks: BoundaryCallbacks) {
    this.stream = stream
    this.boundary = new VoiceBoundary(callbacks)
  }
  async start() {
    const context = new AudioContext()
    this.context = context
    const converter = resamplerFor(context.sampleRate)
    const source = context.createMediaStreamSource(this.stream)
    this.source = source
    const processor = context.createScriptProcessor(4096, 1, 1)
    this.processor = processor
    processor.onaudioprocess = (event) => {
      if (!this.muted) this.boundary.push(resample(event.inputBuffer.getChannelData(0), converter))
    }
    source.connect(processor)
    processor.connect(context.destination)
    await context.resume()
  }
  mute(muted: boolean) {
    this.muted = muted
    this.boundary.reset()
    for (const track of this.stream.getAudioTracks()) track.enabled = !muted
  }
  close() {
    this.boundary.reset()
    if (this.processor) this.processor.onaudioprocess = null
    this.processor?.disconnect()
    this.source?.disconnect()
    void this.context?.close().catch(() => {})
    this.stream.getTracks().forEach((t) => t.stop())
  }
}
