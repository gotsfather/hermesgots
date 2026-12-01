import { useEffect } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { matchPath, useLocation } from "react-router"

import { botChatsPath, botMainPath } from "@/lib/bot-tabs"
import { useBotMain } from "@/lib/chat-rows"
import { listPathOf, useChatLayout } from "@/lib/chat-layout"
import { db } from "@/lib/db"
import { listsAsChat } from "@/lib/lists-as-chat"
import { useLarge, useXLarge } from "@/lib/media"
import { useSidebarCollapsed } from "@/lib/sidebar"

/**
 * Whether a list and what it opened fit side by side: the list pane is 412px and the item needs
 * about 520px more, so that's 1024px with the sidebar as a rail (a tablet in landscape) and 1280px
 * with it open (a laptop, where the sidebar is the third pane).
 */
export function useSplit() {
  const [collapsed] = useSidebarCollapsed()
  const large = useLarge()
  const xlarge = useXLarge()
  return collapsed ? large : xlarge
}

export interface FeaturePane {
  /**
   * Whether the list is narrowed to its lane with the item pane standing beside it — something open
   * there, or a list whose own screen says what a lane with nothing picked holds.
   */
  open: boolean
  /** The item open beside the list. */
  selected?: string
}

/**
 * Where there's room (`useSplit`), a feature's list stays on screen as a pane to the left of the
 * item it opened, the way a project stays beside its session: two panes on a tablet with the
 * sidebar as a rail, three with the sidebar open on a laptop. The feature's own screen is then the
 * item pane, never empty: the item opened last, else the top one, else a way to make one.
 */
function useFeaturePane(base: string): FeaturePane | undefined {
  const split = useSplit()
  const { pathname } = useLocation()
  if (!split) return undefined
  if (matchPath(base, pathname)) return { open: true }
  const id = matchPath(`${base}/:id/*`, pathname)?.params.id
  return id ? { open: true, selected: id } : undefined
}

export const useMeetingsPane = () => useFeaturePane("/meetings")
export const useResearchPane = () => useFeaturePane("/research")

/** A project is named by its bot and its id, so its pane's selection is both: `<bot>/<project>`. */
export function useProjectsPane(): FeaturePane | undefined {
  const split = useSplit()
  const { pathname } = useLocation()
  if (!split) return undefined
  if (matchPath("/projects", pathname)) return { open: true }
  const project = matchPath("/projects/:profileId/:projectId", pathname)?.params
  return project ? { open: true, selected: `${project.profileId}/${project.projectId}` } : undefined
}

/**
 * Code's list of every session stays beside the open session. A session is a chat (`/c/<id>`), so
 * whether one is open is read from its row; links from the list say so in `state.code`, so the
 * layout holds while the row loads.
 */
export function useCodePane(): FeaturePane | undefined {
  const split = useSplit()
  const { pathname, state } = useLocation()
  const chat = matchPath("/c/:id", pathname)?.params.id
  // Tagged with the id it's for, since a new id still sees the last answer for a moment.
  const read = useLiveQuery(
    async () => ({ chat, found: chat ? ((await db.conversations.get(chat)) ?? null) : null }),
    [chat],
  )
  if (!split) return undefined
  if (matchPath("/code", pathname)) return { open: true }
  if (!chat) return undefined
  const found = read?.chat === chat ? read.found : undefined
  const hint = Boolean((state as { code?: boolean } | null)?.code)
  return found?.projectId || (found === undefined && hint)
    ? { open: true, selected: chat }
    : undefined
}

/** The app's one list of chats' address: where its lane stands of its own. */
const CHATS_PATH = "/chat"

/**
 * The **Chat** list beside the chat it opened: the app's one list of every bot's chats and rooms
 * (G3), at `/chat`.
 *
 * At its own address the pair still stands — the lane holds the list and the item lane asks for a
 * chat, since this list is not a screen a chat opens over but the left half of the two — so `open`
 * is true there with nothing selected. A chat is one address for every screen (`/c/<id>`), so which
 * list one opens beside is its link's to say: this list's rows tag their press with `state.chats`,
 * as Code's links say `state.code`, and a chat opened from a bot's own list carries no such tag and
 * so keeps that list's lane. The record answers the question at the cutover; until then the tag is
 * the whole of the claim, which is why a bot's own list must be asked after this one.
 */
export function useChatsPane(): FeaturePane | undefined {
  const split = useSplit()
  const { pathname, state } = useLocation()
  if (!split) return undefined
  if (matchPath(CHATS_PATH, pathname)) return { open: true }
  const id = matchPath("/c/:id", pathname)?.params.id
  const from = (state as { chats?: boolean } | null)?.chats
  return id && from ? { open: true, selected: id } : undefined
}

/**
 * Which of a bot's lists of chats a lane holds: the new UX's **Side Chat List** at its own address
 * under the bot, or the flat layout's one list standing at the bot's own address.
 */
export type ChatList = "side-chats" | "bot-chats"

/**
 * A bot's list of chats beside the screen it opened: the list itself — which one it is, where it
 * stands and whose chats it holds — and the chat open in it.
 *
 * The lane names the **list**, not the bot the list happens to be of: a list is what stands beside a
 * chat and the address its way back lands on, so `screen` is the list's own address, read off the one
 * rule the routes build their lists from.
 */
export interface BotPane extends FeaturePane {
  /** The list standing in the lane. */
  list: ChatList
  /** The list's own screen: where a chat's way back lands, and the one screen the pair counts as. */
  screen: string
  /** The bot whose chats the list holds. */
  profileId: string
}

/**
 * A bot's own chats stay beside the chat they opened, the way Code's sessions stay beside theirs:
 * its own addresses (`/b/<bot>`, its list and the routines under it) keep the list's lane, and a chat
 * of that bot's (`/c/<id>`) opens it with the chat's row selected. A chat is read from its address's
 * row, and the list's own links say which bot they are for in `state.bot`, so the lane holds while
 * the row loads.
 *
 * Which list the lane holds is the layout's (ADR 0161), and this rule answers it rather than leaving
 * a caller to work it out: the new UX draws its **Side Chat List** at both of the bot's list
 * addresses, with the bot's **Main** selected beside it — open only where this device holds one, so a
 * bot whose Main is not known yet keeps its list standing whole rather than beside a blank — and the
 * flat layout draws its one list at the bot's address with no chat selected, since nothing stands
 * beside it. Its routines are a page of the bot's rather than a chat, so either list stands beside
 * them without a selected row.
 *
 * Everything the list draws is a row of it — the bot's chats, the rooms its roster seats and its
 * routines' runs — so each opens beside it; a project session is Code's and a canvas is its own
 * screen's, which is why neither answers here (ADR 0115). A room's record names its Host and not the
 * bot whose list it was picked from, so a room reads the state its row carries instead of its
 * record's owner: the list the reader was looking at is the one that stays.
 */
export function useBotChatsPane(): BotPane | undefined {
  const split = useSplit()
  const layout = useChatLayout()
  const { pathname, state } = useLocation()
  const id = matchPath("/c/:id", pathname)?.params.id
  // A bot's own screen, and everything the list opens over it: the splat matches the bare address
  // too, so one pattern answers every address under a bot.
  const own = matchPath("/b/:profileId/*", pathname)
  const profileId = own?.params.profileId ?? ""
  // The two addresses that draw the list itself, which is where Main is the item beside it. They are
  // read off the one place each is built, so a renamed address cannot leave Main unselected.
  const atList = Boolean(
    matchPath(botMainPath(":profileId"), pathname) ||
      matchPath(botChatsPath(":profileId"), pathname),
  )
  // Tagged with the id it ran for, since a new id still sees the last answer for a moment.
  const read = useLiveQuery(async () => {
    const found = id ? await db.conversations.get(id) : undefined
    return {
      id,
      listed: Boolean(found && listsAsChat(found)),
      room: Boolean(found?.room),
      profileId: found?.profileId,
    }
  }, [id])
  // Main, read only for the address whose item it is, and only where that address has an item lane:
  // the one read of it (`useBotMain`), which answers null for the empty id every other case passes.
  const main = useBotMain(own && atList && layout === "sides" ? profileId : "")
  if (!split || !layout) return undefined
  // The list this layout draws a bot's chats on. The lane is named by it — which list, and where it
  // stands — so nothing downstream has to ask the layout again.
  const list: ChatList = layout === "flat" ? "bot-chats" : "side-chats"
  const held = (bot: string, open: boolean, selected?: string): BotPane => ({
    list,
    screen: listPathOf(layout, bot),
    open,
    selected,
    profileId: bot,
  })
  if (own) {
    // The flat layout's bot address is its one list's screen: the lane holds the list and the item
    // lane says nothing is selected. The new UX draws the pair — the list in the lane and Main beside
    // it — and nothing stands there until Main is known, so the list is the screen, not half of one.
    if (layout === "flat" || !atList) return held(profileId, true)
    return main ? held(profileId, true, main) : held(profileId, false)
  }
  if (!id) return undefined
  const from = (state as { bot?: string } | null)?.bot
  const answered = read?.id === id ? read : undefined
  // The record is the authority for a chat; a room's record names its Host, so only a room takes
  // the bot it was picked from. A session or a canvas answers nothing, whatever the link claims.
  const profileIdOf = answered
    ? answered.listed
      ? answered.profileId
      : answered.room
        ? (from ?? answered.profileId)
        : undefined
    : from
  return profileIdOf ? held(profileIdOf, true, id) : undefined
}

/** The features whose item pane opens on the one opened last, per device. */
type Feature = "meetings" | "research" | "code" | "projects"

const lastKey = (feature: Feature) => `gots:last-${feature}`

/** Notes the item open in a feature, for its pane to open again. */
export function useRememberOpened(feature: Feature, id: string | undefined) {
  useEffect(() => {
    if (!id) return
    try {
      localStorage.setItem(lastKey(feature), id)
    } catch {
      // Storage can be blocked; the top item is the fallback.
    }
  }, [feature, id])
}

/** Which of `ids` (top first) a feature's item pane opens: the one opened last, else the top one. */
export function itemToOpen(feature: Feature, ids: string[]) {
  let last: string | null = null
  try {
    last = localStorage.getItem(lastKey(feature))
  } catch {
    // As above.
  }
  return last && ids.includes(last) ? last : ids[0]
}
