/**
 * The bot's Tools page, under its profile: the MCP servers its profile runs, then the ones a Hermes
 * plugin provides, each with how it's doing. A switch turns one of its own on or off, its sheet
 * removes it, and Add a server picks one from Hermes's Catalogue, asking for the values it declares.
 * Each control shows only where the plugin offers it.
 *
 * Signing in to a server that waits for it needs a page in the app that the provider sends you back
 * to; that comes later, so such a server says what it waits for and nothing more.
 */
import { CheckIcon, PlugIcon, PlusIcon, XIcon } from "lucide-react"
import { useEffect, useEffectEvent, useMemo, useState } from "react"

import { Banner, Retry } from "@/components/banner"
import { Presence } from "@/components/presence"
import { SettingsSection } from "@/components/profile-parts"
import { SearchField } from "@/components/search-field"
import { AskOnce, BottomSheet } from "@/components/sheets"
import { Input } from "@/components/ui/input"
import { UseRow } from "@/components/use-row"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import {
  installMcpServer,
  listMcpCatalogue,
  listMcpServers,
  MCP_FEATURES,
  mcpHealth,
  readMcpEntryValues,
  removeMcpServer,
  setMcpEnabled,
  type McpCatalogueEntry,
  type McpCatalogueValue,
  type McpServer,
} from "@/lib/mcp-host"
import type { HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import { tell } from "@/lib/tell"

type Read<T> =
  { state: "reading" } | { state: "failed"; said: string } | { state: "read"; value: T }

/**
 * One read, made again when `key` changes or `again` is called. Each answer is kept with the round
 * that asked for it, so an older answer never shows as the newer one.
 */
function useRead<T>(read: (signal: AbortSignal) => Promise<T>, fallback: string, key: string) {
  const [round, setRound] = useState(0)
  const [answer, setAnswer] = useState<{ round: number; read: Read<T> }>()
  const start = useEffectEvent(read)
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])
    start(signal).then(
      (value) => !controller.signal.aborted && setAnswer({ round, read: { state: "read", value } }),
      (error: unknown) =>
        !controller.signal.aborted &&
        setAnswer({ round, read: { state: "failed", said: words(error, fallback) } }),
    )
    return () => controller.abort()
  }, [round, key, fallback])
  const now: Read<T> = answer?.round === round ? answer.read : { state: "reading" }
  return {
    read: now,
    again: () => setRound((n) => n + 1),
    keep: (value: T) => setAnswer({ round, read: { state: "read", value } }),
  }
}

type Sheet =
  { kind: "server"; name: string } | { kind: "catalogue" } | { kind: "add"; entry: string }

export function McpPage({
  name,
  host,
  has,
}: {
  name: string
  host: HostConnection
  has: (feature: string) => boolean
}) {
  const servers = useRead(
    (signal) => listMcpServers(host, signal),
    `Couldn’t read ${name}’s tools.`,
    `${host.baseUrl}\n${host.apiKey}`,
  )
  const [saving, setSaving] = useState<string>()
  const [sheet, setSheet] = useState<Sheet>()
  const close = () => setSheet(undefined)

  if (servers.read.state === "reading")
    return <p className="py-12 text-center text-muted-foreground">Reading {name}’s tools…</p>
  if (servers.read.state === "failed")
    return (
      <Banner action={<Retry onRetry={async () => servers.again()} />}>{servers.read.said}</Banner>
    )
  const list = servers.read.value
  const mine = list.filter((s) => s.source === "config")
  const theirs = list.filter((s) => s.source === "plugin")
  const adds = has(MCP_FEATURES.catalogue) && has(MCP_FEATURES.add)

  const toggle = async (server: McpServer, enabled: boolean) => {
    setSaving(server.name)
    try {
      const now = await setMcpEnabled(host, server.name, enabled)
      servers.keep(list.map((s) => (s.name === now.name ? now : s)))
    } catch (error) {
      tell.error(words(error, "Couldn’t switch that server."))
    } finally {
      setSaving(undefined)
    }
  }
  const row = (server: McpServer, own: boolean) => {
    const health = mcpHealth(server)
    return (
      <UseRow
        key={server.name}
        icon={PlugIcon}
        title={server.name}
        sub={health.text}
        failed={health.failed}
        checked={server.enabled}
        saving={saving === server.name}
        onSwitch={own && has(MCP_FEATURES.write) ? (on) => void toggle(server, on) : undefined}
        onOpen={() => setSheet({ kind: "server", name: server.name })}
      />
    )
  }
  const open = sheet?.kind === "server" ? list.find((s) => s.name === sheet.name) : undefined

  return (
    <>
      {adds && (
        <div className="flex px-1">
          <button
            type="button"
            onClick={() => setSheet({ kind: "catalogue" })}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-muted px-4 font-medium whitespace-nowrap hover:bg-accent"
          >
            <PlusIcon className="size-4.5" aria-hidden />
            Add a server
          </button>
        </div>
      )}
      {!list.length && (
        <p className="py-8 text-center text-muted-foreground">{name} has no MCP servers yet.</p>
      )}
      {mine.length > 0 && (
        <SettingsSection title="Its servers">{mine.map((s) => row(s, true))}</SettingsSection>
      )}
      {theirs.length > 0 && (
        <SettingsSection title="From Hermes plugins">
          {theirs.map((s) => row(s, false))}
        </SettingsSection>
      )}
      <Presence>
        {open && (
          <ServerSheet
            key={open.name}
            server={open}
            onClose={close}
            onRemove={
              open.source === "config" && has(MCP_FEATURES.remove)
                ? async () => {
                    servers.keep(await removeMcpServer(host, open.name))
                    close()
                    tell(`Removed ${open.name}`)
                  }
                : undefined
            }
          />
        )}
        {sheet?.kind === "catalogue" && (
          <CatalogueSheet
            host={host}
            onClose={close}
            onPick={(entry) => setSheet({ kind: "add", entry: entry.name })}
          />
        )}
        {sheet?.kind === "add" && (
          <AddSheet
            key={sheet.entry}
            host={host}
            entry={sheet.entry}
            onClose={close}
            onAdded={(next) => {
              servers.keep(next)
              close()
              tell(`Added ${sheet.entry}`)
            }}
          />
        )}
      </Presence>
    </>
  )
}

function SheetHead({ title, sub, onClose }: { title: string; sub?: string; onClose: () => void }) {
  return (
    <div className="flex items-center gap-2 px-1">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
      >
        <XIcon className="size-5" />
      </button>
    </div>
  )
}

function ServerSheet({
  server,
  onClose,
  onRemove,
}: {
  server: McpServer
  onClose: () => void
  onRemove?: () => Promise<void>
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const health = mcpHealth(server)
  return (
    <>
      <BottomSheet label={server.name} onClose={onClose}>
        <SheetHead
          title={server.name}
          sub={server.source === "plugin" ? "From a Hermes plugin" : "In its own settings"}
          onClose={onClose}
        />
        <p
          className={
            health.failed
              ? "rounded-2xl bg-muted p-3 font-mono text-[13px] text-destructive-ink"
              : "px-1 text-sm text-muted-foreground"
          }
        >
          {health.text}
        </p>
        {server.state === "needs_access" && (
          <p className="px-1 text-sm text-muted-foreground">
            Signing in to a server from the app comes later.
          </p>
        )}
        {server.source === "plugin" && (
          <p className="px-1 text-sm text-muted-foreground">
            The plugin that provides it decides when it runs.
          </p>
        )}
        {onRemove && (
          <div className="flex pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => setAsking(true)}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
            >
              Remove server
            </button>
          </div>
        )}
      </BottomSheet>
      <Presence>
        {asking && onRemove && (
          <AskOnce
            title={`Remove ${server.name}?`}
            body="Its settings go. Keys it was given stay on the host."
            yes="Remove"
            no="Keep it"
            onYes={async () => {
              setAsking(false)
              setBusy(true)
              try {
                await onRemove()
              } catch (error) {
                tell.error(words(error, "Couldn’t remove that server."))
              } finally {
                setBusy(false)
              }
            }}
            onNo={() => setAsking(false)}
          />
        )}
      </Presence>
    </>
  )
}

function CatalogueSheet({
  host,
  onClose,
  onPick,
}: {
  host: HostConnection
  onClose: () => void
  onPick: (entry: McpCatalogueEntry) => void
}) {
  const entries = useRead(
    (signal) => listMcpCatalogue(host, signal),
    "Couldn’t read the Catalogue.",
    `${host.baseUrl}\n${host.apiKey}`,
  )
  const [query, setQuery] = useState("")
  const shown = useMemo(() => {
    if (entries.read.state !== "read") return []
    const q = query.trim().toLowerCase()
    return entries.read.value.filter(
      (e) => !q || e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q),
    )
  }, [entries.read, query])
  return (
    <BottomSheet label="Add a server" onClose={onClose} className="max-h-[90dvh]">
      <SheetHead title="Add a server" sub="From Hermes’s Catalogue" onClose={onClose} />
      {entries.read.state === "reading" && (
        <p className="py-8 text-center text-muted-foreground">Reading the Catalogue…</p>
      )}
      {entries.read.state === "failed" && (
        <Banner action={<Retry onRetry={async () => entries.again()} />}>
          {entries.read.said}
        </Banner>
      )}
      {entries.read.state === "read" && (
        <>
          <SearchField value={query} onChange={setQuery} label="Search the Catalogue" />
          <div className="-mx-1 flex-1 overflow-y-auto">
            {shown.map((entry) => (
              <button
                key={entry.name}
                type="button"
                disabled={entry.installed}
                onClick={() => onPick(entry)}
                className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-accent disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{entry.name}</span>
                  {entry.description && (
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {entry.description}
                    </span>
                  )}
                </span>
                {entry.installed && (
                  <span className="inline-flex items-center gap-1 text-[13px] whitespace-nowrap text-muted-foreground">
                    <CheckIcon className="size-4" aria-hidden />
                    Added
                  </span>
                )}
              </button>
            ))}
            {!shown.length && (
              <p className="py-8 text-center text-muted-foreground">Nothing matches that.</p>
            )}
          </div>
        </>
      )}
    </BottomSheet>
  )
}

function AddSheet({
  host,
  entry,
  onClose,
  onAdded,
}: {
  host: HostConnection
  entry: string
  onClose: () => void
  onAdded: (servers: McpServer[]) => void
}) {
  const values = useRead(
    (signal) => readMcpEntryValues(host, entry, signal),
    "Couldn’t read what it needs.",
    `${host.baseUrl}\n${host.apiKey}\n${entry}`,
  )
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const fields: McpCatalogueValue[] = values.read.state === "read" ? values.read.value : []
  const valueOf = (field: McpCatalogueValue) => typed[field.name] ?? field.default
  // A required value the host already holds can stay as it is.
  const missing = fields.some((f) => f.required && !f.set && !valueOf(f).trim())
  const add = async () => {
    setBusy(true)
    try {
      const sent = Object.fromEntries(
        fields.flatMap((f) => (valueOf(f).trim() ? [[f.name, valueOf(f).trim()]] : [])),
      )
      onAdded(await installMcpServer(host, entry, sent))
    } catch (error) {
      tell.error(words(error, "Couldn’t add it."))
      setBusy(false)
    }
  }
  return (
    <BottomSheet label={`Add ${entry}`} onClose={onClose} className="max-h-[90dvh]">
      <SheetHead title={`Add ${entry}`} onClose={onClose} />
      {values.read.state === "reading" && (
        <p className="py-8 text-center text-muted-foreground">Reading what it needs…</p>
      )}
      {values.read.state === "failed" && (
        <Banner action={<Retry onRetry={async () => values.again()} />}>{values.read.said}</Banner>
      )}
      {values.read.state === "read" && (
        <form
          className="flex flex-col gap-3 overflow-y-auto"
          onSubmit={(event) => {
            event.preventDefault()
            if (!missing && !busy) void add()
          }}
        >
          {!fields.length && (
            <p className="px-1 text-sm text-muted-foreground">It needs nothing else.</p>
          )}
          {fields.map((field) => (
            <label key={field.name} className="flex flex-col gap-1.5 px-1">
              <span className="text-sm font-medium">
                {field.prompt || field.name}
                {!field.required && <span className="text-muted-foreground"> · optional</span>}
              </span>
              <Input
                type={field.secret ? "password" : "text"}
                autoComplete="off"
                value={valueOf(field)}
                placeholder={field.set ? "Kept on the host. Type to replace" : field.name}
                onChange={(event) =>
                  setTyped((now) => ({ ...now, [field.name]: event.target.value }))
                }
                className="h-11"
              />
            </label>
          ))}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={missing || busy}
              className="h-11 rounded-full bg-primary px-5 font-medium whitespace-nowrap text-primary-foreground disabled:opacity-50"
            >
              {busy ? "Adding…" : "Add"}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  )
}
