/** Tiny launch context. Media, the controller and the call UI load only after a launch. */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react"
import type { Bot } from "./bots"
import type { TalkController } from "@/lib/continuous-talk-controller"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { tell } from "@/lib/tell"
import { pluginCall } from "@/lib/plugin-info"

type Launch = { available: boolean; launch: (bot: Bot, host: HostConnection) => void }
const TalkContext = createContext<Launch | undefined>(undefined)
// oxlint-disable-next-line react/only-export-components
export function useTalkContext() {
  return useContext(TalkContext)
}
// oxlint-disable-next-line react/only-export-components
export function useContinuousTalk(bot: Bot, host: HostConnection | undefined) {
  const context = useTalkContext()
  const baseUrl = host?.baseUrl,
    apiKey = host?.apiKey
  const info = usePluginInfo(host)
  const supported = Boolean(info?.features.includes("continuous_talk"))
  const [ready, setReady] = useState<{ key: string; ready: boolean }>()
  const key = `${baseUrl}\n${apiKey}`
  useEffect(() => {
    if (!supported || baseUrl === undefined || apiKey === undefined) return
    let gone = false
    const abort = new AbortController()
    void pluginCall<{ ready: boolean }>({ baseUrl, apiKey }, "/continuous-talk/status", {
      signal: abort.signal,
    }).then(
      (data) => {
        if (!gone) setReady({ key, ready: data.ready })
      },
      () => {
        if (!gone) setReady({ key, ready: false })
      },
    )
    return () => {
      gone = true
      abort.abort()
    }
  }, [supported, baseUrl, apiKey, key])
  return supported && ready?.key === key && ready.ready && context?.available && host
    ? () => context.launch(bot, host)
    : undefined
}

type Call = { controller: TalkController; bot: Bot; host: HostConnection }
type ActiveProps = { call: Call; onClose: () => void; onRetry: () => void }
export function ContinuousTalkProvider({ children }: { children: ReactNode }) {
  const [call, setCall] = useState<Call>()
  const [loading, setLoading] = useState(false)
  const [Active, setActive] = useState<ComponentType<ActiveProps>>()
  const held = useRef<Call>(undefined)
  const opening = useRef(false)
  const alive = useRef(true)
  const close = useCallback(() => {
    held.current?.controller.end()
    held.current = undefined
    setCall(undefined)
  }, [])
  const launch = useCallback((bot: Bot, host: HostConnection) => {
    if (held.current || opening.current) return
    opening.current = true
    setLoading(true)
    void import("./continuous-talk-active")
      .then(({ ActiveTalk, makeTalkController }) => {
        if (!alive.current) return
        const controller = makeTalkController(host, bot.id)
        const next = { controller, bot, host }
        held.current = next
        setActive(() => ActiveTalk)
        setCall(next)
        void controller.start()
      })
      .catch(() => tell.error("Couldn’t open Continuous Talk."))
      .finally(() => {
        opening.current = false
        if (alive.current) setLoading(false)
      })
  }, [])
  const retry = useCallback(() => {
    const previous = held.current
    if (!previous) return
    close()
    launch(previous.bot, previous.host)
  }, [close, launch])
  useEffect(() => {
    alive.current = true
    const pagehide = () => held.current?.controller.end()
    window.addEventListener("pagehide", pagehide)
    return () => {
      alive.current = false
      window.removeEventListener("pagehide", pagehide)
      held.current?.controller.end()
      held.current = undefined
    }
  }, [])
  const available = !call && !loading
  const value = useMemo(() => ({ available, launch }), [available, launch])
  return (
    <TalkContext.Provider value={value}>
      {children}
      {Active && call && <Active call={call} onClose={close} onRetry={retry} />}
    </TalkContext.Provider>
  )
}
