/**
 * Detail board: Threads. One story per frame on the board, each the live screen started at that
 * frame's moment, under the frame's name, its fact tag and the board's note. The Spec story is the
 * board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ThreadsScreen } from "./threads-screen"
import { THREADS, frameOf } from "./details"
import { Framed, SpecCards } from "./device-frame"
import type { ThreadsStart } from "./threads-screen"

const at = (start: ThreadsStart) => frameOf(THREADS, start)

const meta = {
  title: "Redesign/Screens/Threads",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{THREADS.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{THREADS.intro}</p>
      </div>
      <SpecCards specs={THREADS.specs} />
    </div>
  ),
}

export const Today: Story = {
  name: "Today",
  render: () => (
    <Framed frame={at("today")}>
      <ThreadsScreen start="today" />
    </Framed>
  ),
}

export const All: Story = {
  name: "All",
  render: () => (
    <Framed frame={at("all")}>
      <ThreadsScreen start="all" />
    </Framed>
  ),
}

export const Archived: Story = {
  name: "Archived",
  render: () => (
    <Framed frame={at("archived")}>
      <ThreadsScreen start="archived" />
    </Framed>
  ),
}

export const Search: Story = {
  name: "Search",
  render: () => (
    <Framed frame={at("search")}>
      <ThreadsScreen start="search" />
    </Framed>
  ),
}

export const Select: Story = {
  name: "Hold to select",
  render: () => (
    <Framed frame={at("select")}>
      <ThreadsScreen start="select" />
    </Framed>
  ),
}

export const Menu: Story = {
  name: "One thread’s options",
  render: () => (
    <Framed frame={at("menu")}>
      <ThreadsScreen start="menu" />
    </Framed>
  ),
}

export const Pinfull: Story = {
  name: "Five pins at most",
  render: () => (
    <Framed frame={at("pinfull")}>
      <ThreadsScreen start="pinfull" />
    </Framed>
  ),
}

export const Empty: Story = {
  name: "No threads yet",
  render: () => (
    <Framed frame={at("empty")}>
      <ThreadsScreen start="empty" />
    </Framed>
  ),
}

export const Waiting: Story = {
  name: "Waiting on you",
  render: () => (
    <Framed frame={at("waiting")}>
      <ThreadsScreen start="waiting" />
    </Framed>
  ),
}

export const Resolved: Story = {
  name: "Resolved",
  render: () => (
    <Framed frame={at("resolved")}>
      <ThreadsScreen start="resolved" />
    </Framed>
  ),
}

export const Readonly: Story = {
  name: "Read-only",
  render: () => (
    <Framed frame={at("readonly")}>
      <ThreadsScreen start="readonly" />
    </Framed>
  ),
}

export const Sending: Story = {
  name: "Start one from the list",
  render: () => (
    <Framed frame={at("sending")}>
      <ThreadsScreen start="sending" />
    </Framed>
  ),
}
