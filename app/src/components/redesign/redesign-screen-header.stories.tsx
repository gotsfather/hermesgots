/**
 * Detail board: Header and Roster. One story per frame on the board, each the live screen started at that
 * frame's moment, under the frame's name, its fact tag and the board's note. The Spec story is the
 * board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { HeaderRosterScreen } from "./header-roster-screen"
import { HEADER, frameOf } from "./details"
import { Framed, SpecCards } from "./device-frame"

const at = (start: string) => frameOf(HEADER, start)

const meta = {
  title: "Redesign/Screens/Header and Roster",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{HEADER.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{HEADER.intro}</p>
      </div>
      <SpecCards specs={HEADER.specs} />
    </div>
  ),
}

export const Rest: Story = {
  name: at("rest").label,
  render: () => (
    <Framed frame={at("rest")}>
      <HeaderRosterScreen start="rest" bots={3} />
    </Framed>
  ),
}

export const Holding: Story = {
  name: at("holding").label,
  render: () => (
    <Framed frame={at("holding")}>
      <HeaderRosterScreen start="holding" bots={3} />
    </Framed>
  ),
}

export const Open: Story = {
  name: at("open").label,
  render: () => (
    <Framed frame={at("open")}>
      <HeaderRosterScreen start="open" bots={3} />
    </Framed>
  ),
}

export const Slide: Story = {
  name: at("slide").label,
  render: () => (
    <Framed frame={at("slide")}>
      <HeaderRosterScreen start="slide" bots={3} />
    </Framed>
  ),
}

export const Grouped: Story = {
  name: at("grouped").label,
  render: () => (
    <Framed frame={at("grouped")}>
      <HeaderRosterScreen start="grouped" bots={20} />
    </Framed>
  ),
}

export const Search: Story = {
  name: at("search").label,
  render: () => (
    <Framed frame={at("search")}>
      <HeaderRosterScreen start="search" bots={20} />
    </Framed>
  ),
}

export const Nomatch: Story = {
  name: at("nomatch").label,
  render: () => (
    <Framed frame={at("nomatch")}>
      <HeaderRosterScreen start="nomatch" bots={20} />
    </Framed>
  ),
}

export const Super: Story = {
  name: at("super").label,
  render: () => (
    <Framed frame={at("super")}>
      <HeaderRosterScreen start="super" bots={20} />
    </Framed>
  ),
}
