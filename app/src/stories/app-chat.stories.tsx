/**
 * The app's Chat: a bot's list of conversations, one conversation open — with a tool call in it — and
 * the blank thread a new one starts from. The thread's own states (awaiting an approval, a question to
 * answer, a pull request) sit under `App/Chat/Thread`.
 */
import type { Meta } from "@storybook/react-vite"

import { BOTS, type DeviceChat } from "./device"
import { LAPTOP, chats, screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Chat", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

const working: DeviceChat[] = [
  {
    id: "w1",
    bot: "bot-cubby",
    title: "Run the tests",
    ago: 2,
    messages: [
      { role: "user", content: "Run the tests and tell me what fails." },
      {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "call-1",
            type: "function",
            function: { name: "terminal", arguments: '{"command":"pnpm test"}' },
          },
        ],
      },
      {
        role: "tool",
        tool_call_id: "call-1",
        tool_name: "terminal",
        content: '{"output":"2 failing","exit_code":1}',
      },
      {
        role: "assistant",
        content:
          "Two tests fail:\n\n1. `chat-list` ordering\n2. `sort` direction\n\nShall I fix them?",
      },
    ],
  },
]

// A bot's list has an address of its own: the bot's own address lands on its Main (and, with no Main
// in this device, lands the bot's settings instead, ADR 0213).
export const List: Story = screen("/b/bot-cubby/sidechats", { chats })
export const ListLaptop: Story = screen("/b/bot-cubby/sidechats", { chats }, LAPTOP)
export const ListEmpty: Story = screen("/b/bot-cubby/sidechats", { chats: [] })
export const ListHostAway: Story = screen("/b/bot-cubby/sidechats", { chats, host: "away" })
export const OneBotOnly: Story = screen("/b/bot-cubby/sidechats", { bots: [BOTS[0]], chats })
export const Open: Story = screen("/c/c1", { chats })
export const OpenLaptop: Story = screen("/c/c1", { chats }, LAPTOP)
export const OpenWithTools: Story = screen("/c/w1", { chats: working })
export const OpenWithToolsLaptop: Story = screen("/c/w1", { chats: working }, LAPTOP)
export const Blank: Story = screen("/c/new-story-chat", { chats: [] })
