/** Settings' hosts group and a host's page (ADR 0248). */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { PlusIcon, RefreshCwIcon } from "lucide-react"
import { useNavigate } from "react-router"

import { Bot } from "@/components/bot"
import { useBotEnabled } from "@/components/bot-settings"
import { LinkSheet } from "@/components/link-bots"
import { Group, SheetRow, SplitSwitchRow, SwitchRow } from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { labelOf } from "@/lib/bot-name"
import { botPath } from "@/lib/bot-tabs"
import { db, listProfiles, saveSettings, type Profile } from "@/lib/db"
import { distinctHosts, setHostMesh } from "@/lib/host-peers"
import { botsLine, hostGroups, type HostGroup } from "@/lib/host-peers-pure"
import { syncHostNow } from "@/lib/hosts"
import { HEADER_BUTTON } from "@/lib/layout"
import { tell } from "@/lib/tell"
import { useBotLabels } from "@/lib/use-bot-labels"
import { cn } from "@/lib/utils"

/**
 * Connect all is drawn wherever it is on, so it can always be turned off. `row` draws a host's row as
 * the menu draws its own, so a laptop marks the open one.
 */
export function HostsGroup({
  row,
}: {
  row: (group: HostGroup<Profile>, subtitle: string) => ReactNode
}) {
  const profiles = useLiveQuery(listProfiles, [])
  const settings = useLiveQuery(() => db.settings.get("settings"), [])
  const groups = useMemo(() => (profiles ? hostGroups(profiles) : undefined), [profiles])
  const joined = useMemo(() => distinctHosts(profiles ?? []), [profiles])
  const everyHost = useMemo(
    () => distinctHosts(profiles ?? [], { includeDisabled: true }),
    [profiles],
  )
  const on = Boolean(settings?.syncHostPeers)
  const [busy, setBusy] = useState(false)

  const connectAll = async (connect: boolean) => {
    const touched = connect ? joined : everyHost
    setBusy(true)
    try {
      // Saved before any host answers, so the app closing right after keeps the switch.
      await saveSettings({ syncHostPeers: connect })
      const failed = await setHostMesh(touched, connect)
      const refused = new Set(failed.map((one) => one.host))
      const away = touched.filter((host) => refused.has(host.label))
      // Every host refusing leaves nothing behind the switch: it goes back to what it was.
      if (touched.length >= 2 && away.length === touched.length)
        await saveSettings({ syncHostPeers: !connect })
      if (away.length)
        tell.error(
          away.length === 1
            ? `Couldn't reach ${away[0].label}.`
            : `Couldn't reach ${away.length} of the ${touched.length} hosts.`,
        )
    } finally {
      setBusy(false)
    }
  }

  if (!groups) return null
  return (
    <Group>
      {(on || joined.length >= 2) && (
        <SwitchRow
          id="connect-all-hosts"
          title="Connect all"
          subtitle="Bots can talk across hosts"
          checked={on}
          disabled={busy}
          onCheckedChange={(checked) => void connectAll(checked)}
          data-connect-all=""
        />
      )}
      {groups.map((group) => row(group, botsLine(group.bots)))}
      <SheetRow icon={PlusIcon} title="Link a host" sheet={(props) => <LinkSheet {...props} />} />
    </Group>
  )
}

export function HostSettings({ group }: { group: HostGroup<Profile> }) {
  return (
    <Group>
      {group.bots.map((bot) => (
        <HostBotRow key={bot.id} bot={bot} />
      ))}
    </Group>
  )
}

function HostBotRow({ bot }: { bot: Profile }) {
  const labels = useBotLabels()
  const navigate = useNavigate()
  const { checked, subtitle, saving, onCheckedChange } = useBotEnabled(bot)
  const label = labelOf(labels, bot)
  return (
    <SplitSwitchRow
      leading={
        <Bot id={bot.botId} className={cn("size-8 shrink-0", bot.disabled && "opacity-40")} />
      }
      title={label}
      subtitle={subtitle}
      switchLabel={`${label} enabled`}
      checked={checked}
      disabled={saving}
      onOpen={() => navigate(botPath(bot.id))}
      onCheckedChange={onCheckedChange}
    />
  )
}

/** Only a linked host has a plugin to ask; the reads that follow stop with the page. */
export function SyncNowButton({ group }: { group: HostGroup<Profile> }) {
  const [syncing, setSyncing] = useState(false)
  const leaving = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    leaving.current = controller
    return () => controller.abort()
  }, [])
  if (!group.linked) return null
  return (
    <Button
      variant="outline"
      size="icon-lg"
      className={HEADER_BUTTON}
      aria-label="Sync now"
      title="Sync now"
      data-host-sync=""
      disabled={syncing}
      onClick={async () => {
        setSyncing(true)
        try {
          if (await syncHostNow(group, (leaving.current ??= new AbortController()).signal))
            tell.success("Synced")
          else tell.info(`Read ${group.label}; it couldn't be asked to sync.`)
        } catch {
          tell.error(`Couldn't sync ${group.label}.`)
        } finally {
          setSyncing(false)
        }
      }}
    >
      {syncing ? <Spinner /> : <RefreshCwIcon />}
    </Button>
  )
}
