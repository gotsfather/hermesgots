/**
 * One bot's chat, talking to its host: reads the newest page of the transcript, joins a run that is
 * still going, sends a message as a run and follows its events, stops it, and asks a failed one
 * again. The protocol and the thread's state are today's (`api.ts`, `state.ts`); this is the lean
 * loop around them the new app draws from. Nothing here is React: a screen subscribes.
 */
import { createChat, newestChat, touchChat } from "@/lib/chats"
import type { Unsent } from "@/lib/db"
import { retryText } from "@/lib/retry-message"
import { TODO_TOOLS } from "@/lib/tool-preview"
import { randomId } from "@/lib/utils"
import { spoken } from "@/lib/words"

import {
  followRun,
  HostAway,
  HostRefused,
  readAgents,
  readLiveRun,
  readNewest,
  readPage,
  readSessionFailure,
  readTodos,
  readTranscript,
  RunGone,
  RunStalled,
  startRun,
  stopRun,
  type Connection,
} from "./api"
import { DELEGATE, type Agent } from "./agents"
import type { Turn } from "./fold"
import { originOf, PAGE } from "./pages"
import { sendOf, startSend } from "./sends"
import type { SessionTodos } from "./todos"
import { initial, reduce, threadTurns, type ThreadEvent, type ThreadState } from "./state"

/** What a screen draws from: the thread, and what this page knows beside it. */
export interface ChatSnapshot {
  thread: ThreadState
  turns: Turn[]
  /** A run is being followed or started: the composer stops rather than sends. */
  busy: boolean
  /** Older rows are being read in above. */
  older: boolean
  /** Turns you stopped, by their place in the thread (`origin` plus their index in `turns`). */
  stopped: ReadonlySet<number>
  /** The place of the first of `turns`, which moves as older turns are read in above it. */
  origin: number
  /** The host could not be reached on the last try. */
  away: boolean
  todos?: Pick<SessionTodos, "items" | "progress">
}

/** A send the host never took, in today's words (`app/src/lib/format.ts`). */
const NOT_TAKEN = "This host didn't take the message."
/** A run whose stream broke off with no words of its own. */
const LOST = "The host didn't answer."
/** When the plugin is asked for the to-do list again after a todo call: Hermes writes it late. */
const TODO_READS = [1500, 5000]
/** How soon the helpers are read after a `delegate_task` call starts or ends. */
const AGENTS_SOON = 800
/** How often the helpers are read again while one of them is still at work. */
const AGENTS_AGAIN = 4000

export class ChatDriver {
  private snap: ChatSnapshot
  private listeners = new Set<() => void>()
  private alive = new AbortController()
  private following?: string
  private starting = false
  private session?: string
  private chatId?: string
  private todoTimers: number[] = []
  private agentsTimer?: number
  /** Stop was pressed while the send was still on its way: settled once the run's id is known. */
  private stopWanted?: (stopped: boolean) => void

  private readonly profileId: string
  private readonly connection: Connection

  constructor(profileId: string, connection: Connection) {
    this.profileId = profileId
    this.connection = connection
    this.snap = this.snapshotOf(initial, {})
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  get = () => this.snap

  private snapshotOf(thread: ThreadState, patch: Partial<ChatSnapshot>): ChatSnapshot {
    const base = this.snap ?? {
      older: false,
      stopped: new Set<number>(),
      origin: 0,
      away: false,
    }
    const next = { ...base, ...patch, thread }
    const same = thread === base.thread && base.turns
    const turns = same ? base.turns : threadTurns(thread)
    // A turn keeps its place when older ones land above it, so its row ids and stop mark hold.
    const origin = same
      ? next.origin
      : originOf({ turns: base.turns ?? [], origin: next.origin }, turns)
    return {
      ...next,
      turns,
      origin,
      busy: thread.running || Boolean(this.following) || this.starting,
    }
  }

  private set(patch: Partial<ChatSnapshot>) {
    this.snap = this.snapshotOf(this.snap.thread, patch)
    for (const listener of this.listeners) listener()
  }

  private apply = (event: ThreadEvent) => {
    this.snap = this.snapshotOf(reduce(this.snap.thread, event), {})
    for (const listener of this.listeners) listener()
  }

  /** Opens the bot's newest chat: its rows, and the run still going in it, if one is. */
  async open() {
    this.alive = new AbortController()
    const { signal } = this.alive
    const chat = await newestChat(this.profileId)
    if (signal.aborted) return
    if (!chat) return this.apply({ type: "transcript", rows: [], more: false })
    this.chatId = chat.id
    this.session = chat.hermesSessionId
    // A send this device started from a page that closed may still be on its way: its run is the one
    // to follow, since the host has no sign of it yet. Either way it is asked beside the rows.
    const live = sendOf(this.session) ?? readLiveRun(this.connection, this.session, signal)
    try {
      const read = await readNewest(this.connection, this.session, signal)
      if (signal.aborted) return
      this.apply({ type: "transcript", rows: read.rows, more: read.more, joined: read.joined })
      this.set({ away: false })
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof HostAway) {
        this.set({ away: true })
        this.apply({ type: "read-failed" })
      } else this.apply({ type: "failed", error: spoken(error, "Couldn't read this chat.") })
      return
    }
    void this.readBeside()
    void this.readFailure()
    const run = await live
    if (run && !signal.aborted && !this.following) {
      this.apply({ type: "attach", run })
      void this.follow(run)
    }
  }

  /** Lets go of the host: a page that leaves follows nothing. */
  close() {
    this.alive.abort()
    for (const timer of this.todoTimers) window.clearTimeout(timer)
    this.todoTimers = []
    window.clearTimeout(this.agentsTimer)
    this.agentsTimer = undefined
    this.stopWanted?.(false)
    this.stopWanted = undefined
  }

  /** Reads the page of rows above the ones held, when the chat has more. */
  async readOlder() {
    const session = this.session
    if (!session || !this.snap.thread.partial || this.snap.older) return
    const { signal } = this.alive
    this.set({ older: true })
    try {
      const rows = await readPage(this.connection, session, this.snap.thread.rows.length, signal)
      if (signal.aborted) return
      this.apply({ type: "older", rows, last: rows.length < PAGE })
    } catch {
      if (!signal.aborted) this.apply({ type: "read-failed" })
    } finally {
      if (!signal.aborted) this.set({ older: false })
    }
  }

  /**
   * Sends a message as a turn. One that doesn't reach the host stays in the thread as not sent, so
   * nothing has to be typed twice; `resend` is that row, sent again.
   */
  async send(text: string, { resend, retry = false }: { resend?: Unsent; retry?: boolean } = {}) {
    const words = text.trim()
    if (!words || this.snap.busy) return
    const id = resend?.id ?? randomId()
    const at = resend?.at ?? Date.now()
    this.starting = true
    const drawn = {
      type: "sent" as const,
      send: id,
      user: retry ? "" : words,
      ...(retry ? { retry: true } : {}),
      at,
    }
    if (!resend) this.apply(drawn)
    else this.set({})
    let run: string
    let settle: ((run?: string) => void) | undefined
    try {
      const session = await this.ensureSession()
      settle = startSend(session)
      run = await startRun(this.connection, session, retry ? retryText(words) : words, id)
      settle(run)
    } catch (error) {
      settle?.()
      this.starting = false
      // Nothing reached the host, so a stop pressed meanwhile has nothing left to stop.
      this.stopWanted?.(true)
      this.stopWanted = undefined
      if (this.alive.signal.aborted) return
      this.set({ away: error instanceof HostAway })
      this.apply({
        type: "unsent",
        row: { id, text: words, at, attachments: [] },
        error:
          error instanceof HostAway
            ? NOT_TAKEN
            : error instanceof HostRefused
              ? error.message || NOT_TAKEN
              : spoken(error, NOT_TAKEN),
      })
      return
    }
    this.starting = false
    if (resend) this.apply({ ...drawn, replaces: resend.id })
    this.set({ away: false })
    if (this.chatId) touchChat(this.chatId).catch(() => undefined)
    if (this.alive.signal.aborted) return
    void this.follow(run)
    const wanted = this.stopWanted
    this.stopWanted = undefined
    if (wanted) wanted(await this.stopRun(run))
  }

  /** Asks a failed turn again, as today's retry does: the same request, said to be a retry. */
  retry(request: string) {
    return this.send(request, { retry: true })
  }

  /** Takes a message that didn't go out of the thread. */
  remove(id: string) {
    this.apply({ type: "cancelled", id })
  }

  /** Stops the run at work. The turn keeps what it wrote, and the next message starts fresh. */
  async stop(): Promise<boolean> {
    const run = this.following ?? this.snap.thread.run
    // The send is still on its way: the run it starts is stopped as soon as the host names it.
    if (!run && this.starting) {
      this.stopWanted?.(true)
      return new Promise((resolve) => (this.stopWanted = resolve))
    }
    if (!run) return false
    return this.stopRun(run)
  }

  private async stopRun(run: string): Promise<boolean> {
    const place = this.snap.origin + this.snap.turns.length - 1
    // The turn is drawn stopped only once the host has let go of the run.
    const mark = () => {
      if (this.snap.turns.length) this.set({ stopped: new Set([...this.snap.stopped, place]) })
    }
    try {
      await stopRun(this.connection, run)
      mark()
      return true
    } catch (error) {
      // A run the host already let go of is stopped all the same.
      if (!(error instanceof RunGone)) return false
      mark()
      return true
    }
  }

  private async ensureSession(): Promise<string> {
    if (this.session) return this.session
    const chat = await createChat(this.profileId)
    this.chatId = chat.id
    this.session = chat.hermesSessionId
    return this.session
  }

  private async follow(run: string) {
    const session = this.session
    if (!session) return
    const { signal } = this.alive
    this.following = run
    this.set({})
    try {
      await followRun(
        this.connection,
        run,
        (event) => {
          this.apply({ type: "run", event, at: Date.now() })
          if (event.event === "tool.completed" && TODO_TOOLS.has(event.tool ?? ""))
            this.readTodosSoon()
          // A helper set to work, or done with: its card says so without waiting for the turn's end.
          if (
            (event.event === "tool.started" || event.event === "tool.completed") &&
            event.tool === DELEGATE
          )
            this.readAgentsSoon(AGENTS_SOON)
        },
        signal,
      )
    } catch (error) {
      if (signal.aborted) return
      const quiet =
        error instanceof RunGone || error instanceof RunStalled || error instanceof TypeError
      if (!quiet) this.apply({ type: "failed", error: spoken(error, LOST) })
    } finally {
      if (!signal.aborted) this.apply({ type: "ended" })
    }
    if (signal.aborted) return
    // Whatever the stream said, the host's transcript is what the turn was. The chat stays busy until
    // it lands, so a message sent meanwhile isn't wiped by the read of the turn before it.
    try {
      const rows = await readTranscript(this.connection, session, signal)
      if (!signal.aborted) this.apply({ type: "transcript", rows, final: true, more: false })
    } catch {
      if (!signal.aborted) this.apply({ type: "read-failed" })
    } finally {
      if (this.following === run) this.following = undefined
      if (!signal.aborted) this.set({})
    }
    if (signal.aborted) return
    void this.readBeside()
    void this.readFailure()
  }

  /** The host's own words for a run that failed, which the transcript's notice doesn't carry. */
  private async readFailure() {
    const session = this.session
    if (!session) return
    const { signal } = this.alive
    const failure = await readSessionFailure(this.connection, session, signal)
    if (failure && !signal.aborted) this.apply({ type: "host-failure", ...failure })
  }

  /**
   * Asks for the to-do list again a little after a todo call, since Hermes writes the row the plugin
   * reads only after the tool round; a burst of calls asks once, after the last.
   */
  private readTodosSoon() {
    for (const timer of this.todoTimers) window.clearTimeout(timer)
    this.todoTimers = TODO_READS.map((ms) => window.setTimeout(() => void this.readList(), ms))
  }

  private async readList() {
    const session = this.session
    if (!session) return
    const { signal } = this.alive
    const todos = await readTodos(this.connection, session, signal)
    if (!signal.aborted && todos !== undefined) this.set({ todos: todos ?? undefined })
  }

  /** Reads the helpers after `ms`; a read already waiting stands for this one. */
  private readAgentsSoon(ms: number) {
    if (this.agentsTimer !== undefined || this.alive.signal.aborted) return
    this.agentsTimer = window.setTimeout(() => {
      this.agentsTimer = undefined
      void this.readHelpers()
    }, ms)
  }

  private async readHelpers() {
    const session = this.session
    if (!session) return
    const { signal } = this.alive
    const agents = await readAgents(this.connection, session, signal)
    if (!signal.aborted && agents) this.landAgents(agents)
  }

  /** Draws the helpers, and reads them again while one is still at work, so its card moves on. */
  private landAgents(agents: Agent[]) {
    this.apply({ type: "agents", agents })
    if (agents.some((agent) => agent.status === "running")) this.readAgentsSoon(AGENTS_AGAIN)
  }

  /** The helpers the chat set to work, and its to-do list, which the plugin keeps. */
  private async readBeside() {
    const session = this.session
    if (!session) return
    const { signal } = this.alive
    const [agents, todos] = await Promise.all([
      readAgents(this.connection, session, signal),
      readTodos(this.connection, session, signal),
    ])
    if (signal.aborted) return
    if (agents) this.landAgents(agents)
    if (todos !== undefined) this.set({ todos: todos ?? undefined })
  }
}
