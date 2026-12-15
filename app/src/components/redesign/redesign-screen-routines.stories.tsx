/**
 * Detail board: Routines. One story per frame on the board, each the live screen started at that
 * frame's moment on that frame's device, under the frame's name, its fact tag and the board's note.
 * The Spec story is the board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { RoutinesScreen, type RoutinesStart } from "./routines-screen"
import { ROUTINES, frameOf } from "./details"
import { Framed, SpecCards, type Device } from "./device-frame"

const at = (start: RoutinesStart, device: Device) => frameOf(ROUTINES, start, device)

const meta = {
  title: "Redesign/Screens/Routines",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{ROUTINES.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{ROUTINES.intro}</p>
      </div>
      <SpecCards specs={ROUTINES.specs} />
    </div>
  ),
}

export const HomePhone: Story = {
  name: "Routines · phone",
  render: () => (
    <Framed frame={at("home", "phone")}>
      <RoutinesScreen start="home" device="phone" />
    </Framed>
  ),
}

export const FailingPhone: Story = {
  name: "A failing routine · phone",
  render: () => (
    <Framed frame={at("failing", "phone")}>
      <RoutinesScreen start="failing" device="phone" />
    </Framed>
  ),
}

export const RunPhone: Story = {
  name: "One run · phone",
  render: () => (
    <Framed frame={at("run", "phone")}>
      <RoutinesScreen start="run" device="phone" />
    </Framed>
  ),
}

export const NewPhone: Story = {
  name: "Set it up yourself · phone",
  render: () => (
    <Framed frame={at("new", "phone")}>
      <RoutinesScreen start="new" device="phone" />
    </Framed>
  ),
}

export const HomeDesktop: Story = {
  name: "Routines · desktop",
  render: () => (
    <Framed frame={at("home", "desktop")}>
      <RoutinesScreen start="home" device="desktop" />
    </Framed>
  ),
}

export const RoutineDesktop: Story = {
  name: "One routine · desktop",
  render: () => (
    <Framed frame={at("routine", "desktop")}>
      <RoutinesScreen start="routine" device="desktop" />
    </Framed>
  ),
}

export const RunningDesktop: Story = {
  name: "Running now · desktop",
  render: () => (
    <Framed frame={at("running", "desktop")}>
      <RoutinesScreen start="running" device="desktop" />
    </Framed>
  ),
}

export const FailingDesktop: Story = {
  name: "Failed 3 times in a row · desktop",
  render: () => (
    <Framed frame={at("failing", "desktop")}>
      <RoutinesScreen start="failing" device="desktop" />
    </Framed>
  ),
}

export const RoutineTablet: Story = {
  name: "One routine · tablet",
  render: () => (
    <Framed frame={at("routine", "tablet")}>
      <RoutinesScreen start="routine" device="tablet" />
    </Framed>
  ),
}

export const EditTablet: Story = {
  name: "Edit · tablet",
  render: () => (
    <Framed frame={at("edit", "tablet")}>
      <RoutinesScreen start="edit" device="tablet" />
    </Framed>
  ),
}

export const StartedDesktop: Story = {
  name: "Ask in plain words · desktop",
  render: () => (
    <Framed frame={at("started", "desktop")}>
      <RoutinesScreen start="started" device="desktop" />
    </Framed>
  ),
}

export const DeleteDesktop: Story = {
  name: "Delete · desktop",
  render: () => (
    <Framed frame={at("delete", "desktop")}>
      <RoutinesScreen start="delete" device="desktop" />
    </Framed>
  ),
}

export const EmptyDesktop: Story = {
  name: "No routines yet · desktop",
  render: () => (
    <Framed frame={at("empty", "desktop")}>
      <RoutinesScreen start="empty" device="desktop" />
    </Framed>
  ),
}

export const SuperDesktop: Story = {
  name: "Everyone’s routines · desktop",
  render: () => (
    <Framed frame={at("super", "desktop")}>
      <RoutinesScreen start="super" device="desktop" />
    </Framed>
  ),
}
