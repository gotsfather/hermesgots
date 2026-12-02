/**
 * The **Bar** — the app's one header (GLOSSARY "Bar"): a conversation's floating form and the pinned
 * form a list's scroll flow holds, in two arrangements — a chat's, read left, and a place's, centred.
 * Every feature's list draws this one, at the list's own step (`heading`), and a lab feature's bar
 * wears the Labs mark the Bar itself draws (`lab`), so no screen hand-wraps its heading (ADR 0187).
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ChatHeader } from "@/components/chat/chat-header"
import { Button } from "@/components/ui/button"

const options = <Button variant="outline" size="icon-lg" aria-label="Chat options" />
const back = <Button variant="outline" size="icon-lg" aria-label="Back to Code" />

const meta = {
  title: "Components/Bar",
  component: ChatHeader,
  args: { title: "Trip to Lisbon", subtitle: "Working" },
  decorators: [
    (Story) => (
      <div className="relative min-h-28 overflow-hidden rounded-xl border bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChatHeader>

export default meta
type Story = StoryObj<typeof meta>

/** A conversation: the drawer, the bot's picture, the title over its status, the actions right. */
export const Chat: Story = { args: { botId: "nova", actions: options } }

/** A place rather than a conversation: the way back, then the title centred over its subtitle. */
export const Session: Story = {
  args: {
    centered: true,
    showBot: false,
    title: "Add a shared header",
    subtitle: "Gots · hermesgots +1",
    leading: back,
    actions: options,
  },
}

/** A feature's list, at the list's own step — the bar every feature screen stands on. */
export const Feature: Story = {
  args: { pinned: true, heading: true, showBot: false, title: "Code", actions: options },
}

/** A lab feature's bar: the same bar, with the Labs mark the Bar itself draws beside the title. */
export const LabFeature: Story = {
  args: {
    pinned: true,
    heading: true,
    lab: true,
    showBot: false,
    title: "Canvas",
    actions: options,
  },
}

/** The pinned form's slot under the row, which a list pins its search and its filters in. */
export const PinnedWithBelow: Story = {
  args: {
    pinned: true,
    heading: true,
    showBot: false,
    title: "Chat",
    below: <p className="text-sm text-muted-foreground">A list pins what it filters by here.</p>,
  },
}
