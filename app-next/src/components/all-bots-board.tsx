/**
 * Everyone: the precursor to a super agent. Picked like a bot, it shows every bot's threads, code and
 * canvases in the screens that already exist, and asks only two new things of them: how a row says
 * whose it is, and how a new thread, session, canvas or project says whose it will be. This board
 * draws the options side by side for review; nothing here is wired to a host.
 */
import {
  ChevronDownIcon,
  FolderIcon,
  FrameIcon,
  LayoutGridIcon,
  PlusIcon,
  type LucideIcon,
} from "lucide-react"
import { useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS, THREE, botById, type Bot } from "./bots"
import { CanvasCard, PageBars } from "./canvas-parts"
import { SEED } from "./canvas-data"
import { CoinFace } from "./coin-face"
import {
  FootSlot,
  INPUT,
  PageSheet,
  PageTitle,
  PageTopBar,
  PageFrame,
  PillButton,
  SheetField,
} from "./page-frame"
import { useDevice } from "./responsive"
import { StartBox, StartSend } from "./start-box"
import { ThreadRow } from "./thread-row"
import { THREADS, dateGroup, type Thread } from "./threads-data"
import { LeadParts } from "./work-marks"
import { ModelPill } from "./model-picker"
import { ThinkingPicker } from "./thinking-chip"
import type { Thinking } from "@/lib/thinking-level"

/** How a row in a mixed list says whose it is. */
export type BotMark = "face" | "name" | "group"
/** How a new thread, session or canvas says whose it will be. */
export type BotPickWay = "chip" | "blank" | "mention"

const hermes = BOTS[0]

/** Today's chats, each given to the bot that holds it. */
const WHO: Record<string, string> = {
  pkgs: "hermes",
  photo: "homelab",
  heat: "hermes",
  therm: "homelab",
  gym: "scout",
  leak: "chef",
  cleanup: "courier",
  invoice: "ledger",
  dent: "inbox",
  pack: "scout",
  car: "courier",
  school: "inbox",
  budget: "ledger",
  gift: "scout",
  bike: "garage",
}

const ROWS = THREADS.filter((t) => t.kind === "chat" && WHO[t.id] && !t.archived).map((t) => ({
  thread: t,
  bot: botById(WHO[t.id]),
}))

/** The last three bots a thread was started with here: the box's default is the first. */
export const RECENT = [hermes, botById("scout"), botById("courier")]

/** Each bot's default model: picking a bot puts its own back in the pill. */
const MODEL: Record<string, { model: string; provider: string; providerName: string }> = {
  hermes: { model: "claude-opus-5-5", provider: "anthropic", providerName: "Anthropic" },
  scout: { model: "gemini-3-pro", provider: "google", providerName: "Google" },
  courier: { model: "deepseek-v3.2", provider: "deepseek", providerName: "DeepSeek" },
}
export const modelOf = (b: Bot) => MODEL[b.id] ?? MODEL.courier

/** A bot's projects, by the bot: a project with two bots is listed under each. */
const PROJECTS: { id: string; name: string; bots: string[] }[] = [
  { id: "gots", name: "Gots app", bots: ["hermes"] },
  { id: "site", name: "Website", bots: ["hermes"] },
  { id: "recipes", name: "Family recipes", bots: ["hermes", "chef"] },
  { id: "homelab", name: "Homelab", bots: ["homelab"] },
  { id: "parcels", name: "Parcel tracker", bots: ["courier"] },
  { id: "invoices", name: "Invoices", bots: ["ledger"] },
]

// ---------------------------------------------------------------------------------------------
// The pieces each option is made of
// ---------------------------------------------------------------------------------------------

/**
 * The bot a new thread goes to, as a chip in the box beside + (where the model pill sits for one
 * bot, and before it: the models offered are the picked bot's).
 */
export function BotChip({
  bot,
  open,
  onClick,
  compact,
}: {
  bot: Bot
  open?: boolean
  onClick?: () => void
  /** The face alone, where the model or thinking pill stands beside it. */
  compact?: boolean
}) {
  if (compact)
    return (
      <button
        type="button"
        aria-label={`Bot: ${bot.name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={onClick}
        className={cn(
          "mr-0.5 -ml-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent",
          open && "bg-accent",
        )}
      >
        <CoinFace coin={bot} size={28} cue={false} />
      </button>
    )
  return (
    <button
      type="button"
      aria-label={`Bot: ${bot.name}`}
      aria-haspopup="listbox"
      aria-expanded={open}
      onClick={onClick}
      className={cn(
        "mr-1 -ml-1 inline-flex h-9 max-w-[160px] shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-1 text-[13px] font-semibold whitespace-nowrap hover:bg-accent",
        open ? "bg-accent" : "bg-background ring-1 ring-border ring-inset",
      )}
    >
      <CoinFace coin={bot} size={26} cue={false} />
      <span className="min-w-0 truncate">{bot.name}</span>
      <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
}

/** Who a new thread can go to: the three last picked here, then every bot by host. */
export function BotMenu({
  current,
  onPick,
  label = "Start with",
  only,
  bare,
}: {
  /** Inside a sheet, which is its card already. */
  bare?: boolean
  current?: Bot
  onPick?: (bot: Bot) => void
  label?: string
  /** Narrows the list, as a project with two bots does. */
  only?: Bot[]
}) {
  const hosts = only
    ? [{ host: "", bots: only }]
    : [...new Set(BOTS.map((b) => b.host))].map((host) => ({
        host,
        bots: BOTS.filter((b) => b.host === host && !RECENT.includes(b)),
      }))
  const row = (b: Bot) => (
    <button
      key={b.id}
      type="button"
      role="option"
      aria-selected={b.id === current?.id}
      onClick={() => onPick?.(b)}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent",
        b.id === current?.id && "bg-accent",
      )}
    >
      <CoinFace coin={b} size={32} cue={false} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{b.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{b.host}</span>
      </span>
    </button>
  )
  return (
    <div
      role="listbox"
      aria-label={label}
      className={cn(
        "overflow-hidden",
        !bare && "rounded-3xl bg-popover shadow-lg ring-1 ring-border",
      )}
    >
      <div className={cn("flex flex-col overflow-y-auto", bare ? "-mx-1.5" : "max-h-80 p-1.5")}>
        <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">
          {only ? label : "Recent"}
        </p>
        {!only && RECENT.map(row)}
        {hosts.map((h) => (
          <div key={h.host} className="flex flex-col">
            {h.host && (
              <p className="px-2 pt-3 pb-1.5 text-xs font-medium text-muted-foreground">{h.host}</p>
            )}
            {h.bots.map(row)}
          </div>
        ))}
      </div>
    </div>
  )
}

function Plus() {
  return (
    <button
      type="button"
      aria-label="Add a photo, file or skill"
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
    >
      <PlusIcon className="size-5" />
    </button>
  )
}

/** A bot's name as a section's head, for the grouped list. */
function BotHead({ bot, count }: { bot: Bot; count: number }) {
  return (
    <div className="flex items-center gap-2.5 px-2 pt-2 pb-1">
      <CoinFace coin={bot} size={28} cue={false} />
      <span className="font-semibold">{bot.name}</span>
      <span className="text-xs text-muted-foreground">
        {bot.host} · {count}
      </span>
    </div>
  )
}

function Group({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-0.5">
      {head}
      {children}
    </section>
  )
}

function DateHead({ children }: { children: ReactNode }) {
  return <p className="px-2 pt-3 pb-1 text-sm font-semibold text-muted-foreground">{children}</p>
}

/** The screen's frame in Everyone: the joined coin on the card, the title, and the box at its foot. */
export function EveryoneFrame({
  current,
  title,
  sub,
  foot,
  over,
  children,
}: {
  current: "chat" | "code" | "canvas" | "projects"
  title: string
  sub?: ReactNode
  foot?: ReactNode
  over?: ReactNode
  children: ReactNode
}) {
  const phone = useDevice() === "phone"
  const head = <PageTitle title={title} sub={sub} />
  return (
    <PageFrame current={current} bot={hermes} superAgent foot={foot} over={over}>
      <div
        className={cn(
          "mx-auto flex max-w-[720px] flex-col gap-4",
          phone ? "px-4 pb-6" : "px-7 pt-7 pb-8",
        )}
      >
        {phone ? <PageTopBar backTo="Everyone">{head}</PageTopBar> : head}
        {children}
      </div>
    </PageFrame>
  )
}

export const threadsSub = (
  <LeadParts
    parts={[
      { t: "1 needs you", tone: "info" },
      { t: ", " },
      { t: "2 working", tone: "green" },
      { t: " across 9 bots" },
    ]}
  />
)

// ---------------------------------------------------------------------------------------------
// Threads: how a row says whose it is, and how a new one says whose it will be
// ---------------------------------------------------------------------------------------------

/** Every bot's chats in one list, each row saying whose it is the way `mark` picks. */
/** A bot as its host leaves it: offline when the host is away. */
export const asOf = (b: Bot, away?: string): Bot =>
  away && b.host === away ? { ...b, presence: "offline" } : b

export function EveryoneList({ mark = "face", away }: { mark?: BotMark; away?: string }) {
  return mark === "group" ? (
    <div className="flex flex-col gap-4">
      {[...new Map(ROWS.map((r) => [r.bot.id, r.bot])).values()].map((b) => {
        const mine = ROWS.filter((r) => r.bot.id === b.id)
        return (
          <Group key={b.id} head={<BotHead bot={b} count={mine.length} />}>
            {mine.map(({ thread }) => (
              <ThreadRow key={thread.id} thread={thread} />
            ))}
          </Group>
        )
      })}
    </div>
  ) : (
    <div className="flex flex-col gap-0.5">
      {[...new Set(ROWS.map((r) => dateGroup(r.thread.day)))].map((g) => (
        <Group key={g} head={<DateHead>{g}</DateHead>}>
          {ROWS.filter((r) => dateGroup(r.thread.day) === g).map(({ thread, bot: b }) => (
            <ThreadRow key={thread.id} thread={thread} bot={asOf(b, away)} mark={mark} />
          ))}
        </Group>
      ))}
    </div>
  )
}

export function EveryoneThreads({
  mark = "face",
  pick = "chip",
  menu = false,
  typed,
  pills,
}: {
  /** The pill the box already holds beside +: the model pill, or the thinking chip. */
  pills?: "model" | "thinking"
  mark?: BotMark
  pick?: BotPickWay
  /** The bot menu is open over the box. */
  menu?: boolean
  /** Words already in the box, for the @ way. */
  typed?: string
}) {
  const [bot, setBot] = useState<Bot>(hermes)
  const [open, setOpen] = useState(menu)
  const [text, setText] = useState(typed ?? "")
  const [level, setLevel] = useState<Thinking>("medium")
  const list = <EveryoneList mark={mark} />
  const mention = pick === "mention"
  const mentioned = mention
    ? BOTS.find((b) => text.toLowerCase().startsWith(`@${b.name.toLowerCase()}`))
    : undefined
  const asking = mention && /^@\w*$/.test(text) && !mentioned
  const box = (
    <FootSlot>
      <StartBox
        value="thread"
        text={text}
        onText={setText}
        placeholder={
          mention
            ? "Start a new thread with @bot"
            : pick === "blank"
              ? "Start a new thread"
              : `Start a new thread with ${bot.name}`
        }
        marks={mentioned ? [{ start: 0, end: mentioned.name.length + 1 }] : undefined}
        menu={
          (open && pick === "chip") || asking ? (
            <BotMenu
              current={pick === "chip" ? bot : undefined}
              label={asking ? "Start it with" : "Start with"}
              onPick={(b) => {
                if (mention) setText(`@${b.name} `)
                else setBot(b)
                setOpen(false)
              }}
            />
          ) : undefined
        }
        edge={
          mentioned ? (
            <p className="flex items-center gap-1.5 px-1 text-[13px] text-muted-foreground">
              <CoinFace coin={mentioned} size={18} cue={false} />
              Goes to <span className="font-semibold text-foreground">{mentioned.name}</span>
            </p>
          ) : undefined
        }
        before={
          <>
            <Plus />
            {pick === "chip" && (
              <BotChip bot={bot} open={open} compact={!!pills} onClick={() => setOpen(!open)} />
            )}
            {pills === "model" && (
              <span className="mr-1 flex min-w-0 shrink items-center">
                <ModelPill {...modelOf(bot)} open={false} onClick={() => {}} />
              </span>
            )}
            {pills === "thinking" && (
              <span className="mr-1 flex shrink-0 items-center">
                <ThinkingPicker level={level} onPick={setLevel} />
              </span>
            )}
          </>
        }
        onTalk={() => {}}
        after={(t) => <StartSend typed={t} />}
      />
    </FootSlot>
  )
  return (
    <EveryoneFrame current="chat" title="Everyone’s threads" sub={threadsSub} foot={box}>
      {list}
    </EveryoneFrame>
  )
}

/**
 * The blank new thread page the box glides into, with the bot still to settle: the last one picked
 * stands large, the other recent ones beside it, and More opens every bot.
 */
export function EveryoneBlankStart({ more = false }: { more?: boolean }) {
  const [bot, setBot] = useState<Bot>(hermes)
  const [open, setOpen] = useState(more)
  const [text, setText] = useState("")
  const phone = useDevice() === "phone"
  const others = RECENT.filter((b) => b.id !== bot.id).slice(0, 3)
  return (
    <PageFrame
      current="chat"
      bot={hermes}
      superAgent
      foot={
        <FootSlot>
          <StartBox
            value="thread"
            text={text}
            onText={setText}
            autoFocus={!phone}
            placeholder={`Message ${bot.name}`}
            before={<Plus />}
            onTalk={() => {}}
            after={(t) => <StartSend typed={t} />}
          />
        </FootSlot>
      }
      over={
        open ? (
          <PageSheet title="Start with" onClose={() => setOpen(false)}>
            <BotMenu
              bare
              current={bot}
              label="Every bot"
              onPick={(b) => {
                setBot(b)
                setOpen(false)
              }}
            />
          </PageSheet>
        ) : undefined
      }
    >
      <div className="mx-auto flex min-h-full w-full max-w-[672px] flex-col items-center justify-center gap-5 px-4 py-8 text-center">
        <div className="flex items-end gap-3" role="radiogroup" aria-label="Who it’s for">
          <button
            type="button"
            role="radio"
            aria-checked
            aria-label={bot.name}
            className="inline-flex rounded-full"
          >
            <CoinFace coin={bot} size={96} />
          </button>
          <div className="flex items-center gap-1.5 pb-2">
            {others.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={false}
                aria-label={b.name}
                onClick={() => setBot(b)}
                className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
              >
                <CoinFace coin={b} size={36} cue={false} />
              </button>
            ))}
            <button
              type="button"
              aria-label="Every bot"
              onClick={() => setOpen(true)}
              className="inline-flex h-11 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted-foreground ring-1 ring-border ring-inset hover:bg-accent"
            >
              More
            </button>
          </div>
        </div>
        <div className="flex flex-col items-center gap-1">
          <h1 className="m-0 text-2xl font-semibold tracking-[-0.02em]">Start with {bot.name}</h1>
          <p className="m-0 text-base text-muted-foreground">{bot.host}</p>
        </div>
      </div>
    </PageFrame>
  )
}

// ---------------------------------------------------------------------------------------------
// Code: the project already names its bot
// ---------------------------------------------------------------------------------------------

/** A project in the picker, wearing the faces of the bots on it. */
function ProjectRow({
  project,
  onPick,
}: {
  project: (typeof PROJECTS)[number]
  onPick: () => void
}) {
  const faces = project.bots.map(botById)
  return (
    <button
      type="button"
      role="option"
      aria-selected={false}
      onClick={onPick}
      className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent"
    >
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted">
        <FolderIcon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{project.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {faces.map((b) => b.name).join(" and ")}
        </span>
      </span>
      <span className="flex -space-x-1.5">
        {faces.map((b) => (
          <CoinFace
            key={b.id}
            coin={b}
            size={24}
            cue={false}
            className="rounded-full ring-2 ring-popover"
          />
        ))}
      </span>
    </button>
  )
}

function ProjectMenu({ onPick }: { onPick: (id: string) => void }) {
  return (
    <div
      role="listbox"
      aria-label="Select Project"
      className="overflow-hidden rounded-3xl bg-popover shadow-lg ring-1 ring-border"
    >
      <div className="flex max-h-80 flex-col overflow-y-auto p-1.5">
        <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">Select Project</p>
        {PROJECTS.map((p) => (
          <ProjectRow key={p.id} project={p} onPick={() => onPick(p.id)} />
        ))}
      </div>
    </div>
  )
}

/** The project chip, wearing the face of the bot the session will go to. */
function ProjectChip({ name, bot, onClick }: { name: string; bot?: Bot; onClick?: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Project: ${name}${bot ? `, with ${bot.name}` : ""}`}
      onClick={onClick}
      className="inline-flex h-9 max-w-[200px] shrink-0 items-center gap-1.5 rounded-full bg-background pr-2.5 pl-1.5 text-[13px] font-semibold whitespace-nowrap ring-1 ring-border ring-inset hover:bg-accent"
    >
      {bot ? (
        <CoinFace coin={bot} size={22} cue={false} />
      ) : (
        <FolderIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      )}
      <span className="min-w-0 truncate">{name}</span>
      <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
}

const CODE_ROWS: Thread[] = THREADS.filter((t) => t.kind === "session").map((t, i) => ({
  ...t,
  project: ["Gots app", "Homelab", "Website", "Parcel tracker", "Invoices"][i % 5],
}))
const CODE_WHO = ["hermes", "homelab", "hermes", "courier", "ledger"]

export function EveryoneCode({
  start = "picked",
}: {
  start?: "menu" | "picked" | "two" | "two-menu"
}) {
  const [project, setProject] = useState(start.startsWith("two") ? "recipes" : "gots")
  const [projectsOpen, setProjectsOpen] = useState(start === "menu")
  const [botsOpen, setBotsOpen] = useState(start === "two-menu")
  const p = PROJECTS.find((x) => x.id === project) ?? PROJECTS[0]
  const two = p.bots.length > 1
  const [bot, setBot] = useState<Bot>(botById(p.bots[0]))
  const [text, setText] = useState("")
  const box = (
    <FootSlot>
      <StartBox
        value="code"
        text={text}
        onText={setText}
        placeholder="What should it do?"
        target={
          <ProjectChip
            name={p.name}
            bot={two ? undefined : botById(p.bots[0])}
            onClick={() => {
              setBotsOpen(false)
              setProjectsOpen(!projectsOpen)
            }}
          />
        }
        menu={
          projectsOpen ? (
            <ProjectMenu
              onPick={(id) => {
                setProject(id)
                setBot(botById(PROJECTS.find((x) => x.id === id)!.bots[0]))
                setProjectsOpen(false)
              }}
            />
          ) : botsOpen ? (
            <BotMenu
              label={`Bots on ${p.name}`}
              only={p.bots.map(botById)}
              current={bot}
              onPick={(b) => {
                setBot(b)
                setBotsOpen(false)
              }}
            />
          ) : undefined
        }
        before={
          <>
            <Plus />
            {two && (
              <BotChip
                bot={bot}
                open={botsOpen}
                onClick={() => {
                  setProjectsOpen(false)
                  setBotsOpen(!botsOpen)
                }}
              />
            )}
          </>
        }
        onTalk={() => {}}
        after={(t) => <StartSend typed={t} />}
      />
    </FootSlot>
  )
  return (
    <EveryoneFrame
      current="code"
      title="Everyone’s code"
      sub={
        <LeadParts
          parts={[
            { t: "1 needs you", tone: "info" },
            { t: ", " },
            { t: "2 working", tone: "green" },
          ]}
        />
      }
      foot={box}
    >
      <div className="flex flex-col gap-0.5">
        {CODE_ROWS.map((t, i) => (
          <ThreadRow key={t.id} thread={t} bot={botById(CODE_WHO[i])} mark="face" />
        ))}
      </div>
    </EveryoneFrame>
  )
}

// ---------------------------------------------------------------------------------------------
// A new project: its bot is the sheet's first row
// ---------------------------------------------------------------------------------------------

export function EveryoneNewProject({ picking = false }: { picking?: boolean }) {
  const [bot, setBot] = useState<Bot>(hermes)
  const [open, setOpen] = useState(picking)
  const [name, setName] = useState("")
  const chip = useRef<HTMLButtonElement>(null)
  return (
    <EveryoneFrame
      current="projects"
      title="Everyone’s projects"
      sub="6 projects on 2 hosts"
      over={
        <PageSheet title="New project">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Bot</span>
            <button
              ref={chip}
              type="button"
              aria-label={`Bot: ${bot.name}. Change`}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5 text-left hover:bg-accent"
            >
              <CoinFace coin={bot} size={32} cue={false} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{bot.name}</span>
                <span className="block text-xs text-muted-foreground">{bot.host}</span>
              </span>
              <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
            </button>
            {open && (
              <BotMenu
                current={bot}
                label="Make it with"
                onPick={(b) => {
                  setBot(b)
                  setOpen(false)
                }}
              />
            )}
          </div>
          {!open && (
            <>
              <SheetField label="Name">
                <input
                  className={INPUT}
                  placeholder="Smart garden"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </SheetField>
              <SheetField label="What it’s for" note="(optional)">
                <input className={INPUT} placeholder="Watering and sensors for the garden" />
              </SheetField>
              <PillButton wide dark disabled={!name.trim()}>
                Create project
              </PillButton>
            </>
          )}
        </PageSheet>
      }
    >
      <div className="h-40" />
    </EveryoneFrame>
  )
}

// ---------------------------------------------------------------------------------------------
// Canvas: the same chip, beside Page and Widget
// ---------------------------------------------------------------------------------------------

const MAKE: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "page", label: "Page", icon: FrameIcon },
  { id: "widget", label: "Widget", icon: LayoutGridIcon },
]

export function EveryoneCanvas({ menu = false }: { menu?: boolean }) {
  const [bot, setBot] = useState<Bot>(hermes)
  const [open, setOpen] = useState(menu)
  const [kind, setKind] = useState("page")
  const [text, setText] = useState("")
  const phone = useDevice() === "phone"
  const box = (
    <FootSlot>
      <StartBox
        choices={MAKE}
        value={kind}
        onChoice={setKind}
        text={text}
        onText={setText}
        placeholder={`Make something with ${bot.name}…`}
        menu={
          open ? (
            <BotMenu
              current={bot}
              onPick={(b) => {
                setBot(b)
                setOpen(false)
              }}
            />
          ) : undefined
        }
        before={
          <>
            <Plus />
            <BotChip bot={bot} open={open} onClick={() => setOpen(!open)} />
          </>
        }
        after={(t) => <StartSend typed={t} />}
      />
    </FootSlot>
  )
  return (
    <EveryoneFrame
      current="canvas"
      title="Every bot’s canvases"
      sub="7 canvases from 3 bots"
      foot={box}
    >
      <div className={cn("grid gap-3", phone ? "grid-cols-1" : "grid-cols-2")}>
        {SEED.slice(0, 6).map((c) => (
          <CanvasCard
            key={c.id}
            canvas={c}
            face
            art={
              <PageBars
                bars={c.drawn.bars.length ? c.drawn.bars : [2, 3, 2, 4, 3]}
                hue={c.hue}
                className="h-14"
              />
            }
            onOpen={() => {}}
          />
        ))}
      </div>
    </EveryoneFrame>
  )
}

/** The joined coin Everyone wears, for a reader who asks which icon it is. */
export const EVERYONE_MEMBERS = THREE
