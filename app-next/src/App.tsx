import { useLiveQuery } from "dexie-react-hooks"
import { Route, Routes } from "react-router"

import { BotCoin } from "@/components/bot-coin"
import { Setup } from "@/components/setup/setup"
import { hostLabel, useHostAnswers } from "@/lib/bots"
import { db } from "@/lib/db"
import { faceOf } from "@/lib/face"
import { signOut, useSyncState } from "@/lib/sync"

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
  return ready ? <Bots /> : <Setup onDone={() => undefined} />
}

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
