/** Settings' own pages, each at `settings/<id>` under a bot's hub. */
export type SettingsSectionId = "appearance" | "dictation" | "hosts" | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "appearance" || id === "dictation" || id === "hosts" || id === "notifications"
