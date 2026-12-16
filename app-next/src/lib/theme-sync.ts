/**
 * The theme choice's account document: this device's record on its clock, merged with the
 * account's, written back when this device is newer and adopted when the account is.
 */
import { syncDocument, type DocStore } from "./doc-sync.ts"
import { THEME_DOCUMENT, adoptTheme, themeDoc, type ThemeName } from "./theme.ts"

export function syncThemeDocument(store: DocStore) {
  return syncDocument<ThemeName>(
    store,
    THEME_DOCUMENT,
    () => themeDoc(),
    (pull) => {
      for (const [, entry] of pull) adoptTheme(entry)
    },
  )
}
