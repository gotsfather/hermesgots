/**
 * The `stt` block of a bot's speech read: the keys its Hermes `config.yaml` files under `stt`, the
 * defaults behind the ones the file leaves out, and which provider its own resolver picked.
 *
 * The screen that drew this section is gone — a bot's Speech-to-text is the host's `stt` config tab
 * now, drawn from the schema like every other (ADR 0234) — so this is what the Dictation section
 * still reads: whether the host carries the block at all, and the model a cloud provider holds.
 * Import-free but for the shared value rules, so the unit tier pins it without a host.
 */

import { scalarsOf } from "./settings-values.ts"

/** The feature a host advertises when it carries the speech settings beyond the model. */
export const STT_SETTINGS = "stt_settings"

/** The feature a host advertises when a provider's API key can be written from the app. */
export const STT_KEYS = "stt_keys"

/** One setting's value: what the file says, or what Hermes does with nothing written. */
export type SttValue = string | number | boolean | null

/** The `stt` block as the app keeps it, whatever it was drawn on. */
export interface SttSettings {
  /** Only the keys the file really holds. */
  values: Record<string, SttValue>
  /** Hermes's own default for every key the host names. */
  defaults: Record<string, SttValue>
  provider: {
    /** What Hermes's resolver answers: a provider's name, `none`, or nothing where it couldn't ask. */
    name: string
    /** The pick the file holds, if any: `null` is Automatic. */
    explicit: string | null
    /** The host's own sentence for why nothing usable is there. */
    reason: string | null
  }
  /**
   * The providers a pick can choose, `local` first and then the host's own, each saying whether the
   * host holds a key for it — a provider whose key it doesn't hold can't hear a take.
   */
  choices: { name: string; keySet?: boolean }[]
  /** Each provider's model catalogue, where Hermes ships one (`local`'s is its whisper family). */
  models: Record<string, string[]>
}

/**
 * A host's answer as the app reads it, forgivingly: a field the plugin doesn't send is left out, so a
 * host that carries no `stt` block has none here and its row reads as the model alone.
 */
export function readStt(raw: unknown): SttSettings | undefined {
  const block = (raw ?? {}) as Record<string, unknown>
  if (typeof block !== "object" || Array.isArray(block)) return undefined
  const values = scalarsOf(block.values) as Record<string, SttValue>
  const defaults = scalarsOf(block.defaults) as Record<string, SttValue>
  if (!Object.keys(defaults).length) return undefined
  const provider = (block.provider ?? {}) as Record<string, unknown>
  return {
    values,
    defaults,
    provider: {
      name: typeof provider.name === "string" ? provider.name : "",
      explicit: typeof provider.explicit === "string" ? provider.explicit : null,
      reason: typeof provider.reason === "string" ? provider.reason : null,
    },
    choices: choicesOf(block.choices),
    models: cataloguesOf(block.models),
  }
}

/** The providers a pick offers, each with whether the host holds a key for it. */
function choicesOf(raw: unknown): SttSettings["choices"] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((one) => {
      const row = (one ?? {}) as Record<string, unknown>
      if (typeof row.name !== "string" || !row.name) return null
      return {
        name: row.name,
        ...(typeof row.key_set === "boolean" ? { keySet: row.key_set } : {}),
      }
    })
    .filter((one): one is { name: string; keySet?: boolean } => one !== null)
}

/** Each provider's model catalogue, where the host names one. */
function cataloguesOf(raw: unknown): Record<string, string[]> {
  const map = (raw ?? {}) as Record<string, unknown>
  const out: Record<string, string[]> = {}
  for (const [name, models] of Object.entries(map)) {
    if (!Array.isArray(models)) continue
    const named = models.filter((one): one is string => typeof one === "string" && Boolean(one))
    if (named.length) out[name] = named
  }
  return out
}

/** The field a provider holds its model under, where its own schema names it something else. */
const MODEL_FIELD: Record<string, string> = { elevenlabs: "model_id" }

/** The key a provider's model is held under, spelled the way that provider's schema spells it. */
export function providerModelKey(name: string): string {
  return `stt.${name}.${MODEL_FIELD[name] ?? "model"}`
}
