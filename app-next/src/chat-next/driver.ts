/**
 * One bot's chat, talking to its host: reads the newest page of the transcript, joins a run that is
 * still going, sends a message as a run and follows its events, stops it, and asks a failed one
 * again. The protocol and the thread's state are today's (`api.ts`, `state.ts`); this is the lean
 * loop around them the new app draws from. Nothing here is React: a screen subscribes.
 */
import { createChat, newestChat, touchChat } from "@/lib/chats"
import { clarifyUnwire } from "@/lib/clarify"
import type { Todo, TodoProgress, Unsent } from "@/lib/db"
import { retryText } from "@/lib/retry-message"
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
  readRun,
  readTranscript,
  respond,
  RunGone,
  RunStalled,
  startRun,
  stopRun,
  type Connection,
} from "./api"
import type { Turn } from "./fold"
import { PAGE } from "./pages"
import type { AnswerMark } from "./rows"
import {
  initial,
  reduce,
  threadTurns,
  type ThreadEvent,
  type ThreadState,
  type Waiting,
} from "./state"
import { readTodos } from "./todos"

/** What a screen draws from: the thread, and what this page knows beside it. */
export interface ChatSnapshot {
  thread: ThreadState
  turns: Turn[]
  /** A run is being followed or started: the composer stops rather than sends. */
  busy: boolean
  /** Older rows are being read in above. */
  older: boolean
  /** Turns you stopped, by their place in the thread. */
  stopped: ReadonlySet<number>
  /** The host could not be reached on the last try. */
  away: boolean
  todos?: { items: Todo[]; progress?: TodoProgress }
  /** What you answered the bot's prompts with on this page, under the turn that asked. */
  answers: AnswerNote[]
}

/** The quiet line a prompt's answer leaves in the log: "You allowed it once". */
export type AnswerNote = AnswerMark

/** What a host said when nothing answered a send: today's words. */
const NOT_TAKEN = "The host didn't answer."

export class ChatDriver {
  private snap: ChatSnapshot
  private listeners = new Set<() => void>()
  private alive = new AbortController()
  private following?: string
  private starting = false
  private session?: string
  private chatId?: string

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
      away: false,
      answers: [],
    }
    const next = { ...base, ...patch, thread }
    return {
      ...next,
      turns: thread === base.thread && base.turns ? base.turns : threadTurns(thread),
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
    const run = await readLiveRun(this.connection, this.session, signal)
    if (run && !signal.aborted && !this.following) {
      this.apply({ type: "attach", run })
      void this.follow(run)
      // A host sends a prompt only to whoever follows at the time: one raised before this page
      // joined is read off the run itself.
      const waiting = await readRun(this.connection, run, signal)
      if (waiting && !signal.aborted) this.apply({ type: "waiting", waiting })
    }
  }

  /** Lets go of the host: a page that leaves follows nothing. */
  close() {
    this.alive.abort()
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
    try {
      const session = await this.ensureSession()
      run = await startRun(this.connection, session, retry ? retryText(words) : words, id)
    } catch (error) {
      this.starting = false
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
    if (this.chatId) void touchChat(this.chatId)
    if (!this.alive.signal.aborted) void this.follow(run)
  }

  /** Asks a failed turn again, as today's retry does: the same request, said to be a retry. */
  retry(request: string) {
    return this.send(request, { retry: true })
  }

  /**
   * Answers what the run waits on: an approval's choice, or a question's answer as Hermes takes it
   * (`clarifyWire`). `note` is the line the log keeps of it. False when the host didn't take it.
   */
  async answer(
    waiting: Waiting,
    value: string,
    note: Omit<AnswerNote, "turn" | "at">,
  ): Promise<boolean> {
    try {
      await respond(this.connection, waiting, value)
    } catch (error) {
      if (error instanceof RunGone) this.apply({ type: "gone", run: waiting.run })
      return false
    }
    const answer =
      waiting.kind === "question"
        ? {
            question: waiting.question,
            choicesOffered: waiting.choices.length ? waiting.choices : null,
            value: clarifyUnwire(value, waiting.multiSelect),
          }
        : undefined
    this.apply({ type: "answered", promptId: waiting.promptId, ...(answer ? { answer } : {}) })
    const turn = Math.max(0, this.snap.turns.length - 1)
    const at = this.snap.turns[turn]?.at
    this.set({
      answers: [...this.snap.answers, { ...note, turn, ...(at !== undefined ? { at } : {}) }],
    })
    return true
  }

  /** Takes a message that didn't go out of the thread. */
  remove(id: string) {
    this.apply({ type: "cancelled", id })
  }

  /** Stops the run at work. The turn keeps what it wrote, and the next message starts fresh. */
  async stop(): Promise<boolean> {
    const run = this.following ?? this.snap.thread.run
    if (!run) return false
    const at = this.snap.turns.length - 1
    if (at >= 0) this.set({ stopped: new Set([...this.snap.stopped, at]) })
    try {
      await stopRun(this.connection, run)
      return true
    } catch (error) {
      // A run the host already let go of is stopped all the same.
      return error instanceof RunGone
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
          if (event.event === "tool.completed" && /todo/.test(event.tool ?? ""))
            void this.readBeside()
        },
        signal,
      )
    } catch (error) {
      if (signal.aborted) return
      const quiet =
        error instanceof RunGone || error instanceof RunStalled || error instanceof TypeError
      if (!quiet) this.apply({ type: "failed", error: spoken(error, NOT_TAKEN) })
    } finally {
      if (this.following === run) this.following = undefined
      if (!signal.aborted) this.apply({ type: "ended" })
    }
    if (signal.aborted) return
    // Whatever the stream said, the host's transcript is what the turn was.
    try {
      const rows = await readTranscript(this.connection, session, signal)
      if (!signal.aborted) this.apply({ type: "transcript", rows, final: true, more: false })
    } catch {
      if (!signal.aborted) this.apply({ type: "read-failed" })
    }
    void this.readBeside()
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
    if (agents) this.apply({ type: "agents", agents })
    if (todos !== undefined) this.set({ todos: todos ?? undefined })
  }
}
