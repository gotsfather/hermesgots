/**
 * The theme choice's document: this device's record on its clock, merged with the host's
 * `appearance` document, written back when this device is newer and adopted when the host is.
 */
import type { DocTransport } from "./doc-transport.ts"
import { plaintextCodec, syncDocument } from "./sync-engine.ts"
import { THEME_DOCUMENT, adoptTheme, themeDoc, type ThemeName } from "./theme.ts"

export async function syncThemeDocument(transport: DocTransport): Promise<void> {
  await syncDocument<ThemeName>(
    transport,
    plaintextCodec,
    THEME_DOCUMENT,
    async () => themeDoc(),
    async (pull) => {
      for (const [, entry] of pull) adoptTheme(entry)
    },
  )
}

