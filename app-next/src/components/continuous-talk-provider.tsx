/** One call above the routed app, pinned to its picked bot. Navigation doesn't close the mic. */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { useNavigate } from "react-router"
import { ContinuousTalkSurface, type TalkJob } from "./continuous-talk"
import type { Bot } from "./bots"
import { TalkController } from "@/lib/continuous-talk-controller"
import type { HostConnection } from "@/lib/plugin-info"
import { useWide } from "@/lib/media"
import { syncChats } from "@/lib/chat-sync"
import { tell } from "@/lib/tell"
import { stopSpeaking } from "@/lib/host-speak"

type Launch = { available: boolean; launch: (bot: Bot, host: HostConnection) => void }
const TalkContext = createContext<Launch | undefined>(undefined)
// oxlint-disable-next-line react/only-export-components
export function useContinuousTalk() {
  return useContext(TalkContext)
}

export function ContinuousTalkProvider({ children }: { children: ReactNode }) {
  const [call, setCall] = useState<{ controller: TalkController; bot: Bot; host: HostConnection }>()
  const held = useRef<typeof call>(undefined)
  const [compact, setCompact] = useState(false)
  const full = !useWide()
  const navigate = useNavigate()
  const snapshot = useSyncExternalStore(
    call?.controller.subscribe ?? emptySubscribe,
    call?.controller.get ?? emptySnapshot,
  )
  const launch = useCallback((bot: Bot, host: HostConnection) => {
    if (held.current) {
      setCompact(false)
      return
    }
    stopSpeaking()
    const controller = new TalkController(host, bot.id)
    const next = { controller, bot, host }
    held.current = next
    setCall(next)
    setCompact(false)
    void controller.start()
  }, [])
  const close = () => {
    held.current?.controller.end()
    held.current = undefined
    setCall(undefined)
  }
  const retry = () => {
    if (!call) return
    const { bot, host } = call
    close()
    launch(bot, host)
  }
  useEffect(() => {
    // Unloading the UI ends capture and releases the live provider. Host tasks remain intact.
    const pagehide = () => held.current?.controller.end()
    window.addEventListener("pagehide", pagehide)
    return () => {
      window.removeEventListener("pagehide", pagehide)
      held.current?.controller.end()
    }
  }, [])
  const openWork = async (job: TalkJob) => {
    if (!call) return
    const base = `/bot/${encodeURIComponent(call.bot.id)}`
    if (job.kind === "research") {
      navigate(`${base}/research/${encodeURIComponent(job.id)}`)
      return
    }
    await syncChats([call.bot.id])
    navigate(`${base}/threads/${encodeURIComponent(job.id)}`)
  }
  return (
    <TalkContext.Provider value={{ available: !call, launch }}>
      <div className="relative h-dvh w-full overflow-hidden">
        <div className="size-full" inert={Boolean(call && full && !compact)}>
          {children}
        </div>
        {call && snapshot && (
          <ContinuousTalkSurface
            bot={call.bot}
            {...snapshot}
            compact={compact}
            onCompact={setCompact}
            onMute={() => call.controller.mute()}
            onEnd={() => {
              call.controller.end()
              setCompact(false)
            }}
            onRetry={retry}
            onClose={close}
            onWork={(job) => {
              setCompact(true)
              void openWork(job).catch(() => tell.error("Couldn’t open the session."))
            }}
          />
        )}
      </div>
    </TalkContext.Provider>
  )
}
const emptySubscribe = () => () => {}
const emptySnapshot = () => undefined
