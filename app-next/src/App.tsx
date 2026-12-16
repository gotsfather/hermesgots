import { useLiveQuery } from "dexie-react-hooks"
import { useEffect } from "react"
import { Route, Routes, useNavigate } from "react-router"

import { Mark } from "@/components/mark"
import { Setup } from "@/components/setup/setup"
import { db } from "@/lib/db"
import { linkHostFromLink } from "@/lib/link-host-runtime"
import { onAppLink } from "@/lib/native"
import { onOpenPush } from "@/lib/push"
import { listenForShares, receiveShare } from "@/lib/share"
import { retrySync, useSyncState } from "@/lib/sync"
import { tell } from "@/lib/tell"
import { BotHubScreen, OpenLastBot } from "@/screens/bot-hub"
import { LegacyLink } from "@/screens/legacy-links"
import { ShareScreen } from "@/screens/share-screen"

/** Today's app's addresses, which pushes and links still carry, each answered by a hub's screen. */
const LEGACY = [
  "/c/:id",
  "/s/:id",
  ...["routines", "projects", "meetings", "research", "code", "rooms", "canvas"].flatMap((p) => [
    `/${p}`,
    `/${p}/*`,
  ]),
]

/** Once setup is done: each bot's hub at its own address, and anything else on the last bot. */
function Hubs() {
  return (
    <>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        <Route path="/share" element={<ShareScreen />} />
        {LEGACY.map((path) => (
          <Route key={path} path={path} element={<LegacyLink />} />
        ))}
        <Route path="*" element={<OpenLastBot />} />
      </Routes>
    </>
  )
}

/**
 * What reaches the app from outside it while it runs: a tapped notification, a share from another
 * app, and a home screen shortcut's link. Each opens its screen.
 */
function Arrivals() {
  const navigate = useNavigate()
  useEffect(() => {
    const stopPushes = onOpenPush((path) => void navigate(path))
    const stopShares = listenForShares((share) => {
      receiveShare(share)
      void navigate("/share")
    })
    // A home screen widget's tap: the canvas on its own bot's Canvas. A link with no bot or canvas
    // opens the bot opened last.
    onAppLink((url) => {
      if (url.startsWith("gots://canvas")) {
        const link = new URL(url).searchParams
        const id = link.get("id") ?? ""
        const bot = link.get("bot") ?? ""
        void navigate(
          bot && id ? `/bot/${encodeURIComponent(bot)}/canvas/${encodeURIComponent(id)}` : "/",
        )
        return true
      }
      // The QR code `gots link` prints: link its host with the address and key it carries.
      if (url.startsWith("gots://link")) {
        void linkHostFromLink(url)
          .then(({ bot }) => {
            tell(`${bot.name} linked`)
            void navigate("/")
          })
          .catch((error: unknown) => {
            tell.error(error instanceof Error ? error.message : "Couldn’t link the host.")
          })
        return true
      }
      return false
    })
    return () => {
      stopPushes()
      stopShares()
    }
  }, [navigate])
  return null
}

/** The first read of the vault failed and this device has nothing to open with: say so, and retry. */
function Unreachable({ error }: { error: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
      <img src="/mark.svg" alt="" width={72} height={72} className="size-18" />
      <h1 className="m-0 text-xl font-bold">Couldn’t reach your vault</h1>
      <p className="m-0 max-w-[320px] text-[15px] text-muted-foreground">{error}</p>
      <button
        type="button"
        onClick={() => void retrySync()}
        className="h-11 rounded-full bg-muted px-6 text-[15px] font-semibold whitespace-nowrap"
      >
        Try again
      </button>
    </main>
  )
}

function Home() {
  const sync = useSyncState()
  const done = useLiveQuery(async () => (await db.settings.get("setupDone"))?.value === true, [])
  const bots = useLiveQuery(() => db.profiles.filter((p) => !p.disabled).count(), [])
  const key = useLiveQuery(async () => Boolean(await db.vault.get("key")), [])
  if (done === undefined || bots === undefined || key === undefined) return <Mark />
  const { account, vault } = sync
  // A device that finished setup opens on what it has; the network checks run behind it, and only
  // their answer (signed out, a vault this device can't open) sends it back to setup.
  const local = done && bots > 0 && key
  const settled =
    account.status !== "loading" && !(account.status === "signed-in" && vault === "unknown")
  if (local && (!settled || (account.status === "signed-in" && vault === "unlocked")))
    return <Hubs />
  if (!settled) {
    return account.status === "signed-in" && sync.error ? (
      <Unreachable error={sync.error} />
    ) : (
      <Mark />
    )
  }
  // Keyed by account, so a sign-out or a new sign-in without a reload starts setup over.
  return <Setup key={account.status === "signed-in" ? account.accountId : account.status} />
}

export default function App() {
  return (
    <>
      <Arrivals />
      <Routes>
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  )
}
