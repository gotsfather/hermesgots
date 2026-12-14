/**
 * The app's menus, drawn by `PickMenu` — the one control that opens the app's one pick surface
 * (ADR 0237): a pill below or above the button it was opened from, the search a long list carries, the
 * full-width box a form field holds, the rows under headings where a list must say what tells them
 * apart, and the row that picks none of them.
 *
 * Every story draws the component the screens draw, so a story cannot drift from what it describes:
 * the width decides the surface, and a phone's viewport draws the bottom sheet instead of the menu.
 * The laptop's width is pinned where the menu is what the story is about; the phone's and the
 * tablet's, where the sheet is.
 */
import { useState, type ReactNode } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { FolderGit2Icon, MessageCircleIcon, UsersIcon } from "lucide-react"

import { PickMenu } from "@/components/pick-menu"
import { cn } from "@/lib/utils"

const meta = {
  title: "Components/PickMenu",
  parameters: { layout: "fullscreen" },
  globals: { viewport: { value: "desktop", isRotated: false } },
} satisfies Meta

export default meta
type Story = StoryObj

type Choice = { id: string; label: string; leading?: ReactNode }

/** What a start screen's two pills pick between: the chat itself, then the bot's projects. */
const CHOICES: Choice[] = [
  { id: "chat", label: "Chat", leading: <MessageCircleIcon /> },
  { id: "maze", label: "Maze", leading: <FolderGit2Icon /> },
  { id: "home", label: "Smart Home", leading: <FolderGit2Icon /> },
]

/** Six more, so the list is past the length that earns a search of its own. */
const MANY: Choice[] = [
  ...CHOICES,
  { id: "atlas", label: "Atlas", leading: <FolderGit2Icon /> },
  { id: "beacon", label: "Beacon", leading: <FolderGit2Icon /> },
  { id: "citadel", label: "Citadel", leading: <FolderGit2Icon /> },
  { id: "dune", label: "Dune", leading: <FolderGit2Icon /> },
]

/** Two hosts' bots, both called Hermes — what a list heads by host once two serve them (ADR 0258). */
const HOSTED: { label?: string; options: Choice[] }[] = [
  { label: "first", options: [{ id: "first", label: "Hermes", leading: <MessageCircleIcon /> }] },
  { label: "second", options: [{ id: "second", label: "Hermes", leading: <UsersIcon /> }] },
  { options: [{ id: "studio", label: "Studio", leading: <FolderGit2Icon /> }] },
]

/** A pick on a page, drawn the way the story's state says: above, below, or as a form's field. */
function Menu({
  side = "bottom",
  variant = "pill",
  options,
  groups,
  name = "Start with",
  placeholder,
  clear,
  loading,
  empty,
  disabled,
  selected,
  open = true,
}: {
  side?: "top" | "bottom"
  variant?: "pill" | "field"
  options?: Choice[]
  groups?: { label?: string; options: Choice[] }[]
  name?: string
  placeholder?: string
  clear?: { label: string }
  loading?: boolean
  empty?: string
  disabled?: boolean
  selected?: string
  /** Whether the story draws the list open, which is the picture its name is about. */
  open?: boolean
}) {
  const rows = options ?? groups?.flatMap((group) => group.options) ?? []
  const [pick, setPick] = useState<string | undefined>(selected ?? rows[0]?.id)
  const chosen = rows.find((option) => option.id === pick)
  return (
    <div
      className={cn(
        "flex h-dvh flex-col p-4",
        side === "bottom" ? "justify-start" : "justify-end",
        variant === "field" && "w-full max-w-sm",
      )}
    >
      <PickMenu
        name={name}
        variant={variant}
        value={chosen?.label}
        {...(placeholder ? { placeholder } : {})}
        {...(chosen?.leading ? { leading: chosen.leading } : {})}
        {...(options ? { options } : {})}
        {...(groups ? { groups } : {})}
        {...(selected ? { selected } : {})}
        {...(clear ? { clear: { ...clear, onPick: () => setPick(undefined) } } : {})}
        {...(loading === undefined ? {} : { loading })}
        {...(empty ? { empty } : {})}
        {...(disabled === undefined ? {} : { disabled })}
        side={side}
        // A story is about the surface: it stands open, as a press would leave it.
        {...(open ? { initialOpen: true } : {})}
        onPick={setPick}
      />
    </div>
  )
}

/** A menu opening below the button that opened it, as one standing at a screen's top does. */
export const MenuBelow: Story = {
  render: () => <Menu side="bottom" options={CHOICES} />,
}

/** A menu opening above its button: the shape a pill above a composer opens, since it sits at the
 * foot of the screen and has nowhere below to go. */
export const MenuAbove: Story = {
  render: () => <Menu side="top" options={CHOICES} />,
}

/** The search is the list's own rule: past six rows a reader is looking one row up rather than
 * reading them all, so the field stands over the list. */
export const MenuWithSearch: Story = {
  render: () => <Menu side="top" options={MANY} />,
}

/** The box a form field holds: full width, the field's own border, and a chevron where a text input
 * would have nothing — New project's Bot and Meetings' bot are this shape (ADR 0258). */
export const Field: Story = {
  render: () => <Menu variant="field" options={CHOICES} />,
}

/** A field that has picked nothing yet: its placeholder says what it is for, muted as a text field's
 * is, and the control still speaks the words it reads. */
export const FieldWithPlaceholder: Story = {
  render: () => (
    <Menu
      variant="field"
      name="Bot"
      placeholder="All bots"
      options={CHOICES}
      clear={{ label: "All bots" }}
    />
  ),
}

/** One heading per host where two hosts serve the rows (ADR 0258), the rows themselves bare, and the
 * row that picks none of them above every group. */
export const Grouped: Story = {
  render: () => (
    <Menu side="top" name="Bot" groups={HOSTED} clear={{ label: "All bots" }} selected="first" />
  ),
}

/** The list is still being read: the surface says so rather than drawing an empty list. */
export const Loading: Story = {
  render: () => <Menu loading />,
}

/** A list with nothing in it says what to do about it, not that it is empty. */
export const Empty: Story = {
  render: () => <Menu empty="No bots yet." />,
}

/** A control with nothing to pick yet stands disabled, and says so to a screen reader. */
export const Disabled: Story = {
  render: () => <Menu disabled open={false} />,
}

/** At a phone's width the same pick is the bottom sheet, whatever shape opened it. */
export const PhoneField: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
  render: () => <Menu variant="field" options={CHOICES} />,
}

/** The pill at a phone's width, opened as the sheet a reader picks from on the way to a chat. */
export const PhonePill: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
  render: () => <Menu side="top" name="New room" options={CHOICES} />,
}

/** A tablet's width: still the sheet, with the room a longer list wants. */
export const TabletPill: Story = {
  globals: { viewport: { value: "tablet", isRotated: false } },
  render: () => <Menu side="top" name="Bot" options={MANY} />,
}
