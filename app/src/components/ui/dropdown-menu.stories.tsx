import type { Meta, StoryObj } from "@storybook/react-vite"
import { ArchiveIcon, PinIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const meta = { title: "Molecules/DropdownMenu", component: DropdownMenu } satisfies Meta<
  typeof DropdownMenu
>

export default meta
type Story = StoryObj<typeof meta>

export const Open: Story = {
  render: () => (
    <div className="h-72">
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger render={<Button variant="secondary">Options</Button>} />
        <DropdownMenuContent align="start">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Chat</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuItem>Rename</DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>Pinned</DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  ),
}

/** The same menu opening above its button: a control at the foot of a screen has nowhere below it. */
export const Dropup: Story = {
  render: () => (
    <div className="flex h-72 items-end">
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger render={<Button variant="secondary">Options</Button>} />
        <DropdownMenuContent side="top" align="start">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Chat</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuItem>
            <PinIcon /> Pin
          </DropdownMenuItem>
          <DropdownMenuItem>
            <ArchiveIcon /> Archive
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <Trash2Icon /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  ),
}

/** A list of alternatives: one row per choice, the chosen one ticked at its end. */
export const Radio: Story = {
  render: () => (
    <div className="h-72">
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger render={<Button variant="secondary">Model</Button>} />
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value="sonnet">
            <DropdownMenuRadioItem value="sonnet">claude-sonnet-4-6</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="flash">deepseek-v4-flash</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="opus">claude-opus-4-5</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  ),
}
