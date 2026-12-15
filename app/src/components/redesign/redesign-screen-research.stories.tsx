/**
 * Detail board: Research. One story per frame on the board, each the live screen started at that
 * frame's moment on that frame's device, under the frame's name, its fact tag and the board's note.
 * The Spec story is the board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ResearchScreen, type ResearchStart } from "./research-screen"
import { RESEARCH, frameOf } from "./details"
import { Framed, SpecCards, type Device } from "./device-frame"

const at = (start: ResearchStart, device: Device) => frameOf(RESEARCH, start, device)

const meta = {
  title: "Redesign/Screens/Research",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{RESEARCH.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{RESEARCH.intro}</p>
      </div>
      <SpecCards specs={RESEARCH.specs} />
    </div>
  ),
}

export const HomePhone: Story = {
  name: "Research · phone",
  render: () => (
    <Framed frame={at("home", "phone")}>
      <ResearchScreen start="home" device="phone" />
    </Framed>
  ),
}

export const BriefPhone: Story = {
  name: "The brief · phone",
  render: () => (
    <Framed frame={at("brief", "phone")}>
      <ResearchScreen start="brief" device="phone" />
    </Framed>
  ),
}

export const GuidePhone: Story = {
  name: "A finished guide · phone",
  render: () => (
    <Framed frame={at("guide", "phone")}>
      <ResearchScreen start="guide" device="phone" />
    </Framed>
  ),
}

export const ClaimPhone: Story = {
  name: "One claim · phone",
  render: () => (
    <Framed frame={at("claim", "phone")}>
      <ResearchScreen start="claim" device="phone" />
    </Framed>
  ),
}

export const HomeDesktop: Story = {
  name: "Research · desktop",
  render: () => (
    <Framed frame={at("home", "desktop")}>
      <ResearchScreen start="home" device="desktop" />
    </Framed>
  ),
}

export const GuideDesktop: Story = {
  name: "A finished guide · desktop",
  render: () => (
    <Framed frame={at("guide", "desktop")}>
      <ResearchScreen start="guide" device="desktop" />
    </Framed>
  ),
}

export const ScopeDesktop: Story = {
  name: "The outline · desktop",
  render: () => (
    <Framed frame={at("scope", "desktop")}>
      <ResearchScreen start="scope" device="desktop" />
    </Framed>
  ),
}

export const ReadingDesktop: Story = {
  name: "Reading · desktop",
  render: () => (
    <Framed frame={at("reading", "desktop")}>
      <ResearchScreen start="reading" device="desktop" />
    </Framed>
  ),
}

export const CompareTablet: Story = {
  name: "Compare and decide · tablet",
  render: () => (
    <Framed frame={at("compare", "tablet")}>
      <ResearchScreen start="compare" device="tablet" />
    </Framed>
  ),
}

export const VerifyTablet: Story = {
  name: "Verify a claim · tablet",
  render: () => (
    <Framed frame={at("verify", "tablet")}>
      <ResearchScreen start="verify" device="tablet" />
    </Framed>
  ),
}

export const VisitDesktop: Story = {
  name: "Visit a place · desktop",
  render: () => (
    <Framed frame={at("visit", "desktop")}>
      <ResearchScreen start="visit" device="desktop" />
    </Framed>
  ),
}

export const ReviewDesktop: Story = {
  name: "Literature review · desktop",
  render: () => (
    <Framed frame={at("review", "desktop")}>
      <ResearchScreen start="review" device="desktop" />
    </Framed>
  ),
}

export const MissedDesktop: Story = {
  name: "Missed something? · desktop",
  render: () => (
    <Framed frame={at("missed", "desktop")}>
      <ResearchScreen start="missed" device="desktop" />
    </Framed>
  ),
}

export const ShareDesktop: Story = {
  name: "Share · desktop",
  render: () => (
    <Framed frame={at("share", "desktop")}>
      <ResearchScreen start="share" device="desktop" />
    </Framed>
  ),
}

export const QuizDesktop: Story = {
  name: "Quiz · desktop",
  render: () => (
    <Framed frame={at("quiz", "desktop")}>
      <ResearchScreen start="quiz" device="desktop" />
    </Framed>
  ),
}

export const FailedDesktop: Story = {
  name: "It stopped · desktop",
  render: () => (
    <Framed frame={at("failed", "desktop")}>
      <ResearchScreen start="failed" device="desktop" />
    </Framed>
  ),
}

export const EmptyDesktop: Story = {
  name: "Nothing yet · desktop",
  render: () => (
    <Framed frame={at("empty", "desktop")}>
      <ResearchScreen start="empty" device="desktop" />
    </Framed>
  ),
}

export const SuperDesktop: Story = {
  name: "Everyone’s research · desktop",
  render: () => (
    <Framed frame={at("super", "desktop")}>
      <ResearchScreen start="super" device="desktop" />
    </Framed>
  ),
}
