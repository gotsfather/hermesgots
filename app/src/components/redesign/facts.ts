/** The four words every redesign frame is tagged with, from what ships today to what nothing can do yet. */
export type Fact = "today" | "app" | "plugin" | "future"

export const FACT_LABEL: Record<Fact, string> = {
  today: "Works today",
  app: "New in the app",
  plugin: "Needs plugin work",
  future: "Future",
}
