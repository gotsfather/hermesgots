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
  CircleAlertIcon,
  ClockIcon,
  CloudIcon,
  FingerprintIcon,
  HeartIcon,
  HistoryIcon,
  MonitorIcon,
  Rows3Icon,
  ShieldCheckIcon,
  UserIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { Link, useNavigate } from "react-router"

import { BackButton } from "@/components/back-button"
import { Banner } from "@/components/banner"
import { Bot } from "@/components/bot"
import { BotCard, BotEditScreen, DeleteBot } from "@/components/bot-settings"
import { FILE_TITLES, ProfileFileEditor } from "@/components/bot-profile/file-editor"
import { BotChatRow } from "@/components/chat/bot-chat-row"
import { botListActions } from "@/components/chat/bot-list-actions"
import { ChatHeader } from "@/components/chat/chat-header"
import { HeaderMenu } from "@/components/header-menu"
import { ItemRow } from "@/components/item-list"
import { useBotLabels } from "@/lib/use-bot-labels"
import { labelOf } from "@/lib/bot-name"
import { botSubPath } from "@/lib/bot-subs"
import { useNav } from "@/lib/nav"
import { MIN_PLUGIN_VERSION } from "@/lib/plugin-version"
import { pluginOutdated } from "@/lib/version"
import { useProfileFiles } from "@/lib/profile-files"
import { useBotRows } from "@/lib/chat-rows"
import { connectionKey } from "@/lib/connection"
import { chatList } from "@/lib/chat-list"
import {
  botAdvancedPath,
  botProfileTabPath,
  botRoutinePath,
  type ProfileTab,
} from "@/lib/bot-tabs"
import type { BotSub } from "@/lib/bot-subs"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { Profile } from "@/lib/db"
import { presenceLine } from "@/lib/presence"
import { usePoll } from "@/lib/poll"
import { formatRelative } from "@/lib/relative"
import { useReadPoint } from "@/lib/read-point"
import { askRoutine, useRoutineReads } from "@/lib/routine-reads"
import { describeSchedule } from "@/lib/schedule"
import { useSyncState } from "@/lib/sync"
import { reasonText, useAllLiveRuns, useWaitingSessions } from "@/lib/waiting"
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
  const navigate = useNavigate()
  // A sub-screen's own close lands the tab it was opened from, in the sub-screen's place: the profile
  // is the screen, and what was over it is closed rather than stepped back from.
  const closeSub = () => navigate(botProfileTabPath(profile.id, tab), { replace: true })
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

      <div className="flex flex-1 flex-col pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {sub ? (
          sub.id in FILE_TITLES ? (
            <ProfileFileEditor profile={profile} file={sub.id} onClose={closeSub} />
          ) : (
            <BotEditScreen profile={profile} sub={sub} close={closeSub} surface="screen" />
          )
        ) : (
          <TabBody profile={profile} tab={tab} />
        )}
      </div>
    </div>
  )
}

/**
 * One tab's body. Each is a screen's worth of its own: the approvals a bot waits on, the browser it
 * will work in, what it has coming up, and the files it is made of.
 */
function TabBody({ profile, tab }: { profile: Profile; tab: ProfileTab }) {
  if (tab === "threads") return <ThreadsTab profile={profile} />
  if (tab === "approvals") return <ApprovalsTab profile={profile} />
  if (tab === "upcoming") return <UpcomingTab profile={profile} />
  if (tab === "browser") return <BrowserTab profile={profile} />
  if (tab === "profile") return <ProfileTab profile={profile} />
  return null
}

/**
 * What the bot is made of: its soul, who it is there for, and what it remembers — three cards, each
 * opening its file whole. A host that can't read the files offers no card at all, since a card that
 * opened nothing is worse than a tab that says only what it can do.
 */
function ProfileTab({ profile }: { profile: Profile }) {
  const files = useProfileFiles(profile)
  const { root } = useNav()
  const navigate = useNavigate()
  return (
    <div data-profile-profile className="flex flex-col gap-4">
      {!profile.disabled && pluginOutdated(profile.pluginVersion) && (
        <div className="px-4">
          <Banner tone="warning">
            {`This bot's plugin is out of date! Update it to ${MIN_PLUGIN_VERSION} or newer.`}
          </Banner>
        </div>
      )}
      {files?.length ? (
        <div data-profile-files className="grid grid-cols-2 gap-3 px-4">
        {files.map((one, place) => {
          const Icon = one.id === "soul" ? HeartIcon : one.id === "memory" ? CloudIcon : UserIcon
          return (
            <Link
              key={one.id}
              to={botSubPath(profile.id, "bot", one.id)}
              data-profile-file-card={one.id}
              // A third card takes the row under the pair rather than standing alone against its
              // left edge, which is a grid that reads as unfinished.
              className={cn("block", place === 2 && "col-span-2")}
            >
              <Card
                size="sm"
                className="h-full min-h-32 justify-between transition-colors hover:bg-muted/60"
              >
                <p className="px-4 text-xs font-semibold tracking-widest uppercase">
                  {FILE_TITLES[one.id] ?? one.id}
                </p>
                <div className="flex items-end justify-between px-4 text-muted-foreground">
                  <span className="text-xs">
                    {one.modified === null
                      ? "Not written yet"
                      : new Date(one.modified).toLocaleDateString()}
                  </span>
                  <Icon className="size-4" />
                </div>
              </Card>
            </Link>
          )
        })}
        </div>
      ) : (
        <p
          data-profile-empty="profile"
          className="px-6 text-center text-sm text-muted-foreground"
        >
          This bot's host can't open its files.
        </p>
      )}
      <div className="px-4">
        <BotCard
          profile={profile}
          onOpen={(id) => void navigate(botSubPath(profile.id, "bot", id))}
        />
      </div>
      <div className="px-4">
        <DeleteBot profile={profile} onDeleted={() => root("/settings")} />
      </div>
    </div>
  )
}

/**
 * The browser the bot will work in, which is not built yet: a window drawn from the app's own
 * surfaces, holding the bot's face and the field it will be asked in, saying so in one sentence.
 * Nothing in it is a control — a press that did nothing would be worse than the word.
 */
function BrowserTab({ profile }: { profile: Profile }) {
  const labels = useBotLabels()
  return (
    <div data-profile-browser className="flex flex-1 flex-col items-center gap-5 px-4">
      <div className="w-full rounded-3xl bg-muted/70 p-4">
        <div className="overflow-hidden rounded-xl border bg-background">
          <div className="flex items-center gap-1.5 border-b bg-muted/60 px-3 py-2.5">
            <span aria-hidden className="size-2.5 rounded-full bg-muted-foreground/25" />
            <span aria-hidden className="size-2.5 rounded-full bg-muted-foreground/35" />
            <span aria-hidden className="size-2.5 rounded-full bg-muted-foreground/45" />
          </div>
          <div className="flex flex-col items-center gap-3 px-6 py-10">
            <Bot
              id={profile.botId}
              label={labelOf(labels, profile)}
              className="size-16 opacity-80"
            />
            <span aria-hidden className="h-8 w-full max-w-52 rounded-full bg-muted" />
          </div>
        </div>
      </div>
      <p data-profile-browser-soon className="text-sm text-muted-foreground">
        Coming soon.
      </p>
    </div>
  )
}

/**
 * What the bot has coming up: its routines that will run, soonest first, each with the schedule it
 * keeps and when it next runs. One read of its host when the tab opens and whenever the app comes
 * back, which is the pace a routine's own screen keeps when it holds no run in flight.
 */
function UpcomingTab({ profile }: { profile: Profile }) {
  const { of } = useRoutineReads()
  const connection = connectionKey(profile)
  const read = of(profile.id, connection)
  usePoll(
    () => {
      void askRoutine(profile)
    },
    false,
    [profile.id, connection],
  )
  const now = useNow()
  const upcoming = (read?.cron?.jobs ?? [])
    .filter((job) => job.enabled)
    .sort((a, b) => (Date.parse(a.nextRunAt ?? "") || Infinity) - (Date.parse(b.nextRunAt ?? "") || Infinity))

  if (!upcoming.length)
    return (
      <p
        data-profile-empty="upcoming"
        className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground"
      >
        Nothing scheduled yet.
      </p>
    )

  return (
    <ul data-profile-upcoming className="flex flex-col gap-0.5 px-2">
      {upcoming.map((job) => (
        <li key={job.id}>
          <ItemRow
            icon={<ClockIcon />}
            title={job.title}
            line={describeSchedule(job.schedule, job.nextRunAt)}
            when={
              job.nextRunAt ? formatRelative(Date.parse(job.nextRunAt), now) : undefined
            }
            link={{ to: botRoutinePath(profile.id, job.id) }}
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * What the bot is waiting on the reader for: every chat and project session of it that holds an
 * approval or a question, said in the app's own words for the wait, and opening the chat it waits in.
 */
function ApprovalsTab({ profile }: { profile: Profile }) {
  const waits = useWaitingSessions().filter((one) => one.bot === profile.id)
  if (!waits.length)
    return (
      <p
        data-profile-empty="approvals"
        className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground"
      >
        Nothing is waiting on you.
      </p>
    )
  return (
    <ul data-profile-approvals className="flex flex-col gap-0.5 px-2">
      {waits.map((one) => (
        <li key={one.sessionId}>
          <ItemRow
            icon={<CircleAlertIcon />}
            tone="warning"
            warn
            title={one.title}
            line={reasonText(one.reason)}
            link={{ to: `/c/${one.sessionId}` }}
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * What the bot is saying: its chats and rooms, newest first, each row the list's own — the disc that
 * says what the row is, the face on its corner, the dot this device's read point puts there, and the
 * wait it is in the middle of.
 */
function ThreadsTab({ profile }: { profile: Profile }) {
  const answer = useBotRows([profile.id], "all")
  const readPoint = useReadPoint()
  const runs = useAllLiveRuns()
  const navigate = useNavigate()
  const now = useNow()
  const labels = useBotLabels()
  if (!answer) return null
  const rows = chatList(answer.rows, "", "latest")
  const actions = botListActions(profile.id, navigate)

  if (!rows.length)
    return (
      <div
        data-profile-empty="threads"
        className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
      >
        <p className="text-sm text-muted-foreground">
          {`Chats with ${labelOf(labels, profile)} will stand here.`}
        </p>
        <Button variant="outline" onClick={() => void actions.newChat(false)}>
          New chat
        </Button>
      </div>
    )

  return (
    <ul data-profile-threads className="flex flex-col gap-0.5 px-2">
      {rows.map((row) => (
        <li key={row.id}>
          <BotChatRow
            row={row}
            now={now}
            readPoint={readPoint(row.id)}
            live={row.session ? runs[row.session] : undefined}
            link={actions.press(row, false)}
          />
        </li>
      ))}
    </ul>
  )
}
