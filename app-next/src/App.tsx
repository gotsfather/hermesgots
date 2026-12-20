import { useLiveQuery } from "dexie-react-hooks"
import { lazy, Suspense, useEffect, useLayoutEffect } from "react"
import { Route, Routes, useLocation, useNavigate } from "react-router"

import { Mark } from "@/components/mark"
import { db } from "@/lib/db"
import { noteHistoryLocation } from "@/lib/history-motion"
import { parseHostLink } from "@/lib/link-host"
import { linkHostFromLink, useSyncServer } from "@/lib/link-host-runtime"
import { onAppLink } from "@/lib/native"
import { onOpenPush } from "@/lib/push"
import { listenForShares, receiveShare } from "@/lib/share"
import { tell } from "@/lib/tell"
import { BotHubScreen, OpenLastBot } from "@/screens/bot-hub"

const Setup = lazy(() => import("@/components/setup/setup").then((m) => ({ default: m.Setup })))
const LegacyLink = lazy(() =>
  import("@/screens/legacy-links").then((m) => ({ default: m.LegacyLink })),
)
const ShareScreen = lazy(() =>
  import("@/screens/share-screen").then((m) => ({ default: m.ShareScreen })),
)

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
    <Suspense fallback={<Mark />}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        <Route path="/share" element={<ShareScreen />} />
        {LEGACY.map((path) => (
          <Route key={path} path={path} element={<LegacyLink />} />
        ))}
        <Route path="*" element={<OpenLastBot />} />
      </Routes>
    </Suspense>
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
  return (
    <Suspense fallback={<Mark />}>
      <Setup />
    </Suspense>
  )
}

export default function App() {
  const location = useLocation()
  useLayoutEffect(() => {
    noteHistoryLocation(location.pathname + location.search)
  }, [location.key, location.pathname, location.search])
  return (
    <>
      <Arrivals />
      <Routes>
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  )
}
