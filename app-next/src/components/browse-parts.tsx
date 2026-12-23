/**
 * The bot's tabs in your own Chrome, as the app lists them: the open tabs on its profile's Browser
 * tab, and the card a stuck bot leaves in the chat. Each takes what it draws and says what was
 * pressed; `browse-page.tsx` is where the host comes in, and `browse-screen.tsx` draws one tab.
 */
import { ExternalLinkIcon, GlobeIcon, HandIcon, RadioIcon, XIcon } from "lucide-react"

import {
  BROWSE_URL,
  browseFix,
  browseLine,
  needsSetup,
  siteOf,
  tabName,
  type BrowseStatus,
  type BrowseTab,
} from "@/lib/browse"
import { openLink } from "@/lib/open-link"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { SettingsRow, SettingsSection } from "./profile-parts"
import { Button } from "./ui/button"

/** The open tabs, the ones the bot is stuck in first, as its host lists them. */
export function OpenTabs({
  name,
  tabs,
  closing,
  onOpen,
  onClose,
}: {
  name: string
  tabs: BrowseTab[]
  /** The tab whose close is on its way. */
  closing?: number
  onOpen: (tab: BrowseTab) => void
  onClose: (tab: BrowseTab) => void
}) {
  if (!tabs.length)
    return (
      <SettingsSection title="Open tabs">
        <p className="px-4 py-5 text-muted-foreground">{name} has no tabs open in your Chrome.</p>
      </SettingsSection>
    )
  return (
    <SettingsSection title="Open tabs">
      {tabs.map((tab) => (
        <div key={tab.id} className="flex items-center gap-1 pr-2">
          <div className="min-w-0 flex-1">
            <SettingsRow
              icon={tab.waiting || tab.held ? HandIcon : GlobeIcon}
              accent={Boolean(tab.waiting)}
              title={tabName(tab)}
              value={tab.held ? "You’re using it" : tab.waiting?.message}
              sub={[siteOf(tab.url), tab.lent ? "Lent by you" : ""].filter(Boolean).join(" · ")}
              onClick={() => onOpen(tab)}
            />
          </div>
          {/* A tab of yours is taken back in Chrome, not closed from here. */}
          {!tab.lent && (
            <button
              type="button"
              aria-label={`Close ${tabName(tab)}`}
              disabled={closing === tab.id}
              onClick={() => onClose(tab)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent disabled:opacity-50"
            >
              <XIcon className="size-5" />
            </button>
          )}
        </div>
      ))}
    </SettingsSection>
  )
}

/** How browse is on the bot's host, and, where it was never set up, the chat that sets it up. */
export function BrowseStatusCard({
  bot,
  title,
  status,
  onSetUp,
}: {
  bot: string
  title: string
  status: BrowseStatus
  /** Opens a new chat with the setup written in its box. */
  onSetUp: () => void
}) {
  return (
    <SettingsSection title={title}>
      <SettingsRow icon={RadioIcon} title={browseLine(status)} sub={browseFix(status)} />
      {needsSetup(status) && (
        <div className="px-4 py-3">
          <Button className="h-11 w-full bg-(--hub) hover:bg-(--hub)/85" onClick={onSetUp}>
            <span className="truncate">Ask {bot} to set up</span>
          </Button>
          <a
            href={BROWSE_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Learn more about browse"
            onClick={(event) => {
              event.preventDefault()
              openLink(BROWSE_URL)
            }}
            className="-mb-2 flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Learn more <ExternalLinkIcon className="size-4" aria-hidden />
          </a>
        </div>
      )}
    </SettingsSection>
  )
}

/** The card a bot leaves in the chat when only you can go on: what it needs, and the way to that tab. */
export function StuckCard({
  bot,
  message,
  onOpen,
}: {
  bot: Bot
  message: string
  /** Missing once the chat has moved on, when there is nothing left to do in the tab. */
  onOpen?: () => void
}) {
  return (
    <figure
      data-stuck-card=""
      aria-label={`${bot.name} needs you in Chrome: ${message}`}
      className={cn(
        "m-0 flex w-full max-w-[520px] flex-col gap-3 self-start rounded-[20px] bg-card px-3.5 pt-3 pb-3.5 ring-1 ring-border",
        !onOpen && "opacity-85",
      )}
    >
      <header className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <CoinFace coin={bot} size={20} /> {bot.name} {onOpen ? "needs" : "needed"} you in Chrome
      </header>
      <p className="m-0 text-[15px] leading-[21px] font-semibold break-words">{message}</p>
      {onOpen && (
        <Button className="h-11 self-start bg-(--hub) px-5 hover:bg-(--hub)/85" onClick={onOpen}>
          Open tab
        </Button>
      )}
    </figure>
  )
}
