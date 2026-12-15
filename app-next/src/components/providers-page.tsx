/**
 * The bot's Providers page, under its profile: every model provider its host knows, with the mask
 * of the key it holds or Not set, then the custom endpoints the host keeps. A row opens a sheet that
 * replaces the key, points the provider at another address where the host has a place for one, and
 * removes a provider's key. The key never comes back to the app; only the host's mask does.
 *
 * Adding and editing custom endpoints stays in today's app for now.
 */
import { KeyRoundIcon, ServerIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { Banner, Retry } from "@/components/banner"
import { Presence } from "@/components/presence"
import { NOT_SET, SettingsRow, SettingsSection } from "@/components/profile-parts"
import { SearchField } from "@/components/search-field"
import { AskOnce, BottomSheet } from "@/components/sheets"
import { Input } from "@/components/ui/input"
import {
  endpointRows,
  providerRows,
  submittableKey,
  type LlmProviderRow,
} from "@/lib/llm-providers"
import type { HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import {
  removeProviderKey,
  setProviderAddress,
  setProviderKey,
  useProviders,
} from "@/lib/providers-host"
import { tell } from "@/lib/tell"

/** Past this many providers the page offers a search. */
const SEARCH_FROM = 8

export function ProvidersPage({ name, host }: { name: string; host: HostConnection }) {
  const providers = useProviders(host, name, true)
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState<string>()
  const read = providers.read
  const rows = useMemo(() => {
    if (read.state !== "read") return { providers: [], endpoints: [] }
    const q = query.trim().toLowerCase()
    const shown = (row: LlmProviderRow) =>
      !q || row.title.toLowerCase().includes(q) || row.purpose.toLowerCase().includes(q)
    return {
      providers: providerRows(read.value).filter(shown),
      endpoints: endpointRows(read.value).filter(shown),
    }
  }, [read, query])

  if (read.state === "reading")
    return <p className="py-12 text-center text-muted-foreground">Reading {name}’s providers…</p>
  if (read.state === "failed")
    return <Banner action={<Retry onRetry={async () => providers.again()} />}>{read.said}</Banner>

  const block = read.value
  const provider = block.providers.find((p) => p.slug === open)
  const endpoint = block.endpoints.find((e) => `custom:${e.id}` === open)
  const row = [...providerRows(block), ...endpointRows(block)].find((r) => r.target === open)
  return (
    <>
      {block.providers.length + block.endpoints.length >= SEARCH_FROM && (
        <SearchField value={query} onChange={setQuery} label="Search providers" />
      )}
      {rows.providers.length > 0 && (
        <SettingsSection title="Providers">
          {rows.providers.map((one) => (
            <SettingsRow
              key={one.target}
              icon={KeyRoundIcon}
              title={one.title}
              value={one.value ? `Key ${one.value}` : NOT_SET}
              onClick={() => setOpen(one.target)}
            />
          ))}
        </SettingsSection>
      )}
      {rows.endpoints.length > 0 && (
        <SettingsSection title="Its own endpoints">
          {rows.endpoints.map((one) => (
            <SettingsRow
              key={one.target}
              icon={ServerIcon}
              title={one.title}
              sub={one.purpose}
              value={one.value ? `Key ${one.value}` : NOT_SET}
              onClick={() => setOpen(one.target)}
            />
          ))}
        </SettingsSection>
      )}
      {!rows.providers.length && !rows.endpoints.length && (
        <p className="py-8 text-center text-muted-foreground">
          {query ? "Nothing matches that." : `${name}’s host lists no providers.`}
        </p>
      )}
      <Presence>
        {row && (
          <KeySheet
            key={row.target}
            row={row}
            env={provider?.env ?? endpoint?.key_env ?? ""}
            addressEnv={provider?.base_url_env ?? ""}
            address={provider?.base_url ?? ""}
            onClose={() => setOpen(undefined)}
            onSave={async (key, address) => {
              let next = block
              if (key) next = await setProviderKey(host, row.target, key)
              if (address !== undefined) next = await setProviderAddress(host, row.target, address)
              providers.keep(next)
              setOpen(undefined)
              tell(`Saved ${row.title}`)
            }}
            onRemove={
              provider && row.value
                ? async () => {
                    providers.keep(await removeProviderKey(host, row.target))
                    setOpen(undefined)
                    tell(`Removed the ${row.title} key`)
                  }
                : undefined
            }
          />
        )}
      </Presence>
    </>
  )
}

function KeySheet({
  row,
  env,
  addressEnv,
  address,
  onClose,
  onSave,
  onRemove,
}: {
  row: LlmProviderRow
  env: string
  /** The variable a custom address is kept in, or empty where the provider has one address. */
  addressEnv: string
  address: string
  onClose: () => void
  /** A typed key (or empty), and a changed address (or undefined). */
  onSave: (key: string, address: string | undefined) => Promise<void>
  onRemove?: () => Promise<void>
}) {
  const [key, setKey] = useState("")
  const [url, setUrl] = useState(address)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const keyReady = submittableKey(key, row.value || null)
  const urlChanged = Boolean(addressEnv) && url.trim() !== address.trim()
  const can = (keyReady || urlChanged) && (!key.trim() || keyReady) && !busy
  const save = async () => {
    setBusy(true)
    try {
      await onSave(keyReady ? key.trim() : "", urlChanged ? url.trim() : undefined)
    } catch (error) {
      tell.error(words(error, "Couldn’t save that."))
      setBusy(false)
    }
  }
  return (
    <>
      <BottomSheet label={row.title} onClose={onClose}>
        <div className="flex items-center gap-2 px-1">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{row.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {row.value ? `Key ${row.value}` : "No key yet"}
            </p>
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
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (can) void save()
          }}
        >
          <label className="flex flex-col gap-1.5 px-1">
            <span className="text-sm font-medium">{row.value ? "New key" : "Key"}</span>
            <Input
              type="password"
              autoComplete="off"
              value={key}
              placeholder={env || "Key"}
              onChange={(event) => setKey(event.target.value)}
              className="h-11"
            />
          </label>
          {addressEnv && (
            <label className="flex flex-col gap-1.5 px-1">
              <span className="text-sm font-medium">
                Address<span className="text-muted-foreground"> · optional</span>
              </span>
              <Input
                type="url"
                inputMode="url"
                autoComplete="off"
                value={url}
                placeholder="The provider’s own"
                onChange={(event) => setUrl(event.target.value)}
                className="h-11"
              />
            </label>
          )}
          <div className="flex items-center gap-2 pt-1">
            {onRemove && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setAsking(true)}
                className="h-11 rounded-full px-4 font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
              >
                Remove key
              </button>
            )}
            <span className="flex-1" />
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!can}
              className="h-11 rounded-full bg-primary px-5 font-medium whitespace-nowrap text-primary-foreground disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </BottomSheet>
      <Presence>
        {asking && onRemove && (
          <AskOnce
            title={`Remove the ${row.title} key?`}
            body="It stops using this provider until it has a key again."
            yes="Remove"
            no="Keep it"
            onYes={async () => {
              setAsking(false)
              setBusy(true)
              try {
                await onRemove()
              } catch (error) {
                tell.error(words(error, "Couldn’t remove the key."))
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
