/**
 * A bot's chat screens, as the app draws them now that there is one layout: the bot's **Main** — the
 * chat its entry opens — and its **Side Chat List**, the one list of its other chats (ADR 0162).
 *
 * There is no layout switch and no second layout to name: the two rules below answer which screen may
 * lead nowhere and where the list stands, and every reader asks them rather than deciding for itself.
 */
import { botChatsPath } from "@/lib/bot-tabs"

/**
 * Whether a screen is a bot's **Main**.
 *
 * Main is the screen a bot opens on, with no list behind it, so everything only Main does (the list
 * control in the ring's place, a title that leads to the bot's settings page, no Edit sheet and no
 * usage sheet, no way back) belongs to it alone. One rule, asked by the bar and by the lead
 * (`chat-lead.tsx`), so the two cannot disagree about whether the screen in front of the reader is a
 * Main.
 */
export function drawsMain(main: boolean | undefined): boolean {
  return Boolean(main)
}

/**
 * The address a bot's **Side Chat List** stands on.
 *
 * One rule for every reader of the list's address — the pane that names the list standing in a lane,
 * the lead that steps back onto it, and the routines page that offers it — so the list cannot have one
 * address in one place and another somewhere else.
 */
export function listPathOf(bot: string): string {
  return botChatsPath(bot)
}
