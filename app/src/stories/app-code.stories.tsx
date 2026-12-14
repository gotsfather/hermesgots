/**
 * The app's Code: the Code list with project sessions in it, and with nothing in it.
 */
import type { Meta } from "@storybook/react-vite"

import type { DeviceChat } from "./device"
import { screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Code", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

const sessions: DeviceChat[] = [
  { id: "s1", bot: "bot-cubby", title: "Add the outputs pill", ago: 4, projectId: "p1" },
  { id: "s2", bot: "bot-cubby", title: "Fix the sort arrow", ago: 120, projectId: "p1" },
]

export const WithSessions: Story = screen("/code", { chats: sessions })
export const Empty: Story = screen("/code", { chats: [] })
