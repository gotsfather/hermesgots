/** Settings › Developer › Speed test's routes on the bot's host (`plugin/speed_test.py`). */
import { WRITE_TIMEOUT_MS } from "@/lib/freshness"
import { pluginCall, type HostConnection } from "@/lib/plugin-info"
import type { SpeedDraft, SpeedTest } from "@/lib/speed-test"

export async function readSpeedTests(host: HostConnection, signal?: AbortSignal) {
  const { tests } = await pluginCall<{ tests?: SpeedTest[] }>(host, "/speed-tests", { signal })
  return Array.isArray(tests) ? tests : []
}

export async function readSpeedTest(host: HostConnection, id: string, signal?: AbortSignal) {
  return (
    await pluginCall<{ test: SpeedTest }>(host, `/speed-tests/${encodeURIComponent(id)}`, {
      signal,
    })
  ).test
}

export async function startSpeedTest(host: HostConnection, draft: SpeedDraft) {
  return (
    await pluginCall<{ test: SpeedTest }>(host, "/speed-tests", {
      body: {
        contestants: draft.contestants,
        runs: draft.runs,
        mode: draft.mode,
        probe: draft.probe,
      },
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    })
  ).test
}

export async function stopSpeedTest(host: HostConnection, id: string) {
  await pluginCall(host, `/speed-tests/${encodeURIComponent(id)}/stop`, {
    body: {},
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  })
}

export async function removeSpeedTest(host: HostConnection, id: string) {
  await pluginCall(host, `/speed-tests/${encodeURIComponent(id)}/remove`, {
    body: {},
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  })
}
