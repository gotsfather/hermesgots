/**
 * The pages that open over a bot's profile: the Gots pages for what it can use (Skills, Tools) and its Providers, and the
 * host's own Hermes settings pages from Advanced settings. Each has a segment in the address
 * (`profile/skills`, `profile/terminal`), a title for its bar and the plugin feature it needs.
 */
import { CONFIG_TAB_IDS, CONFIG_TABS, type ConfigTab } from "@/lib/host-config"
import { LLM_PROVIDERS } from "@/lib/llm-providers"
import { MCP_FEATURES } from "@/lib/mcp-host"
import { SKILL_FEATURES } from "@/lib/skills-host"

const OWN_PAGES = {
  skills: { segment: "skills", title: "Skills", feature: SKILL_FEATURES.list },
  tools: { segment: "tools", title: "Tools", feature: MCP_FEATURES.list },
  providers: { segment: "providers", title: "Providers", feature: LLM_PROVIDERS },
} as const

export type OwnPage = keyof typeof OWN_PAGES
export type ProfileSubpage = ConfigTab | OwnPage

const OWN_IDS = Object.keys(OWN_PAGES) as OwnPage[]

export const isOwnPage = (page: ProfileSubpage): page is OwnPage => page in OWN_PAGES

const about = (page: ProfileSubpage) => (isOwnPage(page) ? OWN_PAGES[page] : CONFIG_TABS[page])

export const subpageSegment = (page: ProfileSubpage) => about(page).segment
export const subpageTitle = (page: ProfileSubpage) => about(page).title
export const subpageFeature = (page: ProfileSubpage) => about(page).feature

/** The page a segment of the address names, if any. */
export function subpageAt(segment: string | undefined): ProfileSubpage | undefined {
  if (!segment) return undefined
  return (
    OWN_IDS.find((page) => OWN_PAGES[page].segment === segment) ??
    CONFIG_TAB_IDS.find((tab) => CONFIG_TABS[tab].segment === segment)
  )
}
