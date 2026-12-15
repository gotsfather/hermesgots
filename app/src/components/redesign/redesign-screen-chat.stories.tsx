/**
 * Detail board: Chat. One story per frame on the board, each the live screen started at that
 * frame's moment, under the frame's name, its fact tag and the board's note. The Spec story is the
 * board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ChatScreen } from "./chat-screen"
import { CHAT, frameOf } from "./details"
import { Framed, SpecCards } from "./device-frame"
import type { ChatStart } from "./chat-seed"

const at = (start: ChatStart) => frameOf(CHAT, start)

const meta = {
  title: "Redesign/Screens/Chat",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{CHAT.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{CHAT.intro}</p>
      </div>
      <SpecCards specs={CHAT.specs} />
    </div>
  ),
}

export const Empty: Story = {
  name: "First open",
  render: () => (
    <Framed frame={at("empty")}>
      <ChatScreen start="empty" />
    </Framed>
  ),
}

export const Talk: Story = {
  name: "Coming back",
  render: () => (
    <Framed frame={at("talk")}>
      <ChatScreen start="talk" />
    </Framed>
  ),
}

export const Working: Story = {
  name: "Working",
  render: () => (
    <Framed frame={at("working")}>
      <ChatScreen start="working" />
    </Framed>
  ),
}

export const Steps: Story = {
  name: "Tap for the steps",
  render: () => (
    <Framed frame={at("steps")}>
      <ChatScreen start="steps" />
    </Framed>
  ),
}

export const Approval: Story = {
  name: "Asking for an OK",
  render: () => (
    <Framed frame={at("approval")}>
      <ChatScreen start="approval" />
    </Framed>
  ),
}

export const Question: Story = {
  name: "Asking a question",
  render: () => (
    <Framed frame={at("question")}>
      <ChatScreen start="question" />
    </Framed>
  ),
}

export const Busytype: Story = {
  name: "Talking while it works",
  render: () => (
    <Framed frame={at("busytype")}>
      <ChatScreen start="busytype" />
    </Framed>
  ),
}

export const Plus: Story = {
  name: "The + button",
  render: () => (
    <Framed frame={at("plus")}>
      <ChatScreen start="plus" />
    </Framed>
  ),
}

export const Failed: Story = {
  name: "Didn’t send",
  render: () => (
    <Framed frame={at("failed")}>
      <ChatScreen start="failed" />
    </Framed>
  ),
}

export const Offline: Story = {
  name: "Bot offline",
  render: () => (
    <Framed frame={at("offline")}>
      <ChatScreen start="offline" />
    </Framed>
  ),
}

export const Actions: Story = {
  name: "Hold a message",
  render: () => (
    <Framed frame={at("actions")}>
      <ChatScreen start="actions" />
    </Framed>
  ),
}

export const Super: Story = {
  name: "The super agent",
  render: () => (
    <Framed frame={at("super")}>
      <ChatScreen start="super" />
    </Framed>
  ),
}
