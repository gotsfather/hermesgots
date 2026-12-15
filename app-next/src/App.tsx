import { useLiveQuery } from "dexie-react-hooks"
import { Route, Routes } from "react-router"

import { Mark } from "@/components/mark"
import { Setup } from "@/components/setup/setup"
import { db } from "@/lib/db"
import { retrySync, useSyncState } from "@/lib/sync"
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
    <Routes>
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
