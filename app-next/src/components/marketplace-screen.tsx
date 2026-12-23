/**
 * Marketplace design board. All catalogue entries and installation states here are illustrative.
 * The board never calls a host or contains a registry URL; the real catalogues and host contracts
 * will be chosen separately.
 */
import {
  BookOpenIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  CodeXmlIcon,
  DownloadIcon,
  EllipsisIcon,
  FileTextIcon,
  GlobeIcon,
  GitPullRequestIcon,
  KeyRoundIcon,
  LayersIcon,
  ListChecksIcon,
  MailIcon,
  PowerIcon,
  Trash2Icon,
  PencilIcon,
  PlugIcon,
  PlusIcon,
  PuzzleIcon,
  SearchIcon,
  ServerIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TerminalIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react"
import { useId, useState, type ReactNode } from "react"

import { botById, hostKeyOf, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { SearchField } from "./search-field"
import { Segmented } from "./segmented"
import { BottomSheet, SheetHead } from "./sheets"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { cn } from "@/lib/utils"

type Kind = "skill" | "mcp" | "plugin"
type Filter = "all" | Kind
type Status = "installed" | "disabled" | "needs-setup"
type View = "discover" | "installed"
export type MarketplaceMoment =
  | "discover"
  | "skills"
  | "mcp"
  | "plugins"
  | "installed"
  | "skill-detail"
  | "mcp-setup"
  | "plugin-detail"
  | "custom"
  | "search"
  | "empty"
  | "create"
  | "lineup-discover"
  | "lineup-installed"
  | "lineup-install"
  | "lineup-plugin-install"
  | "lineup-mcp-setup"

type PreviewIcon = {
  src: string
  mimeType: "image/png"
  sizes: string[]
  theme?: "light" | "dark"
}
type Entry = {
  id: string
  name: string
  description: string
  kind: Kind
  icon: LucideIcon
  category: string
  detail: string
  use: string[]
  needs?: string
  token?: boolean
  optionalToken?: boolean
  icons?: PreviewIcon[]
}

const CATALOGUE: Entry[] = [
  {
    id: "review",
    name: "Code reviewer",
    kind: "skill",
    icon: GitPullRequestIcon,
    category: "Development",
    description: "Find bugs, risks and missing tests before shipping.",
    detail:
      "Review a change for correctness, security and regressions, with findings ordered by severity.",
    use: [
      "Review a pull request",
      "Check a patch against its requirements",
      "Suggest targeted regression tests",
    ],
  },
  {
    id: "github",
    name: "GitHub",
    kind: "mcp",
    icon: CodeXmlIcon,
    // These are the official GitHub MCP server's own fixture icons, served locally in Storybook.
    icons: [
      {
        src: new URL("./marketplace-fixtures/github-light.png", import.meta.url).href,
        mimeType: "image/png",
        sizes: ["24x24"],
        theme: "light",
      },
      {
        src: new URL("./marketplace-fixtures/github-dark.png", import.meta.url).href,
        mimeType: "image/png",
        sizes: ["24x24"],
        theme: "dark",
      },
    ],
    category: "Development",
    description: "Work with repositories, issues and pull requests.",
    detail:
      "Connect a GitHub account so your bot can inspect repositories and work with the tools you configure.",
    use: [
      "Search issues and pull requests",
      "Read repository files",
      "Create and update issues with your approval",
    ],
    token: true,
    needs: "GitHub access token with the repository permissions you choose.",
  },
  {
    id: "documents",
    name: "Document toolkit",
    kind: "plugin",
    icon: FileTextIcon,
    category: "Productivity",
    description: "Add document processing tools to your Hermes host.",
    detail: "A sample Hermes extension that adds tools for extracting and preparing documents.",
    use: ["Extract text from documents", "Read metadata", "Prepare document summaries"],
    needs: "Runs code on your Hermes host and may require a host restart.",
  },
  {
    id: "meeting",
    name: "Meeting prep",
    kind: "skill",
    icon: CalendarDaysIcon,
    category: "Productivity",
    description: "Turn a meeting into a useful agenda and briefing.",
    detail: "Prepare a compact agenda, relevant context, decisions to make and questions to ask.",
    use: ["Prepare an agenda", "Review previous decisions", "Draft follow-up questions"],
  },
  {
    id: "writing",
    name: "Writing style",
    kind: "skill",
    icon: PencilIcon,
    category: "Writing",
    description: "Draft clear messages in your own voice.",
    detail: "Apply your preferred tone and formatting to drafts without changing their meaning.",
    use: ["Rewrite an email", "Make a long message concise", "Draft a reply"],
  },
  {
    id: "research",
    name: "Source checker",
    kind: "skill",
    icon: ShieldCheckIcon,
    category: "Research",
    description: "Check claims against the evidence you provide.",
    detail:
      "Separate supported claims, uncertainty and missing evidence before drawing conclusions.",
    use: ["Check a report", "Compare conflicting sources", "Flag unsupported claims"],
  },
  {
    id: "calendar",
    name: "Google Calendar",
    kind: "mcp",
    icon: CalendarDaysIcon,
    category: "Productivity",
    description: "Read calendars and help coordinate your day.",
    detail: "Give your bot access to calendar tools through a configured MCP server.",
    use: ["Find upcoming events", "Check available times", "Prepare calendar changes"],
    needs: "An account connection with the requested calendar access.",
  },
  {
    id: "notion",
    name: "Notion",
    kind: "mcp",
    icon: BookOpenIcon,
    category: "Productivity",
    description: "Find pages and work with your knowledge base.",
    detail: "Connect workspace tools to review pages and prepare changes to your notes.",
    use: ["Find project notes", "Read pages", "Draft documentation"],
    token: true,
    needs: "Workspace integration token and access to the pages you select.",
  },
  {
    id: "mail",
    name: "Outlook",
    kind: "mcp",
    icon: MailIcon,
    category: "Communication",
    description: "Search messages and prepare replies.",
    detail: "Connect Outlook through an email MCP server with the permissions you choose.",
    use: ["Search messages", "Summarize threads", "Draft replies"],
    needs: "An account connection with your chosen mail access.",
  },
  {
    id: "web",
    name: "Web reader",
    kind: "plugin",
    icon: GlobeIcon,
    category: "Research",
    description: "Give Hermes tools for reading web pages.",
    detail: "A sample host extension that retrieves and extracts readable web content.",
    use: ["Read a web page", "Extract reference material", "Return citations"],
    needs: "Runs code on the host and makes network requests.",
  },
  {
    id: "files",
    name: "File utilities",
    kind: "plugin",
    icon: TerminalIcon,
    category: "Development",
    description: "Add utilities for working with host files.",
    detail: "A sample host extension with tools for inspecting and organizing files.",
    use: ["Inspect file metadata", "Organize supported files", "Prepare file changes"],
    needs: "Runs code on the host with the host's granted file access.",
  },
  {
    id: "weekly",
    name: "Weekly review",
    kind: "skill",
    icon: ListChecksIcon,
    category: "Productivity",
    description: "Review progress and plan priorities for next week.",
    detail: "Turn recorded work into a short summary, unresolved items and a realistic plan.",
    use: ["Summarize progress", "Identify blockers", "Plan priorities"],
  },
]

const KINDS: { value: Kind; label: string; caption: string; icon: LucideIcon }[] = [
  {
    value: "skill",
    label: "Skills",
    caption: "Teach your bot how to do things.",
    icon: SparklesIcon,
  },
  {
    value: "mcp",
    label: "MCP servers",
    caption: "Connect tools, services and data.",
    icon: PlugIcon,
  },
  {
    value: "plugin",
    label: "Hermes plugins",
    caption: "Extend what your Hermes host can do.",
    icon: PuzzleIcon,
  },
]
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "skill", label: "Skills" },
  { value: "mcp", label: "MCP" },
  { value: "plugin", label: "Plugins" },
]
const TARGETS = [botById("hermes"), botById("ledger"), botById("scout")]
const VIEWS = [
  { label: "Discover", value: "discover" },
  { label: "Installed", value: "installed" },
] as const

type Target = { key: string; name: string; bots: Bot[]; host: string; hostScoped: boolean }
type Installation = Target & { status: Status }
type Layer =
  | { kind: "detail" | "pick"; id: string }
  | { kind: "setup"; id: string; remaining: string[]; total: number }
  | { kind: "remove"; id: string; target: string }
  | { kind: "custom" | "create" }

const stateKey = (entry: Entry, target: Target) => `${target.key}:${entry.id}`
const actionOf = (entry: Entry) => (entry.kind === "mcp" ? "Connect" : "Install")
const kindLabel = (entry: Entry) =>
  entry.kind === "skill" ? "Skill" : entry.kind === "mcp" ? "MCP server" : "Hermes plugin"
const statusLabel = (status: Status, entry: Entry) =>
  status === "installed"
    ? entry.kind === "mcp"
      ? "Connected"
      : "Installed"
    : status === "disabled"
      ? "Disabled"
      : "Needs setup"

const seedStates: Record<string, Status> = {
  "bot:hermes:meeting": "installed",
  "bot:ledger:meeting": "disabled",
  "bot:hermes:writing": "disabled",
  "bot:hermes:notion": "needs-setup",
  "host:Home server:web": "installed",
  "bot:scout:research": "installed",
  "bot:scout:github": "installed",
  "bot:ledger:mail": "installed",
}

/** A plugin's destination is one host, even if several selected bots belong to it. */
function targetsFor(entry: Entry, context: Bot[]): Target[] {
  if (entry.kind !== "plugin")
    return context.map((bot) => ({
      key: `bot:${bot.id}`,
      name: bot.name,
      bots: [bot],
      host: bot.host,
      hostScoped: false,
    }))
  return [...new Map(context.map((bot) => [hostKeyOf(bot), bot])).entries()].map(([key, bot]) => ({
    key: `host:${key}`,
    name: bot.host,
    host: bot.host,
    bots: TARGETS.filter((one) => hostKeyOf(one) === key),
    hostScoped: true,
  }))
}

function targetCount(targets: Target[]) {
  const count = targets.length
  const noun = targets[0]?.hostScoped ? "host" : "bot"
  return `${count} ${noun}${count === 1 ? "" : "s"}`
}

/** MCP icon artwork is publisher metadata, not an arbitrary tool/action symbol. */
function IconTile({ entry, large = false }: { entry: Entry; large?: boolean }) {
  const Icon = entry.icon
  const initials = entry.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl",
        entry.kind === "skill"
          ? "bg-success/12 text-success-ink"
          : entry.kind === "mcp"
            ? "bg-muted text-foreground ring-1 ring-border/70"
            : "bg-routine-soft text-routine-ink",
        large ? "size-14" : "size-11",
      )}
    >
      {entry.kind === "mcp" ? (
        entry.icons?.length ? (
          entry.icons.map((icon) => (
            <img
              key={icon.src}
              src={icon.src}
              alt=""
              data-marketplace-provider-icon
              className={cn(
                large ? "size-8" : "size-6",
                icon.theme === "light" && "dark:hidden",
                icon.theme === "dark" && "hidden dark:block",
              )}
            />
          ))
        ) : (
          <span data-marketplace-icon-fallback className="text-sm font-semibold tracking-tight">
            {initials}
          </span>
        )
      ) : (
        <Icon strokeWidth={1.8} className={large ? "size-7" : "size-5"} />
      )}
    </span>
  )
}

function SectionHead({ title, sub, end }: { title: string; sub?: string; end?: ReactNode }) {
  return (
    <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {end}
    </div>
  )
}

function IconAction({
  icon: Icon,
  label,
  onClick,
  destructive = false,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  destructive?: boolean
}) {
  return (
    <Button
      variant={destructive ? "destructive" : "outline"}
      size="icon"
      className="size-11"
      aria-label={label}
      title={label}
      onClick={onClick}
      data-marketplace-icon-action
    >
      <Icon aria-hidden className="size-5" />
    </Button>
  )
}

function rowAction(entry: Entry, installations: Installation[]) {
  const needsSetup = installations.length === 1 && installations[0].status === "needs-setup"
  return needsSetup
    ? { label: `Set up ${entry.name}`, icon: KeyRoundIcon }
    : installations.length
      ? { label: `Manage ${entry.name}`, icon: EllipsisIcon }
      : {
          label: `${actionOf(entry)} ${entry.name}`,
          icon: entry.kind === "mcp" ? PlugIcon : DownloadIcon,
        }
}

function BotCoins({ bots }: { bots: Bot[] }) {
  const names = bots.map((bot) => bot.name).join(", ")
  return (
    <span
      className="inline-flex shrink-0 items-center -space-x-1"
      aria-label={names}
      role="img"
      title={names}
      data-marketplace-bot-coins
    >
      {bots.slice(0, 3).map((bot) => (
        <CoinFace
          key={bot.id}
          coin={bot}
          size={22}
          cue={false}
          className="rounded-full bg-card ring-2 ring-card"
        />
      ))}
      {bots.length > 3 && (
        <span
          aria-hidden
          className="inline-flex size-[22px] items-center justify-center rounded-full bg-muted text-[10px] font-semibold ring-2 ring-card"
        >
          +{bots.length - 3}
        </span>
      )}
    </span>
  )
}

function InstallSummary({
  entry,
  installations,
  lineup,
}: {
  entry: Entry
  installations: Installation[]
  lineup: boolean
}) {
  if (!installations.length) return null
  const counts = (["installed", "disabled", "needs-setup"] as const)
    .map((status) => ({
      status,
      count: installations.filter((one) => one.status === status).length,
    }))
    .filter((one) => one.count)
  const bots = [
    ...new Map(installations.flatMap((one) => one.bots).map((bot) => [bot.id, bot])).values(),
  ]
  return (
    <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {lineup && <BotCoins bots={bots} />}
      {entry.kind === "plugin" && (
        <span className="whitespace-nowrap">{targetCount(installations)}</span>
      )}
      {counts.map(({ status, count }) => (
        <span
          key={status}
          className={cn(
            "flex items-center gap-1 font-medium whitespace-nowrap",
            status === "installed"
              ? "text-success-ink"
              : status === "needs-setup"
                ? "text-warning-ink"
                : "",
          )}
        >
          {status === "installed" ? (
            <CheckIcon aria-hidden className="size-3" />
          ) : status === "needs-setup" ? (
            <TriangleAlertIcon aria-hidden className="size-3" />
          ) : null}
          {counts.length > 1
            ? `${count} ${statusLabel(status, entry).toLowerCase()}`
            : statusLabel(status, entry)}
        </span>
      ))}
    </span>
  )
}

function ItemRow({
  entry,
  installations,
  lineup,
  onOpen,
  onAction,
}: {
  entry: Entry
  installations: Installation[]
  lineup: boolean
  onOpen: () => void
  onAction: () => void
}) {
  const action = rowAction(entry, installations)
  const summaryId = useId()
  return (
    <div data-marketplace-entry={entry.id} className="flex items-center gap-2 px-3 py-2.5">
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
        onClick={onOpen}
        aria-label={`View ${entry.name}`}
        aria-describedby={installations.length ? summaryId : undefined}
      >
        <IconTile entry={entry} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{entry.name}</span>
          <span
            className={cn(
              "mt-0.5 block text-[13px] leading-snug text-muted-foreground",
              entry.kind === "skill" ? "truncate" : "line-clamp-2",
            )}
          >
            {entry.description}
          </span>
          <span id={summaryId}>
            <InstallSummary entry={entry} installations={installations} lineup={lineup} />
            {installations.length > 0 && lineup && (
              <span className="sr-only">
                Installed scope: {installations.map((target) => target.name).join(", ")}.
              </span>
            )}
          </span>
        </span>
      </button>
      <IconAction {...action} onClick={onAction} />
    </div>
  )
}

function Featured({
  entry,
  onOpen,
  onAction,
}: {
  entry: Entry
  onOpen: () => void
  onAction: () => void
}) {
  const action = rowAction(entry, [])
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-2xl bg-card p-3 ring-1 ring-border/60 sm:flex-col sm:items-stretch sm:p-4">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Explore ${entry.name}`}
        className="flex min-h-11 min-w-0 flex-1 items-start gap-3 text-left sm:flex-col"
      >
        <IconTile entry={entry} large />
        <span className="min-w-0 flex-1">
          <span className="mb-1 block text-xs font-medium text-muted-foreground">
            {kindLabel(entry)}
          </span>
          <span className="block text-[17px] font-semibold">{entry.name}</span>
          <span className="mt-1 block text-sm leading-snug text-muted-foreground">
            {entry.description}
          </span>
        </span>
      </button>
      <span className="shrink-0 self-center sm:self-end">
        <IconAction {...action} onClick={onAction} />
      </span>
    </div>
  )
}

function TargetIdentity({ target }: { target: Target }) {
  return (
    <>
      {target.hostScoped ? (
        <ServerIcon aria-hidden className="size-6 shrink-0" />
      ) : (
        <CoinFace coin={target.bots[0]} size={32} cue={false} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{target.name}</span>
        <span className="block text-xs text-muted-foreground">
          {target.hostScoped ? target.bots.map((bot) => bot.name).join(", ") : target.host}
        </span>
      </span>
      {target.hostScoped && <BotCoins bots={target.bots} />}
    </>
  )
}

function ScopeLine({ target }: { target: Target }) {
  return (
    <div className="rounded-2xl bg-muted p-3">
      <div className="flex items-center gap-3">
        <TargetIdentity target={target} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {target.hostScoped ? "Host installation · affects the bots on this host" : "Only this bot"}
      </p>
    </div>
  )
}

function Detail({
  entry,
  choices,
  installations,
  lineup,
  onClose,
  onAction,
  onSetup,
  onToggle,
  onRemove,
}: {
  entry: Entry
  choices: Target[]
  installations: Installation[]
  lineup: boolean
  onClose: () => void
  onAction: () => void
  onSetup: (target: Target) => void
  onToggle: (target: Installation) => void
  onRemove: (target: Target) => void
}) {
  const remaining = choices.filter((target) => !installations.some((one) => one.key === target.key))
  return (
    <BottomSheet label={entry.name} onClose={onClose} className="gap-4">
      <SheetHead title={kindLabel(entry)} onClose={onClose} />
      <div className="flex items-start gap-4 px-1">
        <IconTile entry={entry} large />
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight">{entry.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{entry.description}</p>
        </div>
      </div>
      {!lineup && !installations.length && choices[0] && <ScopeLine target={choices[0]} />}
      <p className="px-1 text-[15px] leading-relaxed">{entry.detail}</p>
      {entry.use.length > 0 && (
        <section className="px-1">
          <h3 className="mb-2 font-semibold">
            {entry.kind === "skill" ? "Try asking" : "What it adds"}
          </h3>
          <ul className="space-y-2">
            {entry.use.map((text) => (
              <li key={text} className="flex items-start gap-2 text-sm">
                <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                {text}
              </li>
            ))}
          </ul>
        </section>
      )}
      {entry.needs && (
        <div className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm">
          <ShieldCheckIcon aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>{entry.needs}</span>
        </div>
      )}
      {installations.length > 0 && (
        <section>
          <SectionHead
            title={entry.kind === "plugin" ? "Installed on hosts" : "Installed on bots"}
          />
          <div className="divide-y divide-border/60 rounded-2xl bg-card ring-1 ring-border/60">
            {installations.map((target) => (
              <div key={target.key} className="p-3" data-marketplace-installed-scope={target.key}>
                <div className="flex items-center gap-2">
                  <TargetIdentity target={target} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      target.status === "needs-setup"
                        ? "text-warning-ink"
                        : target.status === "installed"
                          ? "text-success-ink"
                          : "text-muted-foreground",
                    )}
                  >
                    {statusLabel(target.status, entry)}
                  </span>
                  <span className="flex shrink-0 gap-1">
                    {target.status === "needs-setup" ? (
                      <IconAction
                        icon={KeyRoundIcon}
                        label={`Set up ${entry.name} for ${target.name}`}
                        onClick={() => onSetup(target)}
                      />
                    ) : (
                      <IconAction
                        icon={PowerIcon}
                        label={`${target.status === "disabled" ? "Enable" : "Disable"} ${entry.name} for ${target.name}`}
                        onClick={() => onToggle(target)}
                      />
                    )}
                    <IconAction
                      icon={Trash2Icon}
                      label={`${entry.kind === "mcp" ? "Disconnect" : "Remove"} ${entry.name} from ${target.name}`}
                      onClick={() => onRemove(target)}
                      destructive
                    />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {remaining.length > 0 && (
        <Button className="h-11" onClick={onAction}>
          {installations.length
            ? `${actionOf(entry)} on more ${entry.kind === "plugin" ? "hosts" : "bots"}`
            : lineup
              ? `${actionOf(entry)} for ${entry.kind === "plugin" ? "hosts" : "bots"}`
              : actionOf(entry)}
        </Button>
      )}
    </BottomSheet>
  )
}

function TargetPicker({
  entry,
  choices,
  onClose,
  onDone,
}: {
  entry: Entry
  choices: Target[]
  onClose: () => void
  onDone: (targets: Target[]) => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const selected = choices.filter((one) => picked.includes(one.key))
  const hosts = entry.kind === "plugin"
  return (
    <BottomSheet
      label={`Choose ${hosts ? "hosts" : "bots"} for ${entry.name}`}
      onClose={onClose}
      className="gap-4"
    >
      <SheetHead title={`Choose ${hosts ? "hosts" : "bots"}`} sub={entry.name} onClose={onClose} />
      {hosts && (
        <p className="text-sm text-muted-foreground">
          Hermes plugins are installed once per host and may affect every bot listed there.
        </p>
      )}
      <div className="divide-y divide-border/60 rounded-2xl bg-card ring-1 ring-border/60">
        {choices.map((target) => (
          <button
            key={target.key}
            role="checkbox"
            aria-checked={picked.includes(target.key)}
            aria-label={
              hosts
                ? `${target.name}, affects ${target.bots.map((bot) => bot.name).join(", ")}`
                : target.name
            }
            type="button"
            onClick={() =>
              setPicked((prev) =>
                prev.includes(target.key)
                  ? prev.filter((key) => key !== target.key)
                  : [...prev, target.key],
              )
            }
            className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted"
          >
            <TargetIdentity target={target} />
            <span
              aria-hidden
              className={cn(
                "inline-flex size-5 shrink-0 items-center justify-center rounded-md border",
                picked.includes(target.key)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border",
              )}
            >
              {picked.includes(target.key) && <CheckIcon className="size-3.5" />}
            </span>
          </button>
        ))}
      </div>
      <Button className="h-11" disabled={!selected.length} onClick={() => onDone(selected)}>
        {selected.length
          ? `${entry.kind === "mcp" ? "Continue" : "Install"} · ${targetCount(selected)}`
          : entry.kind === "mcp"
            ? "Continue"
            : "Install"}
      </Button>
    </BottomSheet>
  )
}

function Setup({
  entry,
  target,
  step,
  total,
  onClose,
  onDone,
}: {
  entry: Entry
  target: Target
  step: number
  total: number
  onClose: () => void
  onDone: () => void
}) {
  const [token, setToken] = useState("")
  return (
    <BottomSheet label={`Set up ${entry.name}`} onClose={onClose} className="gap-4">
      <SheetHead
        title={`Connect ${entry.name}`}
        sub={total > 1 ? `Bot ${step} of ${total}` : undefined}
        onClose={onClose}
      />
      <ScopeLine target={target} />
      <div className="px-1">
        <h3 className="font-semibold">Access</h3>
        <p className="mt-1 text-sm text-muted-foreground">{entry.needs}</p>
      </div>
      {entry.token || entry.optionalToken ? (
        <label className="flex flex-col gap-2 text-sm font-medium">
          Access token{entry.optionalToken && " (optional)"}
          <Input
            value={token}
            type="password"
            autoComplete="off"
            placeholder="Enter a sample token"
            className="h-12 text-base"
            onChange={(event) => setToken(event.target.value)}
          />
          <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
            <KeyRoundIcon aria-hidden className="size-3.5" /> Preview only. Use a dummy token.
          </span>
        </label>
      ) : (
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          In the app, the service will ask which account and access you want to grant. No sign-in
          occurs in this preview.
        </p>
      )}
      <Button className="h-11" disabled={entry.token && !token.trim()} onClick={onDone}>
        {entry.token || entry.optionalToken ? "Connect" : "Continue"}
      </Button>
    </BottomSheet>
  )
}

function Custom({ onClose, onSave }: { onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState("")
  const [url, setUrl] = useState("")
  let valid = false
  try {
    const endpoint = new URL(url)
    valid = endpoint.protocol === "https:" && !endpoint.username && !endpoint.password
  } catch {
    /* an incomplete entry */
  }
  return (
    <BottomSheet label="Add custom MCP server" onClose={onClose} className="gap-4">
      <SheetHead title="Add custom MCP server" sub="Remote server" onClose={onClose} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Name
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My server"
          className="h-12 text-base"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Server URL
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
          type="url"
          className="h-12 text-base"
        />
      </label>
      <p className="text-sm text-muted-foreground">
        Only connect a server you trust. Your bot can use the tools it exposes. This preview will
        not contact the endpoint.
      </p>
      <Button
        className="h-11"
        disabled={!name.trim() || !valid}
        onClick={() => onSave(name.trim())}
      >
        Continue
      </Button>
    </BottomSheet>
  )
}

function CreateSkill({
  onClose,
  onSave,
  lineup,
}: {
  onClose: () => void
  onSave: (name: string, instruction: string) => void
  lineup: boolean
}) {
  const [name, setName] = useState("")
  const [instructions, setInstructions] = useState("")
  return (
    <BottomSheet label="Create a skill" onClose={onClose} className="gap-4">
      <SheetHead title="Create a skill" onClose={onClose} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Name
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-12 text-base"
          placeholder="Weekly planning"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Instructions
        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className="min-h-36 resize-y rounded-xl border border-input bg-input/30 p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="Tell your bot what to do and when to use this skill."
        />
      </label>
      <Button
        className="h-11"
        disabled={!name.trim() || !instructions.trim()}
        onClick={() => onSave(name.trim(), instructions.trim())}
      >
        {lineup ? "Continue" : "Create skill"}
      </Button>
    </BottomSheet>
  )
}

export function MarketplaceScreen({ start = "discover" }: { start?: MarketplaceMoment }) {
  const lineup = start.startsWith("lineup-")
  const context = lineup ? TARGETS : [TARGETS[0]]
  const [view, setView] = useState<View>(
    start === "installed" || start === "empty" || start === "lineup-installed"
      ? "installed"
      : "discover",
  )
  const [filter, setFilter] = useState<Filter>(
    start === "skills" ||
      start === "skill-detail" ||
      start === "create" ||
      start === "lineup-install"
      ? "skill"
      : start === "mcp" ||
          start === "mcp-setup" ||
          start === "custom" ||
          start === "lineup-mcp-setup"
        ? "mcp"
        : start === "plugins" || start === "plugin-detail" || start === "lineup-plugin-install"
          ? "plugin"
          : "all",
  )
  const [query, setQuery] = useState(start === "search" ? "calendar" : "")
  const [states, setStates] = useState<Record<string, Status>>(start === "empty" ? {} : seedStates)
  const [extras, setExtras] = useState<Entry[]>([])
  const [layer, setLayer] = useState<Layer | null>(
    start === "skill-detail"
      ? { kind: "detail", id: "review" }
      : start === "mcp-setup"
        ? { kind: "setup", id: "github", remaining: ["bot:hermes"], total: 1 }
        : start === "plugin-detail"
          ? { kind: "detail", id: "documents" }
          : start === "lineup-install"
            ? { kind: "pick", id: "review" }
            : start === "lineup-plugin-install"
              ? { kind: "pick", id: "documents" }
              : start === "lineup-mcp-setup"
                ? {
                    kind: "setup",
                    id: "calendar",
                    remaining: ["bot:hermes", "bot:scout"],
                    total: 2,
                  }
                : start === "custom"
                  ? { kind: "custom" }
                  : start === "create"
                    ? { kind: "create" }
                    : null,
  )
  const [notice, setNotice] = useState("")
  const choicesOf = (entry: Entry) => targetsFor(entry, context)
  const installsOf = (entry: Entry): Installation[] =>
    choicesOf(entry).flatMap((target) => {
      const status = states[stateKey(entry, target)]
      return status ? [{ ...target, status }] : []
    })
  const catalogue = [...CATALOGUE, ...extras]
  const installed = catalogue.filter((entry) => installsOf(entry).length)
  const discoverable = CATALOGUE.filter((entry) => !installsOf(entry).length)
  const selectedKind = KINDS.find((kind) => kind.value === filter)
  const visible = (view === "installed" ? installed : discoverable).filter(
    (entry) =>
      (filter === "all" || entry.kind === filter) &&
      (!query.trim() ||
        `${entry.name} ${entry.description} ${entry.category} ${kindLabel(entry)}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  )
  const entry = layer && "id" in layer ? catalogue.find((one) => one.id === layer.id) : undefined
  const close = () => setLayer(null)
  const manage = (entry: Entry) => setLayer({ kind: "detail", id: entry.id })
  const apply = (entry: Entry, targets: Target[]) => {
    setStates((prev) => ({
      ...prev,
      ...Object.fromEntries(
        targets.map((target) => [stateKey(entry, target), "installed" as Status]),
      ),
    }))
    setNotice(
      `${entry.name} ${entry.kind === "mcp" ? "connected" : "installed"} for ${targets.map((target) => target.name).join(", ")}.`,
    )
  }
  const installTargets = (entry: Entry, targets: Target[]) => {
    if (!targets.length) return
    if (entry.kind === "mcp") {
      setLayer({
        kind: "setup",
        id: entry.id,
        remaining: targets.map((target) => target.key),
        total: targets.length,
      })
    } else {
      apply(entry, targets)
      setView("installed")
      close()
    }
  }
  const openInstall = (entry: Entry) => {
    const available = choicesOf(entry).filter((target) => !states[stateKey(entry, target)])
    if (lineup) setLayer({ kind: "pick", id: entry.id })
    else installTargets(entry, available)
  }
  const act = (entry: Entry) => manage(entry)
  const add = (name: string, kind: Kind, detail: string) => {
    const custom: Entry = {
      id: `custom-${extras.length}`,
      name,
      kind,
      icon: kind === "skill" ? SparklesIcon : PlugIcon,
      category: "Custom",
      description: kind === "skill" ? detail : "Custom remote server",
      detail,
      use: [],
      ...(kind === "mcp"
        ? {
            optionalToken: true,
            needs: "Review this server's access and optionally enter a sample token.",
          }
        : {}),
    }
    setExtras((prev) => [...prev, custom])
    openInstall(custom)
  }
  const changeView = (next: View) => {
    setView(next)
    setQuery("")
    setFilter("all")
    setNotice("")
  }
  const showDiscover = view === "discover" && filter === "all" && !query.trim()
  const featured = showDiscover ? discoverable.slice(0, 3) : []
  const heading = query.trim()
    ? "Search results"
    : view === "installed"
      ? (selectedKind?.label ?? "Your installations")
      : (selectedKind?.label ?? "")
  return (
    <main
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-background text-foreground"
      data-marketplace-preview
      data-marketplace-context={lineup ? "lineup" : "spotlight"}
    >
      <header className="shrink-0 border-b border-border/50 bg-background">
        <div className="mx-auto flex max-w-[1120px] items-center gap-2 px-4 pt-[max(0.5rem,var(--safe-top))] pb-2 sm:px-6">
          <LayersIcon aria-hidden className="size-6 shrink-0" />
          <h1 className="truncate text-[23px] font-semibold tracking-tight">Marketplace</h1>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-[1120px] px-4 pt-4 pb-[max(2rem,var(--safe-bottom))] sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Segmented
              label="Marketplace views"
              options={VIEWS}
              value={view}
              onChange={changeView}
              className="w-full lg:w-[300px]"
            />
            <SearchField
              value={query}
              onChange={setQuery}
              label="Search extensions"
              className="lg:max-w-[480px]"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Extension types">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                className={cn(
                  "min-h-11 rounded-full px-3 text-sm font-medium whitespace-nowrap sm:px-4",
                  filter === f.value ? "bg-foreground text-background" : "bg-muted hover:bg-accent",
                )}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
            <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
              {installed.length} installed {lineup ? "across your bots" : `for ${context[0].name}`}
            </span>
          </div>
          {notice && (
            <div
              role="status"
              className="mt-3 flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm"
            >
              <CheckIcon aria-hidden className="size-4 shrink-0 text-success-ink" />
              {notice}
            </div>
          )}
          {showDiscover && (
            <>
              <div className="mt-6 mb-5">
                <p className="text-[26px] leading-tight font-semibold tracking-tight">
                  {lineup ? "Make your bots yours." : `Make ${context[0].name} yours.`}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Teach new skills, connect services and extend your host.
                </p>
              </div>
              {!!featured.length && (
                <section>
                  <SectionHead title="Start here" />
                  <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
                    {featured.map((entry) => (
                      <Featured
                        key={entry.id}
                        entry={entry}
                        onOpen={() => manage(entry)}
                        onAction={() => act(entry)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          {heading && (
            <div className="mt-6 mb-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[24px] font-semibold tracking-tight">{heading}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {query.trim()
                    ? `${visible.length} matches`
                    : view === "installed"
                      ? `${visible.length} ${lineup ? "across your bots and hosts" : `on ${context[0].name} and its host`}`
                      : selectedKind?.caption}
                </p>
              </div>
              {!query.trim() && (filter === "skill" || filter === "mcp") && (
                <Button
                  variant="secondary"
                  className="h-11"
                  onClick={() => setLayer({ kind: filter === "skill" ? "create" : "custom" })}
                >
                  <PlusIcon aria-hidden className="size-4" />{" "}
                  {filter === "skill" ? "Create" : "Custom"}
                </Button>
              )}
            </div>
          )}
          {!visible.length && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-10 text-center">
              <SearchIcon aria-hidden className="size-8 text-muted-foreground" />
              <h3 className="font-semibold">
                {query
                  ? "No matches"
                  : view === "installed"
                    ? "Nothing installed yet"
                    : "Nothing new in this category"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {query
                  ? "Try a different name or category."
                  : view === "installed"
                    ? "Discover extensions for your bots."
                    : "Check Installed to manage what you already have."}
              </p>
              <Button
                variant="secondary"
                className="h-11"
                onClick={() =>
                  query ? setQuery("") : changeView(view === "installed" ? "discover" : "installed")
                }
              >
                {query
                  ? "Clear search"
                  : view === "installed"
                    ? "Browse marketplace"
                    : "View installed"}
              </Button>
            </div>
          )}
          <div
            className={cn(
              "grid gap-5",
              showDiscover && "mt-6",
              filter === "all" && "lg:grid-cols-2",
            )}
          >
            {KINDS.filter((kind) => filter === "all" || filter === kind.value).map((kind) => {
              const rows = visible.filter(
                (entry) => entry.kind === kind.value && !featured.includes(entry),
              )
              if (!rows.length) return null
              return (
                <section key={kind.value} className="min-w-0">
                  {filter === "all" && (
                    <SectionHead
                      title={kind.label}
                      sub={view === "discover" && !query ? kind.caption : undefined}
                      end={
                        showDiscover && (
                          <button
                            type="button"
                            className="flex h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-medium whitespace-nowrap hover:bg-muted"
                            onClick={() => setFilter(kind.value)}
                          >
                            See all <ChevronRightIcon aria-hidden className="size-4" />
                          </button>
                        )
                      }
                    />
                  )}
                  <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card ring-1 ring-border/60">
                    {rows.map((entry) => (
                      <ItemRow
                        key={entry.id}
                        entry={entry}
                        installations={installsOf(entry)}
                        lineup={lineup}
                        onOpen={() => manage(entry)}
                        onAction={() => act(entry)}
                      />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
          {filter === "all" && (
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setLayer({ kind: "create" })}
                className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-3 text-left"
              >
                <PlusIcon aria-hidden className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Create a skill</span>
                  <span className="block text-xs text-muted-foreground">
                    Write your own instructions
                  </span>
                </span>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setLayer({ kind: "custom" })}
                className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-3 text-left"
              >
                <PlugIcon aria-hidden className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Add custom MCP server</span>
                  <span className="block text-xs text-muted-foreground">
                    Set up a remote connection
                  </span>
                </span>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
              </button>
            </div>
          )}
        </div>
      </div>
      {layer?.kind === "detail" && entry && (
        <Detail
          entry={entry}
          choices={choicesOf(entry)}
          installations={installsOf(entry)}
          lineup={lineup}
          onClose={close}
          onAction={() => openInstall(entry)}
          onSetup={(target) => installTargets(entry, [target])}
          onToggle={(target) =>
            setStates((prev) => ({
              ...prev,
              [stateKey(entry, target)]: target.status === "disabled" ? "installed" : "disabled",
            }))
          }
          onRemove={(target) => setLayer({ kind: "remove", id: entry.id, target: target.key })}
        />
      )}
      {layer?.kind === "pick" && entry && (
        <TargetPicker
          key={entry.id}
          entry={entry}
          choices={choicesOf(entry).filter((target) => !states[stateKey(entry, target)])}
          onClose={close}
          onDone={(targets) => installTargets(entry, targets)}
        />
      )}
      {layer?.kind === "setup" &&
        entry &&
        (() => {
          const target = choicesOf(entry).find((one) => one.key === layer.remaining[0])
          if (!target) return null
          return (
            <Setup
              key={`${entry.id}:${target.key}`}
              entry={entry}
              target={target}
              step={layer.total - layer.remaining.length + 1}
              total={layer.total}
              onClose={close}
              onDone={() => {
                apply(entry, [target])
                setView("installed")
                if (layer.remaining.length > 1)
                  setLayer({ ...layer, remaining: layer.remaining.slice(1) })
                else close()
              }}
            />
          )
        })()}
      {layer?.kind === "remove" &&
        entry &&
        (() => {
          const target = choicesOf(entry).find((one) => one.key === layer.target)
          if (!target) return null
          const action = entry.kind === "mcp" ? "Disconnect" : "Remove"
          return (
            <BottomSheet label={`${action} ${entry.name}`} onClose={close}>
              <SheetHead title={`${action} ${entry.name}?`} onClose={close} />
              <ScopeLine target={target} />
              <p className="px-1 py-2 text-sm">
                This removes the extension from {target.name}. You can add it again later.
              </p>
              <Button
                variant="destructive"
                className="h-11"
                onClick={() => {
                  setStates((prev) => {
                    const next = { ...prev }
                    delete next[stateKey(entry, target)]
                    return next
                  })
                  manage(entry)
                }}
              >
                {action}
              </Button>
            </BottomSheet>
          )
        })()}
      {layer?.kind === "custom" && (
        <Custom onClose={close} onSave={(name) => add(name, "mcp", "Custom remote server")} />
      )}
      {layer?.kind === "create" && (
        <CreateSkill
          lineup={lineup}
          onClose={close}
          onSave={(name, instructions) => add(name, "skill", instructions)}
        />
      )}
    </main>
  )
}
