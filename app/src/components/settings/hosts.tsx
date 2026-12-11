/**
 * Settings' hosts (ADR 0248): the group between the account and Appearance that lists every host the
 * device's bots stand on, links another and — with two or more — connects them all as Hermes peers;
 * and a host's own page, whose rows switch its bots on and off and open each bot's profile.
 */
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
import { botsLine, hostGroups, syncHostNow, type HostGroup } from "@/lib/hosts"
import { HEADER_BUTTON } from "@/lib/layout"
import { tell } from "@/lib/tell"
import { useBotLabels } from "@/lib/use-bot-labels"
import { cn } from "@/lib/utils"

/**
 * The menu's hosts group: Connect all at its top where two hosts or more can be connected — and
 * wherever it is on, so it can always be turned off — a row per host, and Link a host at its foot.
 * `row` draws a host's row as the menu draws its own, so the open one is marked on a laptop.
 */
export function HostsGroup({
  row,
}: {
  row: (group: HostGroup<Profile>, subtitle: string) => ReactNode
}) {
  const profiles = useLiveQuery(listProfiles, [])
  const settings = useLiveQuery(() => db.settings.get("settings"), [])
  const groups = useMemo(() => (profiles ? hostGroups(profiles) : undefined), [profiles])
  // Connecting joins the hosts with a bot on; disconnecting takes the peers off every host.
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
      // The switch is the reader's at once and kept on this device first, so the app closing before a
      // host answers loses nothing: each host is handed its share in one kept-alive request.
      await saveSettings({ syncHostPeers: connect })
      const failed = await setHostMesh(touched, connect)
      const refused = new Set(failed.map((one) => one.host))
      // The hosts that refused, named by the device's own labels rather than by what they said.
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

/** A host's own page: its bots, each switched on or off in place and opened by the rest of its row. */
export function HostSettings({ group }: { group: HostGroup<Profile> }) {
  return (
    <Group>
      {group.bots.map((bot) => (
        <HostBotRow key={bot.id} bot={bot} />
      ))}
    </Group>
  )
}

/** One bot of a host's page: the app's one on-and-off rule, drawn in a row that also opens the bot. */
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

/**
 * The host page's Sync now, in its header's right corner: the host's own check-in pass, asked for
 * and finished there (`POST link/sync`), then the registry read while it lands. Only a linked host
 * has a plugin to ask, so a host of bots added by hand draws none. The reads stop with the page.
 */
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
