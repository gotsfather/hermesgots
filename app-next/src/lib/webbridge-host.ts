/** Reading and writing a bot's WebBridge setting on its host (see `webbridge.ts`). */
import { WRITE_TIMEOUT_MS } from "@/lib/freshness"
import { pluginCall, type HostConnection } from "@/lib/plugin-info"
import { webBridgeRecord, type WebBridgeChange, type WebBridgeRecord } from "@/lib/webbridge"

export async function readWebBridge(host: HostConnection, signal?: AbortSignal) {
  return webBridgeRecord(await pluginCall(host, "/webbridge", { signal }))
}

/** Writes only the fields that changed, so a field another device moved stays as it is. */
export async function writeWebBridge(
  host: HostConnection,
  change: WebBridgeChange,
  last?: WebBridgeRecord["status"],
) {
  return webBridgeRecord(
    await pluginCall(host, "/webbridge", {
      body: change,
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    }),
    last,
  )
}
