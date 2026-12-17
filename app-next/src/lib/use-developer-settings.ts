import { useLiveQuery } from "dexie-react-hooks"

import { developerShown, smartCleanupShown } from "@/lib/developer-settings"
import { getSettings } from "@/lib/device-settings"

/** Whether this device has revealed Developer settings; undefined until the settings row is read. */
export function useDeveloperShown(): boolean | undefined {
  return useLiveQuery(async () => developerShown(await getSettings()), [])
}

/** Whether Developer's Smart Cleanup switch is on; undefined until the settings row is read. */
export function useSmartCleanupShown(): boolean | undefined {
  return useLiveQuery(async () => smartCleanupShown(await getSettings()), [])
}
