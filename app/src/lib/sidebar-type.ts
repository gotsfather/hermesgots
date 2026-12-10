/**
 * The sidebar's type, in the two sizes it is drawn at: standing at the app's edge, and in the drawer a
 * phone reads the app's menu through, which draws every word twice as large (the reader's ask: on a
 * phone the menu is the whole of the app's navigation and it read small).
 *
 * Only the type doubles. A row's mark, its dot, its controls and the drawer's own width keep the sizes
 * they have; a later pass can carry the doubling to them.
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
  // Today's sizes: 24px at the head, 14px a name, 12px the line under it, and a row 44px tall.
  dock: {
    heading: "text-xl",
    label: "text-sm",
    line: "text-xs",
    count: "text-xs leading-5",
    row: "min-h-11",
  },
  // Twice each of them. A single-line row takes 72px — the line's own 40px and 16px of air over and
  // under it — while a row of two lines grows by what it holds.
  drawer: {
    heading: "text-[2.5rem] leading-[3.5rem]",
    label: "text-[1.75rem] leading-[2.5rem]",
    line: "text-2xl",
    count: "text-2xl leading-9",
    row: "min-h-18",
  },
}
