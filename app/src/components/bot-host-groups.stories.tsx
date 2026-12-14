/**
 * Bots as a settings page lists them: one card of rows per host, captioned by the host only where two
 * hosts serve them (ADR 0249, ADR 0258), so a page of many bots never needs a host on a row.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { MemoryRouter } from "react-router"

import { Bot } from "@/components/bot"
import { LinkRow } from "@/components/settings-chrome"
import type { Profile } from "@/lib/db"
import { bot } from "@/stories/device"

import { BotHostGroups } from "./bot-host-groups"

const cubby = bot({
  id: "bot-cubby",
  name: "Cubby",
  botId: "bubble",
  baseUrl: "https://mac-mini.local:8642/v1",
})
const scout = bot({
  id: "bot-second",
  name: "Scout",
  botId: "pixel",
  baseUrl: "https://mac-mini.local:8642/p/scout/v1",
})
const loaf = bot({
  id: "bot-third",
  name: "Loaf",
  botId: "crumb",
  baseUrl: "https://hetzner-vps.example:8642/v1",
})

interface Args {
  bots: Profile[]
}

const meta = {
  title: "Molecules/BotHostGroups",
  parameters: { layout: "padded" },
  render: (args: Args) => (
    <MemoryRouter>
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <BotHostGroups
          bots={args.bots}
          row={(one) => (
            <LinkRow
              key={one.id}
              to="#"
              leading={<Bot id={one.botId} className="size-8 shrink-0" />}
              title={one.name}
              subtitle={new URL(one.baseUrl).host}
            />
          )}
        />
      </div>
    </MemoryRouter>
  ),
} satisfies Meta<Args>

export default meta
type Story = StoryObj<Args>

/** One host draws no caption: the page reads as it always did. */
export const OneHost: Story = { args: { bots: [cubby, scout] } }

/** Two hosts, so each card is captioned by the host whose bots it holds. */
export const TwoHosts: Story = { args: { bots: [cubby, loaf, scout] } }
