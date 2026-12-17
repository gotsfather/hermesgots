/** Settings' own pages, each at `settings/<id>` under a bot's hub. */
<<<<<<< HEAD
export type SettingsSectionId = "account" | "appearance" | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "account" || id === "appearance" || id === "notifications"
=======
export type SettingsSectionId = "account" | "appearance" | "dictation" | "notifications"

export const isSettingsSection = (id: string | undefined): id is SettingsSectionId =>
  id === "account" || id === "appearance" || id === "dictation" || id === "notifications"
>>>>>>> origin/main