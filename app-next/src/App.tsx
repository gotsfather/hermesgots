import { useLiveQuery } from "dexie-react-hooks"
import { Route, Routes } from "react-router"

import { Mark } from "@/components/mark"
import { Setup } from "@/components/setup/setup"
import { db } from "@/lib/db"
import { useSyncState } from "@/lib/sync"
import { BotHubScreen, OpenLastBot } from "@/screens/bot-hub"

/** Once setup is done: each bot's hub at its own address, and anything else on the last bot. */
function Hubs() {
  return (
    <Routes>
      <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      <Route path="*" element={<OpenLastBot />} />
    </Routes>
  )
}

function Home() {
  const sync = useSyncState()
  const done = useLiveQuery(async () => (await db.settings.get("setupDone"))?.value === true, [])
  const bots = useLiveQuery(() => db.profiles.count(), [])
  const loading =
    sync.account.status === "loading" ||
    (sync.account.status === "signed-in" && sync.vault === "unknown") ||
    done === undefined ||
    bots === undefined
  if (loading) return <Mark />
  const ready = sync.account.status === "signed-in" && sync.vault === "unlocked" && done && bots > 0
  return ready ? <Hubs /> : <Setup onDone={() => undefined} />
}

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
