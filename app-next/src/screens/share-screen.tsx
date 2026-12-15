/**
 * What another app shared, and which bot it goes to. A tap on a bot opens a new thread with it: the
 * shared words in the box and the files staged, so you can add a line before you send. What
 * couldn't be taken is said once, in passing.
 */
import { FileIcon, LinkIcon, XIcon } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"
import { Navigate, useNavigate, useSearchParams } from "react-router"

import { FloatButton } from "@/components/float-button"
import { Mark } from "@/components/mark"
import { HomeTitle } from "@/components/page-frame"
import { Responsive } from "@/components/responsive"
import { RosterRow } from "@/components/roster"
import { openingBot, useHubBots, useRecentBots } from "@/lib/hub-bots"
import {
  clearShare,
  onShare,
  readWebShare,
  shareNow,
  shareText,
  type IncomingShare,
} from "@/lib/share"
import { tell } from "@/lib/tell"

export function ShareScreen() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const id = params.get("id")
  // The share is the screen's while it shows, so letting it go on a pick or Cancel draws nothing new.
  const live = useSyncExternalStore(onShare, shareNow)
  const [share, setShare] = useState(live)
  if (live && live !== share) setShare(live)
  const [read, setRead] = useState(!id)
  const { bots, loaded } = useHubBots()
  const recent = useRecentBots()

  // The site's share target names the share it kept; reading it puts it on screen.
  useEffect(() => {
    if (!id) return
    let cancelled = false
    void readWebShare(id).then(() => !cancelled && setRead(true))
    return () => {
      cancelled = true
    }
  }, [id])

  const said = share?.id
  useEffect(() => {
    if (said) for (const words of shareNow()?.refused ?? []) tell.error(words)
  }, [said])

  if (!read || !loaded) return <Mark />
  const leave = () => {
    clearShare()
    void navigate("/", { replace: true })
  }
  if (!share || empty(share)) return <Navigate to="/" replace />
  const first = openingBot(bots, recent)
  const ordered = first ? [first, ...bots.filter((b) => b.id !== first.id)] : bots
  const pick = (botId: string) => {
    const quote = shareText(share)
    clearShare()
    // The files ride in the address's state, which a browser keeps as they are.
    void navigate(`/bot/${encodeURIComponent(botId)}/threads/new`, {
      replace: true,
      state: { quote, files: share.files },
    })
  }

  return (
    <Responsive className="h-dvh">
      <main className="mx-auto flex h-full w-full max-w-[560px] flex-col gap-5 overflow-y-auto bg-background px-4 pt-[calc(var(--safe-top)+12px)] pb-[calc(var(--safe-bottom)+16px)] text-foreground">
        <div className="flex justify-end">
          <FloatButton aria-label="Cancel" onClick={leave}>
            <XIcon />
          </FloatButton>
        </div>
        <HomeTitle title="Share with">
          <p className="text-[15px] text-muted-foreground">It opens as a new thread to send.</p>
        </HomeTitle>
        <Shared share={share} />
        <section aria-label="Bots" className="flex flex-col gap-1">
          {ordered.map((bot) => (
            <RosterRow key={bot.id} bot={bot} onPick={() => pick(bot.id)} />
          ))}
        </section>
      </main>
    </Responsive>
  )
}

function empty(share: IncomingShare) {
  return !share.text && !share.title && !share.links.length && !share.files.length
}

/** What came in: its words, its links and how many files, as one card. */
function Shared({ share }: { share: IncomingShare }) {
  const words = share.text ?? share.title
  return (
    <div className="flex flex-col gap-2 rounded-[20px] bg-card p-4 ring-1 ring-border">
      {words && <p className="line-clamp-4 text-[15px] whitespace-pre-wrap">{words}</p>}
      {share.links.map((link) => (
        <p key={link} className="flex items-center gap-2 text-sm text-muted-foreground">
          <LinkIcon aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{link}</span>
        </p>
      ))}
      {share.files.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <FileIcon aria-hidden className="size-4 shrink-0" />
          {share.files.length === 1 ? share.files[0].name : `${share.files.length} files`}
        </p>
      )}
    </div>
  )
}
