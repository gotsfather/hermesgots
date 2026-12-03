/**
 * Whether a `browser_vault` call left a password manager locked — the one rule a reply asks before
 * it draws the card that unlocks one from the app (`plugin/vault.py`). Hermes asks for a master
 * password only through a surface's own masked prompt, and an API server run has none, so the tool
 * answers with a word rather than a question: `unlock_unavailable` (this session cannot prompt),
 * `prompt_unavailable` (nobody answered one), `unlock_required` (a manager that locked again), or a
 * listing whose `locked` names managers it could not read. Matched by the word, never the sentence.
 * Import-free but for the envelope reader, so `scripts/test-vault-unlock.mjs` runs it as a pure rule.
 */
import { readEnvelope } from "./json-envelope.ts"

export const VAULT_TOOL = "browser_vault"

/** The tool's words for a manager nobody could unlock from this session. */
const LOCKED_WORDS = new Set(["unlock_unavailable", "prompt_unavailable", "unlock_required"])

/** A manager as the host's `GET vault` names it. */
export interface VaultSource {
  name: string
  displayName: string
  enabled: boolean
  installed: boolean
  unlocked: boolean
}

export function asksForUnlock(tool: { tool: string; result?: string }): boolean {
  if (tool.tool !== VAULT_TOOL || !tool.result) return false
  const fields = readEnvelope(tool.result)?.fields
  if (!fields) return false
  if (typeof fields.error_type === "string" && LOCKED_WORDS.has(fields.error_type)) {
    // A one-time code nobody answered is not a lock: Hermes words it `prompt_unavailable` too, but
    // names the prompt it was in its sentence, which an unlock card would not help.
    return !(
      fields.error_type === "prompt_unavailable" &&
      /one-time-code|save-login/.test(String(fields.error ?? ""))
    )
  }
  return Array.isArray(fields.locked) && fields.locked.length > 0
}

/** The host's sources, read field by field so a row it can't vouch for is no row. */
export function vaultSources(body: unknown): VaultSource[] {
  const rows = (body as { sources?: unknown } | null)?.sources
  if (!Array.isArray(rows)) return []
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return []
    const {
      name,
      display_name: label,
      enabled,
      installed,
      unlocked,
    } = row as Record<string, unknown>
    if (typeof name !== "string" || !name) return []
    return [
      {
        name,
        displayName: typeof label === "string" && label ? label : name,
        enabled: enabled === true,
        installed: installed === true,
        unlocked: unlocked === true,
      },
    ]
  })
}

/** The managers a card offers to unlock: turned on for the bot and holding no session yet. */
export const lockedSources = (sources: VaultSource[]) =>
  sources.filter((source) => source.enabled && !source.unlocked)
