/**
 * Detail board: Code. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { CodeScreen } from "./code-screen"
import { CODE, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Code",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={CODE} />,
}

export const Home: Story = {
  name: "Code",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CODE, "home")}>
      <CodeScreen start="home" />
    </Screen>
  ),
}

export const Approval: Story = {
  name: "A command to allow",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CODE, "approval")}>
      <CodeScreen start="approval" />
    </Screen>
  ),
}

export const Work: Story = {
  name: "The work sheet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CODE, "work")}>
      <CodeScreen start="work" />
    </Screen>
  ),
}

export const Plan: Story = {
  name: "A plan to read",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CODE, "plan")}>
      <CodeScreen start="plan" />
    </Screen>
  ),
}

export const Session: Story = {
  name: "A session at work",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CODE, "session")}>
      <CodeScreen start="session" />
    </Screen>
  ),
}

export const Question: Story = {
  name: "A question",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CODE, "question")}>
      <CodeScreen start="question" />
    </Screen>
  ),
}

export const Ready: Story = {
  name: "Ready to merge",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen moment={momentOf(CODE, "ready")}>
      <CodeScreen start="ready" />
    </Screen>
  ),
}

export const Started: Story = {
  name: "Start from the home",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CODE, "started")}>
      <CodeScreen start="started" />
    </Screen>
  ),
}

export const Finish: Story = {
  name: "Finish",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CODE, "finish")}>
      <CodeScreen start="finish" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "No sessions yet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CODE, "empty")}>
      <CodeScreen start="empty" />
    </Screen>
  ),
}

export const Super: Story = {
  name: "A super agent",
  tags: ["future"],
  render: () => (
    <Screen moment={momentOf(CODE, "super")}>
      <CodeScreen start="super" />
    </Screen>
  ),
}
