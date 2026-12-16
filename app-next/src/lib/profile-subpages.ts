/**
 * The pages that open over a bot's profile: the Gots pages for what it can use (Skills, Tools, Browser) its Providers and ntfy, and the
 * host's own Hermes settings pages from Advanced settings. Each has a segment in the address
 * (`profile/skills`, `profile/terminal`), a title for its bar and the plugin feature it needs.
 */
import { CONFIG_TABS, configTabAt, type ConfigTab } from "@/lib/host-config"
import { LLM_PROVIDERS } from "@/lib/llm-providers"
import { MCP_FEATURES } from "@/lib/mcp-host"
import { SKILL_FEATURES } from "@/lib/skills-host"
import { STT_KEYS } from "@/lib/stt-providers"
import { WEBBRIDGE_FEATURE } from "@/lib/webbridge"

/** The plugin feature a bot's ntfy page is offered on (`plugin/ntfy.py`). */
export const NTFY_FEATURE = "push_ntfy"

const OWN_PAGES = {
  skills: { segment: "skills", title: "Skills", feature: SKILL_FEATURES.list },
  tools: { segment: "tools", title: "Tools", feature: MCP_FEATURES.list },
  webBrowser: { segment: "web-browser", title: "Browser", feature: WEBBRIDGE_FEATURE },
  providers: { segment: "providers", title: "Providers", feature: LLM_PROVIDERS },
  ntfy: { segment: "ntfy", title: "ntfy", feature: NTFY_FEATURE },
} as const

export type OwnPage = keyof typeof OWN_PAGES
export type ProfileSubpage = ConfigTab | OwnPage

const OWN_IDS = Object.keys(OWN_PAGES) as OwnPage[]

export const isOwnPage = (page: ProfileSubpage): page is OwnPage => page in OWN_PAGES

const about = (page: ProfileSubpage) => (isOwnPage(page) ? OWN_PAGES[page] : CONFIG_TABS[page])

export const subpageSegment = (page: ProfileSubpage) => about(page).segment
export const subpageTitle = (page: ProfileSubpage) => about(page).title
export const subpageFeature = (page: ProfileSubpage) => about(page).feature

/** Whether the host offers this page: Providers opens for either kind of provider key it can write. */
export function subpageOffered(page: ProfileSubpage, has: (feature: string) => boolean) {
  if (page === "providers") return has(LLM_PROVIDERS) || has(STT_KEYS)
  return has(subpageFeature(page))
}

/** The page a segment of the address names, if any. */
export function subpageAt(segment: string | undefined): ProfileSubpage | undefined {
  if (!segment) return undefined
  return OWN_IDS.find((page) => OWN_PAGES[page].segment === segment) ?? configTabAt(segment)
}
