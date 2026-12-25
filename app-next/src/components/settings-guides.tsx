import { MicIcon } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { BotCoin } from "@/components/bot-coin"
import { Presence } from "@/components/presence"
import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { BottomSheet, SheetRow } from "@/components/sheets"
import { hostLabel } from "@/lib/bots"
import type { Profile } from "@/lib/db"
import { faceOf } from "@/lib/face"
import { offersHostSttGuide } from "@/lib/host-stt-guide"
import { pluginFeatures } from "@/lib/plugin-info"

type Props = {
  profiles: Profile[] | undefined
  activeBotId?: string
  onHostStt: (botId: string) => void
  /** Device and app guides can add a row here without using the host picker. */
  children?: ReactNode
}

/** Shared card: each guide owns its replay action and scope; no setup marker gates discovery. */
export function GuidesCard({
  description,
  disabled,
  onHostStt,
  children,
}: {
  description?: string
  disabled?: boolean
  onHostStt: () => void
  children?: ReactNode
}) {
  return (
    <SettingsSection title="Guides">
      <SettingsRow
        icon={MicIcon}
        title="Host speech to text"
        sub={description ?? "Set up dictation or try it in a thread"}
        disabled={disabled}
        onClick={onHostStt}
      />
      {children}
    </SettingsSection>
  )
}

/** Replay from Settings is a deliberate action, independent of every first-run marker. */
export function SettingsGuides({ profiles, activeBotId, onHostStt, children }: Props) {
  const available = profiles?.filter((p) => !p.disabled)
  const target = activeBotId
    ? available?.find((p) => p.id === activeBotId)
    : available?.length === 1
      ? available[0]
      : undefined
  const canLaunch = activeBotId ? Boolean(target) : Boolean(available?.length)
  const [choosing, setChoosing] = useState(false)
  const [checking, setChecking] = useState(false)
  const [notice, setNotice] = useState("")
  const generation = useRef(0)
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  const choose = async (profile: Profile) => {
    const id = ++generation.current
    setChoosing(false)
    setChecking(true)
    setNotice("")
    const features = await pluginFeatures(profile)
    if (generation.current !== id) return
    setChecking(false)
    if (offersHostSttGuide(features)) onHostStt(profile.id)
    else
      setNotice(
        features
          ? `${profile.name}’s host doesn’t offer this guide. Update its Gots plugin and try again.`
          : `Couldn’t reach ${profile.name}’s host. Reconnect and try again.`,
      )
  }
  return (
    <>
      <GuidesCard
        description={
          checking
            ? "Checking the host…"
            : !profiles
              ? "Loading bots…"
              : !canLaunch
                ? "Link a bot to use this guide"
                : undefined
        }
        disabled={!canLaunch || checking}
        onHostStt={() => {
          if (target) void choose(target)
          else {
            setNotice("")
            setChoosing(true)
          }
        }}
      >
        {children}
      </GuidesCard>
      {notice && (
        <p role="status" className="-mt-4 px-2 text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      <Presence>
        {choosing && (
          <BottomSheet label="Choose a bot" onClose={() => setChoosing(false)}>
            <p className="px-2 pb-1 text-sm font-semibold">Choose a bot</p>
            {available?.map((p) => (
              <SheetRow
                key={p.id}
                title={p.name}
                sub={hostLabel(p.baseUrl)}
                lead={<BotCoin face={faceOf(p.face, p.id)} label={p.name} size={36} still />}
                onClick={() => void choose(p)}
              />
            ))}
          </BottomSheet>
        )}
      </Presence>
    </>
  )
}
