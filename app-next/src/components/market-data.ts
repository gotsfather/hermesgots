/**
 * The marketplace's mock catalogue, shaped as each source answers: skills.sh and Hermes's own
 * optional skills for skills, Hermes's plugin catalogue and the MCP Registry for servers, and the
 * plugin catalogue for plugins. Names follow the real sources; counts are made up.
 */

export type MarketKind = "skills" | "mcp" | "plugins"

export const KIND_WORDS: Record<MarketKind, string> = {
  skills: "Skills",
  mcp: "MCP servers",
  plugins: "Plugins",
}

/** Hermes's trust for a skill, or a catalogue plugin's tier. */
export type Tier = "official" | "verified" | "trusted" | "community"

export type Audit = { provider: string; status: "pass" | "warn" | "fail" }

export interface MarketItem {
  id: string
  kind: MarketKind
  name: string
  /** The line under the name: a repo, a maintainer or what it does. */
  line: string
  /** Where it comes from, as a section caption names it. */
  source: "hermes" | "skills.sh" | "registry" | "catalogue"
  tier?: Tier
  installs?: string
  description?: string
  /** A server that runs elsewhere, or one the host starts. */
  runs?: { remote: string } | { host: string }
  /** The values it asks for before it can be added. */
  needs?: { name: string; label: string; secret: boolean }[]
  /** A server that waits for a sign-in once it is added. */
  signIn?: boolean
  /** What a plugin brings with it. */
  brings?: string[]
  category?: string
  requires?: string
  audits?: Audit[]
  /** The head of its SKILL.md. */
  file?: string
  added?: boolean
}

export const HERMES_SKILLS: MarketItem[] = [
  {
    id: "official/creative/excalidraw",
    kind: "skills",
    name: "excalidraw",
    line: "Creative",
    source: "hermes",
    tier: "official",
    description: "Draws diagrams as Excalidraw files you can open and edit.",
  },
  {
    id: "official/devops/docker-management",
    kind: "skills",
    name: "docker-management",
    line: "DevOps",
    source: "hermes",
    tier: "official",
    description: "Builds, runs and cleans up containers and compose stacks.",
    added: true,
  },
  {
    id: "official/blockchain/solana",
    kind: "skills",
    name: "solana",
    line: "Blockchain",
    source: "hermes",
    tier: "official",
    description: "Reads wallets, tokens and transactions on Solana.",
  },
]

export const SKILLS_SH: MarketItem[] = [
  {
    id: "vercel-labs/skills/find-skills",
    kind: "skills",
    name: "find-skills",
    line: "vercel-labs/skills",
    source: "skills.sh",
    tier: "community",
    installs: "412K",
    description: "Finds and installs the right skill for a task from the open skills ecosystem.",
    audits: [
      { provider: "Gen Agent Trust Hub", status: "pass" },
      { provider: "Socket", status: "pass" },
      { provider: "Snyk", status: "pass" },
    ],
    file: "---\nname: find-skills\ndescription: Finds and installs the right skill for a task.\n---\n\n# Find skills\n\nWhen the user asks for a capability you lack, search the\nskills directory before writing it yourself.",
  },
  {
    id: "anthropics/skills/frontend-design",
    kind: "skills",
    name: "frontend-design",
    line: "anthropics/skills",
    source: "skills.sh",
    tier: "trusted",
    installs: "238K",
    description: "Builds distinctive, production-grade web interfaces instead of generic ones.",
    audits: [
      { provider: "Gen Agent Trust Hub", status: "pass" },
      { provider: "Socket", status: "pass" },
      { provider: "Snyk", status: "pass" },
    ],
    file: "---\nname: frontend-design\ndescription: Create distinctive, production-grade frontend interfaces.\n---\n\n# Frontend design\n\nCommit to a bold aesthetic direction before you write code.",
  },
  {
    id: "vercel-labs/agent-skills/vercel-react-best-practices",
    kind: "skills",
    name: "vercel-react-best-practices",
    line: "vercel-labs/agent-skills",
    source: "skills.sh",
    tier: "community",
    installs: "196K",
  },
  {
    id: "obra/superpowers/brainstorming",
    kind: "skills",
    name: "brainstorming",
    line: "obra/superpowers",
    source: "skills.sh",
    tier: "community",
    installs: "121K",
    added: true,
  },
  {
    id: "anthropics/skills/pdf",
    kind: "skills",
    name: "pdf",
    line: "anthropics/skills",
    source: "skills.sh",
    tier: "trusted",
    installs: "98K",
  },
  {
    id: "remotion-dev/skills/remotion-best-practices",
    kind: "skills",
    name: "remotion-best-practices",
    line: "remotion-dev/skills",
    source: "skills.sh",
    tier: "community",
    installs: "87K",
  },
]

/** The skill whose add Hermes's scan stops: a community skill with findings, and one it refuses. */
export const SCANNED: MarketItem = {
  id: "someone/agent-tools/deploy-anywhere",
  kind: "skills",
  name: "deploy-anywhere",
  line: "someone/agent-tools",
  source: "skills.sh",
  tier: "community",
  installs: "3.1K",
  audits: [
    { provider: "Gen Agent Trust Hub", status: "warn" },
    { provider: "Socket", status: "pass" },
  ],
}

export const SCAN_FINDINGS = [
  "Runs curl | sh from a script it ships",
  "Reads ~/.ssh to pick a deploy key",
]

export const REFUSED_WORDS = "Blocked: sends the contents of ~/.hermes/.env to a remote address."

export const SKILL_SEARCH: MarketItem[] = [
  {
    id: "github/awesome-copilot/github-issues",
    kind: "skills",
    name: "github-issues",
    line: "github/awesome-copilot",
    source: "skills.sh",
    tier: "community",
    installs: "24K",
  },
  {
    id: "openai/skills/gh-fix-ci",
    kind: "skills",
    name: "gh-fix-ci",
    line: "openai/skills",
    source: "skills.sh",
    tier: "trusted",
    installs: "18K",
  },
  {
    id: "official/github/github-pr-workflow",
    kind: "skills",
    name: "github-pr-workflow",
    line: "Hermes · GitHub",
    source: "hermes",
    tier: "official",
    added: true,
  },
]

export const HERMES_SERVERS: MarketItem[] = [
  {
    id: "catalogue/blender",
    kind: "mcp",
    name: "Blender",
    line: "NousResearch",
    source: "catalogue",
    tier: "official",
    runs: { host: "uv" },
    description: "Blender Lab’s MCP server with a Blender workflow skill.",
    brings: ["MCP server", "1 skill"],
  },
  {
    id: "catalogue/snyk",
    kind: "mcp",
    name: "Snyk",
    line: "NousResearch",
    source: "catalogue",
    tier: "official",
    runs: { host: "npm" },
    needs: [{ name: "SNYK_TOKEN", label: "Snyk token", secret: true }],
  },
  {
    id: "catalogue/aave-mcp",
    kind: "mcp",
    name: "Aave",
    line: "Aave Labs",
    source: "catalogue",
    tier: "community",
    runs: { remote: "mcp.aave.com" },
    brings: ["MCP server", "5 skills"],
  },
]

export const REGISTRY: MarketItem[] = [
  {
    id: "io.github.github/github-mcp-server",
    kind: "mcp",
    name: "GitHub",
    line: "Repositories, issues and pull requests",
    source: "registry",
    runs: { remote: "api.githubcopilot.com" },
    description:
      "GitHub’s own server: repositories, issues, pull requests, Actions and code search.",
    needs: [{ name: "Authorization", label: "GitHub token", secret: true }],
  },
  {
    id: "com.notion/mcp",
    kind: "mcp",
    name: "Notion",
    line: "Pages, databases and comments",
    source: "registry",
    runs: { remote: "mcp.notion.com" },
    signIn: true,
  },
  {
    id: "ac.colleague/meeting-polls",
    kind: "mcp",
    name: "Colleague Meeting Polls",
    line: "Meeting polls and time zones",
    source: "registry",
    runs: { remote: "colleague.ac" },
  },
  {
    id: "io.github.upstash/context7",
    kind: "mcp",
    name: "Context7",
    line: "Up-to-date library docs",
    source: "registry",
    runs: { host: "npm" },
    added: true,
  },
]

export const PLUGINS: MarketItem[] = [
  {
    id: "spotify",
    kind: "plugins",
    name: "Spotify",
    line: "NousResearch",
    source: "catalogue",
    tier: "official",
    category: "Tools",
    description: "Playback, devices, the queue, search and playlists.",
    brings: ["7 tools"],
    needs: [{ name: "SPOTIFY_CLIENT_ID", label: "Spotify client ID", secret: false }],
    requires: "0.20.0",
  },
  {
    id: "homeassistant",
    kind: "plugins",
    name: "Home Assistant",
    line: "NousResearch",
    source: "catalogue",
    tier: "official",
    category: "Platform",
    description: "Hears your home’s state changes and sends it notifications.",
    brings: ["Platform", "4 tools"],
    needs: [
      { name: "HASS_URL", label: "Home Assistant address", secret: false },
      { name: "HASS_TOKEN", label: "Long-lived token", secret: true },
    ],
    requires: "0.19.2",
  },
  {
    id: "langfuse",
    kind: "plugins",
    name: "Langfuse",
    line: "NousResearch",
    source: "catalogue",
    tier: "official",
    category: "General",
    brings: ["Hooks"],
    added: true,
  },
  {
    id: "1688-sourcing",
    kind: "plugins",
    name: "1688 Sourcing",
    line: "Alibaba",
    source: "catalogue",
    tier: "verified",
    category: "Tools",
    brings: ["MCP server", "2 skills"],
  },
  {
    id: "accountability-partner",
    kind: "plugins",
    name: "Accountability Partner",
    line: "lmoss",
    source: "catalogue",
    tier: "community",
    category: "Automation",
    brings: ["3 tools", "Hooks"],
  },
]

export const CATEGORIES = [
  "All",
  "Tools",
  "Desktop",
  "Memory",
  "Platform",
  "Web",
  "Voice",
  "Automation",
  "Models",
  "General",
]

/** Where a server runs, in two words. */
export const runsWords = (item: MarketItem) =>
  !item.runs ? undefined : "remote" in item.runs ? "Remote" : `On the host · ${item.runs.host}`
