/**
 * Dictation into the composer: the mic records a take, cut into pieces of up to 25 seconds (each a
 * file of its own, so the host can hear it as it arrives), and stopping it confirms the take. The
 * host hears the pieces and answers the words only at the confirm (the plugin's `dictation`).
 */
import {
  cancelTake,
  confirmTake,
  HostSaid,
  uploadPiece,
  warmDictation,
  type Connection,
} from "./api"
import { randomId } from "@/lib/utils"

/** A piece's longest run: today's app's own cap. */
const PIECE_MS = 25_000

const TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]

export class Take {
  private readonly id = `take-${randomId()}`
  private stream?: MediaStream
  private recorder?: MediaRecorder
  private cut?: ReturnType<typeof setTimeout>
  private pieces: { clip: Blob; ms: number }[] = []
  private uploads: Promise<boolean>[] = []
  /** The first sentence the host gave for a piece it refused, kept to say why the take failed. */
  private refused?: HostSaid
  private started = 0
  private stopping = false
  private readonly connection: Connection

  /** How long the host says a confirm may take, from its `info`. */
  private readonly waitMs?: number

  constructor(connection: Connection, waitMs?: number) {
    this.connection = connection
    this.waitMs = waitMs
  }

  /** Asks for the mic and starts recording; throws when the mic can't be had. */
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    void warmDictation(this.connection)
    this.next()
  }

  private next() {
    const stream = this.stream
    if (!stream) return
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported?.(type))
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const chunks: Blob[] = []
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data)
    recorder.onstop = () => {
      const ms = Date.now() - this.started
      if (chunks.length) {
        const clip = new Blob(chunks, { type: recorder.mimeType || chunks[0].type })
        const index = this.pieces.push({ clip, ms }) - 1
        this.uploads.push(this.send(index))
      }
      if (!this.stopping) this.next()
    }
    this.recorder = recorder
    this.started = Date.now()
    recorder.start()
    this.cut = setTimeout(() => recorder.state === "recording" && recorder.stop(), PIECE_MS)
  }

  private send(index: number) {
    const { clip, ms } = this.pieces[index]
    return uploadPiece(this.connection, this.id, index, clip, ms).then(
      () => true,
      (error: unknown) => {
        if (error instanceof HostSaid) this.refused ??= error
        return false
      },
    )
  }

  private async end() {
    this.stopping = true
    clearTimeout(this.cut)
    const recorder = this.recorder
    if (recorder && recorder.state !== "inactive") {
      await new Promise<void>((done) => {
        recorder.addEventListener("stop", () => done(), { once: true })
        recorder.stop()
      })
    }
    for (const track of this.stream?.getTracks() ?? []) track.stop()
  }

  /** Stops and answers the words; throws with the host's own sentence where it gives one. */
  async finish(): Promise<string> {
    await this.end()
    await Promise.all(this.uploads)
    if (!this.pieces.length) return ""
    let answer = await confirmTake(this.connection, this.id, this.pieces.length, this.waitMs)
    if ("missing" in answer) {
      // Sent once more, as the host asks, with each piece's own length; a second miss fails the take.
      await Promise.all(
        answer.missing.flatMap((index) => (this.pieces[index] ? [this.send(index)] : [])),
      )
      answer = await confirmTake(this.connection, this.id, this.pieces.length, this.waitMs)
      if ("missing" in answer)
        throw this.refused ?? new Error("Some of what you said didn’t reach the host.")
    }
    return answer.text.trim()
  }

  /** Stops and drops the take, on this device and the host. */
  async cancel() {
    await this.end()
    void cancelTake(this.connection, this.id)
  }
}
