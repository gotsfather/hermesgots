/**
 * The app's menus, drawn by `PickMenu` — the one control that opens the app's one pick surface
 * (ADR 0237): a pill below or above the button it was opened from, the search a long list carries,
 * and the full-width box a form field holds.
 *
 * Every story draws the component the screens draw, so a story cannot drift from what it describes:
 * the width decides the surface, and a phone's viewport draws the bottom sheet instead of the menu.
 * The stories pin the laptop's width, since the menu is what they are about.
 */
import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { FolderGit2Icon, MessageCircleIcon } from "lucide-react"

import { PickMenu } from "@/components/pick-menu"
import { cn } from "@/lib/utils"

const meta = {
  title: "Components/PickMenu",
  parameters: { layout: "fullscreen" },
  globals: { viewport: { value: "desktop", isRotated: false } },
} satisfies Meta

export default meta
type Story = StoryObj

/** What a start screen's two pills pick between: the chat itself, then the bot's projects. */
const CHOICES = [
  { id: "chat", label: "Chat", leading: <MessageCircleIcon /> },
  { id: "maze", label: "Maze", leading: <FolderGit2Icon /> },
  { id: "home", label: "Smart Home", leading: <FolderGit2Icon /> },
]

/** A pick on a page that opens above or below itself, as the same control does on both. */
function Menu({
  side,
  variant = "pill",
  options,
}: {
  side: "top" | "bottom"
  variant?: "pill" | "field"
  options: { id: string; label: string; leading?: React.ReactNode }[]
}) {
  const [pick, setPick] = useState(options[0].id)
  const chosen = options.find((option) => option.id === pick)
  return (
    <div
      className={cn(
        "flex h-dvh flex-col p-4",
        side === "bottom" ? "justify-start" : "justify-end",
        variant === "field" && "w-full max-w-sm",
      )}
    >
      <PickMenu
        name="Start with"
        variant={variant}
        value={chosen?.label}
        {...(chosen?.leading ? { leading: chosen.leading } : {})}
        options={options}
        selected={pick}
        side={side}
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
  render: () => (
    <Menu
      side="top"
      options={[
        ...CHOICES,
        { id: "atlas", label: "Atlas", leading: <FolderGit2Icon /> },
        { id: "beacon", label: "Beacon", leading: <FolderGit2Icon /> },
        { id: "citadel", label: "Citadel", leading: <FolderGit2Icon /> },
        { id: "dune", label: "Dune", leading: <FolderGit2Icon /> },
      ]}
    />
  ),
}

/** The box a form field holds: full width, the field's own border, and a chevron where a text input
 * would have nothing — New project's Bot and Meetings' bot are this shape (ADR 0258). */
export const Field: Story = {
  render: () => <Menu side="bottom" variant="field" options={CHOICES} />,
}
