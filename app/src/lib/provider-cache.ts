/**
 * What a bot's model providers answered, kept on this device for a minute and handed back to every
 * screen that draws them (ADR 0264): the profile's *Providers* section and the form a row opens are
 * one flow, and a reader stepping in and out of a provider's screen asks their host nothing.
 *
 * An answer arrives two ways, and both land here: a read's (`keepLlmProviders` from the section that
 * asked) and a write's, which is the fresher of the two — the host answers the block it now holds, so
 * the section behind a form draws the key that was just written without asking anyone.
 *
 * The version is what the sections subscribe to: a write bumps it, so every section standing over the
 * same bot redraws from the answer that landed rather than reading again.
 */

import { PROVIDERS_MS } from "./freshness.ts"
import type { LlmProviders } from "./llm-providers.ts"

/** One bot's answer, and when the host gave it. */
interface Held {
  llm: LlmProviders
  at: number
}

/** Answers by connection: one host's providers are never another's. */
const held = new Map<string, Held>()
let version = 0
const listeners = new Set<() => void>()

/**
 * The providers this connection answered, where the answer is still worth drawing: within
 * `PROVIDERS_MS` of the host giving it. A caller that wants whatever is held regardless — a section
 * filling itself in while a read is out — passes `trusted: false`.
 */
export function cachedLlmProviders(
  key: string,
  { trusted = true, now = Date.now() }: { trusted?: boolean; now?: number } = {},
): LlmProviders | undefined {
  if (!key) return undefined
  const answer = held.get(key)
  if (!answer) return undefined
  if (trusted && now - answer.at >= PROVIDERS_MS) return undefined
  return answer.llm
}

/** Keeps an answer — a read's or a write's — for every section that draws it. */
export function keepLlmProviders(key: string, llm: LlmProviders, now = Date.now()) {
  if (!key) return
  held.set(key, { llm, at: now })
  version += 1
  for (const listen of listeners) listen()
}

/** An answer kept, as `useSyncExternalStore` reads it: a number that moves when one lands. */
export const llmProvidersVersion = () => version

/** What a section subscribes to, to hear that an answer landed. */
export const hearLlmProviders = (listen: () => void) => {
  listeners.add(listen)
  return () => {
    listeners.delete(listen)
  }
}

/** Drops one connection's answer: a bot deleted or relinked is not one this device holds a key for. */
export function forgetLlmProviders(key: string) {
  held.delete(key)
}
