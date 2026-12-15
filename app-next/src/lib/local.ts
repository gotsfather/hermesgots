/**
 * The new app's own localStorage keys. Every key carries this prefix, so the new app never reads or
 * overwrites a value today's app keeps on the same origin.
 */
export const LOCAL_PREFIX = "gots-next:"

const storage = (): Storage | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

export function readLocal(key: string): string | null {
  return storage()?.getItem(LOCAL_PREFIX + key) ?? null
}

export function writeLocal(key: string, value: string | null): void {
  const store = storage()
  if (!store) return
  if (value === null) store.removeItem(LOCAL_PREFIX + key)
  else store.setItem(LOCAL_PREFIX + key, value)
}
