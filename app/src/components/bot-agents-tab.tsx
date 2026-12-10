/**
 * A bot's Agents page: manage outbound external agents (Claude, ChatGPT, Antigravity, MCP, A2A),
 * mint or revoke scoped inbound MCP bridge connections for external apps, and inspect cross-host
 * Hermes peers & A2A agents configured on the host.
 *
 * Follows Settings UX (ADR 0055): cards hold value rows and action rows — never inputs or selects.
 * Adding or editing an external agent or minting an inbound MCP token opens a `Popup` (bottom sheet
 * below 1024px, side drawer from 1024px); revoking a peer or deleting an agent uses
 * `ConfirmDestructive`.
 */
import { useCallback, useEffect, useState } from "react"
import { CopyIcon, NetworkIcon, PlusIcon, SparklesIcon, Trash2Icon } from "lucide-react"

import { Banner, Retry } from "@/components/banner"
import { Chip, ChipRow } from "@/components/chip"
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
import { Skeleton } from "@/components/ui/skeleton"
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

const KINDS: { id: ExternalAgentKind; label: string; defaultEnv: string; defaultModel: string }[] =
  [
    {
      id: "anthropic",
      label: "Claude",
      defaultEnv: "ANTHROPIC_API_KEY",
      defaultModel: "claude-sonnet-4-5",
    },
    {
      id: "openai",
      label: "ChatGPT",
      defaultEnv: "OPENAI_API_KEY",
      defaultModel: "gpt-4o",
    },
    { id: "a2a", label: "A2A", defaultEnv: "", defaultModel: "" },
    { id: "mcp", label: "MCP", defaultEnv: "", defaultModel: "" },
  ]

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+|-+$/g, "")
    .slice(0, 64)
}

function agentValue(agent: ExternalAgentRecord): string {
  if (!agent.enabled) return "Disabled"
  if (agent.kind === "anthropic" || agent.kind === "openai") {
    return agent.model ? `${agent.kind} · ${agent.model}` : agent.kind
  }
  if (agent.mcp_tool && !agent.url) return `mcp · ${agent.mcp_tool}`
  try {
    const host = agent.url ? new URL(agent.url).hostname : ""
    return host ? `${agent.kind} · ${host}` : agent.kind
  } catch {
    return agent.kind
  }
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text)
    tell.success(`${label} copied`)
  } catch {
    tell.error(`Couldn't copy ${label.toLowerCase()}`)
  }
}

export function BotAgentsTab({ profile }: { profile: Profile }) {
  const baseUrl = profile.baseUrl
  const apiKey = profile.apiKey

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [externalAgents, setExternalAgents] = useState<ExternalAgentRecord[]>([])
  const [peers, setPeers] = useState<McpBridgePeer[]>([])
  const [roster, setRoster] = useState<AgentRosterItem[]>([])

  const [editingAgent, setEditingAgent] = useState<ExternalAgentRecord | "new" | null>(null)
  const [deletingAgent, setDeletingAgent] = useState<ExternalAgentRecord | null>(null)

  const [mintOpen, setMintOpen] = useState(false)
  const [revokingPeer, setRevokingPeer] = useState<McpBridgePeer | null>(null)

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
      setPeers(mcpPeers)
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
        {loading && externalAgents.length === 0 ? (
          <div className="space-y-3 px-4 py-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
        ) : (
          <>
            {externalAgents.map((agent) => (
              <ValueRow
                key={agent.id}
                title={agent.name}
                value={agentValue(agent)}
                muted={!agent.enabled}
                onClick={() => setEditingAgent(agent)}
                data-external-agent={agent.id}
              />
            ))}
            <ActionRow
              icon={PlusIcon}
              title="Add external agent"
              subtitle="Claude, ChatGPT, Antigravity, MCP or A2A"
              onClick={() => setEditingAgent("new")}
            />
          </>
        )}
      </Group>

      <Caption>Inbound MCP bridge</Caption>
      <Group>
        <ValueRow
          title="Endpoint URL"
          purpose="Tap to copy for Claude, ChatGPT or Antigravity"
          value={endpoint}
          onClick={() => void copyText(endpoint, "Endpoint URL")}
          data-mcp-endpoint
        />
        {peers.map((peer) => (
          <ValueRow
            key={peer.id}
            title={peer.name}
            purpose="Tap to revoke access"
            value={peer.id}
            onClick={() => setRevokingPeer(peer)}
            data-mcp-peer={peer.id}
          />
        ))}
        <ActionRow
          icon={PlusIcon}
          title="Connect external app"
          subtitle="Mint a scoped Bearer token for this bot"
          onClick={() => setMintOpen(true)}
        />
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

      <ExternalAgentSheet
        open={editingAgent !== null}
        agent={editingAgent === "new" ? null : editingAgent}
        config={{ baseUrl, apiKey }}
        onOpenChange={(open) => {
          if (!open) setEditingAgent(null)
        }}
        onSaved={(saved) => {
          setExternalAgents((prev) => {
            const rest = prev.filter((a) => a.id !== saved.id)
            return [...rest, saved].sort((a, b) => a.name.localeCompare(b.name))
          })
          setEditingAgent(null)
          tell.success(`Saved ${saved.name}`)
        }}
        onRequestDelete={(target) => {
          setEditingAgent(null)
          setDeletingAgent(target)
        }}
      />

      <ConfirmDestructive
        open={deletingAgent !== null}
        title={deletingAgent ? `Remove ${deletingAgent.name}?` : "Remove agent?"}
        description="This bot will no longer offer or hand off to this external agent."
        confirmLabel="Remove"
        onOpenChange={(open) => {
          if (!open) setDeletingAgent(null)
        }}
        onConfirm={async () => {
          if (!deletingAgent) return
          const target = deletingAgent
          await deleteExternalAgent({ baseUrl, apiKey }, target.id)
          setExternalAgents((prev) => prev.filter((a) => a.id !== target.id))
          setDeletingAgent(null)
          tell.success(`Removed ${target.name}`)
        }}
      />

      <MintPeerSheet
        open={mintOpen}
        endpoint={endpoint}
        config={{ baseUrl, apiKey }}
        onOpenChange={setMintOpen}
        onMinted={(peer) => {
          setPeers((prev) => {
            const rest = prev.filter((p) => p.id !== peer.id)
            return [...rest, { id: peer.id, name: peer.name, created_at: peer.created_at }].sort(
              (a, b) => a.name.localeCompare(b.name),
            )
          })
        }}
      />

      <ConfirmDestructive
        open={revokingPeer !== null}
        title={revokingPeer ? `Revoke ${revokingPeer.name}?` : "Revoke connection?"}
        description="Its Bearer token stops working immediately."
        confirmLabel="Revoke"
        onOpenChange={(open) => {
          if (!open) setRevokingPeer(null)
        }}
        onConfirm={async () => {
          if (!revokingPeer) return
          const target = revokingPeer
          await revokeMcpBridgePeer({ baseUrl, apiKey }, target.id)
          setPeers((prev) => prev.filter((p) => p.id !== target.id))
          setRevokingPeer(null)
          tell.success(`Revoked ${target.name}`)
        }}
      />
    </>
  )
}

function ExternalAgentSheet({
  open,
  agent,
  config,
  onOpenChange,
  onSaved,
  onRequestDelete,
}: {
  open: boolean
  agent: ExternalAgentRecord | null
  config: { baseUrl: string; apiKey: string }
  onOpenChange: (open: boolean) => void
  onSaved: (saved: ExternalAgentRecord) => void
  onRequestDelete: (target: ExternalAgentRecord) => void
}) {
  const isNew = agent === null
  const [kind, setKind] = useState<ExternalAgentKind>("anthropic")
  const [name, setName] = useState("")
  const [id, setId] = useState("")
  const [idTouched, setIdTouched] = useState(false)
  const [url, setUrl] = useState("")
  const [model, setModel] = useState("")
  const [apiKeyEnv, setApiKeyEnv] = useState("ANTHROPIC_API_KEY")
  const [enabled, setEnabled] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFormError(null)
    if (agent) {
      setKind(agent.kind)
      setName(agent.name)
      setId(agent.id)
      setIdTouched(true)
      setUrl(agent.url)
      setModel(agent.model)
      setApiKeyEnv(agent.api_key_env)
      setEnabled(agent.enabled)
    } else {
      setKind("anthropic")
      setName("")
      setId("")
      setIdTouched(false)
      setUrl("")
      setModel("claude-sonnet-4-5")
      setApiKeyEnv("ANTHROPIC_API_KEY")
      setEnabled(true)
    }
  }, [open, agent])

  const pickKind = (next: ExternalAgentKind) => {
    setKind(next)
    if (isNew) {
      const preset = KINDS.find((k) => k.id === next)
      if (preset) {
        setApiKeyEnv(preset.defaultEnv)
        setModel(preset.defaultModel)
      }
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const finalId = (idTouched ? id : slugify(name)).trim().toLowerCase()
    if (!finalId) {
      setFormError("Enter a name for this agent.")
      return
    }
    const payload: ExternalAgentInput = {
      id: finalId,
      name: name.trim() || finalId,
      kind,
      ...(url.trim() ? { url: url.trim() } : {}),
      ...(model.trim() ? { model: model.trim() } : {}),
      ...(apiKeyEnv.trim() ? { api_key_env: apiKeyEnv.trim() } : {}),
      enabled,
    }
    setSaving(true)
    try {
      const saved = await upsertExternalAgent(config, payload)
      onSaved(saved)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't save external agent.")
    } finally {
      setSaving(false)
    }
  }

  const needsUrl = kind === "a2a" || kind === "mcp"

  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent size="lg">
        <PopupHeader>
          <PopupTitle>{isNew ? "Add external agent" : `Edit ${agent.name}`}</PopupTitle>
        </PopupHeader>
        <form onSubmit={handleSave} className="flex flex-col gap-4 px-5 pb-6">
          {formError && <Banner tone="error">{formError}</Banner>}

          <div className="space-y-1.5">
            <span className={fieldLabelClass}>Kind</span>
            <ChipRow label="Agent kind">
              {KINDS.map((option) => (
                <Chip
                  key={option.id}
                  active={kind === option.id}
                  onClick={() => pickKind(option.id)}
                >
                  {option.label}
                </Chip>
              ))}
            </ChipRow>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Name</span>
            <Input
              className={fieldInputClass}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (!idTouched) setId(slugify(e.target.value))
              }}
              placeholder="Claude"
              required
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Handle (@id)</span>
            <Input
              className={fieldInputClass}
              value={id}
              disabled={!isNew}
              onChange={(e) => {
                setIdTouched(true)
                setId(e.target.value)
              }}
              placeholder="claude"
              required
            />
          </label>

          {needsUrl ? (
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabelClass}>Endpoint URL</span>
              <Input
                className={fieldInputClass}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://agent.example.com/a2a"
                required
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabelClass}>Model</span>
              <Input
                className={fieldInputClass}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={kind === "anthropic" ? "claude-sonnet-4-5" : "gpt-4o"}
              />
            </label>
          )}

          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>API key env var (optional)</span>
            <Input
              className={fieldInputClass}
              value={apiKeyEnv}
              onChange={(e) => setApiKeyEnv(e.target.value)}
              placeholder="ANTHROPIC_API_KEY"
            />
          </label>

          {!isNew && (
            <Group>
              <SwitchRow
                id="external-agent-enabled"
                title="Enabled"
                checked={enabled}
                onCheckedChange={setEnabled}
              />
            </Group>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>

          {!isNew && (
            <DestructiveButton onClick={() => onRequestDelete(agent)}>
              <Trash2Icon className="mr-2 size-4" />
              Remove {agent.name}
            </DestructiveButton>
          )}
        </form>
      </PopupContent>
    </Popup>
  )
}

function MintPeerSheet({
  open,
  endpoint,
  config,
  onOpenChange,
  onMinted,
}: {
  open: boolean
  endpoint: string
  config: { baseUrl: string; apiKey: string }
  onOpenChange: (open: boolean) => void
  onMinted: (peer: MintedMcpPeer) => void
}) {
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [minted, setMinted] = useState<MintedMcpPeer | null>(null)

  useEffect(() => {
    if (!open) return
    setName("")
    setFormError(null)
    setMinted(null)
  }, [open])

  const handleMint = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const id = slugify(name)
    if (!id) {
      setFormError("Enter a name like Claude Desktop or ChatGPT.")
      return
    }
    setSaving(true)
    try {
      const created = await mintMcpBridgePeer(config, { id, name: name.trim() })
      setMinted(created)
      onMinted(created)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't mint peer token.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent size="lg">
        <PopupHeader>
          <PopupTitle>Connect external app</PopupTitle>
        </PopupHeader>
        {minted ? (
          <div className="flex flex-col gap-4 px-5 pb-6">
            <Banner tone="info">
              Copy this token now — it is stored hashed on the host and will not be shown again.
            </Banner>

            <div className="space-y-1.5">
              <span className={fieldLabelClass}>MCP URL</span>
              <div className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 font-mono text-xs break-all">
                <span className="flex-1">{endpoint}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Copy MCP URL"
                  onClick={() => void copyText(endpoint, "MCP URL")}
                >
                  <CopyIcon className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className={fieldLabelClass}>Bearer token</span>
              <div className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 font-mono text-xs break-all">
                <span className="flex-1" data-minted-token>
                  {minted.token}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Copy Bearer token"
                  onClick={() => void copyText(minted.token, "Bearer token")}
                >
                  <CopyIcon className="size-4" />
                </Button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="button" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleMint} className="flex flex-col gap-4 px-5 pb-6">
            {formError && <Banner tone="error">{formError}</Banner>}

            <label className="flex flex-col gap-1.5">
              <span className={fieldLabelClass}>App name</span>
              <Input
                className={fieldInputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Claude Desktop"
                required
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                <SparklesIcon className="mr-1.5 size-4" />
                {saving ? "Creating…" : "Create token"}
              </Button>
            </div>
          </form>
        )}
      </PopupContent>
    </Popup>
  )
}
