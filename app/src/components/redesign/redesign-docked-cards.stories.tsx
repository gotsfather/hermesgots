import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { BOTS } from "./bots"
import { ApprovalCard, QuestionCard } from "./docked-cards"
import { HubScope } from "./hub-scope"

const meta = {
  title: "Redesign/Molecules/Docked cards",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope bot={BOTS[0]} className="w-[390px]">
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** Drawn in the composer's place. The sentence is the approval's own description. */
export const Approval: Story = {
  render: () => (
    <ApprovalCard
      botName="Hermes"
      plain="Delete the old node_modules folder"
      command="rm -rf node_modules"
    />
  ),
}
export const ApprovalWithCommand: Story = {
  render: () => (
    <ApprovalCard
      botName="Hermes"
      plain="Delete the old node_modules folder"
      command="rm -rf node_modules"
      defaultShowCommand
    />
  ),
}
/** Several choices tick; a page per question. */
export const Question: Story = {
  render: () => <QuestionDemo />,
}
export const OneChoice: Story = {
  render: () => (
    <QuestionCard
      botName="Hermes"
      page={2}
      pages={2}
      question="Open it as a draft?"
      choices={["Yes, as a draft", "No, ready for review"]}
    />
  ),
}

function QuestionDemo() {
  const [picked, setPicked] = useState<string[]>(["Lint"])
  return (
    <QuestionCard
      botName="Hermes"
      page={1}
      pages={2}
      question="Which checks should run on it?"
      choices={["Lint", "Tests", "Build"]}
      multi
      picked={picked}
      onPick={(c) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))}
    />
  )
}
