import { pluginCall, type HostConnection } from "@/lib/plugin-info"
import type { TalkJob } from "@/components/continuous-talk"
import { hostRequest } from "@/lib/plugin-request"
import { serverRoot } from "@/lib/host-url"
export type TalkMode = "gpt-live" | "grok-live" | "gemini-live" | "elevenlabs-live" | "chained"
export interface TalkCapability {
  ready: boolean
  mode: TalkMode
  configured_mode?: string
  reason?: string
}
export interface TalkSession extends TalkCapability {
  chat_id: string
  session_id: string
}
const ROOT = "/continuous-talk"
const callPath = (session: string) => `${ROOT}/${encodeURIComponent(session)}`
export const talkCapability = (host: HostConnection) =>
  pluginCall<TalkCapability>(host, `${ROOT}/status`, { signal: AbortSignal.timeout(20000) })
export const openTalk = (host: HostConnection, bot: string, id: string) =>
  pluginCall<TalkSession>(host, `${ROOT}?bot=${encodeURIComponent(bot)}`, {
    body: { call_id: id },
    signal: AbortSignal.timeout(30000),
  })
export const talkTurn = (host: HostConnection, session: string, text: string, id: string) =>
  pluginCall<{ run_id: string }>(host, `${callPath(session)}/turn`, {
    body: { text, request_id: id },
    signal: AbortSignal.timeout(35000),
  })
export const talkWork = (host: HostConnection, session: string) =>
  pluginCall<{ work: TalkJob[] }>(host, `${callPath(session)}/work`)
export interface LiveGrant {
  sdp?: string
  greeting?: string
  protocol?: string
  fallback?: boolean
  token?: string
  url?: string
  ws_url?: string
  model?: string
  session_update?: Record<string, unknown>
  engine?: TalkMode
}
export const openRealtime = (host: HostConnection, session: string, sdp: string) =>
  pluginCall<LiveGrant>(host, `${callPath(session)}/live`, {
    body: { sdp },
    signal: AbortSignal.timeout(55000),
  })
export const endTalk = (host: HostConnection, session: string) =>
  pluginCall<{ ended: boolean }>(host, `${callPath(session)}/end`, {
    body: {},
    keepalive: true,
    signal: AbortSignal.timeout(30000),
  })
export async function talkRunState(host: HostConnection, run: string, signal: AbortSignal) {
  const response = await hostRequest(
    host,
    `${serverRoot(host.baseUrl)}/v1/runs/${encodeURIComponent(run)}`,
    {
      headers: { Authorization: `Bearer ${host.apiKey}` },
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    },
  )
  if (!response.ok) throw new Error("The host could not report the call's last turn.")
  return (await response.json()) as {
    status: string
    output?: string
    pending_controls?: unknown[]
    approval?: unknown
    clarify?: unknown
  }
}
