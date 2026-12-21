/** Settings' own pages, each at `settings/<id>` under a bot's hub. */
export type SettingsSectionId =
  "appearance" | "developer" | "dictation" | "hosts" | "notification-categories" | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "appearance" ||
  id === "developer" ||
  id === "dictation" ||
  id === "hosts" ||
  id === "notification-categories" ||
  id === "notifications"
