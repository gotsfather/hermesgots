/**
 * Detail board: Meetings. One story per frame on the board, each the live screen started at that
 * frame's moment on that frame's device, under the frame's name, its fact tag and the board's note.
 * The Spec story is the board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { MEETINGS, frameOf } from "./details"
import { Framed, SpecCards, type Device } from "./device-frame"
import { MeetingsScreen, type MeetingsStart } from "./meetings-screen"

const at = (start: MeetingsStart, device: Device) => frameOf(MEETINGS, start, device)

const meta = {
  title: "Redesign/Screens/Meetings",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{MEETINGS.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{MEETINGS.intro}</p>
      </div>
      <SpecCards specs={MEETINGS.specs} />
    </div>
  ),
}

export const HomePhone: Story = {
  name: "Meetings · phone",
  render: () => (
    <Framed frame={at("home", "phone")}>
      <MeetingsScreen start="home" device="phone" />
    </Framed>
  ),
}

export const MeetingPhone: Story = {
  name: "One meeting · phone",
  render: () => (
    <Framed frame={at("meeting", "phone")}>
      <MeetingsScreen start="meeting" device="phone" />
    </Framed>
  ),
}

export const RecordingPhone: Story = {
  name: "Recording · phone",
  render: () => (
    <Framed frame={at("recording", "phone")}>
      <MeetingsScreen start="recording" device="phone" />
    </Framed>
  ),
}

export const AskPhone: Story = {
  name: "Ask about it · phone",
  render: () => (
    <Framed frame={at("ask", "phone")}>
      <MeetingsScreen start="ask" device="phone" />
    </Framed>
  ),
}

export const HomeDesktop: Story = {
  name: "Meetings · desktop",
  render: () => (
    <Framed frame={at("home", "desktop")}>
      <MeetingsScreen start="home" device="desktop" />
    </Framed>
  ),
}

export const MeetingDesktop: Story = {
  name: "One meeting · desktop",
  render: () => (
    <Framed frame={at("meeting", "desktop")}>
      <MeetingsScreen start="meeting" device="desktop" />
    </Framed>
  ),
}

export const WorkingDesktop: Story = {
  name: "Transcribing · desktop",
  render: () => (
    <Framed frame={at("working", "desktop")}>
      <MeetingsScreen start="working" device="desktop" />
    </Framed>
  ),
}

export const FailedDesktop: Story = {
  name: "It stopped · desktop",
  render: () => (
    <Framed frame={at("failed", "desktop")}>
      <MeetingsScreen start="failed" device="desktop" />
    </Framed>
  ),
}

export const TopicTablet: Story = {
  name: "One topic · tablet",
  render: () => (
    <Framed frame={at("topic", "tablet")}>
      <MeetingsScreen start="topic" device="tablet" />
    </Framed>
  ),
}

export const TranscriptTablet: Story = {
  name: "The transcript · tablet",
  render: () => (
    <Framed frame={at("transcript", "tablet")}>
      <MeetingsScreen start="transcript" device="tablet" />
    </Framed>
  ),
}

export const UploadDesktop: Story = {
  name: "Upload · desktop",
  render: () => (
    <Framed frame={at("upload", "desktop")}>
      <MeetingsScreen start="upload" device="desktop" />
    </Framed>
  ),
}

export const EndingDesktop: Story = {
  name: "Stop recording? · desktop",
  render: () => (
    <Framed frame={at("ending", "desktop")}>
      <MeetingsScreen start="ending" device="desktop" />
    </Framed>
  ),
}

export const EmptyDesktop: Story = {
  name: "No meetings yet · desktop",
  render: () => (
    <Framed frame={at("empty", "desktop")}>
      <MeetingsScreen start="empty" device="desktop" />
    </Framed>
  ),
}

export const SuperDesktop: Story = {
  name: "Everyone’s meetings · desktop",
  render: () => (
    <Framed frame={at("super", "desktop")}>
      <MeetingsScreen start="super" device="desktop" />
    </Framed>
  ),
}
