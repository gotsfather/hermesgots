/**
 * A delivered mission as it is shared with someone who has no Gots: the envelope the app seals
 * (`share-crypto.ts`) and the page opens. Its `mission` is the plugin's own wire shape, cut down to
 * what a reader needs, so the page reads it with the same `toMission` the app does and every type
 * the views draw is drawn the same way in both places.
 *
 * Version 1 is frozen: `scripts/fixtures/share-v1/` holds one envelope per type, and the page must
 * keep drawing them. A change to what a share carries is a new version with its own reader.
 *
 * Everything the page opens is a stranger's input. The reader keeps only the fields below, bounds
 * the document's size and depth, keeps a link only where it is `http(s)` and a picture only where it
 * is Wikimedia Commons's, and draws text only as text.
 */
import {
  MISSION_TYPES,
  toMission,
  type Mission,
  type MissionType,
  type OutputFormat,
  type VisitImage,
} from "@/lib/research-model"

export const SHARE_VERSION = 1

/** The types that can be shared: the ones a mission can be delivered as today. */
export const SHAREABLE: readonly MissionType[] = [
  "learn",
  "compare",
  "verify",
  "literature",
  "visit",
]

/** The output a shared mission is drawn from: a guide's own format, every other type's one. */
export const sharedFormat = (mission: Mission): OutputFormat =>
  mission.type === "learn" ? mission.format : (SOLE[mission.type] ?? "guide")
const SOLE: Partial<Record<MissionType, OutputFormat>> = {
  compare: "memo",
  verify: "verdict",
  literature: "review",
  visit: "visit",
}

/**
 * What the sharer chooses. The question as typed and a visit's diets, budget and notes are personal,
 * and a verification's searches say what the reader looked for, so all three start off; a claim's
 * quote is the evidence the reader can check, so it starts on.
 */
export interface ShareOptions {
  question: boolean
  quotes: boolean
  preferences: boolean
  searches: boolean
}

export const DEFAULT_SHARE_OPTIONS: ShareOptions = {
  question: false,
  quotes: true,
  preferences: false,
  searches: false,
}

export interface ShareEnvelope {
  v: typeof SHARE_VERSION
  type: MissionType
  /** When it was shared, in ms; the page says so. */
  sharedAt: number
  mission: Record<string, unknown>
}

/**
 * The fields of the plugin's mission a share carries. Who ran it — the bot, its models, the profile —
 * and how it got there — revisions, follow-ups, suggestions, diagnostics, errors — never travel.
 */
const CARRIED = [
  "type",
  "title",
  "goal",
  "format",
  "audience",
  "depth",
  "outline",
  "source_kinds",
  "formats",
  "found",
  "claims",
  "options",
  "criteria",
  "decision",
  "restatement",
  "parts",
  "terms",
  "strictness",
  "verdict",
  "review",
  "funnel",
  "visit",
  "ledger",
  "outputs",
] as const
const CHOSEN = ["input", "searches"] as const
const READ = new Set<string>([...CARRIED, ...CHOSEN])

type Raw = Record<string, unknown>
const isRaw = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const rows = (value: unknown) => (Array.isArray(value) ? value.filter(isRaw) : [])

/** A visit's brief without what the visitor eats, spends or noted, where the sharer kept those. */
function privateVisit(raw: Raw, options: ShareOptions): Raw {
  const visit = raw.visit
  if (options.preferences || !isRaw(visit)) return raw
  const out: Raw = {
    ...raw,
    visit: { ...visit, diets: [], diet_note: "", budget: "any", stay_note: "" },
  }
  // The venues and the claims say the diets too, and the hidden count is a count against them.
  const outputs = raw.outputs
  if (isRaw(outputs) && isRaw(outputs.visit))
    out.outputs = {
      ...outputs,
      visit: {
        ...outputs.visit,
        hidden: 0,
        venues: rows(outputs.visit.venues).map((venue) => ({ ...venue, diets: [] })),
      },
    }
  const ledger = raw.ledger
  if (isRaw(ledger))
    out.ledger = {
      ...ledger,
      claims: rows(ledger.claims).map(({ diet: _diet, ...claim }) => claim),
    }
  return out
}

function withoutQuotes(raw: Raw, options: ShareOptions): Raw {
  const ledger = raw.ledger
  if (options.quotes || !isRaw(ledger)) return raw
  return {
    ...raw,
    ledger: { ...ledger, claims: rows(ledger.claims).map((claim) => ({ ...claim, snippet: "" })) },
  }
}

/**
 * The envelope a delivered mission is shared as, from the plugin's own answer for it. Only a
 * delivered mission of a type the page can draw is shared.
 */
export function shareEnvelope(raw: Raw, options: ShareOptions, now = Date.now()): ShareEnvelope {
  const type = raw.type as MissionType
  if (!SHAREABLE.includes(type)) throw new Error("This kind of mission can't be shared yet.")
  if (raw.stage !== "delivered") throw new Error("Only a delivered mission can be shared.")
  let mission: Raw = {}
  for (const key of CARRIED) if (key in raw) mission[key] = structuredClone(raw[key])
  if (options.question && typeof raw.input === "string") mission.input = raw.input
  if (options.searches && isRaw(raw.searches)) mission.searches = structuredClone(raw.searches)
  mission = withoutQuotes(privateVisit(mission, options), options)
  return { v: SHARE_VERSION, type, sharedAt: now, mission }
}

/** Why an opened envelope can't be drawn, in words the page shows. */
export class ShareReadError extends Error {}

const MAX_NODES = 60_000
const MAX_DEPTH = 24
const MAX_TEXT = 20_000

/** Fails on a document no mission is the shape of: too many values, too deep, or a huge string. */
function bounded(value: unknown) {
  let nodes = 0
  const walk = (node: unknown, depth: number) => {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH)
      throw new ShareReadError("This share is too large.")
    if (typeof node === "string" && node.length > MAX_TEXT)
      throw new ShareReadError("This share is too large.")
    if (Array.isArray(node)) for (const item of node) walk(item, depth + 1)
    else if (isRaw(node)) for (const item of Object.values(node)) walk(item, depth + 1)
  }
  walk(value, 0)
}

/** An address a reader may follow: `http` or `https` and nothing else, or nothing. */
export function safeUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : ""
  } catch {
    return ""
  }
}

/** Pictures come from Wikimedia Commons's own host, which is the one the page's policy allows. */
export function commonsImage(image: VisitImage | undefined): VisitImage | undefined {
  if (!image) return undefined
  try {
    const url = new URL(image.url)
    if (url.protocol !== "https:" || url.hostname !== "upload.wikimedia.org") return undefined
    return { ...image, url: url.href, page: safeUrl(image.page) }
  } catch {
    return undefined
  }
}

function safeMission(mission: Mission): Mission {
  const ledger = mission.ledger && {
    ...mission.ledger,
    sources: mission.ledger.sources.map((source) => ({ ...source, url: safeUrl(source.url) })),
  }
  const visit = mission.outputs?.visit
  const outputs = mission.outputs && {
    ...mission.outputs,
    visit: visit && {
      ...visit,
      cover: commonsImage(visit.cover),
      places: visit.places.map((p) => ({ ...p, image: commonsImage(p.image) })),
      dishes: visit.dishes.map((d) => ({ ...d, image: commonsImage(d.image) })),
      venues: visit.venues.map((v) => ({ ...v, image: commonsImage(v.image) })),
      areas: visit.areas.map((a) => ({ ...a, image: commonsImage(a.image) })),
      stays: visit.stays.map((s) => ({ ...s, image: commonsImage(s.image) })),
    },
  }
  return { ...mission, ledger, outputs }
}

export interface SharedMission {
  mission: Mission
  sharedAt: number
}

/** Reads an opened envelope into a mission the delivered views can draw, or says why it can't. */
export function readShare(value: unknown): SharedMission {
  if (!isRaw(value)) throw new ShareReadError("This share is damaged.")
  if (typeof value.v === "number" && value.v > SHARE_VERSION)
    throw new ShareReadError("This share was made by a newer Gots than this page.")
  if (value.v !== SHARE_VERSION) throw new ShareReadError("This share is damaged.")
  const type = value.type as MissionType
  if (!SHAREABLE.includes(type) || !MISSION_TYPES.some((t) => t.id === type))
    throw new ShareReadError("This share is a kind of mission this page can't show.")
  const raw = value.mission
  if (!isRaw(raw) || raw.type !== type) throw new ShareReadError("This share is damaged.")
  bounded(raw)
  const kept: Raw = {}
  for (const [key, field] of Object.entries(raw)) if (READ.has(key)) kept[key] = field
  const sharedAt = typeof value.sharedAt === "number" && value.sharedAt > 0 ? value.sharedAt : 0
  const mission = safeMission({
    ...toMission({ ...kept, id: "shared", stage: "delivered", created_at: sharedAt }, ""),
    // Nothing on the page is at work, and nothing about the sharer's bot is known.
    busy: undefined,
    error: undefined,
    making: undefined,
  })
  if (!mission.outputs?.[sharedFormat(mission)])
    throw new ShareReadError("This share has nothing to show.")
  return { mission, sharedAt }
}
