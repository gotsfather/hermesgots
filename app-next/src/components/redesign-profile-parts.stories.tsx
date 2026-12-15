import type { Meta, StoryObj } from "@storybook/react-vite"
import { BellOffIcon, BrainIcon, CpuIcon, HeartIcon, Trash2Icon, UserIcon } from "lucide-react"
import { useState } from "react"

import { BOTS } from "./bots"
import type { CoinSpec } from "./coin"
import { HubScope } from "./hub-scope"
import {
  CoinMaker,
  FileTiles,
  ProfileTabs,
  ProfileTop,
  RightNow,
  SettingsRow,
  SettingsSection,
  type ProfileTab,
} from "./profile-parts"

const hermes = BOTS[0]

const meta = {
  title: "Redesign/Molecules/Profile parts",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope bot={hermes} className="flex w-[390px] flex-col gap-4">
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Top: Story = { render: () => <ProfileTop bot={hermes} /> }
export const Renaming: Story = {
  render: () => <RenamingDemo />,
}
/** Three labelled tabs in place of today's five icons. */
export const Tabs: Story = {
  render: () => <TabsDemo />,
}
export const RightNowTiles: Story = { render: () => <RightNow waiting={1} working={2} later={3} /> }
export const Files: Story = {
  render: () => (
    <FileTiles
      files={[
        { title: "Soul", sub: "Who Hermes is", when: "2 days ago", icon: HeartIcon },
        { title: "User", sub: "What it knows about you", when: "Today", icon: UserIcon },
        { title: "Memory", sub: "What it keeps", when: "Today", icon: BrainIcon },
      ]}
    />
  ),
}
export const Settings: Story = {
  render: () => <SettingsDemo />,
}
/** Make its Coin: a colour and one of 24 signs. */
export const CoinMakerSheet: Story = {
  render: () => <CoinMakerSheetDemo />,
}

function RenamingDemo() {
  const [draft, setDraft] = useState("Hermes")
  return <ProfileTop bot={hermes} renaming draft={draft} onDraft={setDraft} />
}

function TabsDemo() {
  const [tab, setTab] = useState<ProfileTab>("profile")
  return <ProfileTabs tab={tab} upcoming={4} onTab={setTab} />
}

function SettingsDemo() {
  const [mute, setMute] = useState(false)
  return (
    <SettingsSection title="Settings" note="Rows the host doesn’t offer aren’t listed">
      <SettingsRow icon={CpuIcon} title="Thinks with" value="claude-sonnet" />
      <SettingsRow
        icon={BellOffIcon}
        title="Mute Hermes"
        checked={mute}
        onCheckedChange={setMute}
      />
      <SettingsRow icon={Trash2Icon} title="Delete Hermes" danger />
    </SettingsSection>
  )
}

function CoinMakerSheetDemo() {
  const [coin, setCoin] = useState<CoinSpec>({
    hue: hermes.face.hue,
    tone: 0,
    glyph: 0,
    lobes: hermes.face.lobes,
    phase: hermes.face.turn,
  })
  return <CoinMaker coin={coin} onChange={setCoin} />
}
