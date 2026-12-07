/**
 * A bot's profile: what the bot is, then the five things about it a reader comes here for — its
 * threads, the approvals it is waiting on, the browser it will work in, what it has coming up, and
 * the files it is made of.
 *
 * The screen is a phone's, whatever the window: a face, its name and its state over one bar of five
 * icons, and one body under them. From 1024px it is drawn in the width a list lane has rather than
 * stretched across the pane — an identity is read in one column — and the chat opens it as a side
 * drawer instead of a screen (ADR 0215).
 */
import {
  FingerprintIcon,
  HistoryIcon,
  MonitorIcon,
  Rows3Icon,
  ShieldCheckIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { Link } from "react-router"

import { BackButton } from "@/components/back-button"
import { Bot } from "@/components/bot"
import { ChatHeader } from "@/components/chat/chat-header"
import { HeaderMenu } from "@/components/header-menu"
import { useBotLabels } from "@/lib/use-bot-labels"
import { labelOf } from "@/lib/bot-name"
import { botAdvancedPath, botProfileTabPath, type ProfileTab } from "@/lib/bot-tabs"
import type { BotSub } from "@/lib/bot-subs"
import type { Profile } from "@/lib/db"
import { presenceLine } from "@/lib/presence"
import { useSyncState } from "@/lib/sync"
import { useNow } from "@/lib/threads"
import { cn } from "@/lib/utils"

/** One tab of the bar: the segment that opens it, what it is called, and the mark it wears. */
type Tab = { segment: ProfileTab; title: string; icon: LucideIcon }

/**
 * The five, in the order Muse's own profile holds them. The first is the bot's threads and is the
 * address a bot's profile is at, so a reader lands on what the bot is saying.
 */
const PROFILE_TAB_BAR: readonly Tab[] = [
  { segment: "threads", title: "Threads", icon: Rows3Icon },
  { segment: "approvals", title: "Approvals", icon: ShieldCheckIcon },
  { segment: "browser", title: "Browser", icon: MonitorIcon },
  { segment: "upcoming", title: "Upcoming", icon: HistoryIcon },
  { segment: "profile", title: "Profile", icon: FingerprintIcon },
]

/**
 * A bot's profile. `onClose` is the way back where the screen was pushed — nothing on a laptop,
 * where the profile stands in a lane of its own.
 */
export function BotProfile({
  profile,
  tab: asked,
  sub,
  onClose,
  className,
}: {
  profile: Profile
  tab?: ProfileTab
  /** The sub-screen the address named, where it named one this tab holds. */
  sub?: BotSub
  onClose?: () => void
  className?: string
}) {
  const labels = useBotLabels()
  const label = labelOf(labels, profile)
  const tab = asked ?? "threads"
  const now = useNow()
  const { chatStores } = useSyncState()
  const state = presenceLine(profile, now, chatStores[profile.id]) ?? "Not seen yet"

  return (
    <div
      data-bot-profile
      data-bot-profile-tab={tab}
      className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto", className)}
    >
      <ChatHeader
        pinned
        title=""
        leading={
          onClose ? (
            <BackButton label="Close" icon={<XIcon />} onClick={onClose} />
          ) : undefined
        }
        actions={
          <HeaderMenu label="Advanced settings">
            <Link to={botAdvancedPath(profile.id)} className="block px-3 py-2 text-sm">
              Advanced settings
            </Link>
          </HeaderMenu>
        }
      />

      <div className="flex flex-col items-center gap-1 px-6 pb-5">
        <span className="relative">
          <Bot
            id={profile.botId}
            label={label}
            className="size-24 rounded-full bg-muted/60"
          />
        </span>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight" data-bot-profile-name>
          {label}
        </h1>
        <p className="text-sm text-muted-foreground" data-bot-profile-state>
          {state}
        </p>
      </div>

      <nav
        aria-label={`${label}'s profile`}
        className="mx-4 flex items-center justify-between rounded-full bg-muted p-1.5"
      >
        {PROFILE_TAB_BAR.map((one) => {
          const Icon = one.icon
          const active = one.segment === tab
          return (
            <Link
              key={one.segment}
              to={botProfileTabPath(profile.id, one.segment)}
              replace
              aria-current={active ? "page" : undefined}
              aria-label={one.title}
              data-profile-tab={one.segment}
              className={cn(
                "flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors",
                active && "bg-background text-foreground shadow-sm",
              )}
            >
              <Icon className="size-5" />
            </Link>
          )
        })}
      </nav>

      <div className="flex flex-1 flex-col gap-4 px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {sub ? null : <TabBody tab={tab} />}
      </div>
    </div>
  )
}

/**
 * One tab's body. Each is a screen's worth of its own: the approvals a bot waits on, the browser it
 * will work in, what it has coming up, and the files it is made of.
 */
function TabBody({ tab }: { tab: ProfileTab }) {
  const said = {
    threads: "Its chats will stand here.",
    approvals: "Nothing is waiting on you.",
    browser: "Coming soon.",
    upcoming: "Nothing scheduled yet.",
    profile: "Its soul and its memories will stand here.",
  }[tab]
  return (
    <p
      data-profile-empty={tab}
      className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground"
    >
      {said}
    </p>
  )
}
