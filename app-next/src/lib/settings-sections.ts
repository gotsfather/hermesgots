/** Settings' own pages, each at `settings/<id>` under a bot's hub. */
export type SettingsSectionId =
  | "account"
  | "appearance"
  | "community"
  | "developer"
  | "dictation"
  | "hosts"
  | "notification-categories"
  | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "account" ||
  id === "appearance" ||
  id === "community" ||
  id === "developer" ||
  id === "dictation" ||
  id === "hosts" ||
  id === "notification-categories" ||
  id === "notifications"
