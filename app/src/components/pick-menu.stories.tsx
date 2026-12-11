/**
 * The app's menu variations, drawn as a pill opens them: below the button, above it, and with the
 * search a long list carries (ADR 0142, ADR 0237).
 *
 * Every one of these is the same surface — `PickSurface` — so a story cannot drift from the screen it
 * describes: the width decides the form, and a phone's viewport draws the bottom sheet instead of the
 * menu. The stories pin the laptop's width, since the menu is what they are about.
 */
import { useRef, useState, type ReactNode } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { FolderGit2Icon, MessageCircleIcon } from "lucide-react"

import { PickList, PickSurface } from "@/components/pick-surface"
import { Button } from "@/components/ui/button"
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

/** A pill on a page that opens a pick above or below itself. */
function Menu({
  side,
  options,
}: {
  side: "top" | "bottom"
  options: { id: string; label: string; leading?: ReactNode }[]
}) {
  const pill = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(true)
  const [pick, setPick] = useState(options[0].id)
  return (
    <div
      className={cn(
        "flex h-dvh flex-col p-4",
        side === "bottom" ? "justify-start" : "justify-end",
      )}
    >
      <Button
        ref={pill}
        type="button"
        variant="secondary"
        className="h-11 gap-2 self-start rounded-full px-4"
        onClick={() => setOpen(true)}
      >
        {options.find((option) => option.id === pick)?.label ?? "Start with"}
      </Button>
      <PickSurface
        open={open}
        onOpenChange={setOpen}
        anchor={pill}
        side={side}
        title="Start with"
      >
        <PickList
          label="Choices"
          options={options}
          selected={pick}
          onPick={(id) => {
            setPick(id)
            setOpen(false)
          }}
        />
      </PickSurface>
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
