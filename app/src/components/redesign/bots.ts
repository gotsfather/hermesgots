/**
 * The bots the redesign's stories are drawn with: the canvas's twenty, each with its Coin. Hermes,
 * Scout, Courier, Atlas, Ledger and Chef wear the Coins the icon page gave them; the rest take the
 * page's other Coins in order, so no two of the twenty look alike.
 *
 * `presence` is what the host already reports for a bot: a live run (`busy`), a run waiting on the
 * reader (`waiting`), a failed last run (`stuck`), nothing (`idle`), or a host that is away.
 */
import type { CoinSpec, FaceState } from "./coin"

export type Presence = "idle" | "busy" | "waiting" | "stuck" | "offline"

export interface Bot extends CoinSpec {
  id: string
  name: string
  host: string
  presence: Presence
}

const bot = (
  id: string,
  name: string,
  host: string,
  presence: Presence,
  [hue, tone, glyph, lobes, phase]: [number, 0 | 1, number, number, number],
): Bot => ({ id, name, host, presence, hue, tone, glyph, lobes, phase })

export const BOTS: Bot[] = [
  bot("hermes", "Hermes", "Home server", "busy", [150, 0, 22, 9, 0.86]),
  bot("scout", "Scout", "Laptop", "waiting", [288, 0, 5, 5, 0.13]),
  bot("courier", "Courier", "Laptop", "idle", [0, 0, 13, 9, 0.82]),
  bot("tutor", "Tutor", "Laptop", "idle", [120, 0, 11, 9, 0.7]),
  bot("ledger", "Ledger", "Home server", "idle", [80, 0, 1, 9, 0.67]),
  bot("atlas", "Atlas", "Laptop", "idle", [178, 0, 2, 5, 0.83]),
  bot("chef", "Chef", "Home server", "waiting", [50, 0, 18, 5, 0.08]),
  bot("homelab", "Homelab", "Home server", "busy", [205, 0, 17, 6, 0.42]),
  bot("lens", "Lens", "Laptop", "idle", [235, 0, 15, 5, 0.59]),
  bot("scribe", "Scribe", "Home server", "idle", [338, 0, 20, 6, 0.79]),
  bot("coder", "Coder", "Home server", "busy", [312, 0, 21, 9, 0.79]),
  bot("sentry", "Sentry", "Home server", "stuck", [262, 0, 14, 9, 0.56]),
  bot("diary", "Diary", "Laptop", "idle", [0, 1, 0, 6, 0.21]),
  bot("planner", "Planner", "Home server", "idle", [312, 1, 12, 7, 0.53]),
  bot("inbox", "Inbox", "Home server", "waiting", [338, 1, 3, 6, 0.49]),
  bot("builder", "Builder", "Home server", "idle", [50, 1, 19, 6, 0.21]),
  bot("critic", "Critic", "Laptop", "idle", [178, 1, 23, 9, 0.14]),
  bot("garage", "Garage", "Home server", "idle", [205, 1, 9, 8, 0.99]),
  bot("helper", "Helper", "Laptop", "idle", [80, 1, 6, 5, 0.75]),
  bot("nightowl", "Night owl", "Laptop", "offline", [120, 1, 8, 9, 0.96]),
]

export const botById = (id: string): Bot => BOTS.find((b) => b.id === id) ?? BOTS[0]

/** The first three, as the three bot frames draw them: Hermes, Scout and Courier. */
export const THREE = BOTS.slice(0, 3)

/** A bot's second line in Roster, in the words the app already uses for each state. */
export const PRESENCE_WORDS: Record<Presence, string> = {
  busy: "Working on 2 threads",
  waiting: "Waiting on you",
  stuck: "Last run failed",
  idle: "Online",
  offline: "Offline, last seen 2 hr. ago",
}

/** The words a face is read out with, after its name. */
export const FACE_WORDS: Record<Presence, string> = {
  busy: "working",
  waiting: "needs you",
  stuck: "last run failed",
  idle: "ready",
  offline: "offline",
}

/** The other bots that wait on the reader or failed: the blue count on the face. */
export const needYou = (bots: Bot[], current: string) =>
  bots.filter((b) => b.id !== current && (b.presence === "waiting" || b.presence === "stuck"))

/** The cue a bot's face wears: a failed run is told by its red dot, so the face stays still. */
export const faceState = (bot: Bot): FaceState => (bot.presence === "stuck" ? "idle" : bot.presence)
