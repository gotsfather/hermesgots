/**
 * Settings › This device › Updates, in the Mac app only: which builds it updates itself to — Stable,
 * the dated releases, or Latest, every merge to main (ADR 0311). Two choices, so they drop down from
 * the row's end rather than opening the picker sheet the settings rules name: the owner's choice,
 * recorded as exception E13 (.agents/skills/component-ux/references/deviations.md). Nothing shows where there is no channel to pick: a browser, Android, or a
 * Mac build made without the updater's key.
 */
import { ChevronDownIcon, RefreshCwIcon } from "lucide-react"
import { useEffect, useState } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { setUpdateChannel, updateChannel, type UpdateChannel } from "@/lib/desktop"
import { tell } from "@/lib/tell"

const CHANNELS: { id: UpdateChannel; title: string; sub: string }[] = [
  { id: "stable", title: "Stable", sub: "Each dated release" },
  { id: "latest", title: "Latest", sub: "Every change, as it merges" },
]

const isChannel = (value: unknown): value is UpdateChannel =>
  CHANNELS.some((one) => one.id === value)

export function UpdateChannelRow({
  read = updateChannel,
  write = setUpdateChannel,
}: {
  read?: () => Promise<UpdateChannel | undefined>
  write?: (channel: UpdateChannel) => Promise<void>
}) {
  const [channel, setChannel] = useState<UpdateChannel>()
  useEffect(() => {
    let live = true
    void read().then((found) => live && setChannel(found))
    return () => {
      live = false
    }
  }, [read])
  if (!channel) return null
  const pick = (id: unknown) => {
    if (!isChannel(id) || id === channel) return
    write(id).then(
      () => setChannel(id),
      () => tell.error("Couldn't change that"),
    )
  }
  return (
    <div className="flex min-h-[60px] items-center gap-3 px-4 py-2">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <RefreshCwIcon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base">Updates</span>
        <span className="block text-sm text-muted-foreground">Which builds this Mac installs</span>
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Update channel"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap text-(--hub-fg) hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {CHANNELS.find((one) => one.id === channel)?.title}
          <ChevronDownIcon className="size-4 text-muted-foreground" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuRadioGroup value={channel} onValueChange={pick}>
            {CHANNELS.map((one) => (
              <DropdownMenuRadioItem key={one.id} value={one.id} closeOnClick>
                <span className="flex flex-col">
                  <span>{one.title}</span>
                  <span className="text-xs text-muted-foreground">{one.sub}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
