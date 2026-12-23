/**
 * Settings › This device › Updates, in the Mac app only: which builds it updates itself to — the
 * dated releases, or every merge to main (ADR 0311). The value, and a sheet to pick, as Delivery does.
 * Nothing shows where there is no channel to pick: a browser, Android, or a Mac build made without
 * the updater's key.
 */
import { CheckIcon, FlaskConicalIcon, PackageCheckIcon, RefreshCwIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { SettingsRow } from "@/components/profile-parts"
import { Presence } from "@/components/presence"
import { BottomSheet, SheetRow } from "@/components/sheets"
import { setUpdateChannel, updateChannel, type UpdateChannel } from "@/lib/desktop"
import { tell } from "@/lib/tell"

const CHANNELS: { id: UpdateChannel; title: string; sub: string }[] = [
  { id: "releases", title: "Releases", sub: "Each dated release" },
  { id: "latest", title: "Latest build", sub: "Every change, as it merges" },
]

export function UpdateChannelRow({
  read = updateChannel,
  write = setUpdateChannel,
}: {
  read?: () => Promise<UpdateChannel | undefined>
  write?: (channel: UpdateChannel) => Promise<void>
}) {
  const [channel, setChannel] = useState<UpdateChannel>()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let live = true
    void read().then((found) => live && setChannel(found))
    return () => {
      live = false
    }
  }, [read])
  if (!channel) return null
  const pick = (id: UpdateChannel) => {
    setOpen(false)
    if (id === channel) return
    write(id).then(
      () => setChannel(id),
      () => tell.error("Couldn't change that"),
    )
  }
  return (
    <>
      <SettingsRow
        icon={RefreshCwIcon}
        title="Updates"
        value={CHANNELS.find((one) => one.id === channel)?.title}
        onClick={() => setOpen(true)}
      />
      <Presence>
        {open && (
          <BottomSheet label="Updates" onClose={() => setOpen(false)}>
            <p className="px-2 pb-1 text-sm font-semibold">Updates</p>
            {CHANNELS.map((one) => (
              <SheetRow
                key={one.id}
                icon={one.id === "latest" ? FlaskConicalIcon : PackageCheckIcon}
                title={one.title}
                sub={one.sub}
                end={
                  one.id === channel ? (
                    <CheckIcon aria-label="Chosen" className="size-5 text-(--hub-fg)" />
                  ) : undefined
                }
                onClick={() => pick(one.id)}
              />
            ))}
          </BottomSheet>
        )}
      </Presence>
    </>
  )
}
