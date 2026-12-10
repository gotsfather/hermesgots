/**
 * The lane a press keeps: the list that stands beside what it opens, as the tag its address carries.
 *
 * A chat is one address for every screen, so which list stands beside one is the **record's** to say
 * (ADR 0115) — a chat the bot lists opens beside the Chat list, a project session beside Code's. A
 * screen that is a list's own item is the exception: Home's tree, the Projects list and a bot's own
 * list each stand beside what they open, and the press says so, so the item lands in the pane beside
 * the list the reader came from rather than the list whose record happens to hold it (ADR 0236).
 *
 * The tag travels with the state a press hands over, and a screen that hands a thread on — a first
 * message, a room's `first` turn — keeps the lane alone, so the tree, the list or the bot's chats stay
 * beside the thread rather than falling back to Code's.
 */
export interface Lane {
  /** Home's tree (`/`). */
  home?: true
  /** The Projects list (`/projects`). */
  projects?: true
  /** A bot's own list, by the bot whose chats it holds (`/b/<bot>/sidechats`). */
  bot?: string
  /**
   * Code's own list, as the hint a row's press carries so the pane holds while the record is read:
   * whether a session belongs to Code is the record's to say, and the address is read a commit before
   * it answers. Code's list stands under the new UX whatever the record turns out to be — and where no
   * bot's list stands, which is why a press that names a bot carries both.
   */
  code?: true
}

/** Home's tree, as its presses carry it. */
export const HOME_STATE: Lane = { home: true }

/** The Projects list, as a project's press carries it on to the sessions it opens. */
export const PROJECTS_STATE: Lane = { projects: true }

/**
 * A bot's own list, as the press that opens one of its screens carries it: the bot it holds, and
 * Code's hint beside it, so a session opened where no bot's list stands still holds Code's pane from
 * its first commit rather than drawing the item full width and narrowing when the record lands.
 */
export const botLane = (bot: string): Lane => ({ bot, code: true })

/**
 * The lane an address's state names, or nothing where it names none: what a screen hands on when it
 * opens something of its own, so the list the reader came from is the one that stays. The `code` hint
 * stays with the press that carried it — it is a pane held while a row loads, not a lane a screen
 * opens something beside.
 */
export function laneState(state: unknown): Lane | undefined {
  const held = state as Lane | null
  if (!held) return undefined
  const lane: Lane = {}
  if (held.home) lane.home = true
  if (held.projects) lane.projects = true
  if (held.bot) lane.bot = held.bot
  return Object.keys(lane).length ? lane : undefined
}
