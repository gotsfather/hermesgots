/**
 * The sidebar's type, in the two sizes it is drawn at: standing at the app's edge, and in the drawer a
 * phone reads the app's menu through, which draws every word one and a half times as large (the
 * reader's ask: on a phone the menu is the whole of the app's navigation and it read small).
 *
 * Only the type grows. A row's mark, its dot, its controls and the drawer's own width keep the sizes
 * they have; a later pass can carry the increase to them.
 *
 * One table rather than a class beside each use: three components draw this type — the resting list,
 * a row's name and the mode that arranges them — and a size changed in two of them is a sidebar drawn
 * at three sizes.
 */

/** Which of the two sizes the sidebar is drawn at: standing at the app's edge, or in a phone's drawer. */
export type SidebarScale = "dock" | "drawer"

export interface SidebarType {
  /** The app's own name at the list's head. */
  heading: string
  /** A row's name, and the heading over a section of rows. */
  label: string
  /** The line under a row's name: an age, a bot's state, what a session waits for. */
  line: string
  /** The count a section's heading wears. */
  count: string
  /** How tall one line of a row stands, before the air its padding adds. */
  row: string
}

export const SIDEBAR_TYPE: Record<SidebarScale, SidebarType> = {
  // Today's sizes, which every width above a phone keeps.
  dock: {
    heading: "text-xl",
    label: "text-sm",
    line: "text-xs",
    count: "text-xs leading-5",
    row: "min-h-11",
  },
  // One and a half times each of the dock's: 30px at the head, 21px a name, 18px the line under it,
  // and a 66px row for the 30px line to stand in. A row of two lines grows by what it holds.
  drawer: {
    heading: "text-[1.875rem] leading-[2.625rem]",
    label: "text-[1.3125rem] leading-[1.875rem]",
    line: "text-[1.125rem] leading-[1.5rem]",
    count: "text-[1.125rem] leading-[1.875rem]",
    row: "min-h-16.5",
  },
}
