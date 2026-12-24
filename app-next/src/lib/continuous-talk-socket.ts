/** Ephemeral-token realtime audio transports for the configured Hermes live voice engine.
 * No vendor API key is read by this client. Only completed, unique handoffs reach Hermes.
 */
import type { HostConnection } from "./plugin-info"
import { openRealtime, type LiveGrant, type TalkMode } from "./continuous-talk-api"
import type { RealtimeHooks } from "./continuous-talk-realtime"
import { base64Of, LOCAL_RATE, resample, resamplerFor, wavBytes } from "@/chat-next/local-audio"

type SocketMode = Exclude<TalkMode, "gpt-live" | "chained">
type Frame = Record<string, unknown>
const rec = (v: unknown): Frame => (v && typeof v === "object" ? (v as Frame) : {})
const str = (v: unknown) => (typeof v === "string" ? v : "")
const objects = (v: unknown) => (Array.isArray(v) ? v.map(rec) : [])
const hosts: Record<SocketMode, string> = {
  "grok-live": "api.x.ai",
  "gemini-live": "generativelanguage.googleapis.com",
  "elevenlabs-live": "api.elevenlabs.io",
}
export function socketUrl(mode: SocketMode, grant: LiveGrant): string {
  const url = new URL(mode === "gemini-live" ? (grant.ws_url ?? "") : (grant.url ?? ""))
  if (url.protocol !== "wss:" || url.hostname !== hosts[mode] || url.username || url.password)
    throw new Error("The live voice endpoint is not a supported secure vendor address.")
  if (!grant.token) throw new Error("No short-lived live voice credential was issued.")
  if (mode === "gemini-live") url.searchParams.set("access_token", grant.token)
  return url.toString()
}
const message = (role: string, text: string) => ({
  type: "conversation.item.create",
  item: { type: "message", role, content: [{ type: "input_text", text }] },
})
const tag = (text: string) =>
  `<system>${text.replace(/<(\/?)(system)>/gi, "<$1system\u200b>")}</system>`

export class SocketTalk {
  private socket?: WebSocket
  private context?: AudioContext
  private source?: MediaStreamAudioSourceNode
  private processor?: ScriptProcessorNode
  private audio = new Set<AudioBufferSourceNode>()
  private playHead = 0
  private muted = false
  private closed = false
  private ready = false
  private seen = new Set<string>()
  private pendingCalls = new Map<string, Frame>()
  private cancelled = new Set<string>()
  private held = new Map<string, ReturnType<typeof setTimeout>>()
  private keepalive?: ReturnType<typeof setInterval>
  private user = ""
  private assistant = ""
  private host: HostConnection
  private session: string
  private mode: SocketMode
  private stream: MediaStream
  private hooks: RealtimeHooks
  constructor(
    host: HostConnection,
    session: string,
    mode: SocketMode,
    stream: MediaStream,
    hooks: RealtimeHooks,
  ) {
    this.host = host
    this.session = session
    this.mode = mode
    this.stream = stream
    this.hooks = hooks
  }
  async start() {
    const grant = await openRealtime(this.host, this.session, "")
    if (this.closed) return
    if (grant.engine !== this.mode) throw new Error("The voice provider changed during call setup.")
    const url = socketUrl(this.mode, grant),
      token = grant.token!
    const protocols =
      this.mode === "grok-live"
        ? [`xai-client-secret.${token}`]
        : this.mode === "elevenlabs-live"
          ? ["realtime", `openai-insecure-api-key.${token}`]
          : undefined
    const socket = new WebSocket(url, protocols)
    this.socket = socket
    socket.binaryType = "arraybuffer"
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The live voice setup timed out.")), 15000)
      socket.onopen = () => {
        if (this.closed) return
        this.send(
          this.mode === "gemini-live"
            ? {
                setup: {
                  model: grant.model?.startsWith("models/") ? grant.model : `models/${grant.model}`,
                },
              }
            : (grant.session_update ?? {}),
        )
      }
      socket.onmessage = (event) => {
        let frame: Frame
        try {
          frame = rec(
            JSON.parse(
              typeof event.data === "string" ? event.data : new TextDecoder().decode(event.data),
            ),
          )
        } catch {
          return
        }
        if (!this.ready && (frame.setupComplete || frame.type === "session.updated")) {
          this.ready = true
          clearTimeout(timer)
          resolve()
          return
        }
        if (frame.error || frame.type === "error") {
          clearTimeout(timer)
          const message = "The live voice provider reported an error."
          if (!this.ready) reject(new Error(message))
          else this.hooks.error(message)
          return
        }
        if (this.ready) this.event(frame)
      }
      socket.onerror = () => {
        clearTimeout(timer)
        if (!this.ready) reject(new Error("The live voice could not connect."))
        else if (!this.closed) this.hooks.error("The live connection was lost.")
      }
      socket.onclose = () => {
        clearTimeout(timer)
        if (!this.ready) reject(new Error("The live voice closed during setup."))
        else if (!this.closed) this.hooks.error("The live voice connection ended.")
      }
    })
    if (this.closed) return
    const context = new AudioContext()
    this.context = context
    const rate = this.mode === "elevenlabs-live" ? 24000 : LOCAL_RATE
    const converter = resamplerFor(context.sampleRate)
    converter.ratio = context.sampleRate / rate
    const source = context.createMediaStreamSource(this.stream)
    this.source = source
    const processor = context.createScriptProcessor(4096, 1, 1)
    this.processor = processor
    processor.onaudioprocess = (e) => {
      if (this.closed || this.muted || !this.ready) return
      if (socket.bufferedAmount > 1024 * 1024) {
        this.hooks.error("The live voice connection could not keep up.")
        return
      }
      const part = resample(e.inputBuffer.getChannelData(0), converter)
      this.hooks.level?.(
        Math.min(
          1,
          Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / Math.max(1, part.length)) * 6,
        ),
      )
      const data = base64Of(wavBytes(part, rate).slice(44))
      this.send(
        this.mode === "gemini-live"
          ? { realtimeInput: { audio: { data, mimeType: `audio/pcm;rate=${rate}` } } }
          : { type: "input_audio_buffer.append", audio: data },
      )
    }
    source.connect(processor)
    processor.connect(context.destination)
    await context.resume()
    if (this.mode === "elevenlabs-live")
      this.keepalive = setInterval(
        () => this.send({ type: "input_audio_buffer.append", audio: "" }),
        45000,
      )
    if (grant.greeting) this.say(null, grant.greeting)
  }
  private send(frame: Frame) {
    if (!this.closed && this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify(frame))
  }
  private event(frame: Frame) {
    const type = str(frame.type)
    if (this.mode === "gemini-live") {
      const cancellation = rec(frame.toolCallCancellation)
      for (const id of Array.isArray(cancellation.ids) ? cancellation.ids : []) {
        const key = str(id)
        this.cancelled.add(key)
        clearTimeout(this.held.get(key))
        this.held.delete(key)
      }
      for (const call of objects(rec(frame.toolCall).functionCalls)) {
        const id = str(call.id)
        if (!id || this.seen.has(id) || this.cancelled.has(id)) continue
        this.held.set(
          id,
          setTimeout(() => {
            this.held.delete(id)
            if (!this.cancelled.has(id)) this.handoff(call, id, true)
          }, 350),
        )
      }
      const c = rec(frame.serverContent)
      if (c.interrupted) this.flushAudio()
      const input = str(rec(c.inputTranscription).text)
      if (input) {
        this.user += input
        this.assistant = ""
        this.hooks.caption("You", this.user)
      }
      const output = str(rec(c.outputTranscription).text)
      if (output) {
        this.assistant += output
        this.hooks.caption("Bot", this.assistant)
      }
      for (const part of objects(rec(c.modelTurn).parts)) {
        const data = rec(part.inlineData)
        if (str(data.mimeType).startsWith("audio/pcm")) this.play(str(data.data))
      }
      if (c.turnComplete) {
        this.user = ""
        this.assistant = ""
      }
      return
    }
    if (type === "input_audio_buffer.speech_started") {
      this.flushAudio()
      this.user = ""
      this.assistant = ""
    }
    if (type === "response.audio.delta" || type === "response.output_audio.delta")
      this.play(str(frame.delta))
    if (type === "conversation.item.input_audio_transcription.completed") {
      this.user = str(frame.transcript)
      this.hooks.caption("You", this.user)
    }
    if (
      type === "response.audio_transcript.delta" ||
      type === "response.output_audio_transcript.delta"
    ) {
      this.assistant += str(frame.delta)
      this.hooks.caption("Bot", this.assistant)
    }
    if (type === "response.function_call_arguments.done" && str(frame.call_id)) {
      if (this.pendingCalls.size >= 64)
        this.pendingCalls.delete(this.pendingCalls.keys().next().value!)
      this.pendingCalls.set(str(frame.call_id), frame)
    }
    // Never dispatch an arguments-done event alone: the response may subsequently be interrupted.
    const item = rec(frame.item)
    if (
      type === "response.output_item.done" &&
      item.type === "function_call" &&
      item.status === "completed"
    )
      this.handoff(
        { ...this.pendingCalls.get(str(item.call_id)), ...item },
        str(item.call_id),
        false,
      )
    if (type === "response.done") {
      const response = rec(frame.response)
      if (response.status === "completed")
        for (const output of objects(response.output)) {
          if (output.type === "function_call" && ["completed", ""].includes(str(output.status)))
            this.handoff(
              { ...this.pendingCalls.get(str(output.call_id)), ...output },
              str(output.call_id),
              false,
            )
        }
    }
  }
  private handoff(call: Frame, id: string, gemini: boolean) {
    if (!id || this.closed || this.seen.has(id) || this.cancelled.has(id)) return
    this.seen.add(id)
    this.pendingCalls.delete(id)
    let args: Frame
    try {
      args = rec(typeof call.arguments === "string" ? JSON.parse(call.arguments) : call.args)
    } catch {
      args = {}
    }
    const name = str(call.name)
    const request =
      name === "ask_hermes" ? str(args.request) : name === "steer_hermes" ? str(args.message) : ""
    // A vendor cancellation must not cancel unrelated sessions. Direct users to the existing session control.
    const text = request.trim()
    const result = text
      ? { status: "submitted_to_conversation" }
      : {
          error:
            "Open the specific background session to stop it; other work is not cancelled by the call.",
        }
    if (gemini)
      this.send({
        toolResponse: { functionResponses: [{ id, name, response: result, scheduling: "SILENT" }] },
      })
    else
      this.send({
        type: "conversation.item.create",
        item: { call_id: id, output: JSON.stringify(result), type: "function_call_output" },
      })
    if (text) this.hooks.request(text, id)
  }
  private play(data: string) {
    if (!data || this.closed || !this.context || data.length > 4_000_000) return
    const raw = atob(data),
      n = Math.floor(raw.length / 2)
    if (!n) return
    const ctx = this.context,
      buffer = ctx.createBuffer(1, n, 24000),
      samples = buffer.getChannelData(0)
    for (let i = 0; i < n; i++) {
      let sample = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8)
      if (sample & 0x8000) sample -= 65536
      samples[i] = sample / 32768
    }
    this.hooks.level?.(
      Math.min(1, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) * 6),
    )
    if (this.playHead - ctx.currentTime > 15) {
      this.flushAudio()
      return
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    const at = Math.max(ctx.currentTime + 0.02, this.playHead)
    this.playHead = at + buffer.duration
    this.audio.add(source)
    this.hooks.speaking(true)
    source.onended = () => {
      this.audio.delete(source)
      if (!this.audio.size) this.hooks.speaking(false)
    }
    source.start(at)
  }
  private flushAudio() {
    for (const source of this.audio) {
      source.onended = null
      try {
        source.stop()
      } catch {}
    }
    this.audio.clear()
    this.playHead = 0
    this.hooks.speaking(false)
  }
  say(_id: string | null, text: string) {
    this.assistant = ""
    const said = text.slice(0, 6000)
    if (this.mode === "gemini-live")
      this.send({
        realtimeInput: { text: `Say this to the user, word for word, then stop: ${said}` },
      })
    else if (this.mode === "grok-live")
      this.send({
        type: "conversation.item.create",
        item: {
          type: "force_message",
          role: "assistant",
          interruptible: true,
          content: [{ type: "output_text", text: said }],
        },
      })
    else {
      this.send(message("user", tag(`Say this to the user now, word for word, then stop: ${said}`)))
      this.send({ type: "response.create" })
    }
  }
  mute(muted: boolean) {
    this.muted = muted
    for (const track of this.stream.getAudioTracks()) track.enabled = !muted
    if (muted && this.mode === "gemini-live") this.send({ realtimeInput: { audioStreamEnd: true } })
  }
  close() {
    this.closed = true
    clearInterval(this.keepalive)
    for (const timer of this.held.values()) clearTimeout(timer)
    this.held.clear()
    if (this.processor) this.processor.onaudioprocess = null
    this.processor?.disconnect()
    this.source?.disconnect()
    this.socket?.close()
    this.flushAudio()
    void this.context?.close().catch(() => {})
    this.stream.getTracks().forEach((t) => t.stop())
  }
}
