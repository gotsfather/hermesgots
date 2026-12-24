/** The first-run wizard reads the catalogue and credential metadata from the same host answer. */
import { readDictation } from "@/chat-next/api"
import { WRITE_TIMEOUT_MS } from "@/lib/freshness"
import { writeConfig } from "@/lib/host-config"
import { pluginCall, type HostConnection } from "@/lib/plugin-info"
import { rowOn } from "@/lib/settings-values"
import { speechOf, type SpeechRead } from "@/lib/speech-host"
import { readSttProviders, sttBlockOf, type SttProvider } from "@/lib/stt-providers"
import { setSttProviderAddress, setSttProviderKey } from "@/lib/stt-host"
import type { GeneralSettings } from "@/lib/general-settings"

export const SPEECH_ENABLED = "stt.enabled"

export interface SpeechSetupCatalog {
  speech: SpeechRead
  credentials: SttProvider[]
  preferred?: string
}
export interface SpeechSetupChoice {
  provider: string
  model: string
  key: string
  address?: string
}

export function speechSetupOf(answer: unknown): SpeechSetupCatalog {
  const block = sttBlockOf(answer) as { values?: Record<string, unknown> } | null
  const speech = speechOf(answer)
  const explicit = block?.values?.["stt.provider"]
  const preferred =
    typeof explicit === "string" && explicit !== "auto" ? explicit : speech.provider.name
  return {
    speech,
    credentials: readSttProviders(block),
    preferred: speech.providers.some((p) => p.name === preferred) ? preferred : undefined,
  }
}
export async function readSpeechSetup(host: HostConnection, signal?: AbortSignal) {
  return speechSetupOf(await pluginCall(host, "/speech", { signal }))
}

/** The wizard makes an explicit choice even when the previous resolved provider was Automatic.
 * Set the model and credentials before enabling, and accept only the host's confirmed result.
 * An existing key is never written back; the key input is only a replacement supplied by the user.
 */
export async function applySpeechSetup(
  host: HostConnection,
  choice: SpeechSetupChoice,
  catalog: SpeechSetupCatalog,
  onEnabled: (block: GeneralSettings) => void,
) {
  const provider = catalog.speech.providers.find((p) => p.name === choice.provider)
  if (
    !provider ||
    !choice.model ||
    ![provider.inUse, ...provider.models.map((m) => m.name)].includes(choice.model)
  )
    throw new Error("Choose a model the host offers.")
  const credential = catalog.credentials.find((p) => p.name === provider.name)
  const write = (key: string, value: string) =>
    pluginCall(host, "/stt", {
      body: { key, value },
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    })
  if (choice.key.trim()) {
    if (!credential?.env) throw new Error("This provider doesn't accept a key here.")
    // A provider refusal may refer to a credential. Never surface its raw body in this wizard.
    await setSttProviderKey(host, provider.name, choice.key.trim()).catch(() => {
      throw new Error("Couldn’t save the API key. Check it and try again.")
    })
  }
  if (
    choice.address !== undefined &&
    credential?.baseUrl !== undefined &&
    choice.address.trim() !== credential.baseUrl
  )
    await setSttProviderAddress(host, provider.name, choice.address.trim())
  if (provider.name === "local") {
    await pluginCall(host, "/speech", {
      body: { model: choice.model },
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    })
  } else {
    await write(
      `stt.${provider.name}.${provider.name === "elevenlabs" ? "model_id" : "model"}`,
      choice.model,
    )
  }
  // POST /speech changes the local model, not the provider. Always select explicitly.
  await write("stt.provider", provider.name)
  const block = await writeConfig(host, "stt", SPEECH_ENABLED, true)
  if (!block || !rowOn(block, SPEECH_ENABLED))
    throw new Error("The host hasn’t enabled speech-to-text.")
  onEnabled(block)
  const readiness = await readDictation({ server: host.baseUrl, key: host.apiKey })
  if (!readiness.ready) throw new Error(readiness.reason ?? "Speech-to-text isn’t ready yet.")
  if (readiness.provider !== provider.name)
    throw new Error("The host hasn’t switched to that provider. Check its configuration and retry.")
}
