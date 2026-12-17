/**
 * Dictation into the composer on the phone: when Local Transcription is on in Settings and a model
 * is ready, the mic records 16 kHz mono PCM, cuts it into 20 s pieces and has the phone's LocalStt
 * plugin transcribe each piece. The words reach the box the same way a hosted take's do, and a
 * failed piece is asked for again on Retry.
 */
import { bubbleState } from "@/lib/bubble"
import { chosenModelId } from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"

import {
  base64Of,
  LOCAL_PIECE_SAMPLES,
  LOCAL_RATE,
  resample,
  resamplerFor,
  wavBytes,
  type Resampler,
} from "./local-audio"
import { BARS } from "./take"
import { prefersReducedMotion } from "@/lib/media"

interface Piece {
  samples: Float32Array
  text?: string
}

/** Whether Settings' Local Transcription switch is on for this device. */
export async function localTranscriptionOn(): Promise<boolean> {
  const state = await bubbleState()
  return state?.localTranscription === true
}

/**
 * What the composer's mic should do for this take: stay on the host, or use the phone's model and
 * the sentence to say when it can't (no model chosen, or no plugin on this device).
 */
export async function localTakeSetup(
  bridge: LocalModelBridge = liveLocalModelBridge,
  switchedOn: () => Promise<boolean> = localTranscriptionOn,
): Promise<{ local: boolean; problem?: string }> {
  if (!(await switchedOn())) return { local: false }
  if (!bridge.available()) return { local: true, problem: "Local transcription isn’t available here." }
  const state = await bridge.state()
  if (!chosenModelId(state)) return { local: true, problem: "Choose a transcription model first." }
  return { local: true }
}

export class LocalTake {
  private readonly bridge: LocalModelBridge
  private readonly onLevels?: (levels: number[]) => void
  private stream?: MediaStream
  private audio?: AudioContext
  private source?: MediaStreamAudioSourceNode
  private processor?: ScriptProcessorNode
  private resampler?: Resampler
  private pieces: Piece[] = []
  private chunks: Float32Array[] = []
  private held = 0
  private levels = Array<number>(BARS).fill(0)
  private work: Promise<void> = Promise.resolve()
  private stopped = false

  constructor(bridge: LocalModelBridge, onLevels?: (levels: number[]) => void) {
    this.bridge = bridge
    this.onLevels = onLevels
  }

  /** Asks for the mic and starts listening; throws when the mic can't be had. */
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    let audio: AudioContext
    try {
      audio = new AudioContext({ sampleRate: LOCAL_RATE })
    } catch {
      audio = new AudioContext()
    }
    await audio.resume().catch(() => {})
    this.audio = audio
    this.resampler = resamplerFor(audio.sampleRate)
    const source = audio.createMediaStreamSource(this.stream)
    const processor = audio.createScriptProcessor(4096, 1, 1)
    processor.onaudioprocess = (event) => this.take(event.inputBuffer.getChannelData(0))
    source.connect(processor)
    processor.connect(audio.destination)
    this.source = source
    this.processor = processor
  }

  /** One chunk of the mic: resampled to 16 kHz, metered for the bars, cut into a piece at 20 s. */
  private take(chunk: Float32Array) {
    if (this.stopped || !this.resampler) return
    const samples = resample(chunk, this.resampler)
    if (!samples.length) return
    if (!prefersReducedMotion()) {
      let sum = 0
      for (const one of samples) sum += one * one
      const level = Math.min(1, Math.sqrt(sum / samples.length) * 5)
      this.levels = [...this.levels.slice(1), level]
      this.onLevels?.(this.levels)
    }
    this.chunks.push(samples)
    this.held += samples.length
    if (this.held >= LOCAL_PIECE_SAMPLES) this.cut()
  }

  /** Joins the chunks held into a piece and starts transcribing it in the background. */
  private cut() {
    if (!this.held) return
    const samples = new Float32Array(this.held)
    let at = 0
    for (const chunk of this.chunks) {
      samples.set(chunk, at)
      at += chunk.length
    }
    this.chunks = []
    this.held = 0
    const piece: Piece = { samples }
    this.pieces.push(piece)
    this.work = this.work.then(() => this.ask(piece).catch(() => {}))
  }

  private async ask(piece: Piece) {
    if (piece.text !== undefined) return
    const answer = await this.bridge.transcribe(base64Of(wavBytes(piece.samples)))
    piece.text = typeof answer?.text === "string" ? answer.text : ""
  }

  private async stopCapture() {
    if (this.processor) this.processor.onaudioprocess = null
    this.processor?.disconnect()
    this.source?.disconnect()
    for (const track of this.stream?.getTracks() ?? []) track.stop()
    void this.audio?.close().catch(() => {})
    this.processor = undefined
    this.source = undefined
    this.audio = undefined
    this.stopped = true
  }

  /** Stops and answers the words; a piece that failed is asked for again here (that is Retry). */
  async finish(): Promise<string> {
    if (!this.stopped) {
      await this.stopCapture()
      this.cut()
    }
    await this.work
    for (const piece of this.pieces) {
      if (piece.text !== undefined) continue
      await this.ask(piece)
    }
    return this.pieces
      .map((piece) => (piece.text ?? "").trim())
      .filter(Boolean)
      .join(" ")
  }

  /** Stops and drops the take, nothing sent to a host. */
  async cancel() {
    await this.stopCapture()
    this.chunks = []
    this.held = 0
    this.pieces = []
  }
}
