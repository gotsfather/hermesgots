import type { Meta, StoryObj } from "@storybook/react-vite"
import {
  AudioLinesIcon,
  BookmarkIcon,
  BookOpenTextIcon,
  BotIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  CodeXmlIcon,
  FileIcon,
  FolderIcon,
  LayoutGridIcon,
  MessageCircleIcon,
  MicIcon,
  PanelTopIcon,
  PlusIcon,
  ScaleIcon,
  SearchIcon,
  SparklesIcon,
  SquareIcon,
  UploadIcon,
  XIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { BOTS } from "./bots"
import { ChangeBox } from "./canvas-parts"
import { Composer, EdgeNote, MadeChip, SendChoice } from "./composer"
import { ThinkingButton, ThinkingLevels, ThinkingPicker } from "./thinking-chip"
import type { Thinking as ThinkingLevel } from "@/lib/thinking-level"
import { HubScope } from "./hub-scope"
import { LocalVoiceBar } from "./local-voice-bar"
import { ModeBadge } from "./mode-badge"
import { AskBox, PillButton } from "./page-frame"
import { PickMenu } from "./pick-menu"
import { PlacesRow } from "./places-row"
import type { Place } from "./places"
import { StartBox, StartButton, StartSend, type StartChoice } from "./start-box"
import { VoiceBar, type VoiceState } from "./voice-bar"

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

/** Two-row Chat composer: message on top, + and thinking chip on bottom-left, mic and Send on bottom-right. Tap the mic to test the in-box voice switch. */
export const Empty: Story = {
  render: () => <ChatInteractiveDemo />,
}
/** The chip on the box's edge counts the files this chat holds. */
export const WithFiles: Story = {
  render: () => <ChatInteractiveDemo edge={<MadeChip label="2 files" />} />,
}
/** A message's files stand as the topmost row inside the box, above the words, and stay put while dictating. */
export const Staged: Story = {
  render: () => <StagedDemo />,
}
/** While the bot works the right button is Stop, and typing shows Next / Right now on the edge. */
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
/** A coding session's box: the mode badge sits on its + button, with the thinking chip beside it. */
export const WithMode: Story = {
  render: () => <ToolDemo start="" />,
}
/** Multiline words grow inside the top row up to eight lines, keeping the bottom controls anchored. */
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

/** Hosted speech-to-text inside the same two-row box: tap the mic or switch states to check there is zero height jump. */
export const VoiceHosted: Story = {
  render: () => <VoiceHostedDemo />,
}

/** Local speech-to-text (Dictation Dune) inside the same box: tap the mic to watch it glide open from the two-row height. */
export const VoiceLocal: Story = {
  render: () => <VoiceLocalDemo />,
}

/** With Local Transcription on in Settings, the composer's take is the Dune animation inside the same box. */
export const LocalDictation: Story = {
  render: () => (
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
  ),
}

/** While the phone writes a local take down the same box says so, its controls waiting. */
export const LocalDictationWriting: Story = {
  render: () => (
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
  ),
}

/** When Smart cleanup has the words, the stage reads Tidying while the time hides. */
export const LocalDictationCleaning: Story = {
  render: () => (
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
  ),
}

/** Threads composer: Thread / Code session choices above, staged files inside top, + and thinking chip bottom-left, mic and Send bottom-right. */
export const Threads: Story = {
  render: () => <ThreadsDemo />,
}

/** Research composer: kind choices above, worded Start pill bottom-right (muted until typed). */
export const Research: Story = {
  render: () => <ResearchDemo />,
}

/** Meetings composer: Record / Upload / Ask choices and target chip above; tap Record to see the in-box two-row recording state. */
export const Meetings: Story = {
  render: () => <MeetingsDemo />,
}

/** Open meeting detail composer (AskBox): suggested chips above, answers pill and Send on row two. */
export const MeetingDetail: Story = {
  render: () => <MeetingDetailDemo />,
}

/** Shelf composer: Ask / Save / Upload choices above, worded Ask / Save / Choose pills bottom-right. */
export const Shelf: Story = {
  render: () => <ShelfDemo />,
}

/** Canvas home composer: Page / Widget choices above, staged files inside top, + bottom-left, Send bottom-right. */
export const Canvas: Story = {
  render: () => <CanvasDemo />,
}

/** Canvas changes composer (ChangeBox): pointed-element chip inside top, crosshair bottom-left, Send bottom-right. */
export const CanvasChanges: Story = {
  render: () => <CanvasChangesDemo />,
}

/** AskBox across Code home and Routines home: the same two-row composer shell with each screen's own controls. */
export const AskBoxes: Story = {
  render: () => <AskBoxesDemo />,
}

const DEMO_LEVELS = [0.15, 0.35, 0.65, 0.9, 0.5, 0.25, 0.75, 0.4, 0.2, 0.55, 0.8, 0.3]

function ChatInteractiveDemo({ edge }: { edge?: ReactNode }) {
  const [text, setText] = useState("")
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  const [voice, setVoice] = useState<VoiceState | null>(null)
  return (
    <Composer
      botName="Hermes"
      value={text}
      onChange={setText}
      onSend={() => setText("")}
      onTalk={() => setVoice("listening")}
      edge={edge}
      tools={<ThinkingPicker level={level} onPick={setLevel} />}
      voice={
        voice ? (
          <VoiceBar
            state={voice}
            levels={DEMO_LEVELS}
            startedAt={Date.now() - 8000}
            onCancel={() => setVoice(null)}
            onStop={() => {
              setText((was) => (was ? `${was} Check the deploy logs` : "Check the deploy logs"))
              setVoice(null)
            }}
            onSend={() => {
              setText("")
              setVoice(null)
            }}
            onRetry={() => setVoice("listening")}
          />
        ) : undefined
      }
    />
  )
}

function StagedDemo() {
  const [text, setText] = useState("")
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  const [held, setHeld] = useState(["brief.pdf", "pricing-hero.png"])
  const [voice, setVoice] = useState<VoiceState | null>(null)
  return (
    <Composer
      botName="Hermes"
      value={text}
      onChange={setText}
      ready={held.length > 0}
      onTalk={() => setVoice("listening")}
      tools={<ThinkingPicker level={level} onPick={setLevel} />}
      voice={
        voice ? (
          <VoiceBar
            state={voice}
            levels={DEMO_LEVELS}
            startedAt={Date.now() - 5000}
            onCancel={() => setVoice(null)}
            onStop={() => setVoice(null)}
            onSend={() => setVoice(null)}
            onRetry={() => setVoice("listening")}
          />
        ) : undefined
      }
      files={
        held.length > 0 ? (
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
        ) : undefined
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
      <div className="w-[280px] rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border">
        <ThinkingLevels level={level} onPick={setLevel} />
      </div>
    </div>
  )
}

function BusyDemo() {
  const [text, setText] = useState("Also check the hallway")
  const [now, setNow] = useState(false)
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  return (
    <Composer
      botName="Hermes"
      value={text}
      onChange={setText}
      busy
      steer={now}
      tools={<ThinkingPicker level={level} onPick={setLevel} />}
      edge={text.trim() ? <SendChoice botName="Hermes" now={now} onChange={setNow} /> : undefined}
    />
  )
}

function PlacesDemo() {
  const [place, setPlace] = useState<Place>("chat")
  return <PlacesRow current={place} waiting={3} onGo={setPlace} />
}

function ToolDemo({ start }: { start: string }) {
  const [text, setText] = useState(start)
  const [level, setLevel] = useState<ThinkingLevel>("high")
  return (
    <Composer
      botName="Hermes"
      value={text}
      onChange={setText}
      mode="auto"
      tools={<ThinkingPicker level={level} onPick={setLevel} />}
    />
  )
}

function SkillsDemo() {
  const [text, setText] = useState("/plan and ask @Scout")
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  return (
    <div className="pt-[280px]">
      <Composer
        botName="Hermes"
        value={text}
        onChange={setText}
        tools={<ThinkingPicker level={level} onPick={setLevel} />}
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

function VoiceHostedDemo() {
  const [mode, setMode] = useState<"typing" | VoiceState>("typing")
  const [text, setText] = useState("")
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5 px-4">
        {(["typing", "listening", "hearing", "failed"] as const).map((next) => (
          <button
            key={next}
            type="button"
            onClick={() => setMode(next)}
            className={`h-8 rounded-full px-3 text-xs font-medium capitalize ${
              mode === next
                ? "bg-(--hub) text-primary-foreground"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {next}
          </button>
        ))}
      </div>
      <Composer
        botName="Hermes"
        value={text}
        onChange={setText}
        onTalk={() => setMode("listening")}
        tools={<ThinkingPicker level={level} onPick={setLevel} />}
        voice={
          mode !== "typing" ? (
            <VoiceBar
              state={mode}
              levels={DEMO_LEVELS}
              startedAt={Date.now() - 12000}
              failure="Couldn’t reach the host to transcribe that."
              onCancel={() => setMode("typing")}
              onStop={() => {
                setText("Deploy the staging build after the tests pass")
                setMode("typing")
              }}
              onSend={() => {
                setText("")
                setMode("typing")
              }}
              onRetry={() => setMode("listening")}
            />
          ) : undefined
        }
      />
    </div>
  )
}

function VoiceLocalDemo() {
  const [mode, setMode] = useState<"typing" | "listening" | "writing" | "tidying">("typing")
  const [text, setText] = useState("")
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5 px-4">
        {(["typing", "listening", "writing", "tidying"] as const).map((next) => (
          <button
            key={next}
            type="button"
            onClick={() => setMode(next)}
            className={`h-8 rounded-full px-3 text-xs font-medium capitalize ${
              mode === next
                ? "bg-(--hub) text-primary-foreground"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {next}
          </button>
        ))}
      </div>
      <Composer
        botName="Hermes"
        value={text}
        onChange={setText}
        onTalk={() => setMode("listening")}
        tools={<ThinkingPicker level={level} onPick={setLevel} />}
        voice={
          mode !== "typing" ? (
            <LocalVoiceBar
              state={mode === "listening" ? "listening" : "hearing"}
              cleaning={mode === "tidying"}
              words={["Pack", "the", "tent", "and", "the", "blue", "kettle"]}
              levels={[0.35, 0.7]}
              onCancel={() => setMode("typing")}
              onStop={() => {
                setText("Pack the tent and the blue kettle")
                setMode("typing")
              }}
              onSend={() => {
                setText("")
                setMode("typing")
              }}
            />
          ) : undefined
        }
      />
    </div>
  )
}

const THREAD_CHOICES: StartChoice[] = [
  { id: "thread", label: "Thread", icon: MessageCircleIcon },
  { id: "code", label: "Code session", icon: CodeXmlIcon, target: true },
]

function ThreadsDemo() {
  const [choice, setChoice] = useState("thread")
  const [text, setText] = useState("")
  const [level, setLevel] = useState<ThinkingLevel>("medium")
  const [files, setFiles] = useState(["spec.md"])
  const codeOn = choice === "code"
  return (
    <StartBox
      choices={THREAD_CHOICES}
      value={choice}
      onChoice={setChoice}
      text={text}
      onText={setText}
      ready={files.length > 0}
      files={files.map((name) => ({
        name,
        onRemove: () => setFiles((all) => all.filter((one) => one !== name)),
      }))}
      placeholder={codeOn ? "What should it do?" : "Start a new thread with Hermes"}
      target={<StartBox.Target icon={FolderIcon} name="Gots" label="Project: Gots" />}
      before={
        <>
          <button
            type="button"
            aria-label="Add a photo, file or skill"
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <PlusIcon className="size-5" />
            {codeOn && <ModeBadge mode="accept_edits" />}
          </button>
          <span className="mr-1 -ml-1.5 flex shrink-0 items-center">
            <ThinkingPicker level={level} onPick={setLevel} />
          </span>
        </>
      }
      onTalk={() => undefined}
      after={(typed) => <StartSend typed={typed} />}
    />
  )
}

const RESEARCH_CHOICES: StartChoice[] = [
  { id: "learn", label: "Learn", icon: BookOpenTextIcon },
  { id: "compare", label: "Compare", icon: ScaleIcon },
  { id: "decide", label: "Decide", icon: SparklesIcon },
  { id: "explore", label: "Explore", icon: SearchIcon },
]

function ResearchDemo() {
  const [choice, setChoice] = useState("learn")
  const [text, setText] = useState("")
  return (
    <StartBox
      choices={RESEARCH_CHOICES}
      value={choice}
      onChoice={setChoice}
      text={text}
      onText={setText}
      placeholder="How does SQLite WAL handle concurrent readers?"
      label="Start research"
      after={(typed) => (
        <StartButton type="submit" label="Start research" disabled={!typed}>
          Start
        </StartButton>
      )}
    />
  )
}

const MEETING_CHOICES: StartChoice[] = [
  { id: "record", label: "Record", icon: MicIcon, tone: "red", target: true },
  { id: "upload", label: "Upload", icon: UploadIcon, target: true },
  { id: "ask", label: "Ask", icon: AudioLinesIcon, target: true },
]

function MeetingsDemo() {
  const [choice, setChoice] = useState("record")
  const [text, setText] = useState("")
  const [recording, setRecording] = useState(false)
  return (
    <StartBox
      choices={MEETING_CHOICES}
      targetAlways
      value={choice}
      onChoice={(id) => {
        if (!recording) setChoice(id)
      }}
      text={text}
      onText={setText}
      placeholder={
        choice === "record"
          ? "Hermes writes it up"
          : choice === "upload"
            ? "A recording or a transcript"
            : "Ask about this meeting"
      }
      target={
        choice === "ask" ? (
          <StartBox.Target
            icon={CalendarDaysIcon}
            name="Sprint review"
            label="Meeting: Sprint review"
          />
        ) : (
          <StartBox.Target icon={FolderIcon} name="No project" label="Project: No project" />
        )
      }
      after={(typed) => {
        if (choice === "record")
          return (
            <StartButton
              tone="destructive"
              round
              label="Start recording"
              onClick={() => setRecording(true)}
            >
              <span aria-hidden className="size-2.5 rounded-full bg-background" />
            </StartButton>
          )
        if (choice === "upload") return <StartButton tone="foreground">Choose</StartButton>
        return (
          <StartButton type="submit" disabled={!typed}>
            Ask
          </StartButton>
        )
      }}
    >
      {recording ? (
        <div className="flex flex-col">
          <div className="flex min-h-[40px] items-center gap-2 px-4 pt-3 pb-1">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse"
            />
            <span className="min-w-0 flex-1 text-base leading-6 font-medium tabular-nums">
              Recording 0:14
            </span>
          </div>
          <div className="flex min-h-[50px] items-center justify-end gap-1 pt-0.5 pr-1.5 pb-1 pl-1">
            <button
              type="button"
              aria-label="Stop recording"
              onClick={() => setRecording(false)}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-semibold text-background"
            >
              <SquareIcon aria-hidden className="size-3.5 fill-current" />
              Stop
            </button>
          </div>
        </div>
      ) : undefined}
    </StartBox>
  )
}

function MeetingDetailDemo() {
  const [text, setText] = useState("")
  return (
    <AskBox
      className="px-4 py-0"
      label="Ask about this meeting"
      value={text}
      onChange={setText}
      after={<PillButton size={38}>2 answers</PillButton>}
    />
  )
}

const SHELF_CHOICES: StartChoice[] = [
  { id: "ask", label: "Ask", icon: SearchIcon },
  { id: "save", label: "Save", icon: BookmarkIcon },
  { id: "upload", label: "Upload", icon: UploadIcon },
]

function ShelfDemo() {
  const [choice, setChoice] = useState("ask")
  const [text, setText] = useState("")
  return (
    <StartBox
      choices={SHELF_CHOICES}
      value={choice}
      onChoice={setChoice}
      text={text}
      onText={setText}
      placeholder={
        choice === "ask"
          ? "Ask what you saved…"
          : choice === "upload"
            ? "A file, up to 10 MB"
            : "Paste a link or some words"
      }
      after={(typed) =>
        choice === "upload" ? (
          <StartButton tone="foreground">Choose</StartButton>
        ) : choice === "save" ? (
          <StartButton type="submit" disabled={!typed}>
            Save
          </StartButton>
        ) : (
          <StartButton type="submit" disabled={!typed}>
            Ask
          </StartButton>
        )
      }
    />
  )
}

const CANVAS_CHOICES: StartChoice[] = [
  { id: "page", label: "Page", icon: PanelTopIcon },
  { id: "widget", label: "Widget", icon: LayoutGridIcon },
]

function CanvasDemo() {
  const [choice, setChoice] = useState("page")
  const [text, setText] = useState("")
  const [files, setFiles] = useState(["wireframe.png"])
  return (
    <StartBox
      choices={CANVAS_CHOICES}
      value={choice}
      onChoice={setChoice}
      text={text}
      onText={setText}
      placeholder={choice === "widget" ? "What should the widget show?" : "Make something…"}
      files={files.map((name) => ({
        name,
        onRemove: () => setFiles((all) => all.filter((one) => one !== name)),
      }))}
      before={
        <button
          type="button"
          aria-label="Add files"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <PlusIcon className="size-5" />
        </button>
      }
      after={(typed) => <StartSend typed={typed} />}
    />
  )
}

function CanvasChangesDemo() {
  const [text, setText] = useState("")
  const [pointAt, setPointAt] = useState<string | undefined>("Header card")
  return (
    <div className="px-4">
      <ChangeBox
        value={text}
        onChange={setText}
        pointAt={pointAt}
        onPoint={() => setPointAt("Header card")}
        onUnpoint={() => setPointAt(undefined)}
        onSend={() => setText("")}
      />
    </div>
  )
}

function AskBoxesDemo() {
  const [codeText, setCodeText] = useState("")
  const [routineText, setRoutineText] = useState("")
  return (
    <div className="flex flex-col gap-4">
      <AskBox
        className="px-4 py-0"
        label="What should it build?"
        value={codeText}
        onChange={setCodeText}
        before={
          <button
            type="button"
            aria-label="Change project: Gots"
            className="inline-flex h-11 max-w-[45%] shrink-0 items-center gap-1 rounded-full bg-background px-3 text-sm font-medium whitespace-nowrap ring-1 ring-border"
          >
            <span className="truncate">Gots</span>
            <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        }
      />
      <AskBox
        className="px-4 py-0"
        label="What, and when?"
        value={routineText}
        onChange={setRoutineText}
        after={<PillButton size={38}>Form</PillButton>}
      />
    </div>
  )
}
