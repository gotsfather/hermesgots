import type { Meta, StoryObj } from "@storybook/react-vite"
import { BotIcon, FileIcon, SparklesIcon, XIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { BOTS } from "./bots"
import { Composer, EdgeNote, MadeChip, SendChoice } from "./composer"
import { ThinkingButton, ThinkingLevels } from "./thinking-chip"
import type { Thinking as ThinkingLevel } from "@/lib/thinking-level"
import { HubScope } from "./hub-scope"
import { LocalVoiceBar } from "./local-voice-bar"
import { PickMenu } from "./pick-menu"
import { PlacesRow } from "./places-row"
import type { Place } from "./places"

const meta = {
  title: "Redesign/Molecules/Composer and places",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {
  render: () => <EmptyDemo />,
}
/** The chip on the box's edge counts the files this chat holds. */
export const WithFiles: Story = {
  render: () => <Composer botName="Hermes" value="" edge={<MadeChip label="2 files" />} />,
}
/** The box in use: two rows, and what the message carries above them, all inside its fill. */
export const Focused: Story = {
  render: () => <FocusedDemo />,
}
/** A message's files stand inside the box, above the words: one surface holds what is sent. */
export const Staged: Story = {
  render: () => <StagedDemo />,
}
/** While the bot works the right button is Stop, and the edge asks whether a message goes next or right now. */
export const Busy: Story = {
  render: () => <BusyDemo />,
}
export const Offline: Story = {
  render: () => (
    <Composer botName="Hermes" value="" edge={<EdgeNote>Hermes is offline</EdgeNote>} />
  ),
}
/** A mic the host can't hear says why in a note on the box's edge, in the host's own words. */
export const MicOff: Story = {
  render: () => (
    <Composer
      botName="Hermes"
      value=""
      micOff
      edge={<EdgeNote>Hermes’s host can’t turn speech into words yet.</EdgeNote>}
    />
  ),
}
/** The five places under the box. Threads counts what waits on you. */
export const Places: Story = {
  render: () => <PlacesDemo />,
}
/** A coding session's box: the mode badge sits on its + button. */
export const WithMode: Story = {
  render: () => <ToolDemo start="" />,
}
/** Words that outgrow the row move above the controls and grow there. */
export const Wrapped: Story = {
  render: () => (
    <ToolDemo start="Check the failing tests on the sync branch and fix what they show." />
  ),
}
/** How hard it thinks: a chip beside + in the box, and the ladder it opens. */
export const Thinking: Story = {
  render: () => <ThinkingDemo />,
}
/** Matched `/` skills and `@` references wear the bot's accent in the words; the menu stays plain. */
export const Skills: Story = {
  render: () => <SkillsDemo />,
}

function EmptyDemo() {
  const [text, setText] = useState("")
  return <Composer botName="Hermes" value={text} onChange={setText} />
}

function FocusedDemo() {
  const [text, setText] = useState("Summarise the brief")
  return (
    <>
      <TextFieldFocus />
      <Composer botName="Hermes" value={text} onChange={setText} />
    </>
  )
}

/** Focuses the box once it is on screen, which is the state this frame is about. */
function TextFieldFocus() {
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    requestAnimationFrame(() => {
      document.querySelector<HTMLTextAreaElement>("[data-slot='composer-field'] textarea")?.focus()
    })
  }, [])
  return null
}

function StagedDemo() {
  const [text, setText] = useState("")
  const [held, setHeld] = useState(["brief.pdf", "pricing-hero.png"])
  return (
    <Composer
      botName="Hermes"
      value={text}
      onChange={setText}
      ready={held.length > 0}
      files={
        <ul aria-label="Files in your message" className="flex flex-wrap gap-1.5">
          {held.map((name) => (
            <li
              key={name}
              className="inline-flex h-9 max-w-[220px] items-center gap-1.5 rounded-full bg-background pr-1 pl-3 text-xs font-medium shadow-sm"
            >
              <FileIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">{name}</span>
              <button
                type="button"
                aria-label={`Take ${name} out`}
                onClick={() => setHeld(held.filter((one) => one !== name))}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full hover:bg-accent"
              >
                <XIcon className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      }
    />
  )
}

function ThinkingDemo() {
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  return (
    <div className="flex flex-col gap-4">
      <Composer
        botName="Hermes"
        value=""
        tools={<ThinkingButton level={level} open onClick={() => undefined} />}
      />
      {/* The card the chip opens: it stands above the button, at the foot of the screen. */}
      <div className="w-[280px] rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border">
        <ThinkingLevels level={level} onPick={setLevel} />
      </div>
    </div>
  )
}

function BusyDemo() {
  const [now, setNow] = useState(false)
  return (
    <Composer
      botName="Hermes"
      value="Also check the hallway"
      busy
      edge={<SendChoice botName="Hermes" now={now} onChange={setNow} />}
    />
  )
}

function PlacesDemo() {
  const [place, setPlace] = useState<Place>("chat")
  return <PlacesRow current={place} waiting={3} onGo={setPlace} />
}

function ToolDemo({ start }: { start: string }) {
  const [text, setText] = useState(start)
  return <Composer botName="Hermes" value={text} onChange={setText} mode="auto" />
}

function SkillsDemo() {
  const [text, setText] = useState("/plan and ask @Scout")
  return (
    <div className="pt-[280px]">
      <Composer
        botName="Hermes"
        value={text}
        onChange={setText}
        marks={[
          { start: 0, end: 5 },
          { start: 14, end: 20 },
        ]}
        menu={
          <PickMenu
            label="Skills and commands"
            items={[
              {
                key: "skill:plan",
                name: "plan",
                sub: "Plans the work first",
                icon: SparklesIcon,
              },
              {
                key: "skill:sync",
                name: "sync",
                sub: "Keeps the device in step",
                icon: SparklesIcon,
              },
              { key: "bot:scout", name: "Scout", sub: "Bot", icon: BotIcon },
            ]}
            onPick={() => {}}
          />
        }
      />
    </div>
  )
}

/** With Local Transcription on in Settings, the composer's take is the Dune animation. */
export const LocalDictation: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value=""
        voice={
          <LocalVoiceBar
            state="listening"
            words={["Pack", "the", "tent", "and", "the", "blue"]}
            levels={[0.35, 0.7]}
            onCancel={() => undefined}
            onStop={() => undefined}
            onSend={() => undefined}
          />
        }
      />
    </HubScope>
  ),
}

/** While the phone writes a local take down the same box says so, its controls waiting. */
export const LocalDictationWriting: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value=""
        voice={
          <LocalVoiceBar
            state="hearing"
            words={["Pack", "the", "tent", "and", "the", "blue", "kettle"]}
            onCancel={() => undefined}
            onStop={() => undefined}
            onSend={() => undefined}
          />
        }
      />
    </HubScope>
  ),
}

/** When Smart cleanup has the words, the stage reads Tidying while the time hides. */
export const LocalDictationCleaning: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value=""
        voice={
          <LocalVoiceBar
            state="hearing"
            cleaning
            words={["Pack", "the", "tent", "and", "the", "blue", "kettle"]}
            onCancel={() => undefined}
            onStop={() => undefined}
            onSend={() => undefined}
          />
        }
      />
    </HubScope>
  ),
}
