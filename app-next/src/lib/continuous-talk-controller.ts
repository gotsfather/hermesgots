import {
  followRun,
  readDictation,
  speak,
  type Connection,
  type DictationReady,
} from "@/chat-next/api"
import type { TalkJob, TalkLine, TalkSignal } from "@/components/continuous-talk"
import type { HostConnection } from "./plugin-info"
import { randomId } from "./utils"
import { ContinuousCapture, PcmUtterance } from "./continuous-talk-audio"
import {
  endTalk,
  openTalk,
  talkCapability,
  talkRunState,
  talkTurn,
  talkWork,
  type TalkSession,
} from "./continuous-talk-api"
import { SocketTalk } from "./continuous-talk-socket"
import { RealtimeTalk } from "./continuous-talk-realtime"

export interface TalkSnapshot {
  signal: TalkSignal
  elapsed: string
  modeLabel: string
  caption: string
  lines: TalkLine[]
  jobs: TalkJob[]
  levels: number[]
  detail?: string
}
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Continuous Talk could not continue."
const terminal = new Set(["completed", "failed", "cancelled", "interrupted"])
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** One call, pinned to one authenticated profile even when the user changes Places or bots.
 * Foreground media is owned here; independent task execution is always owned by the host. */
export class TalkController {
  private snapshot: TalkSnapshot = {
    signal: "connecting",
    elapsed: "00:00",
    modeLabel: "Continuous Talk",
    caption: "",
    lines: [],
    jobs: [],
    levels: Array(35).fill(0),
  }
  private listeners = new Set<() => void>()
  private aborter = new AbortController()
  private session?: TalkSession
  private stream?: MediaStream
  private capture?: ContinuousCapture
  private realtime?: RealtimeTalk | SocketTalk
  private speech?: PcmUtterance
  private finishing = new Set<PcmUtterance>()
  private processing = false
  private pending: { text: string; delegation: string | null }[] = []
  private muted = false
  private stopped = false
  private clock?: ReturnType<typeof setInterval>
  private workTimer?: ReturnType<typeof setInterval>
  private started = 0
  private playback?: HTMLAudioElement
  private playbackUrl?: string
  private stopPlayback?: () => void
  private foregroundWait?: TalkJob
  private workRows: TalkJob[] = []
  private workReading = false
  private connection: Connection
  private callId = randomId()
  private openRequested = false
  private host: HostConnection
  private botId: string
  constructor(host: HostConnection, botId: string) {
    this.host = host
    this.botId = botId
    this.connection = { server: host.baseUrl, key: host.apiKey }
  }
  get = () => this.snapshot
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  private patch(patch: Partial<TalkSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((fn) => fn())
  }
  private state(signal: TalkSignal, detail?: string) {
    if (this.stopped) return
    this.patch({ signal: this.muted ? "muted" : signal, detail })
  }
  private append(who: TalkLine["who"], text: string) {
    this.patch({ lines: [...this.snapshot.lines, { who, text }].slice(-150), caption: text })
  }
  private liveCaption(who: TalkLine["who"], text: string) {
    if (this.stopped || !text.trim()) return
    const lines = [...this.snapshot.lines]
    const last = lines.at(-1)
    if (last?.who === who && text.startsWith(last.text)) lines[lines.length - 1] = { who, text }
    else if (!last || last.who !== who || last.text !== text) lines.push({ who, text })
    this.patch({ lines: lines.slice(-150), caption: text })
  }
  private jobs() {
    this.patch({ jobs: [...(this.foregroundWait ? [this.foregroundWait] : []), ...this.workRows] })
  }
  async start() {
    try {
      const capability = await talkCapability(this.host)
      if (this.stopped) return
      if (!capability.ready)
        throw new Error(capability.reason || "Continuous Talk is unavailable on this host.")
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("Microphone access is unavailable on this device.")
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      if (this.stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      this.openRequested = true
      const opened = await openTalk(this.host, this.botId, this.callId)
      if (this.stopped) {
        void endTalk(this.host, opened.session_id).catch(() => {})
        return
      }
      this.session = opened
      this.started = Date.now()
      this.clock = setInterval(() => {
        const s = Math.floor((Date.now() - this.started) / 1000)
        this.patch({
          elapsed: `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`,
        })
      }, 1000)
      this.workTimer = setInterval(() => void this.refreshWork(), 2500)
      if (opened.mode !== "chained") {
        this.patch({
          modeLabel: {
            "gpt-live": "GPT-Live",
            "grok-live": "Grok Voice",
            "gemini-live": "Gemini Live",
            "elevenlabs-live": "ElevenLabs Realtime",
          }[opened.mode],
        })
        const hooks = {
          request: (text: string, id: string) => this.submit(text, id),
          caption: (who: "You" | "Bot", text: string) => this.liveCaption(who, text),
          speaking: (yes: boolean) =>
            this.state(yes ? "speaking" : this.processing ? "thinking" : "listening"),
          error: (message: string) => this.fail(message),
          level: (value: number) => {
            if (!this.stopped && !this.muted)
              this.patch({ levels: [...this.snapshot.levels.slice(1), value] })
          },
        }
        const real =
          opened.mode === "gpt-live"
            ? new RealtimeTalk(this.host, opened.session_id, stream, hooks)
            : new SocketTalk(this.host, opened.session_id, opened.mode, stream, hooks)
        this.realtime = real
        await real.start()
      } else {
        const ready = await readDictation(this.connection, this.aborter.signal)
        if (this.stopped) return
        if (!ready.ready) throw new Error(ready.reason || "Speech-to-text is not available.")
        this.patch({
          modeLabel: "Voice chat",
          ...(opened.configured_mode && opened.configured_mode !== "chained"
            ? { detail: "Using host speech-to-text and spoken replies" }
            : {}),
        })
        await this.startCapture(stream, ready)
      }
      this.state("listening")
      void this.refreshWork()
    } catch (error) {
      if (!this.stopped) this.fail(errorText(error))
    }
  }
  private async startCapture(stream: MediaStream, ready: DictationReady) {
    const capture = new ContinuousCapture(stream, {
      begin: () => {
        if (this.stopped || this.muted) return
        // Barge in on playback; the bot's separately admitted work keeps running.
        this.clearPlayback()
        this.state("listening")
        this.speech = new PcmUtterance(
          this.connection,
          ready,
          (text) => {
            if (!this.stopped && !this.muted) this.patch({ caption: text })
          },
          !this.finishing.size,
        )
      },
      samples: (part) => this.speech?.push(part),
      end: () => {
        const utterance = this.speech
        this.speech = undefined
        if (!utterance) return
        this.finishing.add(utterance)
        this.state("thinking", "Hearing what you said")
        void utterance
          .finish()
          .then((text) => {
            if (!this.stopped && !this.muted && text.trim()) this.submit(text, null)
            else if (!this.processing) this.state("listening")
          })
          .catch((error) => {
            if (!this.stopped) this.state("listening", errorText(error))
          })
          .finally(() => this.finishing.delete(utterance))
      },
      cancel: () => {
        this.cancelSpeech()
      },
      level: (level) => {
        if (!this.stopped && !this.muted)
          this.patch({ levels: [...this.snapshot.levels.slice(1), level] })
      },
    })
    this.capture = capture
    await capture.start()
    if (this.stopped) capture.close()
  }
  private cancelSpeech() {
    const turn = this.speech
    this.speech = undefined
    if (turn) {
      this.finishing.add(turn)
      void turn.cancel().finally(() => this.finishing.delete(turn))
    }
  }
  private async refreshWork() {
    if (!this.session || this.stopped || this.workReading) return
    this.workReading = true
    try {
      const data = await talkWork(this.host, this.session.session_id)
      if (this.stopped) return
      this.workRows = Array.isArray(data.work) ? data.work : []
      this.jobs()
    } catch {
      if (!this.stopped) {
        this.workRows = this.workRows.map((job) => ({ ...job, status: "unknown" }))
        this.jobs()
      }
    } finally {
      this.workReading = false
    }
  }
  private submit(text: string, delegation: string | null) {
    if (this.stopped || this.muted || !this.session || !text.trim()) return
    if (this.pending.length >= 6) {
      this.state("listening", "Too many requests are waiting. Try again shortly.")
      return
    }
    if (
      !this.realtime ||
      !this.snapshot.lines
        .slice(-5)
        .some((line) => line.who === "You" && line.text.trim() === text.trim())
    )
      this.append("You", text)
    this.pending.push({ text, delegation })
    void this.drain()
  }
  private async drain() {
    if (this.processing || this.stopped) return
    this.processing = true
    try {
      while (!this.stopped && this.pending.length) {
        const { text, delegation } = this.pending.shift()!
        this.state("thinking")
        try {
          const reply = await this.run(text)
          if (this.stopped) return
          if (reply.trim()) {
            if (this.realtime) this.realtime.say(delegation, reply)
            else {
              this.append("Bot", reply)
              if (!this.muted && !this.speech) await this.play(reply)
            }
          }
        } catch (error) {
          if (!this.stopped) {
            const message = errorText(error)
            this.append("Bot", message)
            this.realtime?.say(delegation, message)
            this.state("listening", message)
          }
        }
        await this.refreshWork()
      }
    } finally {
      this.processing = false
      if (!this.stopped) this.state("listening")
    }
  }
  private waitJob() {
    if (!this.session) return
    this.foregroundWait = {
      id: this.session.chat_id,
      kind: "chat",
      session_id: this.session.session_id,
      title: "Continuous Talk",
      status: "needs_you",
    }
    this.jobs()
    this.state("thinking", "Open the conversation to answer the request")
  }
  private async run(text: string) {
    const session = this.session!
    const started = await talkTurn(this.host, session.session_id, text, randomId())
    if (!started.run_id) throw new Error("The host did not start your request.")
    let output = "",
      done = false,
      failed = false
    try {
      await followRun(
        this.connection,
        started.run_id,
        (event) => {
          if (event.event === "message.delta") output += event.delta ?? ""
          if (event.event === "approval.request" || event.event === "clarify.request")
            this.waitJob()
          if (event.event.endsWith(".settled")) {
            this.foregroundWait = undefined
            this.jobs()
          }
          if (event.event === "run.completed") {
            done = true
            output = event.output ?? output
          }
          if (["run.failed", "run.cancelled", "run.interrupted"].includes(event.event)) {
            done = true
            failed = true
          }
        },
        this.aborter.signal,
      )
    } catch (error) {
      if (this.stopped) throw error
      this.state("reconnecting", "Checking the ongoing voice turn")
    }
    // Stream loss is not completion. Follow the exact accepted run, never submit the request again.
    while (!done && !this.stopped) {
      const current = await talkRunState(this.host, started.run_id, this.aborter.signal)
      if (current.pending_controls?.length || current.approval || current.clarify) this.waitJob()
      else if (this.foregroundWait) {
        this.foregroundWait = undefined
        this.jobs()
      }
      if (terminal.has(current.status)) {
        done = true
        failed = current.status !== "completed"
        output = current.output ?? output
        break
      }
      await delay(1200)
    }
    this.foregroundWait = undefined
    this.jobs()
    if (failed)
      throw new Error("That request stopped before it finished. Open the conversation for details.")
    return output
  }
  private async play(text: string) {
    if (this.stopped || this.muted) return
    const signal = this.aborter.signal
    try {
      // The host's own TTS and its maximum per request; no client provider keys.
      const pieces: string[] = []
      for (let offset = 0; offset < text.length; offset += 3000)
        pieces.push(text.slice(offset, offset + 3000))
      for (const piece of pieces) {
        if (this.stopped || this.muted || this.speech) return
        const media = await speak(this.connection, piece, signal)
        if (this.stopped || this.muted || this.speech) return
        const audio = new Audio()
        this.playback = audio
        this.playbackUrl = URL.createObjectURL(media)
        audio.src = this.playbackUrl
        this.state("speaking")
        await new Promise<void>((resolve, reject) => {
          this.stopPlayback = resolve
          audio.onended = () => resolve()
          audio.onerror = () => reject(new Error("Your device could not play the reply."))
          void audio.play().catch(reject)
        })
        const interrupted = this.playback !== audio
        this.clearPlayback()
        if (interrupted || this.speech) return
      }
    } catch (error) {
      this.clearPlayback()
      if (!this.stopped) this.state("listening", errorText(error))
    }
  }
  private clearPlayback() {
    const stop = this.stopPlayback
    this.stopPlayback = undefined
    if (this.playback) {
      this.playback.pause()
      this.playback.src = ""
      this.playback = undefined
    }
    if (this.playbackUrl) URL.revokeObjectURL(this.playbackUrl)
    this.playbackUrl = undefined
    stop?.()
  }
  mute() {
    if (this.stopped || this.snapshot.signal === "connecting") return
    this.muted = !this.muted
    if (this.muted) {
      this.cancelSpeech()
      for (const turn of this.finishing) turn.cancel()
    }
    this.capture?.mute(this.muted)
    this.realtime?.mute(this.muted)
    this.patch({ signal: this.muted ? "muted" : this.processing ? "thinking" : "listening" })
  }
  private fail(detail: string) {
    this.close("error", detail)
  }
  end() {
    this.close("ended")
  }
  private close(signal: "ended" | "error", detail?: string) {
    if (this.stopped) return
    this.stopped = true
    this.aborter.abort()
    clearInterval(this.clock)
    clearInterval(this.workTimer)
    this.speech?.cancel()
    for (const turn of this.finishing) turn.cancel()
    this.pending = []
    this.capture?.close()
    this.realtime?.close()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.clearPlayback()
    if (this.session || this.openRequested)
      void endTalk(this.host, this.session?.session_id ?? `gots-${this.callId}`).catch(() => {})
    this.patch({ signal, detail })
  }
}
