/**
 * The frame every Behind the scenes screen is drawn in, and the pieces they share: the four rows under
 * Behind the scenes, the box at a screen's foot and a sheet over the frame. The frame and the sheet
 * follow the Viewport toolbar's width, as the Screens stories do.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import {
  AskBox,
  BackstageNav,
  BackstageSheet,
  BackstageShell,
  HomeTitle,
  INPUT,
  PillButton,
  SectionHead,
  SheetField,
} from "./backstage"
import { Responsive, useDevice } from "./responsive"
import { SCREEN_PARAMETERS } from "./screen-story"
import { GREEN_FILL } from "./work-marks"

const meta = {
  title: "Redesign/Molecules/Behind the scenes",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** Open in the sidebar, with the screen you are on marked and each row's live line. */
export const Nav: Story = {
  name: "Behind the scenes rows",
  render: () => (
    <div className="w-80 rounded-2xl bg-sidebar p-3">
      <BackstageNav current="code" />
    </div>
  ),
}

function Box() {
  const [v, setV] = useState("")
  return <AskBox device="desktop" label="Ask Hermes to work on Gots app" value={v} onChange={setV} />
}

export const Ask: Story = { name: "Ask box", render: () => <Box /> }

export const Pills: Story = {
  name: "Pill buttons",
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <PillButton dark>Merge</PillButton>
      <PillButton>Open on GitHub</PillButton>
      <PillButton danger>Delete</PillButton>
      <PillButton size={44} dark>
        Run now
      </PillButton>
      <PillButton wide dark>
        Make the routine
      </PillButton>
    </div>
  ),
}

export const Heads: Story = {
  name: "Section heads",
  render: () => (
    <div className="flex flex-col gap-3">
      <SectionHead name="Needs you" dot="bg-info" tone="info" count={3} />
      <SectionHead name="Working" dot={GREEN_FILL} tone="green" count={2} />
      <SectionHead name="Resting" dot="bg-muted-foreground/60" count={2} />
    </div>
  ),
}

/** The frame at the Viewport toolbar's width: nothing on a phone, the rail on a tablet, the sidebar on a desktop. */
function ShellAtWidth({ sheet }: { sheet?: boolean }) {
  const d = useDevice()
  const current = sheet ? "routines" : "projects"
  return (
    <BackstageShell
      device={d}
      current={current}
      over={
        sheet && (
          <BackstageSheet device={d} title="New routine">
            <SheetField label="Name">
              <input className={INPUT} placeholder="Morning brief" />
            </SheetField>
          </BackstageSheet>
        )
      }
    >
      <div className="p-6">
        <HomeTitle device={d} title={sheet ? "Routines" : "Projects"} />
      </div>
    </BackstageShell>
  )
}

export const Shell: Story = {
  name: "The frame",
  parameters: SCREEN_PARAMETERS,
  render: () => (
    <Responsive className="h-dvh w-full overflow-hidden">
      <ShellAtWidth />
    </Responsive>
  ),
}

/** A sheet over the frame: a bottom sheet below 1024 px, a centred card from 1024 px. */
export const Sheet: Story = {
  name: "Sheet",
  parameters: SCREEN_PARAMETERS,
  render: () => (
    <Responsive className="h-dvh w-full overflow-hidden">
      <ShellAtWidth sheet />
    </Responsive>
  ),
}
