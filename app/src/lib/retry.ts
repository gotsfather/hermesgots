/**
 * A read the wire refused is tried again (ADR 0254).
 *
 * Three failures say nothing about the host's own answer: the connection was refused, it dropped
 * mid-flight, or the radio was changing under it. The host answering with an error status is not one
 * of them — that answer is in hand, and `HermesError` carries its status. A request the page itself
 * gave up on is not one either: its signal has already aborted, and a retry would outlive the reason
 * it was sent.
 *
 * Only a read is tried again. A send that died on the wire may have reached the host, and sending it
 * twice is worse than reporting it not sent.
 *
 * Import-free, so a test drives it with its own `run` and its own clock.
 */

/** The waits before each retry, in order: three tries, twelve seconds of waiting at most. */
export const WIRE_RETRY_MS = [2_000, 4_000, 6_000]

/**
 * The waits in force. A test tier with no minutes to spend on them sets it to none, which makes a
 * refused read one attempt — the pacing and screen cases pin what a miss does, and `test-retry.mjs`
 * pins the waits themselves.
 */
let waitsNow: readonly number[] = WIRE_RETRY_MS

export function setWireRetryWaits(next: readonly number[]): void {
  waitsNow = next
}

/**
 * Whether a failed request is one the wire refused: a `fetch` that rejected with no answer at all.
 * A read that ran out its own budget (`AbortSignal.timeout`) and a page that went (`AbortError`) both
 * carry a `DOMException`, and neither is the wire's refusal.
 */
export function wireRefused(error: unknown): boolean {
  if (error instanceof DOMException && ["AbortError", "TimeoutError"].includes(error.name))
    return false
  return true
}

/** Whether a request may be sent again: a read may, a send may already have landed. */
export function mayRetry(init?: RequestInit): boolean {
  const method = (init?.method ?? "GET").toUpperCase()
  return method === "GET" || method === "HEAD"
}

/** A wait that ends early when the request's own signal aborts, so a page that went holds nothing. */
function waitUnlessAborted(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve()
    const done = () => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal?.addEventListener("abort", done, { once: true })
  })
}

/** Runs `run`, trying a refused read again on the `waits`; anything else is the caller's at once. */
export async function withWireRetries<T>(
  run: () => Promise<T>,
  init?: RequestInit,
  {
    waits: asked = waitsNow,
    sleep = waitUnlessAborted,
  }: {
    waits?: readonly number[]
    sleep?: (ms: number, signal?: AbortSignal | null) => Promise<void>
  } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run()
    } catch (error) {
      const wait = asked[attempt]
      if (wait === undefined || !mayRetry(init) || !wireRefused(error)) throw error
      if (init?.signal?.aborted) throw error
      await sleep(wait, init?.signal)
      if (init?.signal?.aborted) throw error
    }
  }
}
