/**
 * Marketplace design board. All catalogue entries and installation states here are illustrative.
 * The board never calls a host or contains a registry URL; the real catalogues and host contracts
 * will be chosen separately.
 */
import {
  ArrowRightIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CodeXmlIcon,
  FileTextIcon,
  GlobeIcon,
  GitPullRequestIcon,
  KeyRoundIcon,
  LayersIcon,
  ListChecksIcon,
  MailIcon,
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
import { useState, type ReactNode } from "react"

import { BOTS, botById } from "./bots"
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
  owner?: string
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
    name: "Email",
    kind: "mcp",
    icon: MailIcon,
    category: "Communication",
    description: "Search messages and prepare replies.",
    detail: "Connect an email MCP server with the permissions you choose.",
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
const scope = (entry: Entry, bot: (typeof BOTS)[number]) =>
  entry.kind === "plugin" ? `host:${bot.host}` : `bot:${bot.id}`
const keyOf = (entry: Entry, bot: (typeof BOTS)[number]) => `${scope(entry, bot)}:${entry.id}`
const actionOf = (entry: Entry) => (entry.kind === "mcp" ? "Connect" : "Install")
const kindLabel = (entry: Entry) =>
  entry.kind === "skill" ? "Skill" : entry.kind === "mcp" ? "MCP server" : "Hermes plugin"
const statusLabel = (s?: Status) =>
  s === "installed"
    ? "Installed"
    : s === "disabled"
      ? "Disabled"
      : s === "needs-setup"
        ? "Needs setup"
        : undefined
type Layer =
  { kind: "detail" | "setup" | "remove"; id: string } | { kind: "bot" | "custom" | "create" }

const seedStates: Record<string, Status> = {
  "bot:hermes:meeting": "installed",
  "bot:hermes:writing": "disabled",
  "bot:hermes:notion": "needs-setup",
  "host:Home server:web": "installed",
  "bot:scout:research": "installed",
}
const iconTile = (entry: Entry, large = false) => {
  const Icon = entry.icon
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl",
        entry.kind === "skill"
          ? "bg-success/12 text-success-ink"
          : entry.kind === "mcp"
            ? "bg-info/12 text-info-ink"
            : "bg-routine-soft text-routine-ink",
        large ? "size-14" : "size-11",
      )}
    >
      <Icon strokeWidth={1.8} className={large ? "size-7" : "size-5"} />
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

function ItemRow({
  entry,
  status,
  onOpen,
  onAction,
}: {
  entry: Entry
  status?: Status
  onOpen: () => void
  onAction: () => void
}) {
  return (
    <div className="flex items-center gap-2 px-3 py-2.5">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        onClick={onOpen}
        aria-label={`View ${entry.name}`}
      >
        {iconTile(entry)}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{entry.name}</span>
          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted-foreground">
            {entry.description}
          </span>
          {status && (
            <span
              className={cn(
                "mt-1 flex items-center gap-1 text-xs font-medium",
                status === "installed"
                  ? "text-success-ink"
                  : status === "needs-setup"
                    ? "text-warning-ink"
                    : "text-muted-foreground",
              )}
            >
              {status === "installed" ? (
                <CheckIcon className="size-3" />
              ) : status === "needs-setup" ? (
                <TriangleAlertIcon className="size-3" />
              ) : null}
              {status === "installed" && entry.kind === "mcp" ? "Connected" : statusLabel(status)}
            </span>
          )}
        </span>
      </button>
      <Button
        variant="outline"
        className="h-11 px-3"
        onClick={onAction}
        aria-label={`${status === "needs-setup" ? "Set up" : status ? "Manage" : actionOf(entry)} ${entry.name}`}
      >
        {status === "needs-setup" ? "Set up" : status ? "Manage" : actionOf(entry)}
      </Button>
    </div>
  )
}

function Featured({
  entry,
  status,
  onOpen,
}: {
  entry: Entry
  status?: Status
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Explore ${entry.name}`}
      className="flex min-w-0 items-start gap-3 rounded-2xl bg-card p-3 text-left ring-1 ring-border/60 hover:bg-muted sm:flex-col sm:p-4"
    >
      {iconTile(entry, true)}
      <span className="min-w-0 flex-1">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">
          {kindLabel(entry)}
        </span>
        <span className="block text-[17px] font-semibold">{entry.name}</span>
        <span className="mt-1 block text-sm leading-snug text-muted-foreground">
          {entry.description}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 self-center text-sm font-medium whitespace-nowrap sm:self-start">
        {status ? "Manage" : actionOf(entry)} <ArrowRightIcon className="size-4" aria-hidden />
      </span>
    </button>
  )
}

function ScopeLine({ entry, bot }: { entry: Entry; bot: (typeof BOTS)[number] }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted p-3">
      {entry.kind === "plugin" ? (
        <ServerIcon className="size-6 shrink-0" />
      ) : (
        <CoinFace coin={bot} size={32} cue={false} />
      )}
      <div className="min-w-0">
        <p className="text-sm font-semibold">{entry.kind === "plugin" ? bot.host : bot.name}</p>
        <p className="text-xs text-muted-foreground">
          {entry.kind === "plugin"
            ? "Host installation · may affect its bots"
            : `Only this bot · ${bot.host}`}
        </p>
      </div>
    </div>
  )
}
function Detail({
  entry,
  bot,
  status,
  onClose,
  onAction,
  onToggle,
  onRemove,
}: {
  entry: Entry
  bot: (typeof BOTS)[number]
  status?: Status
  onClose: () => void
  onAction: () => void
  onToggle: () => void
  onRemove: () => void
}) {
  return (
    <BottomSheet label={entry.name} onClose={onClose} className="gap-4">
      <SheetHead title={kindLabel(entry)} onClose={onClose} />
      <div className="flex items-start gap-4 px-1">
        {iconTile(entry, true)}
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight">{entry.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{entry.description}</p>
        </div>
      </div>
      <ScopeLine entry={entry} bot={bot} />
      <p className="px-1 text-[15px] leading-relaxed">{entry.detail}</p>
      <section className="px-1">
        <h3 className="mb-2 font-semibold">
          {entry.kind === "skill" ? "Try asking" : "What it adds"}
        </h3>
        <ul className="space-y-2">
          {entry.use.map((text) => (
            <li key={text} className="flex items-start gap-2 text-sm">
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {text}
            </li>
          ))}
        </ul>
      </section>
      {entry.needs && (
        <div className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm">
          <ShieldCheckIcon className="mt-0.5 size-5 shrink-0" />
          <span>{entry.needs}</span>
        </div>
      )}
      {status && status !== "needs-setup" ? (
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-11" variant="secondary" onClick={onRemove}>
            {entry.kind === "mcp" ? "Disconnect" : "Remove"}
          </Button>
          <Button className="h-11" onClick={onToggle}>
            {status === "disabled" ? "Enable" : "Disable"}
          </Button>
        </div>
      ) : (
        <Button className="h-11" onClick={onAction}>
          {status === "needs-setup" ? "Continue setup" : actionOf(entry)}
        </Button>
      )}
    </BottomSheet>
  )
}

function Setup({
  entry,
  bot,
  onClose,
  onDone,
}: {
  entry: Entry
  bot: (typeof BOTS)[number]
  onClose: () => void
  onDone: () => void
}) {
  const [token, setToken] = useState("")
  return (
    <BottomSheet label={`Set up ${entry.name}`} onClose={onClose} className="gap-4">
      <SheetHead title={`Connect ${entry.name}`} onClose={onClose} />
      <ScopeLine entry={entry} bot={bot} />
      <div className="px-1">
        <h3 className="font-semibold">Access</h3>
        <p className="mt-1 text-sm text-muted-foreground">{entry.needs}</p>
      </div>
      {entry.token ? (
        <label className="flex flex-col gap-2 text-sm font-medium">
          Access token
          <Input
            value={token}
            type="password"
            autoComplete="off"
            placeholder="Enter a sample token"
            className="h-12 text-base"
            onChange={(event) => setToken(event.target.value)}
          />
          <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
            <KeyRoundIcon className="size-3.5" /> Preview only. Use a dummy token.
          </span>
        </label>
      ) : (
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          The service will ask which account and access you want to grant.
        </p>
      )}
      <Button className="h-11" disabled={entry.token && !token.trim()} onClick={onDone}>
        {entry.token ? "Connect" : "Continue to sign in"}
      </Button>
    </BottomSheet>
  )
}

function Custom({ onClose, onSave }: { onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState("")
  const [url, setUrl] = useState("")
  let valid = false
  try {
    valid = new URL(url).protocol === "https:"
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
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Access token (optional)
        <Input
          type="password"
          autoComplete="off"
          placeholder="Enter a sample token"
          className="h-12 text-base"
        />
      </label>
      <p className="text-sm text-muted-foreground">
        Only connect a server you trust. Your bot can use the tools it exposes.
      </p>
      <Button
        className="h-11"
        disabled={!name.trim() || !valid}
        onClick={() => onSave(name.trim())}
      >
        Connect server
      </Button>
    </BottomSheet>
  )
}

function CreateSkill({
  onClose,
  onSave,
}: {
  onClose: () => void
  onSave: (name: string, instruction: string) => void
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
        Create skill
      </Button>
    </BottomSheet>
  )
}

export function MarketplaceScreen({ start = "discover" }: { start?: MarketplaceMoment }) {
  const [view, setView] = useState<View>(
    start === "installed" || start === "empty" ? "installed" : "discover",
  )
  const [filter, setFilter] = useState<Filter>(
    start === "skills" || start === "skill-detail" || start === "create"
      ? "skill"
      : start === "mcp" || start === "mcp-setup" || start === "custom"
        ? "mcp"
        : start === "plugins" || start === "plugin-detail"
          ? "plugin"
          : "all",
  )
  const [query, setQuery] = useState(start === "search" ? "calendar" : "")
  const [bot, setBot] = useState(start === "empty" ? botById("scout") : TARGETS[0])
  const [states, setStates] = useState<Record<string, Status>>(start === "empty" ? {} : seedStates)
  const [extras, setExtras] = useState<Entry[]>([])
  const [layer, setLayer] = useState<Layer | null>(
    start === "skill-detail"
      ? { kind: "detail", id: "review" }
      : start === "mcp-setup"
        ? { kind: "setup", id: "github" }
        : start === "plugin-detail"
          ? { kind: "detail", id: "documents" }
          : start === "custom"
            ? { kind: "custom" }
            : start === "create"
              ? { kind: "create" }
              : null,
  )
  const [notice, setNotice] = useState("")
  const all = [...CATALOGUE, ...extras.filter((e) => e.owner === bot.id)]
  const stateOf = (e: Entry) => states[keyOf(e, bot)]
  const installed = all.filter((e) => stateOf(e))
  const selectedKind = KINDS.find((k) => k.value === filter)
  const visible = (view === "installed" ? installed : all).filter(
    (e) =>
      (filter === "all" || e.kind === filter) &&
      (!query.trim() ||
        `${e.name} ${e.description} ${e.category} ${kindLabel(e)}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  )
  const entry = layer && "id" in layer ? all.find((e) => e.id === layer.id) : undefined
  const close = () => setLayer(null)
  const manage = (e: Entry) => setLayer({ kind: "detail", id: e.id })
  const install = (e: Entry) => {
    setStates((prev) => ({ ...prev, [keyOf(e, bot)]: "installed" }))
    setNotice(
      `${e.name} ${e.kind === "mcp" ? "connected" : "installed"} for ${e.kind === "plugin" ? bot.host : bot.name}.`,
    )
    close()
  }
  const act = (e: Entry) =>
    !stateOf(e) || stateOf(e) === "needs-setup"
      ? e.kind === "mcp"
        ? setLayer({ kind: "setup", id: e.id })
        : manage(e)
      : manage(e)
  const add = (name: string, kind: Kind, detail: string) => {
    const e: Entry = {
      id: `custom-${extras.length}`,
      name,
      kind,
      icon: kind === "skill" ? SparklesIcon : PlugIcon,
      category: "Custom",
      owner: bot.id,
      description: detail,
      detail,
      use: [],
    }
    setExtras((prev) => [...prev, e])
    install(e)
    setView("installed")
  }
  const changeView = (next: View) => {
    setView(next)
    setQuery("")
    setFilter("all")
    setNotice("")
  }
  const showDiscover = view === "discover" && filter === "all" && !query.trim()
  const heading = query.trim()
    ? "Search results"
    : view === "installed"
      ? (selectedKind?.label ?? "Your installations")
      : (selectedKind?.label ?? "")
  return (
    <main
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-background text-foreground"
      data-marketplace-preview
    >
      <header className="shrink-0 border-b border-border/50 bg-background">
        <div className="mx-auto flex max-w-[1120px] items-center gap-2 px-4 pt-[max(0.5rem,var(--safe-top))] pb-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <LayersIcon className="size-6 shrink-0" />
            <h1 className="truncate text-[23px] font-semibold tracking-tight">Marketplace</h1>
          </div>
          <button
            type="button"
            aria-label="Choose bot"
            onClick={() => setLayer({ kind: "bot" })}
            className="flex h-11 max-w-[45%] min-w-0 items-center gap-1.5 rounded-full bg-muted px-2.5 text-sm font-medium whitespace-nowrap"
          >
            <CoinFace coin={bot} size={26} cue={false} />
            <span className="truncate">{bot.name}</span>
            <ChevronDownIcon className="size-4 shrink-0" />
          </button>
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
              {installed.length} installed for {bot.name}
            </span>
          </div>
          {notice && (
            <div
              role="status"
              className="mt-3 flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm"
            >
              <CheckIcon className="size-4 shrink-0 text-success-ink" />
              {notice}
            </div>
          )}
          {showDiscover && (
            <>
              <div className="mt-6 mb-5">
                <p className="text-[26px] leading-tight font-semibold tracking-tight">
                  Make {bot.name} yours.
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Teach new skills, connect services and extend your host.
                </p>
              </div>
              <section>
                <SectionHead title="Start here" />
                <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
                  {CATALOGUE.slice(0, 3).map((e) => (
                    <Featured key={e.id} entry={e} status={stateOf(e)} onOpen={() => manage(e)} />
                  ))}
                </div>
              </section>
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
                      ? `${visible.length} on ${bot.name} and its host`
                      : selectedKind?.caption}
                </p>
              </div>
              {!query.trim() && (filter === "skill" || filter === "mcp") && (
                <Button
                  variant="secondary"
                  className="h-11"
                  onClick={() => setLayer({ kind: filter === "skill" ? "create" : "custom" })}
                >
                  <PlusIcon className="size-4" />
                  {filter === "skill" ? "Create" : "Custom"}
                </Button>
              )}
            </div>
          )}
          {visible.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-10 text-center">
              <SearchIcon className="size-8 text-muted-foreground" />
              <h3 className="font-semibold">{query ? "No matches" : "Nothing installed yet"}</h3>
              <p className="text-sm text-muted-foreground">
                {query ? "Try a different name or category." : "Discover extensions for your bot."}
              </p>
              <Button
                variant="secondary"
                className="h-11"
                onClick={() => (query ? setQuery("") : changeView("discover"))}
              >
                {query ? "Clear search" : "Browse marketplace"}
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
            {KINDS.filter((k) => filter === "all" || filter === k.value).map((k) => {
              const rows = visible.filter(
                (e) => e.kind === k.value && (!showDiscover || !CATALOGUE.slice(0, 3).includes(e)),
              )
              if (!rows.length) return null
              return (
                <section key={k.value} className="min-w-0">
                  {filter === "all" && (
                    <SectionHead
                      title={k.label}
                      sub={view === "discover" && !query ? k.caption : undefined}
                      end={
                        showDiscover && (
                          <button
                            type="button"
                            className="flex h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-medium whitespace-nowrap hover:bg-muted"
                            onClick={() => setFilter(k.value)}
                          >
                            See all <ChevronRightIcon className="size-4" />
                          </button>
                        )
                      }
                    />
                  )}
                  <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card ring-1 ring-border/60">
                    {rows.map((e) => (
                      <ItemRow
                        key={e.id}
                        entry={e}
                        status={stateOf(e)}
                        onOpen={() => manage(e)}
                        onAction={() => act(e)}
                      />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            {filter === "all" && (
              <button
                type="button"
                onClick={() => setLayer({ kind: "create" })}
                className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-3 text-left"
              >
                <PlusIcon className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Create a skill</span>
                  <span className="block text-xs text-muted-foreground">
                    Write your own instructions
                  </span>
                </span>
                <ChevronRightIcon className="size-4 shrink-0" />
              </button>
            )}
            {filter === "all" && (
              <button
                type="button"
                onClick={() => setLayer({ kind: "custom" })}
                className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-3 text-left"
              >
                <PlugIcon className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Add custom MCP server</span>
                  <span className="block text-xs text-muted-foreground">
                    Set up a remote connection
                  </span>
                </span>
                <ChevronRightIcon className="size-4 shrink-0" />
              </button>
            )}
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            Skills and MCP servers belong to the selected bot. Hermes plugins are installed on its
            host.
          </p>
        </div>
      </div>
      {layer?.kind === "bot" && (
        <BottomSheet label="Install for" onClose={close}>
          <SheetHead title="Choose bot" onClose={close} />
          {TARGETS.map((b) => (
            <button
              key={b.id}
              type="button"
              className="flex items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted"
              onClick={() => {
                setBot(b)
                setNotice("")
                close()
              }}
            >
              <CoinFace coin={b} size={36} cue={false} />
              <span className="flex-1">
                <span className="block font-semibold">{b.name}</span>
                <span className="block text-xs text-muted-foreground">{b.host}</span>
              </span>
              {b.id === bot.id && <CheckIcon className="size-5" />}
            </button>
          ))}
        </BottomSheet>
      )}
      {layer?.kind === "detail" && entry && (
        <Detail
          entry={entry}
          bot={bot}
          status={stateOf(entry)}
          onClose={close}
          onAction={() =>
            entry.kind === "mcp" ? setLayer({ kind: "setup", id: entry.id }) : install(entry)
          }
          onToggle={() => {
            setStates((prev) => ({
              ...prev,
              [keyOf(entry, bot)]: stateOf(entry) === "disabled" ? "installed" : "disabled",
            }))
            close()
          }}
          onRemove={() => setLayer({ kind: "remove", id: entry.id })}
        />
      )}
      {layer?.kind === "setup" && entry && (
        <Setup
          key={entry.id}
          entry={entry}
          bot={bot}
          onClose={close}
          onDone={() => install(entry)}
        />
      )}
      {layer?.kind === "remove" && entry && (
        <BottomSheet label={`Remove ${entry.name}`} onClose={close}>
          <SheetHead
            title={`${entry.kind === "mcp" ? "Disconnect" : "Remove"} ${entry.name}?`}
            onClose={close}
          />
          <ScopeLine entry={entry} bot={bot} />
          <p className="px-1 py-2 text-sm">
            This removes the extension from {entry.kind === "plugin" ? bot.host : bot.name}. You can
            add it again later.
          </p>
          <Button
            variant="destructive"
            className="h-11"
            onClick={() => {
              setStates((prev) => {
                const next = { ...prev }
                delete next[keyOf(entry, bot)]
                return next
              })
              close()
            }}
          >
            {entry.kind === "mcp" ? "Disconnect" : "Remove"}
          </Button>
        </BottomSheet>
      )}
      {layer?.kind === "custom" && (
        <Custom onClose={close} onSave={(name) => add(name, "mcp", "Custom remote server")} />
      )}
      {layer?.kind === "create" && (
        <CreateSkill
          onClose={close}
          onSave={(name, instructions) => add(name, "skill", instructions)}
        />
      )}
    </main>
  )
}
