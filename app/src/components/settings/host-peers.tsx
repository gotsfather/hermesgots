/**
 * Host-level Hermes peers settings screen (`/settings/peers`).
 *
 * Lists the distinct Hermes hosts added to the app (never individual bots) and lets the user
 * connect every host to every other host with one switch or sync on demand.
 */
import { useMemo, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { RefreshCwIcon } from "lucide-react"

import { Banner } from "@/components/banner"
import { ActionRow, Caption, Group, SwitchRow, ValueRow } from "@/components/settings-chrome"
import { db, saveSettings } from "@/lib/db"
import { clearHostMesh, distinctHosts, syncHostMesh, type MeshFailure } from "@/lib/host-peers"
import { tell } from "@/lib/tell"

export function HostPeersSettings() {
  const profiles = useLiveQuery(() => db.profiles.toArray(), [])
  const settings = useLiveQuery(() => db.settings.get("settings"), [])
  const [busy, setBusy] = useState(false)
  const [failures, setFailures] = useState<MeshFailure[]>([])

  const hosts = useMemo(() => distinctHosts(profiles ?? []), [profiles])
  const canMesh = hosts.length >= 2
  const meshEnabled = canMesh && Boolean(settings?.syncHostPeers)

  const runSync = async () => {
    setBusy(true)
    setFailures([])
    try {
      const result = await syncHostMesh(hosts)
      setFailures(result.failed)
      if (result.failed.length === 0) {
        await saveSettings({ syncHostPeers: true })
        tell.success(
          result.syncedPairs === 1
            ? "Synced 1 host peer link"
            : `Synced ${result.syncedPairs} host peer links`,
        )
      } else {
        tell.error("Some host peer links failed to sync")
      }
    } finally {
      setBusy(false)
    }
  }

  const toggleMesh = async (checked: boolean) => {
    if (!canMesh) return
    setBusy(true)
    setFailures([])
    try {
      const result = checked ? await syncHostMesh(hosts) : await clearHostMesh(hosts)
      setFailures(result.failed)
      if (checked) {
        if (result.failed.length === 0) {
          await saveSettings({ syncHostPeers: true })
          tell.success(`Connected ${hosts.length} hosts as Hermes peers`)
        } else {
          tell.error("Couldn't connect all hosts as Hermes peers")
        }
      } else {
        if (result.failed.length === 0) {
          await saveSettings({ syncHostPeers: false })
          tell.success("Removed mesh peers from all hosts")
        } else {
          tell.error("Couldn't remove mesh peers from all hosts")
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {failures.length > 0 && (
        <Banner tone="error">
          {failures.map((f) => `${f.source} → ${f.target}: ${f.error}`).join(" · ")}
        </Banner>
      )}

      <Group>
        <SwitchRow
          id="sync-host-peers"
          title="Connect all hosts"
          subtitle="Add every linked Hermes host as a peer on every other host"
          checked={meshEnabled}
          disabled={busy || !canMesh}
          onCheckedChange={(checked) => void toggleMesh(checked)}
        />
        <ActionRow
          icon={RefreshCwIcon}
          iconClassName={busy ? "animate-spin" : undefined}
          title="Sync hosts now"
          subtitle={
            canMesh
              ? `Pair ${hosts.length} hosts with each other`
              : "Link a second Hermes host to sync peers"
          }
          chevron={false}
          disabled={busy || !canMesh}
          onClick={() => void runSync()}
        />
      </Group>

      <Caption>Linked hosts</Caption>
      {hosts.length === 0 ? (
        <Banner tone="info">Link a Hermes host to connect it with your other hosts.</Banner>
      ) : (
        <Group>
          {hosts.map((host) => (
            <ValueRow
              key={host.id}
              title={host.label}
              purpose={`Peer name: ${host.slug}`}
              value={host.url}
              muted
              data-linked-host={host.slug}
            />
          ))}
        </Group>
      )}
    </>
  )
}
