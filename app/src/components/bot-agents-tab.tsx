/**
 * A bot's External agents page: one unified flow per external agent (Claude, ChatGPT, Antigravity,
 * MCP, A2A) guiding both Outbound (how this bot calls `@agent`) and Inbound (how the external
 * agent calls this bot at `/api/plugins/gots/peers/mcp`), plus cross-host Hermes peers & A2A.
 *
 * Follows Settings UX (ADR 0055): cards hold value, action and link rows — never inputs or selects.
 * Linking or managing an external agent opens a `Popup` (bottom sheet below 1024px, side drawer
 * from 1024px) using platform `Tabs` (Outbound / Inbound) and `Select` (Kind); regenerating or
 * revoking a token and removing an agent use `ConfirmDestructive`.
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CopyIcon,
  KeyRoundIcon,
  NetworkIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react"

import { Banner, Retry } from "@/components/banner"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import {
  ActionRow,
  Caption,
  DestructiveButton,
  fieldInputClass,
  fieldLabelClass,
  Group,
  LinkRow,
  SwitchRow,
  ValueRow,
} from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Profile } from "@/lib/db"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import {
  deleteExternalAgent,
  listAgents,
  listExternalAgents,
  listMcpBridgePeers,
  mcpBridgeUrl,
  mintMcpBridgePeer,
  revokeMcpBridgePeer,
  upsertExternalAgent,
  type AgentRosterItem,
  type ExternalAgentInput,
  type ExternalAgentKind,
  type ExternalAgentRecord,
  type McpBridgePeer,
  type MintedMcpPeer,
} from "@/lib/hermes"
import { tell } from "@/lib/tell"

export const AGENTS_FEATURE = "agent_roster"

type AgentPresetId = "claude" | "chatgpt" | "antigravity" | "mcp" | "a2a"

interface AgentPreset {
  id: AgentPresetId
  label: string
  kind: ExternalAgentKind
  defaultName: string
  defaultHandle: string
  defaultEnv: string
  defaultModel: string
  inboundGuide: string
}

const PRESETS: AgentPreset[] = [
  {
    id: "claude",
    label: "Claude",
    kind: "anthropic",
    defaultName: "Claude",
    defaultHandle: "claude",
    defaultEnv: "ANTHROPIC_API_KEY",
    defaultModel: "claude-sonnet-4-5",
    inboundGuide:
      "In Claude Desktop or Claude.ai → Connectors → Add custom connector, paste the Inbound URL and Bearer token below.",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    kind: "openai",
    defaultName: "ChatGPT",
    defaultHandle: "chatgpt",
    defaultEnv: "OPENAI_API_KEY",
    defaultModel: "gpt-4o",
    inboundGuide:
      "In ChatGPT → Settings → Apps & Connectors → Create MCP connector, paste the Inbound URL and Bearer token below.",
  },
  {
    id: "antigravity",
    label: "Antigravity",
    kind: "a2a",
    defaultName: "Antigravity",
    defaultHandle: "antigravity",
    defaultEnv: "",
    defaultModel: "",
    inboundGuide:
      "In Antigravity → MCP Servers → Add remote HTTP server, paste the Inbound URL and Bearer token below.",
  },
  {
    id: "mcp",
    label: "MCP",
    kind: "mcp",
    defaultName: "",
    defaultHandle: "",
    defaultEnv: "",
    defaultModel: "",
    inboundGuide:
      "Configure your MCP client with the Inbound URL and Authorization: Bearer <token> header below.",
  },
  {
    id: "a2a",
    label: "A2A",
    kind: "a2a",
    defaultName: "",
    defaultHandle: "",
    defaultEnv: "",
    defaultModel: "",
    inboundGuide:
      "Configure your A2A or MCP client with the Inbound URL and Authorization: Bearer <token> header below.",
  },
]

interface LinkedExternalAgent {
  id: string
  name: string
  outbound?: ExternalAgentRecord
  inbound?: McpBridgePeer
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+|-+$/g, "")
    .slice(0, 64)
}

function presetForAgent(agent: LinkedExternalAgent | null): AgentPresetId {
  if (!agent) return "claude"
  if (agent.outbound?.kind === "anthropic") return "claude"
  if (agent.outbound?.kind === "openai") return "chatgpt"
  if (agent.id.includes("antigravity") || agent.name.toLowerCase().includes("antigravity")) {
    return "antigravity"
  }
  if (agent.outbound?.kind === "mcp") return "mcp"
  if (agent.outbound?.kind === "a2a") return "a2a"
  if (agent.id.includes("claude") || agent.name.toLowerCase().includes("claude")) return "claude"
  if (agent.id.includes("chatgpt") || agent.name.toLowerCase().includes("chatgpt")) return "chatgpt"
  return "mcp"
}

function agentSummary(agent: LinkedExternalAgent): string {
  const hasOut = Boolean(agent.outbound?.enabled)
  const hasIn = Boolean(agent.inbound)
  if (hasOut && hasIn) return "Outbound · Inbound"
  if (hasOut && agent.outbound) {
    const out = agent.outbound
    if (out.kind === "anthropic" || out.kind === "openai") {
      return out.model ? `Outbound · ${out.model}` : "Outbound"
    }
    try {
      const host = out.url ? new URL(out.url).hostname : ""
      return host ? `Outbound · ${host}` : "Outbound"
    } catch {
      return "Outbound"
    }
  }
  if (hasIn) return agent.outbound ? "Inbound · Outbound off" : "Inbound"
  return "Disabled"
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text)
    tell.success(`${label} copied`)
  } catch {
    tell.error("Couldn't copy to clipboard")
  }
}

async function tryCopySilent(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function BotAgentsTab({ profile }: { profile: Profile }) {
  const baseUrl = profile.baseUrl
  const apiKey = profile.apiKey

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [externalAgents, setExternalAgents] = useState<ExternalAgentRecord[]>([])
  const [inboundPeers, setInboundPeers] = useState<McpBridgePeer[]>([])
  const [roster, setRoster] = useState<AgentRosterItem[]>([])

  const [activeAgent, setActiveAgent] = useState<LinkedExternalAgent | "new" | null>(null)
  const [removingAgent, setRemovingAgent] = useState<LinkedExternalAgent | null>(null)
  const [revokingInbound, setRevokingInbound] = useState<McpBridgePeer | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    const config = { baseUrl, apiKey }
    const signal = AbortSignal.timeout(READ_TIMEOUT_MS)
    try {
      const [ext, mcpPeers, allAgents] = await Promise.all([
        listExternalAgents(config, signal),
        listMcpBridgePeers(config, signal),
        listAgents(config, signal),
      ])
      setExternalAgents(ext)
      setInboundPeers(mcpPeers)
      setRoster(allAgents.filter((a) => a.kind === "peer" || a.kind === "a2a"))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read agents from this bot's host.")
    } finally {
      setLoading(false)
    }
  }, [baseUrl, apiKey])

  useEffect(() => {
    void reload()
  }, [reload])

  const linkedAgents = useMemo<LinkedExternalAgent[]>(() => {
    const byId = new Map<string, LinkedExternalAgent>()
    for (const out of externalAgents) {
      byId.set(out.id, { id: out.id, name: out.name, outbound: out })
    }
    for (const inbound of inboundPeers) {
      const existing = byId.get(inbound.id)
      if (existing) {
        existing.inbound = inbound
      } else {
        byId.set(inbound.id, { id: inbound.id, name: inbound.name, inbound })
      }
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [externalAgents, inboundPeers])

  const currentAgent = useMemo(() => {
    if (!activeAgent || activeAgent === "new") return activeAgent
    return linkedAgents.find((a) => a.id === activeAgent.id) ?? activeAgent
  }, [activeAgent, linkedAgents])

  const endpoint = mcpBridgeUrl(baseUrl)

  return (
    <>
      {error && (
        <Banner tone="error" action={<Retry onRetry={reload} />}>
          {error}
        </Banner>
      )}

      <Caption>External agents</Caption>
      <Group>
        {loading && linkedAgents.length === 0 ? (
          <div className="space-y-3 px-4 py-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
        ) : (
          <>
            {linkedAgents.map((agent) => (
              <ValueRow
                key={agent.id}
                title={agent.name}
                value={agentSummary(agent)}
                muted={!agent.outbound?.enabled && !agent.inbound}
                onClick={() => setActiveAgent(agent)}
                data-external-agent={agent.id}
              />
            ))}
            <ActionRow
              icon={PlusIcon}
              title="Link external agent"
              subtitle="Claude, ChatGPT, Antigravity, MCP or A2A"
              onClick={() => setActiveAgent("new")}
            />
          </>
        )}
      </Group>

      <Caption>Hermes peers &amp; A2A</Caption>
      <Group>
        {loading && roster.length === 0 ? (
          <div className="space-y-3 px-4 py-4">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-44" />
          </div>
        ) : roster.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted-foreground">
            No cross-host Hermes peers or A2A agents configured on this host.
          </p>
        ) : (
          roster.map((agent) => (
            <ValueRow
              key={`${agent.kind}:${agent.id}`}
              title={agent.name}
              value={
                agent.kind === "peer"
                  ? agent.host
                    ? `Peer · ${agent.host}`
                    : "Peer"
                  : agent.host
                    ? `A2A · ${agent.host}`
                    : "A2A"
              }
              muted
            />
          ))
        )}
        <LinkRow
          to="/settings/peers"
          leading={<NetworkIcon className="size-5 shrink-0 text-muted-foreground" />}
          title="Manage host peers"
          subtitle="Connect all Hermes hosts added to Gots"
        />
      </Group>

      <ExternalAgentFlowSheet
        open={currentAgent !== null}
        agent={currentAgent === "new" ? null : currentAgent}
        endpoint={endpoint}
        config={{ baseUrl, apiKey }}
        onOpenChange={(open) => {
          if (!open) setActiveAgent(null)
        }}
        onOutboundSaved={(saved) => {
          setExternalAgents((prev) => {
            const rest = prev.filter((a) => a.id !== saved.id)
            return [...rest, saved].sort((a, b) => a.name.localeCompare(b.name))
          })
          setActiveAgent({
            id: saved.id,
            name: saved.name,
            outbound: saved,
            inbound: inboundPeers.find((p) => p.id === saved.id),
          })
          tell.success(`Saved ${saved.name}`)
        }}
        onInboundMinted={(minted) => {
          const rec: McpBridgePeer = {
            id: minted.id,
            name: minted.name,
            created_at: minted.created_at,
          }
          setInboundPeers((prev) => {
            const rest = prev.filter((p) => p.id !== rec.id)
            return [...rest, rec].sort((a, b) => a.name.localeCompare(b.name))
          })
        }}
        onRequestRevokeInbound={(target) => {
          setRevokingInbound(target)
        }}
        onRequestRemoveAgent={(target) => {
          setActiveAgent(null)
          setRemovingAgent(target)
        }}
      />

      <ConfirmDestructive
        open={removingAgent !== null}
        onOpenChange={(open) => {
          if (!open) setRemovingAgent(null)
        }}
        title={removingAgent ? `Remove ${removingAgent.name}?` : "Remove agent?"}
        description="Removes outbound access and revokes any inbound token for this agent on this bot."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removingAgent) return
          const target = removingAgent
          const cfg = { baseUrl, apiKey }
          if (target.outbound) {
            await deleteExternalAgent(cfg, target.id)
            setExternalAgents((prev) => prev.filter((a) => a.id !== target.id))
          }
          if (target.inbound) {
            await revokeMcpBridgePeer(cfg, target.id)
            setInboundPeers((prev) => prev.filter((p) => p.id !== target.id))
          }
          setRemovingAgent(null)
          tell.success(`Removed ${target.name}`)
        }}
      />

      <ConfirmDestructive
        open={revokingInbound !== null}
        onOpenChange={(open) => {
          if (!open) setRevokingInbound(null)
        }}
        title={
          revokingInbound ? `Revoke inbound access for ${revokingInbound.name}?` : "Revoke access?"
        }
        description="The Bearer token stops working immediately. Outbound settings stay intact."
        confirmLabel="Revoke"
        onConfirm={async () => {
          if (!revokingInbound) return
          const target = revokingInbound
          await revokeMcpBridgePeer({ baseUrl, apiKey }, target.id)
          setInboundPeers((prev) => prev.filter((p) => p.id !== target.id))
          setRevokingInbound(null)
          tell.success(`Revoked ${target.name}`)
        }}
      />
    </>
  )
}

function ExternalAgentFlowSheet({
  open,
  agent,
  endpoint,
  config,
  onOpenChange,
  onOutboundSaved,
  onInboundMinted,
  onRequestRevokeInbound,
  onRequestRemoveAgent,
}: {
  open: boolean
  agent: LinkedExternalAgent | null
  endpoint: string
  config: { baseUrl: string; apiKey: string }
  onOpenChange: (open: boolean) => void
  onOutboundSaved: (saved: ExternalAgentRecord) => void
  onInboundMinted: (minted: MintedMcpPeer) => void
  onRequestRevokeInbound: (target: McpBridgePeer) => void
  onRequestRemoveAgent: (target: LinkedExternalAgent) => void
}) {
  const isEditing = agent !== null
  const [step, setStep] = useState<"outbound" | "inbound">("outbound")
  const [presetId, setPresetId] = useState<AgentPresetId>("claude")
  const [name, setName] = useState("Claude")
  const [id, setId] = useState("claude")
  const [idTouched, setIdTouched] = useState(false)
  const [outboundEnabled, setOutboundEnabled] = useState(true)
  const [url, setUrl] = useState("")
  const [model, setModel] = useState("claude-sonnet-4-5")
  const [apiKeyEnv, setApiKeyEnv] = useState("ANTHROPIC_API_KEY")
  const [mcpTool, setMcpTool] = useState("")

  const [saving, setSaving] = useState(false)
  const [minting, setMinting] = useState(false)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [mintedToken, setMintedToken] = useState<string | null>(null)
  const [autoCopied, setAutoCopied] = useState(false)

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]
  const kind = preset.kind

  useEffect(() => {
    if (!open) return
    setFormError(null)
    setMintedToken(null)
    setAutoCopied(false)
    setConfirmRegenerate(false)
    if (agent) {
      const pId = presetForAgent(agent)
      const p = PRESETS.find((x) => x.id === pId) ?? PRESETS[0]
      setPresetId(pId)
      setName(agent.name)
      setId(agent.id)
      setIdTouched(true)
      setOutboundEnabled(Boolean(agent.outbound?.enabled))
      setUrl(agent.outbound?.url ?? "")
      setModel(agent.outbound?.model ?? p.defaultModel)
      setApiKeyEnv(agent.outbound?.api_key_env ?? p.defaultEnv)
      setMcpTool(agent.outbound?.mcp_tool ?? "")
      setStep(agent.outbound ? "outbound" : "inbound")
    } else {
      const p = PRESETS[0]
      setPresetId(p.id)
      setName(p.defaultName)
      setId(p.defaultHandle)
      setIdTouched(false)
      setOutboundEnabled(true)
      setUrl("")
      setModel(p.defaultModel)
      setApiKeyEnv(p.defaultEnv)
      setMcpTool("")
      setStep("outbound")
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const handlePresetChange = (nextId: AgentPresetId) => {
    setPresetId(nextId)
    const p = PRESETS.find((x) => x.id === nextId) ?? PRESETS[0]
    if (!isEditing) {
      setName(p.defaultName)
      setId(p.defaultHandle)
      setIdTouched(false)
    }
    setApiKeyEnv(p.defaultEnv)
    setModel(p.defaultModel)
    setFormError(null)
  }

  const handleNameChange = (value: string) => {
    setName(value)
    if (!isEditing && !idTouched) {
      setId(slugify(value))
    }
  }

  const resolvedId = (id || slugify(name)).trim().toLowerCase()
  const resolvedName = name.trim() || preset.label
  const needsUrl = kind === "a2a" || kind === "mcp"
  const needsModel = kind === "anthropic" || kind === "openai"
  const hasExistingToken = Boolean(mintedToken || agent?.inbound)

  const saveOutbound = async (advanceToInbound: boolean) => {
    setFormError(null)
    if (!resolvedId) {
      setFormError("Enter a name or handle for this agent.")
      return
    }
    if (!outboundEnabled) {
      if (agent?.outbound) {
        setSaving(true)
        try {
          const saved = await upsertExternalAgent(config, {
            id: resolvedId,
            name: resolvedName,
            kind,
            enabled: false,
            url: needsUrl ? url.trim() || undefined : undefined,
            model: needsModel ? model.trim() || undefined : undefined,
            api_key_env: apiKeyEnv.trim() || undefined,
            mcp_tool: kind === "mcp" ? mcpTool.trim() || undefined : undefined,
          })
          onOutboundSaved(saved)
        } catch (err) {
          setFormError(err instanceof Error ? err.message : "Couldn't update outbound setting.")
          return
        } finally {
          setSaving(false)
        }
      }
      if (advanceToInbound) setStep("inbound")
      return
    }

    if (needsUrl && !url.trim() && !(kind === "mcp" && mcpTool.trim())) {
      setFormError(
        kind === "mcp"
          ? "Enter an MCP endpoint URL or an MCP tool name."
          : "Enter the agent's https:// endpoint URL.",
      )
      return
    }

    const input: ExternalAgentInput = {
      id: resolvedId,
      name: resolvedName,
      kind,
      enabled: true,
      url: needsUrl ? url.trim() || undefined : undefined,
      model: needsModel ? model.trim() || undefined : undefined,
      api_key_env: apiKeyEnv.trim() || undefined,
      mcp_tool: kind === "mcp" ? mcpTool.trim() || undefined : undefined,
    }

    setSaving(true)
    try {
      const saved = await upsertExternalAgent(config, input)
      onOutboundSaved(saved)
      if (advanceToInbound) setStep("inbound")
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't save external agent.")
    } finally {
      setSaving(false)
    }
  }

  const handleMintToken = async () => {
    setFormError(null)
    if (!resolvedId) {
      setFormError("Enter an agent name on the Outbound tab first.")
      setStep("outbound")
      return
    }
    setMinting(true)
    try {
      const minted = await mintMcpBridgePeer(config, { id: resolvedId, name: resolvedName })
      setMintedToken(minted.token)
      onInboundMinted(minted)
      const copied = await tryCopySilent(minted.token)
      setAutoCopied(copied)
      tell.success(copied ? "Token generated and copied" : "Token generated")
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't generate token.")
    } finally {
      setMinting(false)
    }
  }

  return (
    <>
      <Popup open={open} onOpenChange={onOpenChange}>
        <PopupContent size="lg">
          <PopupHeader>
            <PopupTitle>{isEditing ? agent.name : "Link external agent"}</PopupTitle>
          </PopupHeader>

          <Tabs
            value={step}
            onValueChange={(next) => {
              if (next === "inbound" && !resolvedId) {
                setFormError("Enter a name for this agent first.")
                return
              }
              setFormError(null)
              setStep(next as "outbound" | "inbound")
            }}
          >
            <TabsList className="px-5">
              <TabsTrigger value="outbound">Outbound</TabsTrigger>
              <TabsTrigger value="inbound">Inbound</TabsTrigger>
            </TabsList>

            {formError && (
              <div className="px-5 pt-4">
                <Banner tone="error">{formError}</Banner>
              </div>
            )}

            <TabsContent value="outbound" className="px-5 pt-4 pb-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveOutbound(true)
                }}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <span className={fieldLabelClass}>Kind</span>
                  <Select
                    value={presetId}
                    onValueChange={(val) => {
                      if (val) handlePresetChange(val as AgentPresetId)
                    }}
                  >
                    <SelectTrigger
                      aria-label="Kind"
                      className="h-11 w-full rounded-4xl border-0 bg-muted px-4 text-base shadow-none"
                    >
                      <SelectValue>{preset.label}</SelectValue>
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      {PRESETS.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={fieldLabelClass}>Name</span>
                  <Input
                    className={fieldInputClass}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Claude"
                    required
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={fieldLabelClass}>Handle (@id)</span>
                  <Input
                    className={fieldInputClass}
                    value={id}
                    onChange={(e) => {
                      setIdTouched(true)
                      setId(e.target.value)
                    }}
                    placeholder="claude"
                    disabled={isEditing}
                    required
                  />
                </label>

                <Group>
                  <SwitchRow
                    id="external-agent-outbound"
                    title="Outbound handoffs"
                    subtitle={`Let this bot call ${resolvedName} when you mention @${resolvedId || "agent"}`}
                    checked={outboundEnabled}
                    onCheckedChange={setOutboundEnabled}
                  />
                </Group>

                {outboundEnabled && (
                  <>
                    {needsModel && (
                      <label className="flex flex-col gap-1.5">
                        <span className={fieldLabelClass}>Model</span>
                        <Input
                          className={fieldInputClass}
                          value={model}
                          onChange={(e) => setModel(e.target.value)}
                          placeholder={preset.defaultModel}
                        />
                      </label>
                    )}

                    {needsUrl && (
                      <label className="flex flex-col gap-1.5">
                        <span className={fieldLabelClass}>Endpoint URL</span>
                        <Input
                          className={fieldInputClass}
                          value={url}
                          onChange={(e) => setUrl(e.target.value)}
                          placeholder={
                            kind === "mcp"
                              ? "https://agent.example.com/mcp"
                              : "https://agent.example.com/a2a"
                          }
                        />
                      </label>
                    )}

                    {kind === "mcp" && (
                      <label className="flex flex-col gap-1.5">
                        <span className={fieldLabelClass}>MCP tool (optional)</span>
                        <Input
                          className={fieldInputClass}
                          value={mcpTool}
                          onChange={(e) => setMcpTool(e.target.value)}
                          placeholder="ask_agent"
                        />
                      </label>
                    )}

                    <label className="flex flex-col gap-1.5">
                      <span className={fieldLabelClass}>
                        {needsModel
                          ? "API key env var (in host .env)"
                          : "API key env var (optional)"}
                      </span>
                      <Input
                        className={fieldInputClass}
                        value={apiKeyEnv}
                        onChange={(e) => setApiKeyEnv(e.target.value)}
                        placeholder={preset.defaultEnv || "AGENT_API_KEY"}
                      />
                    </label>
                  </>
                )}

                <div className="flex items-center justify-between gap-2 pt-2">
                  {isEditing ? (
                    <DestructiveButton
                      onClick={() => onRequestRemoveAgent(agent)}
                      disabled={saving}
                    >
                      Remove
                    </DestructiveButton>
                  ) : (
                    <span />
                  )}
                  <Button type="submit" disabled={saving}>
                    {saving
                      ? "Saving…"
                      : outboundEnabled
                        ? "Save & set up Inbound"
                        : "Next: Inbound"}
                    <ArrowRightIcon className="ml-1.5 size-4" />
                  </Button>
                </div>
              </form>
            </TabsContent>

            <TabsContent value="inbound" className="flex flex-col gap-4 px-5 pt-4 pb-6">
              <Banner tone="info">{preset.inboundGuide}</Banner>

              <div className="space-y-1.5">
                <span className={fieldLabelClass}>Inbound URL</span>
                <div className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 font-mono text-xs break-all">
                  <span className="flex-1" data-inbound-mcp-url>
                    {endpoint}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Copy Inbound URL"
                    onClick={() => void copyText(endpoint, "Inbound URL")}
                  >
                    <CopyIcon className="size-4" />
                  </Button>
                </div>
              </div>

              {mintedToken ? (
                <>
                  <Banner tone="warning">
                    {autoCopied
                      ? "Token copied to clipboard. Closing this sheet will hide it — it cannot be shown again."
                      : "Closing this sheet will hide this token — copy it now, as it cannot be shown again."}
                  </Banner>
                  <div className="space-y-1.5">
                    <span className={fieldLabelClass}>Bearer token</span>
                    <div className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 font-mono text-xs break-all">
                      <span className="flex-1" data-minted-token>
                        {mintedToken}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Copy Bearer token"
                        onClick={() => void copyText(mintedToken, "Bearer token")}
                      >
                        <CopyIcon className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <Group>
                    <ActionRow
                      icon={RefreshCwIcon}
                      iconClassName={minting ? "animate-spin" : undefined}
                      title="Regenerate Token"
                      subtitle="Deletes the existing token and creates a new one"
                      chevron={false}
                      disabled={minting}
                      onClick={() => setConfirmRegenerate(true)}
                    />
                  </Group>
                </>
              ) : agent?.inbound ? (
                <Group>
                  <ValueRow
                    title="Inbound access"
                    purpose="Scoped Bearer token active on this host"
                    value={`Connected · ${agent.inbound.id}`}
                  />
                  <ActionRow
                    icon={RefreshCwIcon}
                    iconClassName={minting ? "animate-spin" : undefined}
                    title="Regenerate Token"
                    subtitle="Deletes the existing token and creates a new one"
                    chevron={false}
                    disabled={minting}
                    onClick={() => setConfirmRegenerate(true)}
                  />
                  <ActionRow
                    icon={Trash2Icon}
                    title="Revoke inbound access"
                    subtitle="Stop this agent from calling this bot"
                    chevron={false}
                    disabled={minting}
                    onClick={() => onRequestRevokeInbound(agent.inbound!)}
                  />
                </Group>
              ) : (
                <Button
                  type="button"
                  disabled={minting}
                  onClick={() => void handleMintToken()}
                  className="w-full"
                >
                  <KeyRoundIcon className="mr-1.5 size-4" />
                  {minting ? "Generating…" : "Generate Token"}
                </Button>
              )}

              <div className="flex items-center justify-between pt-1">
                <Button type="button" variant="ghost" onClick={() => setStep("outbound")}>
                  <ArrowLeftIcon className="mr-1.5 size-4" />
                  Back to Outbound
                </Button>
                {isEditing && (
                  <DestructiveButton onClick={() => onRequestRemoveAgent(agent)}>
                    Remove
                  </DestructiveButton>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </PopupContent>
      </Popup>

      <ConfirmDestructive
        open={confirmRegenerate}
        onOpenChange={setConfirmRegenerate}
        title="Regenerate Token?"
        description="This deletes the existing token immediately. Any app using the old token will need to be updated with the new one."
        confirmLabel="Regenerate"
        onConfirm={async () => {
          setConfirmRegenerate(false)
          if (!hasExistingToken) return
          await handleMintToken()
        }}
      />
    </>
  )
}
