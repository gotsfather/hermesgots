/**
 * The **Bar** — the app's one header (GLOSSARY "Bar"): a conversation's floating form and the pinned
 * form a list's scroll flow holds, all read from the left — the leading control, the picture `head`
 * names, the title over its line, the actions last.
 * Every feature's list draws this one, at the list's own step (`heading`), and a lab feature's bar
 * wears the Labs mark the Bar itself draws (`lab`), so no screen hand-wraps its heading (ADR 0187).
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { Bot } from "@/components/bot"
import { ChatHeader } from "@/components/chat/chat-header"
import { Button } from "@/components/ui/button"

const options = <Button variant="outline" size="icon-lg" aria-label="Chat options" />
const back = <Button variant="outline" size="icon-lg" aria-label="Back to Code" />

const meta = {
  title: "Components/Bar",
  component: ChatHeader,
  args: { title: "Trip to Lisbon", line: { words: "Working" } },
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
export const Chat: Story = { args: { head: <Bot id="nova" animate />, actions: options } }

/** A session: the way back, the bot's picture, the title over its repositories, the actions right. */
export const Session: Story = {
  args: {
    title: "Add a shared header",
    line: { words: "Gots · hermesgots +1" },
    head: <Bot id="nova" animate />,
    leading: back,
    actions: options,
  },
}

/** A feature's list, at the list's own step — the bar every feature screen stands on. */
export const Feature: Story = {
  args: { pinned: true, heading: true, title: "Code", actions: options },
}

/**
 * A screen a reader starts something on, floating in its list's lane: `heading` draws the screen's
 * `<h1>` and `listStep` stands it at the list's step, so the title does not shrink a size as the
 * reader steps in (ADR 0230).
 */
export const StartScreen: Story = {
  args: { heading: true, listStep: true, title: "New session", leading: back },
}

/** A lab feature's bar: the same bar, with the Labs mark the Bar itself draws beside the title. */
export const LabFeature: Story = {
  args: {
    pinned: true,
    heading: true,
    lab: true,
    title: "Canvas",
    actions: options,
  },
}

/** The pinned form's slot under the row, which a list pins its search and its filters in. */
export const PinnedWithBelow: Story = {
  args: {
    pinned: true,
    heading: true,
    title: "Chat",
    below: <p className="text-sm text-muted-foreground">A list pins what it filters by here.</p>,
  },
}
