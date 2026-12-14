/**
 * The app's Home: every bot this device knows, and the new conversation each one opens.
 */
import type { Meta } from "@storybook/react-vite"

import type { DeviceBot } from "./device"
import { chats, screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Home", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

const twoHosts: DeviceBot[] = [
  { id: "bot-cubby", name: "Cubby", botId: "bubble", baseUrl: "https://mac-mini.local:8642/v1" },
  {
    id: "bot-second",
    name: "Scout",
    botId: "pixel",
    baseUrl: "https://mac-mini.local:8642/p/scout/v1",
  },
  {
    id: "bot-third",
    name: "Cubby",
    botId: "crumb",
    baseUrl: "https://hetzner-vps.example:8642/v1",
  },
]

export const OneHost: Story = screen("/", { chats })
export const TwoHosts: Story = screen("/", { chats, bots: twoHosts })
