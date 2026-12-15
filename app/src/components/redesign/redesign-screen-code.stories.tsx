/**
 * Detail board: Code. One story per frame on the board, each the live screen started at that
 * frame's moment on that frame's device, under the frame's name, its fact tag and the board's note.
 * The Spec story is the board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { CodeScreen, type CodeStart } from "./code-screen"
import { CODE, frameOf } from "./details"
import { Framed, SpecCards, type Device } from "./device-frame"

const at = (start: CodeStart, device: Device) => frameOf(CODE, start, device)

const meta = {
  title: "Redesign/Screens/Code",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{CODE.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{CODE.intro}</p>
      </div>
      <SpecCards specs={CODE.specs} />
    </div>
  ),
}

export const HomePhone: Story = {
  name: "Code · phone",
  render: () => (
    <Framed frame={at("home", "phone")}>
      <CodeScreen start="home" device="phone" />
    </Framed>
  ),
}

export const ApprovalPhone: Story = {
  name: "A command to allow · phone",
  render: () => (
    <Framed frame={at("approval", "phone")}>
      <CodeScreen start="approval" device="phone" />
    </Framed>
  ),
}

export const WorkPhone: Story = {
  name: "The work sheet · phone",
  render: () => (
    <Framed frame={at("work", "phone")}>
      <CodeScreen start="work" device="phone" />
    </Framed>
  ),
}

export const PlanPhone: Story = {
  name: "A plan to read · phone",
  render: () => (
    <Framed frame={at("plan", "phone")}>
      <CodeScreen start="plan" device="phone" />
    </Framed>
  ),
}

export const HomeDesktop: Story = {
  name: "Code · desktop",
  render: () => (
    <Framed frame={at("home", "desktop")}>
      <CodeScreen start="home" device="desktop" />
    </Framed>
  ),
}

export const SessionDesktop: Story = {
  name: "A session at work · desktop",
  render: () => (
    <Framed frame={at("session", "desktop")}>
      <CodeScreen start="session" device="desktop" />
    </Framed>
  ),
}

export const QuestionDesktop: Story = {
  name: "A question · desktop",
  render: () => (
    <Framed frame={at("question", "desktop")}>
      <CodeScreen start="question" device="desktop" />
    </Framed>
  ),
}

export const ApprovalDesktop: Story = {
  name: "A command, after a failed check · desktop",
  render: () => (
    <Framed frame={at("approval", "desktop")}>
      <CodeScreen start="approval" device="desktop" />
    </Framed>
  ),
}

export const SessionTablet: Story = {
  name: "The work beside the chat · tablet",
  render: () => (
    <Framed frame={at("session", "tablet")}>
      <CodeScreen start="session" device="tablet" />
    </Framed>
  ),
}

export const ReadyTablet: Story = {
  name: "Ready to merge · tablet",
  render: () => (
    <Framed frame={at("ready", "tablet")}>
      <CodeScreen start="ready" device="tablet" />
    </Framed>
  ),
}

export const StartedDesktop: Story = {
  name: "Start from the home · desktop",
  render: () => (
    <Framed frame={at("started", "desktop")}>
      <CodeScreen start="started" device="desktop" />
    </Framed>
  ),
}

export const FinishDesktop: Story = {
  name: "Finish · desktop",
  render: () => (
    <Framed frame={at("finish", "desktop")}>
      <CodeScreen start="finish" device="desktop" />
    </Framed>
  ),
}

export const EmptyDesktop: Story = {
  name: "No sessions yet · desktop",
  render: () => (
    <Framed frame={at("empty", "desktop")}>
      <CodeScreen start="empty" device="desktop" />
    </Framed>
  ),
}

export const SuperDesktop: Story = {
  name: "A super agent · desktop",
  render: () => (
    <Framed frame={at("super", "desktop")}>
      <CodeScreen start="super" device="desktop" />
    </Framed>
  ),
}
