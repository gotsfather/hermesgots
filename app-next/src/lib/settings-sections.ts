/** Settings' own pages, each at `settings/<id>` under a bot's hub. */
export type SettingsSectionId =
  | "account"
  | "appearance"
  | "developer"
  | "dictation"
  | "hosts"
  | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "account" ||
  id === "appearance" ||
  id === "developer" ||
  id === "dictation" ||
  id === "hosts" ||
  id === "notifications"
