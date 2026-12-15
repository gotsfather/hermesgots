import { useLiveQuery } from "dexie-react-hooks"
import { Route, Routes } from "react-router"

import { BotCoin } from "@/components/bot-coin"
import { Setup } from "@/components/setup/setup"
import { hostLabel, useHostAnswers } from "@/lib/bots"
import { db } from "@/lib/db"
import { faceOf } from "@/lib/face"
import { retrySync, signOut, useSyncState } from "@/lib/sync"

/** The new app's mark, while this device works out who is signed in. */
function Mark() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background">
      <img src="/mark.svg" alt="Gots" width={96} height={96} className="setup-pulse size-24" />
    </main>
  )
}

/** Where setup lands until the hub (milestone 2) takes its place: the bots, and a way out. */
function Bots() {
  const profiles = useLiveQuery(() => db.profiles.orderBy("id").toArray(), [])
  const bots = (profiles ?? []).filter((p) => !p.disabled).sort((a, b) => a.createdAt - b.createdAt)
  const answers = useHostAnswers(bots)
  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col gap-5 bg-background px-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] text-foreground">
      <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">Your bots</h1>
      <div className="flex flex-col overflow-hidden rounded-[20px] bg-muted">
        {bots.map((bot) => {
          const away = answers[bot.id] === false
          return (
            <div
              key={bot.id}
              className="flex min-h-16 items-center gap-3 border-t border-border px-4 first:border-t-0"
            >
              <BotCoin
                face={faceOf(bot.face, bot.id)}
                label={bot.name}
                size={40}
                still
                state={away ? "offline" : "ready"}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-base font-semibold">{bot.name}</span>
                <span className="truncate text-[13px] text-muted-foreground">
                  {away ? `${hostLabel(bot.baseUrl)} is offline` : hostLabel(bot.baseUrl)}
                </span>
              </span>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => void signOut()}
        className="mt-auto h-11 self-start rounded-full px-4 text-[15px] font-semibold whitespace-nowrap text-muted-foreground hover:bg-muted"
      >
        Sign out
      </button>
    </main>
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
    return <Bots />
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
