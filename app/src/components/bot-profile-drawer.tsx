/**
 * A bot's profile, opened over one of its chats (ADR 0219, ADR 0220): the press on a chat's title from
 * 1024px up, and the press on a chat that could not be made at every width. It is a drawer over the
 * chat rather than a screen, so what the profile holds — its tabs, its files, and the pages of what
 * the bot reaches for — moves inside it and the conversation stays behind.
 *
 * What the drawer holds is its own: the tab a press moved to, the file or page standing over it, and
 * the words an editor is holding, which a swipe, a backdrop press or Escape must not take with it. The
 * states live here rather than on the chat's screen so that a chat and a door that opened no chat draw
 * the one drawer.
 */
import { useState } from "react"

import { BotProfile } from "@/components/bot-profile"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { labelOf } from "@/lib/bot-name"
import { botSubOf } from "@/lib/bot-subs"
import type { BotTab, ProfileTab } from "@/lib/bot-tabs"
import type { Profile } from "@/lib/db"
import { holdsUnsavedChanges } from "@/lib/unsaved"
import { useBotLabels } from "@/lib/use-bot-labels"

export function BotProfileDrawer({
  profile,
  open,
  onOpenChange,
}: {
  profile: Profile
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const label = labelOf(useBotLabels(), profile)
  const [tab, setTab] = useState<ProfileTab>("threads")
  const [file, setFile] = useState<string>()
  // The capability page the profile is showing, where a reader pressed one: the drawer keeps it, so
  // the chat behind is still the screen and its address never moves (ADR 0220).
  const [page, setPage] = useState<BotTab>()
  return (
    <Popup
      open={open}
      // A press that would close the drawer while a file holds unsaved words is refused: the file's
      // own back is the way out that asks, and a drawer dismissed by Escape, a swipe or the backdrop
      // would take the words with it (ADR 0219).
      onOpenChange={(next) => {
        if (!next && holdsUnsavedChanges()) return
        // What the drawer held is where the reader went, not where the bot is: opening it again
        // starts at its threads, as a first open does.
        if (!next) {
          setTab("threads")
          setFile(undefined)
          setPage(undefined)
        }
        onOpenChange(next)
      }}
    >
      <PopupContent size="md" className="flex h-full flex-col p-0">
        {/* The bar over the drawer is the profile's own (ADR 0220): this header names the dialog
            and draws nothing, so no empty strip and no second close stands over the chat. */}
        <PopupHeader bare>
          <PopupTitle className="sr-only">{label}</PopupTitle>
        </PopupHeader>
        <BotProfile
          profile={profile}
          tab={tab}
          sub={file ? botSubOf("bot", file) : undefined}
          page={page}
          onTab={setTab}
          onSub={setFile}
          onPage={setPage}
          onClose={() => onOpenChange(false)}
        />
      </PopupContent>
    </Popup>
  )
}
