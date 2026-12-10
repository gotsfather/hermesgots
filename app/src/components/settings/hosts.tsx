/**
 * Settings' hosts (ADR 0248): the group between the account and Appearance that lists every host the
 * device's bots stand on, links another and — with two or more — connects them all as Hermes peers;
 * and a host's own page, whose rows switch its bots on and off and open each bot's profile.
 */
import { useMemo, useState, type ReactNode } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { PlusIcon, RefreshCwIcon } from "lucide-react"
import { useNavigate } from "react-router"

import { Bot } from "@/components/bot"
import { LinkSheet } from "@/components/link-bots"
import {
  SheetRow,
  SplitSwitchRow,
  SwitchRow,
  Group,
  useScreenRefusal,
} from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { labelOf } from "@/lib/bot-name"
import { botPath } from "@/lib/bot-tabs"
import { db, listProfiles, saveSettings, type Profile } from "@/lib/db"
import { distinctHosts, setHostMesh } from "@/lib/host-peers"
import { botsLine, hostGroups, syncHostNow, type HostGroup } from "@/lib/hosts"
import { HEADER_BUTTON } from "@/lib/layout"
import { useNow } from "@/lib/threads"
import { presenceLine } from "@/lib/presence"
import { setBotEnabled } from "@/lib/registry"
import { tell } from "@/lib/tell"
import { useBotLabels } from "@/lib/use-bot-labels"
import { useSyncState } from "@/lib/sync"
import { cn } from "@/lib/utils"

/** The address of a host's page in Settings. */
export const hostPath = (key: string) => `/settings/hosts/${encodeURIComponent(key)}`

/** The menu row's segment for a host, as the menu marks the open one. */
export const hostSegment = (key: string) => `hosts/${encodeURIComponent(key)}`

/** Every host this device's bots stand on, read live. */
export function useHostGroups(): HostGroup<Profile>[] | undefined {
  const profiles = useLiveQuery(listProfiles, [])
  return useMemo(() => (profiles ? hostGroups(profiles) : undefined), [profiles])
}

/**
 * The menu's hosts group: Connect all at its top where two hosts or more can be connected, a row per
 * host, and Link a host at its foot. `row` draws a host's row as the menu draws its own, so the open
 * one is marked on a laptop.
 */
export function HostsGroup({
  row,
}: {
  row: (group: HostGroup<Profile>, subtitle: string) => ReactNode
}) {
  const groups = useHostGroups()
  const profiles = useLiveQuery(listProfiles, [])
  const settings = useLiveQuery(() => db.settings.get("settings"), [])
  // The hosts Connect all pairs: those with a bot still on, since a hidden bot's host is left alone.
  const meshHosts = useMemo(() => distinctHosts(profiles ?? []), [profiles])
  const canMesh = meshHosts.length >= 2
  const [busy, setBusy] = useState(false)

  const connectAll = async (connect: boolean) => {
    setBusy(true)
    // The switch is the reader's at once and kept on this device first, so the app closing before a
    // host answers loses nothing: each host is handed its share in one kept-alive request.
    await saveSettings({ syncHostPeers: connect })
    try {
      const failed = await setHostMesh(meshHosts, connect)
      if (failed.length)
        tell.error(
          failed.length === 1
            ? `Couldn't reach ${failed[0].host}.`
            : `Couldn't reach ${failed.length} of the ${meshHosts.length} hosts.`,
        )
    } finally {
      setBusy(false)
    }
  }

  if (!groups) return null
  return (
    <Group>
      {canMesh && (
        <SwitchRow
          id="connect-all-hosts"
          title="Connect all"
          subtitle={`${meshHosts.length} hosts as Hermes peers`}
          checked={Boolean(settings?.syncHostPeers)}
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
  const labels = useBotLabels()
  const navigate = useNavigate()
  const now = useNow()
  const { chatStores } = useSyncState()
  const refusal = useScreenRefusal()
  const [saving, setSaving] = useState<string>()

  return (
    <Group>
      {group.bots.map((bot) => (
        <SplitSwitchRow
          key={bot.id}
          leading={
            <Bot id={bot.botId} className={cn("size-8 shrink-0", bot.disabled && "opacity-40")} />
          }
          title={labelOf(labels, bot)}
          subtitle={
            bot.disabled
              ? "Hidden in Gots"
              : (presenceLine(bot, now, chatStores[bot.id]) ?? "Not seen yet")
          }
          switchLabel={`${labelOf(labels, bot)} enabled`}
          checked={!bot.disabled}
          disabled={saving === bot.id}
          onOpen={() => navigate(botPath(bot.id))}
          onCheckedChange={async (checked) => {
            setSaving(bot.id)
            await refusal.write("save that", () => setBotEnabled(bot, checked))
            setSaving(undefined)
          }}
        />
      ))}
    </Group>
  )
}

/**
 * The host page's Sync now, in its header's right corner: the host's own check-in pass, asked for
 * and finished there (`POST link/sync`), then the registry read while it lands. Only a linked host
 * has a plugin to ask, so a host of bots added by hand draws none.
 */
export function SyncNowButton({ group }: { group: HostGroup<Profile> }) {
  const [syncing, setSyncing] = useState(false)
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
          await syncHostNow(group)
          tell.success("Synced")
        } catch {
          tell.error(`Couldn't sync ${group.label}.`)
        } finally {
          setSyncing(false)
        }
      }}
    >
      <RefreshCwIcon className={cn(syncing && "animate-spin")} />
    </Button>
  )
}
