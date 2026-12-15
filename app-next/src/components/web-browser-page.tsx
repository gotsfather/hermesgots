/**
 * The bot's Browser page, from What it can use: which browser it browses with (the built-in one on
 * its host, your own Chrome through Kimi WebBridge beside it, or your Chrome alone), and, where it
 * uses your Chrome, WebBridge's address, how the daemon answered and whether page scripts may run.
 * Handing it your signed-in Chrome is asked each time. The host holds all of it, so a refused write
 * shows in the host's words and every row keeps what the host says.
 */
import {
  CheckIcon,
  CodeIcon,
  GlobeIcon,
  LinkIcon,
  MonitorIcon,
  RadioIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"

import { Banner, Retry } from "@/components/banner"
import { Presence } from "@/components/presence"
import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { AskOnce, BottomSheet } from "@/components/sheets"
import { Input } from "@/components/ui/input"
import type { HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import { tell } from "@/lib/tell"
import { useRead } from "@/lib/use-read"
import {
  BROWSER_MODES,
  daemonLine,
  modeShort,
  usesChrome,
  type WebBridgeChange,
  type WebBridgeMode,
} from "@/lib/webbridge"
import { readWebBridge, writeWebBridge } from "@/lib/webbridge-host"
import { cn } from "@/lib/utils"

const MODE_ICONS: Record<WebBridgeMode, typeof GlobeIcon> = {
  builtin: MonitorIcon,
  alongside: GlobeIcon,
  webbridge: GlobeIcon,
}

export function WebBrowserPage({ name, host }: { name: string; host: HostConnection }) {
  const bridge = useRead(
    (signal) => readWebBridge(host, signal),
    `Couldn’t read ${name}’s browser.`,
    `${host.baseUrl}\n${host.apiKey}`,
  )
  const [sheet, setSheet] = useState<"mode" | "address">()
  const [asking, setAsking] = useState<WebBridgeMode>()
  const [saving, setSaving] = useState(false)

  if (bridge.read.state === "reading")
    return <p className="py-12 text-center text-muted-foreground">Reading {name}’s browser…</p>
  if (bridge.read.state === "failed")
    return (
      <Banner action={<Retry onRetry={async () => bridge.again()} />}>{bridge.read.said}</Banner>
    )
  const value = bridge.read.value
  const write = async (change: WebBridgeChange) => {
    setSaving(true)
    try {
      bridge.keep(await writeWebBridge(host, change, value.status))
    } catch (error) {
      tell.error(words(error, "Couldn’t change its browser."))
    } finally {
      setSaving(false)
    }
  }
  const pick = (mode: WebBridgeMode) => {
    setSheet(undefined)
    if (mode === value.mode) return
    // Handing the bot your own signed-in Chrome is asked each time it's handed over.
    if (!usesChrome(value.mode) && usesChrome(mode)) setAsking(mode)
    else void write({ mode })
  }
  const ready = value.status.state === "ready"
  return (
    <>
      <SettingsSection title="">
        <SettingsRow
          icon={MODE_ICONS[value.mode]}
          title="Browses with"
          value={modeShort(value.mode)}
          disabled={saving}
          onClick={() => setSheet("mode")}
        />
      </SettingsSection>
      {usesChrome(value.mode) && (
        <SettingsSection title="Kimi WebBridge">
          <SettingsRow
            icon={LinkIcon}
            title="Address"
            value={value.url}
            disabled={saving}
            onClick={() => setSheet("address")}
          />
          <SettingsRow
            icon={RadioIcon}
            title={daemonLine(value.status.state, value.status.version)}
            sub={
              value.status.update
                ? "An update is waiting on your computer"
                : ready
                  ? undefined
                  : "Checked when it browses"
            }
          />
          <SettingsRow
            icon={CodeIcon}
            title="Page scripts"
            sub="Run scripts and read traffic in pages you’re signed in to"
            checked={value.scripts}
            disabled={saving}
            onCheckedChange={(scripts) => void write({ scripts })}
          />
        </SettingsSection>
      )}
      <Presence>
        {sheet === "mode" && (
          <BottomSheet label="Browses with" onClose={() => setSheet(undefined)}>
            <p className="px-2 pb-1 font-semibold">Browses with</p>
            <div role="radiogroup" aria-label="Browses with" className="flex flex-col">
              {BROWSER_MODES.map((one) => {
                const Icon = MODE_ICONS[one.id]
                const on = one.id === value.mode
                return (
                  <button
                    key={one.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => pick(one.id)}
                    className="flex min-h-[60px] items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-accent"
                  >
                    <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block">{one.label}</span>
                      <span className="block text-[13px] text-muted-foreground">{one.detail}</span>
                    </span>
                    <CheckIcon
                      className={cn("size-5 shrink-0 text-(--hub-fg)", !on && "invisible")}
                      aria-hidden
                    />
                  </button>
                )
              })}
            </div>
          </BottomSheet>
        )}
        {sheet === "address" && (
          <AddressSheet
            url={value.url}
            defaultUrl={value.defaultUrl}
            onClose={() => setSheet(undefined)}
            onSave={async (url) => {
              setSheet(undefined)
              await write({ url })
            }}
          />
        )}
        {asking && (
          <AskOnce
            title="Use your own Chrome?"
            body={`${name} will act in your Chrome, signed in as you.`}
            yes="Use Chrome"
            no="Cancel"
            onYes={() => {
              const mode = asking
              setAsking(undefined)
              void write({ mode })
            }}
            onNo={() => setAsking(undefined)}
          />
        )}
      </Presence>
    </>
  )
}

function AddressSheet({
  url,
  defaultUrl,
  onClose,
  onSave,
}: {
  url: string
  defaultUrl: string
  onClose: () => void
  onSave: (url: string) => Promise<void>
}) {
  const [draft, setDraft] = useState(url)
  const can = draft.trim() !== "" && draft.trim() !== url
  return (
    <BottomSheet label="WebBridge address" onClose={onClose}>
      <div className="flex items-center gap-2 px-1">
        <p className="min-w-0 flex-1 truncate font-semibold">WebBridge address</p>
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
          if (can) void onSave(draft.trim())
        }}
      >
        <Input
          aria-label="WebBridge address"
          type="url"
          inputMode="url"
          autoComplete="off"
          value={draft}
          placeholder={defaultUrl}
          onChange={(event) => setDraft(event.target.value)}
          className="h-11"
        />
        <div className="flex items-center gap-2">
          {url !== defaultUrl && (
            <button
              type="button"
              onClick={() => void onSave(defaultUrl)}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
            >
              Use default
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
            Save
          </button>
        </div>
      </form>
    </BottomSheet>
  )
}
