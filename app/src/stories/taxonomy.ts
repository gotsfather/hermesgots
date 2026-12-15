/**
 * Storybook's sidebar as a design system's own layers — Foundations, Atoms, Molecules — and the app's
 * own pieces above a single component, under one root of their own.
 *
 * An atom draws one element with no parts: a button, a badge, a switch. A molecule composes atoms, or
 * draws a trigger and the surface it opens: a field is a label and a control, a sheet is a trigger and
 * a panel. A story that is not one component — a screen, a thread's states, the bot gallery, the Charm
 * page — is neither, so it sits under `App` rather than stretching the word "molecule" to hold it.
 *
 * The sidebar's order is `.storybook/preview.tsx`'s `storySort`, which Storybook reads out of the
 * source and so cannot import from here; `scripts/test-storybook-taxonomy.mjs` holds the two together.
 */
export type Section = "Foundations" | "Atoms" | "Molecules" | "App" | "Redesign"

/**
 * The redesign's own ladder, under `Redesign`: the round of design boards built as components beside
 * the app's, so they can be compared before any of it replaces a screen. It keeps the same layers,
 * with `Screens` in place of `App` because each story there is one frame of a board.
 */
export const REDESIGN_TIERS = ["Foundation", "Atoms", "Molecules", "Screens"]

/**
 * The features `App` holds in the sidebar. Most are one story file (`app-chat`, `app-settings`); a
 * feature whose component states sit beside their component draws from a second one, as the chat's
 * thread does from `thread-states`. The sort draws them alphabetically, so this list is the set and
 * not the order.
 */
export const FEATURES = [
  "Bots",
  "Charm",
  "Chat",
  "Code",
  "Home",
  "Projects",
  "Research",
  "Routines",
  "Settings",
]

/** The tier each story file belongs to, by its file name without `.stories.tsx`. */
export const TIERS: Record<string, Section> = {
  // DESIGN.md's tokens, drawn: colour, type, radii, measures.
  foundations: "Foundations",

  // One element, no parts.
  badge: "Atoms",
  button: "Atoms",
  chip: "Atoms",
  input: "Atoms",
  loading: "Atoms",
  separator: "Atoms",
  switch: "Atoms",
  toggle: "Atoms",
  "unread-dot": "Atoms",

  // The atoms composed, or a trigger and the surface it opens.
  alert: "Molecules",
  "alert-dialog": "Molecules",
  banner: "Molecules",
  "bot-host-groups": "Molecules",
  card: "Molecules",
  "chat-header": "Molecules",
  collapsible: "Molecules",
  dialog: "Molecules",
  "dropdown-menu": "Molecules",
  field: "Molecules",
  "hover-card": "Molecules",
  "input-group": "Molecules",
  "item-list": "Molecules",
  message: "Molecules",
  "pick-menu": "Molecules",
  "pick-row": "Molecules",
  popover: "Molecules",
  popup: "Molecules",
  "search-field": "Molecules",
  segmented: "Molecules",
  select: "Molecules",
  "settings-chrome": "Molecules",
  sheet: "Molecules",
  tabs: "Molecules",
  tooltip: "Molecules",

  // The app's own pieces, above one component: a feature a file, and the states a feature's
  // components draw with it (`App/Chat/Thread`).
  "app-chat": "App",
  "app-code": "App",
  "app-home": "App",
  "app-projects": "App",
  "app-research": "App",
  "app-routines": "App",
  "app-settings": "App",
  bot: "App",
  "charm-sections": "App",
  "charm-update": "App",
  "thread-states": "App",

  // The redesign, under its own root: `Redesign/Foundation`, `Redesign/Atoms/…`,
  // `Redesign/Molecules/…` and `Redesign/Screens/…`, one screen file per design board.
  "redesign-foundation": "Redesign",
  "redesign-coin-face": "Redesign",
  "redesign-fact-tag": "Redesign",
  "redesign-float-button": "Redesign",
  "redesign-hold-ring": "Redesign",
  "redesign-status-marks": "Redesign",
  "redesign-chat-parts": "Redesign",
  "redesign-composer": "Redesign",
  "redesign-docked-cards": "Redesign",
  "redesign-header": "Redesign",
  "redesign-profile-parts": "Redesign",
  "redesign-roster": "Redesign",
  "redesign-sheets": "Redesign",
  "redesign-sidebar": "Redesign",
  "redesign-thread-row": "Redesign",
  "redesign-screen-chat": "Redesign",
  "redesign-screen-header": "Redesign",
  "redesign-screen-menu": "Redesign",
  "redesign-screen-profile": "Redesign",
  "redesign-screen-threads": "Redesign",
  "redesign-work-marks": "Redesign",
  "redesign-backstage": "Redesign",
  "redesign-project-parts": "Redesign",
  "redesign-code-parts": "Redesign",
  "redesign-routine-parts": "Redesign",
  "redesign-screen-projects": "Redesign",
  "redesign-screen-code": "Redesign",
  "redesign-screen-routines": "Redesign",
  "redesign-meeting-parts": "Redesign",
  "redesign-research-parts": "Redesign",
  "redesign-screen-meetings": "Redesign",
  "redesign-screen-research": "Redesign",
}
