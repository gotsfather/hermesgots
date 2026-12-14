/**
 * The charm's own page, drawn from fixtures alone: the sections take every fact they draw as a prop,
 * so a story needs no radio and no store. Two stories, since the one thing a reader checks at a
 * glance is whether the Firmware row offers a build — tagged **Update** when it does, and untagged
 * when the charm is already on it.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { MemoryRouter } from "react-router"

import { CharmSections } from "@/components/settings/charm"
import type { CharmFirmwareFacts, PairedCharm } from "@/lib/charm"
import { CharmUpdateState } from "@/lib/charm-protocol"
import { bot } from "@/stories/device"

const meta = { title: "App/Charm page" } satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The charm this phone paired, with the charge it last gave. */
const CHARM: PairedCharm = {
  deviceId: "charm-1",
  name: "Desk charm",
  syncedAt: Date.now() - 60_000,
  syncedBots: 1,
  pet: { enabled: true, botId: "bot-pocket" },
  wake: { doubleTap: true, quietSeconds: 15 },
  battery: { percent: 64, charging: false, at: Date.now() - 120_000 },
}

/** The one bot the charm holds, so the row beneath the switch has a name to say. */
const BOT = bot({ id: "bot-pocket", name: "Pocket", botId: "bot-pocket" })

/** What this phone calls each bot, against every other one. */
const LABELS = new Map([["bot-pocket", "Pocket"]])

/** The firmware facts the row draws: the build the charm runs, and the one its host publishes. */
const firmwareFacts = (published: string, running = "0.2.0"): CharmFirmwareFacts => ({
  running: { state: "says", version: running },
  published,
  answered: true,
  checkSaid: null,
  update: { state: "read", value: { state: CharmUpdateState.Idle, percent: 0, reason: 0 } },
  read: async () => undefined,
})

const nothing = () => {}

/** The page as the phone draws it, its whole frame a phone's own measure. */
function Page({ firmware }: { firmware: CharmFirmwareFacts }) {
  return (
    <MemoryRouter>
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <CharmSections
          charm={CHARM}
          firmware={firmware}
          takeBot={BOT}
          labels={LABELS}
          busy={null}
          progress={null}
          wake={{ doubleTap: true, quietSeconds: 15 }}
          onSync={nothing}
          onTogglePet={nothing}
          onPickTakeBot={nothing}
          onWake={nothing}
          onForget={nothing}
          onOpenFirmware={nothing}
        />
      </div>
    </MemoryRouter>
  )
}

/** A build ahead of the charm's: the Device card's Firmware row carries the **Update** tag. */
export const OffersAnUpdate: Story = {
  render: () => <Page firmware={firmwareFacts("0.2.1", "0.2.0")} />,
}

/** The charm already on what is published: the same row, and nothing to offer. */
export const UpToDate: Story = {
  render: () => <Page firmware={firmwareFacts("0.2.0", "0.2.0")} />,
}
