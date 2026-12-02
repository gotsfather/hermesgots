/**
 * Share, from a delivered mission's options: what goes in, how long the link lasts, and the links
 * this device already made to it — each copied again or taken down from here. The sheet seals the
 * mission on this device (`mission-shares.ts`), so the host that stores it never holds the key.
 */
import { useState } from "react"
import { CopyIcon, LinkIcon, Trash2Icon } from "lucide-react"

import { Refusal } from "@/components/banner"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { Segmented } from "@/components/segmented"
import { Caption, Group, RowText, SwitchRow, rowClass } from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { MissionShareRow } from "@/lib/db"
import { formatDate } from "@/lib/format"
import {
  SHARE_DAYS,
  deleteShare,
  shareMission,
  useMissionShares,
  type ShareDays,
} from "@/lib/mission-shares"
import type { Mission } from "@/lib/research-model"
import { DEFAULT_SHARE_OPTIONS, type ShareOptions } from "@/lib/share-format"
import { tell } from "@/lib/tell"
import { useRefusal } from "@/lib/use-refusal"

const DAY_LABELS: Record<ShareDays, string> = {
  1: "1 day",
  7: "7 days",
  14: "14 days",
  30: "30 days",
}

function copy(link: string) {
  void navigator.clipboard
    .writeText(link)
    .then(() => tell.note("Link copied"))
    .catch(() => tell.error("Couldn't copy the link."))
}

export function ShareMissionSheet({
  mission,
  open,
  onOpenChange,
}: {
  mission: Mission
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle>Share</PopupTitle>
        </PopupHeader>
        <ShareMission mission={mission} />
      </PopupContent>
    </Popup>
  )
}

/** The sheet's body, drawn on its own so a test mounts it without the pop-up around it. */
export function ShareMission({ mission }: { mission: Mission }) {
  const links = useMissionShares(mission.id)
  const [options, setOptions] = useState<ShareOptions>(DEFAULT_SHARE_OPTIONS)
  const [days, setDays] = useState<ShareDays>(7)
  const [busy, setBusy] = useState(false)
  const refusal = useRefusal(mission.id)
  const [removing, setRemoving] = useState<MissionShareRow>()

  const set = (key: keyof ShareOptions) => (checked: boolean) =>
    setOptions((current) => ({ ...current, [key]: checked }))

  const create = async () => {
    setBusy(true)
    try {
      await refusal.write("make the link", async () =>
        copy((await shareMission(mission, options, days)).link),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-share-mission className="flex flex-col gap-4 px-4 pb-4">
      {links && links.length > 0 && (
        <div className="flex flex-col gap-2">
          <Caption>Links</Caption>
          <Group>
            {links.map((row) => (
              <div key={row.id} data-share-link={row.id} className={rowClass}>
                <LinkIcon className="size-5 shrink-0 text-muted-foreground" />
                <RowText
                  title={`Until ${formatDate(row.expiresAt)}`}
                  subtitle={`Made ${formatDate(row.createdAt)}`}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label="Copy link"
                  onClick={() => copy(row.link)}
                >
                  <CopyIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-destructive"
                  aria-label="Delete link"
                  onClick={() => setRemoving(row)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
          </Group>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Caption>Include</Caption>
        <Group>
          <SwitchRow
            id="share-quotes"
            title="Quotes"
            subtitle="The passage behind each source"
            checked={options.quotes}
            onCheckedChange={set("quotes")}
          />
          <SwitchRow
            id="share-question"
            title="Your question"
            subtitle="As you typed it"
            checked={options.question}
            onCheckedChange={set("question")}
          />
          {mission.type === "visit" && (
            <SwitchRow
              id="share-preferences"
              title="Your preferences"
              subtitle="Diets, budget and notes"
              checked={options.preferences}
              onCheckedChange={set("preferences")}
            />
          )}
          {mission.type === "verify" && (
            <SwitchRow
              id="share-searches"
              title="Searches"
              subtitle="What each side searched for"
              checked={options.searches}
              onCheckedChange={set("searches")}
            />
          )}
        </Group>
      </div>

      <div className="flex flex-col gap-2">
        <Caption>Link lasts</Caption>
        <Segmented
          label="Link lasts"
          compact
          options={SHARE_DAYS.map((id) => ({ id, label: DAY_LABELS[id] }))}
          value={days}
          onChange={setDays}
          disabled={busy}
        />
      </div>

      <Refusal hold={refusal} />

      <Button size="lg" className="min-h-11" disabled={busy} onClick={() => void create()}>
        {busy ? <Spinner /> : <LinkIcon />}
        Create link
      </Button>

      <ConfirmDestructive
        open={Boolean(removing)}
        onOpenChange={(next) => !next && setRemoving(undefined)}
        title="Delete this link?"
        description="Anyone who has it can no longer open the mission."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (removing) await deleteShare(removing)
          setRemoving(undefined)
        }}
      />
    </div>
  )
}
