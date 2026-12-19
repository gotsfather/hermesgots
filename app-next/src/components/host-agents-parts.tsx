/**
 * Host detail, Hermes peers, and External agents UI components for `app-next`:
 * - `HostDetailView`: Settings › Hosts › <Host> — bots on this host, its Hermes peers (scoped to
 *   this host only), and its external agents.
 * - `PeerSheet`: bottom sheet (or centred card from 1024 px) for adding, editing, or removing a
 *   Hermes peer on this host.
 * - `ExternalAgentEditor`: full-page screen with Outbound | Inbound tabs, consistent 48 px filled
 *   fields and Kind dropdown, header Delete, Bearer token generation/regeneration, and page-floor
 *   Cancel | Save actions.
 */
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  KeyRoundIcon,
  PlusIcon,
  RefreshCwIcon,
  ServerIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { CoinFace } from "@/components/coin-face"
import { FloatButton } from "@/components/float-button"
import { BackButton } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { NOT_SET, SettingsRow, SettingsSection } from "@/components/profile-parts"
import { ProviderMark } from "@/components/provider-marks"
import { useDevice } from "@/components/responsive"
import { Segmented } from "@/components/segmented"
import { AskOnce, BottomSheet, SheetHead } from "@/components/sheets"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"

export type ExternalAgentKind = "anthropic" | "openai" | "a2a" | "mcp"

export interface HostPeerItem {
  name: string
  url: string
  keySet: boolean
}

export interface ExternalAgentItem {
  id: string
  name: string
  kind: ExternalAgentKind
  url: string
  apiKeyEnv?: string
  model?: string
  hasOutbound: boolean
  hasInbound: boolean
}

export const KIND_OPTIONS: readonly {
  value: ExternalAgentKind
  label: string
  slug?: string
  defaultUrl?: string
  defaultModel?: string
  defaultEnv?: string
}[] = [
  {
    value: "anthropic",
    label: "Anthropic",
    slug: "anthropic",
    defaultUrl: "https://api.anthropic.com/v1/messages",
    defaultModel: "claude-sonnet-4-5",
    defaultEnv: "ANTHROPIC_API_KEY",
  },
  {
    value: "openai",
    label: "OpenAI",
    slug: "openai",
    defaultUrl: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o",
    defaultEnv: "OPENAI_API_KEY",
  },
  {
    value: "a2a",
    label: "A2A",
    defaultUrl: "https://agent.example.com/.well-known/agent.json",
  },
  {
    value: "mcp",
    label: "MCP",
    defaultUrl: "https://mcp.example.com/mcp",
  },
]

const KIND_LABELS: Record<ExternalAgentKind, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  a2a: "A2A",
  mcp: "MCP",
}

const FIELD =
  "h-12 w-full rounded-full bg-muted px-4 text-base text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"

function Field({
  id,
  label,
  children,
}: {
  id?: string
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="px-4 text-sm font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}

function agentSubtitle(agent: ExternalAgentItem): string {
  const kind = KIND_LABELS[agent.kind]
  if (agent.hasOutbound && agent.hasInbound) return `Outbound · Inbound · ${kind}`
  if (agent.hasInbound) return `Inbound · ${kind}`
  return `Outbound · ${kind}`
}

function agentStatus(agent: ExternalAgentItem): string {
  if (agent.hasOutbound && agent.hasInbound) return "Two-way"
  if (agent.hasInbound) return "Token active"
  return agent.url ? "Ready" : NOT_SET
}

export function HostDetailView({
  hostName,
  hostUrl,
  bots,
  peers,
  agents,
  onBack,
  onToggleBot,
  onAddPeer,
  onEditPeer,
  onAddAgent,
  onEditAgent,
}: {
  hostName: string
  hostUrl: string
  bots: (Bot & { shown: boolean })[]
  peers: HostPeerItem[]
  agents: ExternalAgentItem[]
  onBack?: () => void
  onToggleBot?: (botId: string, shown: boolean) => void
  onAddPeer?: () => void
  onEditPeer?: (peer: HostPeerItem) => void
  onAddAgent?: () => void
  onEditAgent?: (agent: ExternalAgentItem) => void
}) {
  const wide = useDevice() !== "phone"
  return (
    <div className="mx-auto flex w-full max-w-[600px] flex-col gap-6 pb-8">
      <div className="flex min-h-14 items-center gap-2">
        {wide ? (
          <BackButton to="Hosts" onClick={onBack} />
        ) : (
          <FloatButton aria-label="Back" onClick={onBack}>
            <ArrowLeftIcon />
          </FloatButton>
        )}
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate text-[26px] leading-tight font-semibold tracking-tight">
            {hostName}
          </h1>
        </div>
      </div>

      <SettingsSection title="Bots on this host" aside={hostUrl.replace(/^https?:\/\//, "")}>
        {bots.map((bot) => (
          <label key={bot.id} className="flex min-h-[60px] items-center gap-3 px-4 py-2">
            <span className="inline-flex size-9 shrink-0 items-center justify-center">
              <CoinFace coin={bot} size={32} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base">{bot.name}</span>
              <span className="block truncate text-[13px] text-muted-foreground">
                {bot.shown ? "Shown in Gots" : "Hidden in Gots"}
              </span>
            </span>
            <Switch
              checked={bot.shown}
              onCheckedChange={(on) => onToggleBot?.(bot.id, on)}
              aria-label={`Show ${bot.name} in Gots`}
              className="data-checked:bg-(--hub)"
            />
          </label>
        ))}
      </SettingsSection>

      <SettingsSection title="Hermes peers">
        {peers.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-muted-foreground">No Hermes peers yet.</p>
        ) : (
          peers.map((peer) => (
            <SettingsRow
              key={peer.name}
              icon={ServerIcon}
              title={peer.name}
              value={peer.keySet ? "Key set" : NOT_SET}
              sub={peer.url.replace(/^https?:\/\//, "")}
              onClick={() => onEditPeer?.(peer)}
            />
          ))
        )}
        <SettingsRow icon={PlusIcon} title="Add Hermes peer" onClick={onAddPeer} />
      </SettingsSection>

      <SettingsSection title="External agents">
        {agents.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-muted-foreground">No external agents yet.</p>
        ) : (
          agents.map((agent) => (
            <button
              key={agent.id}
              type="button"
              onClick={() => onEditAgent?.(agent)}
              className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-accent"
            >
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <ProviderMark slug={agent.kind} name={agent.name} className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base">{agent.name}</span>
                <span className="block truncate text-[13px] text-(--hub-fg)">
                  {agentStatus(agent)}
                </span>
                <span className="block truncate text-[13px] text-muted-foreground">
                  {agentSubtitle(agent)}
                </span>
              </span>
            </button>
          ))
        )}
        <SettingsRow icon={PlusIcon} title="Add external agent" onClick={onAddAgent} />
      </SettingsSection>
    </div>
  )
}

export function PeerSheet({
  peer,
  askRemove = false,
  onClose,
  onSave,
  onRemove,
}: {
  /** Present when editing an existing peer; omitted when adding one. */
  peer?: HostPeerItem
  /** Seeds the remove confirmation open for Storybook review. */
  askRemove?: boolean
  onClose?: () => void
  onSave?: (draft: { name: string; url: string; apiKey: string }) => void
  onRemove?: (name: string) => void
}) {
  const [name, setName] = useState(peer?.name ?? "")
  const [url, setUrl] = useState(peer?.url ?? "")
  const [apiKey, setApiKey] = useState("")
  const [confirmRemove, setConfirmRemove] = useState(askRemove)
  const editing = Boolean(peer)
  const canSave = Boolean(name.trim() && url.trim())

  return (
    <>
      <BottomSheet label={editing ? `Edit ${peer?.name}` : "Add Hermes peer"} onClose={onClose}>
        <SheetHead
          title={editing ? `Edit ${peer?.name}` : "Add Hermes peer"}
          onClose={onClose ?? (() => {})}
        />
        <form
          className="flex flex-col gap-4 pt-1"
          onSubmit={(e) => {
            e.preventDefault()
            if (!canSave) return
            onSave?.({ name: name.trim(), url: url.trim(), apiKey: apiKey.trim() })
          }}
        >
          <Field id="peer-name" label="Name">
            <input
              id="peer-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mac-mini"
              disabled={editing}
              className={cn(FIELD, editing && "opacity-60")}
            />
          </Field>
          <Field id="peer-url" label="URL">
            <input
              id="peer-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://mac-mini.ts.net:8642"
              className={FIELD}
            />
          </Field>
          <Field id="peer-key" label="API key">
            <input
              id="peer-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={peer?.keySet ? "Key set — enter to replace" : "Optional bearer key"}
              className={FIELD}
            />
          </Field>

          {editing && (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
            >
              <Trash2Icon className="size-4" aria-hidden />
              Remove peer
            </button>
          )}

          <div className="flex items-center justify-center pt-1">
            <div className="inline-flex items-center overflow-hidden rounded-full bg-muted p-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-full px-5 text-sm font-medium whitespace-nowrap hover:bg-accent"
              >
                Cancel
              </button>
              <span aria-hidden className="h-5 w-px bg-border" />
              <button
                type="submit"
                disabled={!canSave}
                className="h-10 rounded-full bg-(--hub) px-6 text-sm font-semibold whitespace-nowrap text-primary-foreground disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      </BottomSheet>
      <Presence>
        {confirmRemove && peer && (
          <AskOnce
            title={`Remove ${peer.name}?`}
            body="This host will no longer reach that peer or send handoffs to it."
            yes="Remove"
            no="Cancel"
            onYes={() => {
              setConfirmRemove(false)
              onRemove?.(peer.name)
            }}
            onNo={() => setConfirmRemove(false)}
          />
        )}
      </Presence>
    </>
  )
}

export type AgentTab = "outbound" | "inbound"

export function ExternalAgentEditor({
  hostUrl,
  agent,
  initialTab = "outbound",
  initialToken,
  initialHasToken,
  initialTestResult,
  initialAskRegenerate = false,
  initialAskDelete = false,
  onBack,
  onSave,
  onDelete,
}: {
  hostUrl: string
  agent?: ExternalAgentItem
  initialTab?: AgentTab
  /** Present right after generating a token (hides Regenerate until user leaves and returns). */
  initialToken?: string
  /** Whether a token already exists on the host when opening this screen to edit. */
  initialHasToken?: boolean
  /** Seeds connection test feedback for Storybook review. */
  initialTestResult?: { ok: boolean; message: string }
  initialAskRegenerate?: boolean
  initialAskDelete?: boolean
  onBack?: () => void
  onSave?: (draft: {
    name: string
    kind: ExternalAgentKind
    url: string
    apiKeyEnv: string
    model: string
    hasInbound: boolean
  }) => void
  onDelete?: (id: string) => void
}) {
  const device = useDevice()
  const wide = device !== "phone"
  const desktop = device === "desktop"
  const editing = Boolean(agent)

  const [tab, setTab] = useState<AgentTab>(initialTab)
  const [name, setName] = useState(agent?.name ?? "")
  const [kind, setKind] = useState<ExternalAgentKind>(agent?.kind ?? "anthropic")
  const [url, setUrl] = useState(agent?.url ?? KIND_OPTIONS[0].defaultUrl ?? "")
  const [apiKeyEnv, setApiKeyEnv] = useState(agent?.apiKeyEnv ?? KIND_OPTIONS[0].defaultEnv ?? "")
  const [model, setModel] = useState(agent?.model ?? KIND_OPTIONS[0].defaultModel ?? "")
  const [testResult, setTestResult] = useState(initialTestResult)

  const [generatedToken, setGeneratedToken] = useState<string | undefined>(initialToken)
  const [hasToken, setHasToken] = useState(
    initialHasToken ?? Boolean(agent?.hasInbound || initialToken),
  )
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [copiedToken, setCopiedToken] = useState(false)
  const [askRegenerate, setAskRegenerate] = useState(initialAskRegenerate)
  const [askDelete, setAskDelete] = useState(initialAskDelete)

  const mcpUrl = `${hostUrl.replace(/\/+$/, "")}/api/plugins/gots/peers/mcp`
  const kindOption = KIND_OPTIONS.find((k) => k.value === kind) ?? KIND_OPTIONS[0]
  const showModel = kind === "anthropic" || kind === "openai"
  const canSave = Boolean(name.trim())

  const handleKindChange = (next: string) => {
    const picked = KIND_OPTIONS.find((k) => k.value === next)
    if (!picked) return
    setKind(picked.value)
    if (!editing) {
      if (picked.defaultUrl) setUrl(picked.defaultUrl)
      if (picked.defaultEnv !== undefined) setApiKeyEnv(picked.defaultEnv)
      if (picked.defaultModel !== undefined) setModel(picked.defaultModel)
    }
  }

  const mintNewToken = () => {
    const slug = (name.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "agent").slice(0, 24)
    const token = `${slug}:gots_live_9f4c2e8a71b0d3e5a8c4f192`
    setGeneratedToken(token)
    setHasToken(true)
    setCopiedToken(true)
    void navigator.clipboard?.writeText(token).catch(() => {})
  }

  const copyText = (value: string, mark: (on: boolean) => void) => {
    mark(true)
    void navigator.clipboard?.writeText(value).catch(() => {})
    window.setTimeout(() => mark(false), 1800)
  }

  return (
    <>
      <div className="mx-auto flex min-h-full w-full max-w-[600px] flex-col gap-5 pb-[max(2rem,var(--safe-bottom))]">
        <div className="flex min-h-14 items-center gap-2">
          {wide ? (
            <BackButton to="Host" onClick={onBack} />
          ) : (
            <FloatButton aria-label="Back" onClick={onBack}>
              <ArrowLeftIcon />
            </FloatButton>
          )}
          <h1 className="min-w-0 flex-1 truncate px-1 text-[26px] leading-tight font-semibold tracking-tight">
            {editing ? agent?.name : "Add external agent"}
          </h1>
          {editing &&
            (desktop ? (
              <button
                type="button"
                onClick={() => setAskDelete(true)}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
              >
                <Trash2Icon className="size-4" aria-hidden />
                Delete
              </button>
            ) : (
              <FloatButton
                aria-label={`Delete ${agent?.name}`}
                onClick={() => setAskDelete(true)}
                className="text-destructive-ink"
              >
                <Trash2Icon />
              </FloatButton>
            ))}
        </div>

        <Segmented
          label="Agent direction"
          value={tab}
          onChange={setTab}
          options={[
            { value: "outbound", label: "Outbound" },
            { value: "inbound", label: "Inbound" },
          ]}
        />

        {tab === "outbound" ? (
          <div className="flex flex-col gap-4">
            <Field id="agent-name" label="Name">
              <input
                id="agent-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Claude"
                className={FIELD}
              />
            </Field>

            <Field label="Kind">
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Kind"
                  className={cn(
                    FIELD,
                    "inline-flex items-center justify-between gap-2 text-left whitespace-nowrap hover:bg-accent",
                  )}
                >
                  <span className="inline-flex min-w-0 items-center gap-2.5">
                    <ProviderMark slug={kindOption.slug} name={kindOption.label} className="size-4.5 shrink-0" />
                    <span className="truncate">{kindOption.label}</span>
                  </span>
                  <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuRadioGroup value={kind} onValueChange={handleKindChange}>
                    {KIND_OPTIONS.map((opt) => (
                      <DropdownMenuRadioItem key={opt.value} value={opt.value}>
                        <ProviderMark slug={opt.slug} name={opt.label} className="size-4" />
                        {opt.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </Field>

            <Field id="agent-url" label="URL">
              <input
                id="agent-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.anthropic.com/v1/messages"
                className={FIELD}
              />
            </Field>

            <Field id="agent-env" label="API key env">
              <input
                id="agent-env"
                value={apiKeyEnv}
                onChange={(e) => setApiKeyEnv(e.target.value)}
                placeholder="ANTHROPIC_API_KEY"
                className={cn(FIELD, "font-mono text-sm")}
              />
            </Field>

            {showModel && (
              <Field id="agent-model" label="Model">
                <input
                  id="agent-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="claude-sonnet-4-5"
                  className={FIELD}
                />
              </Field>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  setTestResult({ ok: true, message: "Reached endpoint (200 OK · 142 ms)" })
                }
                className="inline-flex h-11 items-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium whitespace-nowrap text-secondary-foreground hover:bg-accent"
              >
                <ZapIcon className="size-4" aria-hidden />
                Test connection
              </button>
              {testResult && (
                <span
                  className={cn(
                    "text-sm font-medium",
                    testResult.ok ? "text-success-ink" : "text-destructive-ink",
                  )}
                >
                  {testResult.message}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <SettingsSection title="MCP URL">
              <div className="flex min-h-[60px] items-center gap-3 px-4 py-3">
                <code className="min-w-0 flex-1 break-all font-mono text-[13px] leading-relaxed text-foreground">
                  {mcpUrl}
                </code>
                <button
                  type="button"
                  aria-label="Copy MCP URL"
                  onClick={() => copyText(mcpUrl, setCopiedUrl)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
                >
                  {copiedUrl ? (
                    <CheckIcon className="size-4.5 text-success-ink" aria-hidden />
                  ) : (
                    <CopyIcon className="size-4.5 text-muted-foreground" aria-hidden />
                  )}
                </button>
              </div>
            </SettingsSection>

            <SettingsSection title="Bearer token">
              <div className="flex flex-col gap-3 p-4">
                {generatedToken ? (
                  <>
                    <div className="flex items-center gap-2 rounded-2xl bg-muted px-3.5 py-2.5">
                      <code className="min-w-0 flex-1 break-all font-mono text-[13px] leading-relaxed text-foreground">
                        {generatedToken}
                      </code>
                      <button
                        type="button"
                        aria-label="Copy bearer token"
                        onClick={() => copyText(generatedToken, setCopiedToken)}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
                      >
                        {copiedToken ? (
                          <CheckIcon className="size-4.5 text-success-ink" aria-hidden />
                        ) : (
                          <CopyIcon className="size-4.5 text-muted-foreground" aria-hidden />
                        )}
                      </button>
                    </div>
                    <p className="m-0 text-sm text-warning-ink">
                      Copied. Closing this screen hides the token.
                    </p>
                  </>
                ) : hasToken ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-muted-foreground">Token active on this host</span>
                    <button
                      type="button"
                      onClick={() => setAskRegenerate(true)}
                      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium whitespace-nowrap text-secondary-foreground hover:bg-accent"
                    >
                      <RefreshCwIcon className="size-4" aria-hidden />
                      Regenerate token
                    </button>
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      onClick={mintNewToken}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-(--hub) px-5 text-sm font-semibold whitespace-nowrap text-primary-foreground"
                    >
                      <KeyRoundIcon className="size-4" aria-hidden />
                      Generate token
                    </button>
                  </div>
                )}
              </div>
            </SettingsSection>
          </div>
        )}

        <div className="mt-auto flex items-center justify-center pt-6">
          <div className="inline-flex items-center overflow-hidden rounded-full bg-muted p-1">
            <button
              type="button"
              onClick={onBack}
              className="h-10 rounded-full px-5 text-sm font-medium whitespace-nowrap hover:bg-accent"
            >
              Cancel
            </button>
            <span aria-hidden className="h-5 w-px bg-border" />
            <button
              type="button"
              disabled={!canSave}
              onClick={() =>
                onSave?.({
                  name: name.trim(),
                  kind,
                  url: url.trim(),
                  apiKeyEnv: apiKeyEnv.trim(),
                  model: model.trim(),
                  hasInbound: hasToken,
                })
              }
              className="h-10 rounded-full bg-(--hub) px-6 text-sm font-semibold whitespace-nowrap text-primary-foreground disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      <Presence>
        {askRegenerate && (
          <AskOnce
            title="Regenerate token?"
            body="The existing token stops working right away."
            yes="Regenerate"
            no="Cancel"
            onYes={() => {
              setAskRegenerate(false)
              mintNewToken()
            }}
            onNo={() => setAskRegenerate(false)}
          />
        )}
      </Presence>

      <Presence>
        {askDelete && agent && (
          <AskOnce
            title={`Delete ${agent.name}?`}
            body="Removes this external agent and revokes its inbound token if one is set."
            yes="Delete"
            no="Cancel"
            onYes={() => {
              setAskDelete(false)
              onDelete?.(agent.id)
            }}
            onNo={() => setAskDelete(false)}
          />
        )}
      </Presence>
    </>
  )
}
