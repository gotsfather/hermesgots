/** Settings' own pages, each at `settings/<id>` under a bot's hub. */
export type SettingsSectionId = "hosts" | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "hosts" || id === "notifications"
