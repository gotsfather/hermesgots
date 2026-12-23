/**
 * Everyone, the precursor to a super agent: every bot's threads, code and canvases in the screens
 * that exist. Options for review, A to C for how a row says whose it is and 1 to 3 for how a new
 * thread says whose it will be; Code, New project and Canvas show the recommended pair in place.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import {
  EveryoneBlankStart,
  EveryoneCanvas,
  EveryoneCode,
  EveryoneNewProject,
  EveryoneThreads,
} from "./all-bots-board"
import { EveryoneBox } from "./everyone-box"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Molecules/Everyone options",
  parameters: SCREEN_PARAMETERS,
  tags: ["new-in-the-app"],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const RimFace: Story = {
  name: "4 · Face on the rim",
  render: () => (
    <Screen>
      <EveryoneBox idea="rim" />
    </Screen>
  ),
}

export const RimFaceOpen: Story = {
  name: "4 · Face on the rim, the fan out",
  render: () => (
    <Screen>
      <EveryoneBox idea="rim" open />
    </Screen>
  ),
}

export const SendFace: Story = {
  name: "5 · Send to a face",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceHeld: Story = {
  name: "5 · Send to a face, held",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" open typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceFirst: Story = {
  name: "5 · Send to a face, no bot picked yet",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" first typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceFirstTapped: Story = {
  name: "5 · Send to a face, first send opens the fan",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" first open count={6} typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceTen: Story = {
  name: "5 · Send to a face, held, 10 bots",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" open count={10} typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceTwelve: Story = {
  name: "5 · Send to a face, held, 12 bots",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" open count={12} typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceTwelveCapped: Story = {
  name: "5 · Send to a face, held, 12 bots, 7 recent and the rest",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" open count={12} capped={7} typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceHostAway: Story = {
  name: "5 · A host offline: its bots grey",
  render: () => (
    <Screen>
      <EveryoneBox idea="send" away="Laptop" typed="Book the car in for its service" />
    </Screen>
  ),
}

export const SendFaceHostAwayHeld: Story = {
  name: "5 · A host offline, finger on its bot",
  render: () => (
    <Screen>
      <EveryoneBox
        idea="send"
        open
        count={7}
        away="Laptop"
        overId="scout"
        typed="Book the car in for its service"
      />
    </Screen>
  ),
}

export const SendFacePickedAway: Story = {
  name: "5 · The picked bot offline",
  render: () => (
    <Screen>
      <EveryoneBox
        idea="send"
        away="Laptop"
        picked="scout"
        typed="Book the car in for its service"
      />
    </Screen>
  ),
}

export const WhoAndWhat: Story = {
  name: "6 · Who and with what, one pill",
  render: () => (
    <Screen>
      <EveryoneBox idea="pair" />
    </Screen>
  ),
}

export const WhoAndWhatOpen: Story = {
  name: "6 · Who and with what, open",
  render: () => (
    <Screen>
      <EveryoneBox idea="pair" open />
    </Screen>
  ),
}

export const MarkFace: Story = {
  name: "A · Whose: face on the row",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" />
    </Screen>
  ),
}

export const MarkName: Story = {
  name: "B · Whose: name on the line",
  render: () => (
    <Screen>
      <EveryoneThreads mark="name" />
    </Screen>
  ),
}

export const MarkGroup: Story = {
  name: "C · Whose: grouped by bot",
  render: () => (
    <Screen>
      <EveryoneThreads mark="group" />
    </Screen>
  ),
}

export const PickChip: Story = {
  name: "1 · New: bot chip in the box",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="chip" />
    </Screen>
  ),
}

export const PickChipOpen: Story = {
  name: "1 · New: bot chip, picking",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="chip" menu />
    </Screen>
  ),
}

export const PickChipModel: Story = {
  name: "1 · New: face chip beside the model pill",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="chip" pills="model" />
    </Screen>
  ),
}

export const PickChipModelOpen: Story = {
  name: "1 · New: face chip, picking",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="chip" pills="model" menu />
    </Screen>
  ),
}

export const PickChipThinking: Story = {
  name: "1 · New: face chip beside the thinking chip",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="chip" pills="thinking" />
    </Screen>
  ),
}

export const PickBlank: Story = {
  name: "2 · New: faces on the blank start",
  render: () => (
    <Screen>
      <EveryoneBlankStart />
    </Screen>
  ),
}

export const PickBlankMore: Story = {
  name: "2 · New: blank start, every bot",
  render: () => (
    <Screen>
      <EveryoneBlankStart more />
    </Screen>
  ),
}

export const PickMention: Story = {
  name: "3 · New: @ a bot, picking",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="mention" typed="@" />
    </Screen>
  ),
}

export const PickMentioned: Story = {
  name: "3 · New: @ a bot, picked",
  render: () => (
    <Screen>
      <EveryoneThreads mark="face" pick="mention" typed="@Scout what's left on the gift list?" />
    </Screen>
  ),
}

export const CodeProject: Story = {
  name: "Code · The project names the bot",
  render: () => (
    <Screen>
      <EveryoneCode start="picked" />
    </Screen>
  ),
}

export const CodeProjects: Story = {
  name: "Code · Picking a project",
  render: () => (
    <Screen>
      <EveryoneCode start="menu" />
    </Screen>
  ),
}

export const CodeTwoBots: Story = {
  name: "Code · A project with two bots",
  render: () => (
    <Screen>
      <EveryoneCode start="two" />
    </Screen>
  ),
}

export const CodeTwoBotsPicking: Story = {
  name: "Code · Two bots, picking",
  render: () => (
    <Screen>
      <EveryoneCode start="two-menu" />
    </Screen>
  ),
}

export const NewProject: Story = {
  name: "New project · Bot row",
  render: () => (
    <Screen>
      <EveryoneNewProject />
    </Screen>
  ),
}

export const NewProjectPicking: Story = {
  name: "New project · Picking its bot",
  render: () => (
    <Screen>
      <EveryoneNewProject picking />
    </Screen>
  ),
}

export const Canvas: Story = {
  name: "Canvas · Bot chip beside Page and Widget",
  render: () => (
    <Screen>
      <EveryoneCanvas />
    </Screen>
  ),
}

export const CanvasPicking: Story = {
  name: "Canvas · Picking the bot",
  render: () => (
    <Screen>
      <EveryoneCanvas menu />
    </Screen>
  ),
}
