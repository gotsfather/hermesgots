/**
 * The newest Gots plugin a host can update to. `hermes plugins update gots` is a `git pull` of the
 * branch the plugin was installed from, `main` of the public repo, so the version `plugin.yaml`
 * carries there is the one an update lands. Asked once an hour; a miss is asked again next time.
 */
import { useEffect, useState } from "react"

import { READ_TIMEOUT_MS } from "./freshness.ts"
import { compareVersions } from "./version-compare.ts"

export const PLUGIN_MANIFEST_URL =
  "https://raw.githubusercontent.com/gotsfather/hermesgots/main/plugin/plugin.yaml"

const KEPT_MS = 60 * 60_000

/** The `version:` a plugin manifest names, or undefined where it names none. */
export function manifestVersion(text: string): string | undefined {
  return /^version:\s*["']?([^"'\s#]+)/m.exec(text)?.[1]
}

/** Whether `latest` is newer than the version a host runs; unknown either side is no. */
export function updateAvailable(running: string | undefined, latest: string | undefined) {
  if (!running || !latest) return false
  return compareVersions(latest, running.trim()) === 1
}

let kept: { at: number; version: Promise<string | undefined> } | undefined

export function latestPluginVersion(): Promise<string | undefined> {
  if (kept && Date.now() - kept.at < KEPT_MS) return kept.version
  const version = fetch(PLUGIN_MANIFEST_URL, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) })
    .then((response) => (response.ok ? response.text() : ""))
    .then(manifestVersion)
    .catch(() => undefined)
    .then((found) => {
      if (!found && kept?.version === version) kept = undefined
      return found
    })
  kept = { at: Date.now(), version }
  return version
}

/**
 * The newest published plugin version, or undefined until (or unless) it is read. Asked only once
 * the host has named its own `running` version, since there is nothing to compare it with before.
 */
export function useLatestPluginVersion(running: string | undefined) {
  const [latest, setLatest] = useState<string>()
  const known = Boolean(running)
  useEffect(() => {
    if (!known) return
    let gone = false
    void latestPluginVersion().then((found) => !gone && setLatest(found))
    return () => {
      gone = true
    }
  }, [known])
  return latest
}
