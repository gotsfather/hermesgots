import type { Meta, StoryObj } from "@storybook/react-vite"

import { BOTS, botById } from "./bots"
import {
  AnswerLine,
  BotText,
  DayLine,
  HandoffCard,
  MyBubble,
  StatusLine,
  ThreadCard,
  WaitLine,
  WorkRow,
} from "./chat-parts"
import { HubScope } from "./hub-scope"

const meta = {
  title: "Redesign/Molecules/Chat parts",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-3">
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Messages: Story = {
  render: () => (
    <>
      <DayLine label="Today" />
      <MyBubble text="Can you find a plumber for Thursday?" botName="Hermes" />
      <BotText text="Two can come on Thursday morning. The cheaper one starts at 8:00." />
      <DayLine label="New" news />
    </>
  ),
}
/** A message's states: sent, waiting in the host's queue, steering the work now, and not sent. */
export const SendStates: Story = {
  render: () => (
    <>
      <MyBubble text="Sent" botName="Hermes" />
      <MyBubble
        text="Goes next"
        state="queued"
        botName="Hermes"
        onAgain={() => {}}
        onRemove={() => {}}
      />
      <MyBubble text="Right now" state="steer" botName="Hermes" />
      <MyBubble
        text="Didn’t send"
        state="failed"
        botName="Hermes"
        onAgain={() => {}}
        onRemove={() => {}}
      />
    </>
  ),
}
/** Today's work row. Plain sentences per step need the plugin to describe its calls. */
export const Work: Story = {
  render: () => (
    <>
      <WorkRow
        title="Looking up plumbers"
        steps={[
          { t: "Searched the web", d: "web_search plumber near me" },
          { t: "Read three reviews" },
        ]}
        defaultOpen
      />
      <WorkRow title="Checked the router" steps={[{ t: "Read the firmware version" }]} done />
      <WorkRow title="Cleaning up packages" steps={[{ t: "Listed old packages" }]} stopped />
      <StatusLine bot={BOTS[0]} word="Pondering" />
    </>
  ),
}
export const Cards: Story = {
  render: () => (
    <>
      <ThreadCard title="Heat pump quotes" sub="A helper is comparing three installers" />
      <HandoffCard bot={botById("chef")} title="Saturday dinner" sub="Chef took this over" />
      <WaitLine text="Waiting for your OK" />
      <AnswerLine text="You allowed it once" />
      <AnswerLine text="You didn’t allow it" deny />
    </>
  ),
}
export const SuperAgentText: Story = {
  render: () => <BotText text="Chef has the shopping list ready." by={botById("chef")} />,
}
