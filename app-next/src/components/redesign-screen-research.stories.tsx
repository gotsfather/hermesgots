/**
 * Detail board: Research. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ResearchScreen } from "./research-screen"
import { RESEARCH, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Research",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={RESEARCH} />,
}

export const Home: Story = {
  name: "Research",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "home")}>
      <ResearchScreen start="home" />
    </Screen>
  ),
}

export const Brief: Story = {
  name: "The brief",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "brief")}>
      <ResearchScreen start="brief" />
    </Screen>
  ),
}

export const Guide: Story = {
  name: "A finished guide",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "guide")}>
      <ResearchScreen start="guide" />
    </Screen>
  ),
}

export const Claim: Story = {
  name: "One claim",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "claim")}>
      <ResearchScreen start="claim" />
    </Screen>
  ),
}

export const Scope: Story = {
  name: "The outline",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "scope")}>
      <ResearchScreen start="scope" />
    </Screen>
  ),
}

export const Reading: Story = {
  name: "Reading",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "reading")}>
      <ResearchScreen start="reading" />
    </Screen>
  ),
}

export const Compare: Story = {
  name: "Compare and decide",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "compare")}>
      <ResearchScreen start="compare" />
    </Screen>
  ),
}

export const Verify: Story = {
  name: "Verify a claim",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "verify")}>
      <ResearchScreen start="verify" />
    </Screen>
  ),
}

export const Visit: Story = {
  name: "Visit a place",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "visit")}>
      <ResearchScreen start="visit" />
    </Screen>
  ),
}

export const Review: Story = {
  name: "Literature review",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "review")}>
      <ResearchScreen start="review" />
    </Screen>
  ),
}

export const Missed: Story = {
  name: "Missed something?",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "missed")}>
      <ResearchScreen start="missed" />
    </Screen>
  ),
}

export const Share: Story = {
  name: "Share",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "share")}>
      <ResearchScreen start="share" />
    </Screen>
  ),
}

export const Quiz: Story = {
  name: "Quiz",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "quiz")}>
      <ResearchScreen start="quiz" />
    </Screen>
  ),
}

export const Failed: Story = {
  name: "It stopped",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "failed")}>
      <ResearchScreen start="failed" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "Nothing yet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "empty")}>
      <ResearchScreen start="empty" />
    </Screen>
  ),
}

export const Super: Story = {
  name: "Everyone’s research",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(RESEARCH, "super")}>
      <ResearchScreen start="super" />
    </Screen>
  ),
}
