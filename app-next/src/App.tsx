import { useLiveQuery } from "dexie-react-hooks"
import { useEffect } from "react"
import { Route, Routes, useNavigate } from "react-router"

import { Mark } from "@/components/mark"
import { Setup } from "@/components/setup/setup"
import { db } from "@/lib/db"
import { parseHostLink } from "@/lib/link-host"
import { linkHostFromLink, useSyncServer } from "@/lib/link-host-runtime"
import { onAppLink } from "@/lib/native"
import { onOpenPush } from "@/lib/push"
import { listenForShares, receiveShare } from "@/lib/share"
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
      if (parseHostLink(url)) {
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

/** Local bots open with no host linked; otherwise setup links a host before it runs any step. */
function Home() {
  const server = useSyncServer()
  const local = useLiveQuery(
    async () => ({
      done: (await db.settings.get("setupDone"))?.value === true,
      bots: await db.profiles.filter((p) => !p.disabled).count(),
    }),
    [],
  )
  if (!local) return <Mark />
  if (local.bots > 0 && (local.done || !server)) return <Hubs />
  return <Setup />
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
