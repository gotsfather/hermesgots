import { createRoot } from "react-dom/client"
import { BrowserRouter, Route, Routes } from "react-router"
import "@/index.css"
import { db } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { CanvasScreen, type CanvasStart } from "@/components/canvas-screen"
import { ShelfScreen, type ShelfStart } from "@/components/shelf-screen"
import { Screen } from "@/components/screen-story"
import { useParams } from "react-router"

const T = Date.now()
const row = (more: Record<string, unknown>) => ({
  id: "r1", type: "learn", input: "How do transformers work, from the basics?", title: "How transformers work",
  goal: "Understand attention well enough to explain it", format: "guide", audience: "Just me", depth: "overview",
  outline: ["The basics", "Attention", "Where it falls short"], source_kinds: ["docs", "articles"], stage: "delivered",
  error: null, formats: ["guide"], followups: [], suggestions: ["What is a KV cache?", "How does RoPE work?"],
  options: [], criteria: [], parts: [], terms: [], found: 12, claims: 38, written: 3,
  created_at: T - 3_600_000, updated_at: T - 3_000_000, ...more,
})
const sp = (text: string, ...cites: string[]) => ({ text, cites })
const LEDGER = {
  sources: [
    { id: "s1", title: "Attention Is All You Need", url: "https://arxiv.org/abs/1706.03762", kind: "papers" },
    { id: "s2", title: "The Illustrated Transformer", url: "https://jalammar.github.io/illustrated-transformer/", kind: "articles" },
  ],
  claims: [
    { id: "c1", text: "Self-attention relates every token to every other token.", source: "s1", snippet: "relating different positions of a single sequence", confidence: "supported" },
    { id: "c2", text: "Cost grows with the square of the sequence length.", source: "s2", snippet: "quadratic", confidence: "supported" },
    { id: "c3", text: "Positional encodings tell the model where each token sits.", source: "s1", snippet: "positional encodings", confidence: "uncertain" },
  ],
}
const LEARN = row({
  ledger: LEDGER, revisions: [{ number: 1, reason: "first", at: T - 3_000_000 }],
  diagnostics: { searches: 9, claims: 38, cap: 60, supported: 35, refused: 2, unreadable: 1 },
  outputs: { guide: { sections: [
    { title: "The basics", paragraphs: [[sp("A transformer reads a whole sentence at once. ", "c1"), sp("Self-attention lets each word look at every other word.", "c1")]] },
    { title: "Attention", paragraphs: [[sp("Each token scores every other token and mixes in what matters. ", "c1"), sp("That gets slow on long inputs, since the cost grows with the square of the length.", "c2")]] },
    { title: "Where it falls short", paragraphs: [[sp("Positions have to be added in by hand. ", "c3"), { text: "Most models now learn them instead.", flagged: true }]] },
  ] } },
})
const VERIFY = row({
  id: "r4", type: "verify", title: "Do LLMs memorise their training data?", input: "LLMs memorise their training data",
  restatement: "Large language models reproduce passages of their training data word for word.", parts: [{ id: "p1", text: "They reproduce passages word for word" }],
  ledger: { sources: LEDGER.sources, claims: [ { ...LEDGER.claims[0], lane: "for" }, { ...LEDGER.claims[1], lane: "against" } ] },
  outputs: { verdict: { verdict: { label: "partly_supported", why: "Large models can repeat rare passages word for word, but most of what they write isn’t copied.", parts: [{ part: "p1", for: ["c1"], against: ["c2"] }] }, change: ["A study of newer, larger models would settle how often it happens."] } },
  created_at: T - 9 * 86_400_000, updated_at: T - 9 * 86_400_000,
})
const BRIEF = row({ id: "r2", title: "A home server for local models", stage: "brief", formats: [], input: "What do I need to run a 70B model at home?", goal: "Pick hardware that runs a 70B model at a usable speed", created_at: T - 600_000 })
const COMPARE = row({ id: "r5", type: "compare", stage: "brief", title: "Postgres or SQLite for the app", input: "Postgres or SQLite?", goal: "Pick the database for a small sync service", options: [{ id: "o1", name: "Postgres" }, { id: "o2", name: "SQLite" }], criteria: [{ id: "k1", name: "Ease of running", weight: 4 }, { id: "k2", name: "Concurrent writes", weight: 3 }], created_at: T - 900_000 })
const SCOPE = row({ id: "r6", type: "visit", stage: "scope", title: "Three days in Lisbon", input: "Lisbon in May", source_kinds: ["official", "guides", "reviews"], visit: { place: { name: "Lisbon", region: "", country: "Portugal" }, covers: ["centre", "places", "food"], diets: ["vegetarian"], month: 5, plan: { centre: ["Alfama and Baixa", "Getting around"], places: ["Belém", "Sintra"], food: ["Pastéis de nata", "Vegetarian tascas"] }, day_trips: true }, created_at: T - 1_200_000 })
const READING = row({ id: "r3", title: "Rust or Go for a CLI", type: "compare", stage: "reading", found: 5, claims: 11, options: [{ id: "o1", name: "Rust" }, { id: "o2", name: "Go" }], criteria: [{ id: "k1", name: "Speed", weight: 3 }, { id: "k2", name: "Learning", weight: 3 }], ledger: LEDGER, created_at: T - 300_000 })
const FAILED = row({ id: "r7", title: "History of the transistor", stage: "reading", error: "The search provider refused every query.", found: 4, claims: 9, created_at: T - 7_200_000 })
const ALL = [LEARN, VERIFY, BRIEF, COMPARE, SCOPE, READING, FAILED]
const strip = ({ ledger: _l, outputs: _o, revisions: _r, diagnostics: _d, ...m }: Record<string, unknown>) => m

const CV = (more: Record<string, unknown>) => ({ id: "c1", title: "Plant log", session_id: "s1", chat_id: "", version: 4, pinned: false, archived: false, vault: false, mark: "leaf", builds: true, foreign: false, at: T - 25 * 60_000, docs_at: 0, has_widget: true, widget: { sizes: ["2x2", "4x2"], default_size: "4x2", refresh_minutes: 30 }, ...more })
const CANVASES = [
  CV({}),
  CV({ id: "c2", title: "Run tracker", mark: "chart", has_widget: false, widget: null, at: T - 3 * 3_600_000, build: { id: "b9", phase: "waiting", plan: "Add a weekly distance chart under the list, with this week next to last week.", requests: ["Show my weekly distance as a chart"] } }),
  CV({ id: "c3", title: "Groceries", mark: "cart", has_widget: true, widget: { sizes: ["2x2"], default_size: "2x2", refresh_minutes: 0 }, at: T - 26 * 3_600_000 }),
  CV({ id: "c4", title: "Trip budget", mark: "wallet", has_widget: false, widget: null, at: T - 4 * 86_400_000, build: { id: "b7", phase: "building", activity: "Drawing the totals", requests: ["Split costs by person"] } }),
  CV({ id: "c5", title: "Old habits", mark: "check", has_widget: false, widget: null, archived: true, at: T - 30 * 86_400_000 }),
]
const PAGE_HTML = `<!doctype html><html><head><title>Plant log</title></head><body><div class="p-5 font-sans"><h1 class="text-2xl font-semibold">Plant log</h1><p class="text-sm text-gray-500 mt-1">Water when the soil is dry two knuckles down.</p><ul class="mt-4 divide-y rounded-xl border">${["Monstera|2 days ago|bg-green-100", "Fiddle leaf fig|Today|bg-amber-100", "Pothos|5 days ago|bg-red-100"].map((r) => { const [n, w, c] = r.split("|"); return `<li class="flex items-center justify-between p-3"><span class="font-medium">${n}</span><span class="text-xs px-2 py-1 rounded-full ${c}">${w}</span></li>` }).join("")}</ul></div></body></html>`
const BUILDS = [
  { id: "b4", phase: "published", requests: ["Add a watered today button"], summary: "Added a Watered today button to each plant", flag: "passing", version: 4, at: T - 25 * 60_000 },
  { id: "b3", phase: "published", requests: [], version: 3, restored_from: 1, at: T - 2 * 86_400_000 },
  { id: "b2", phase: "published", requests: ["Sort by thirstiest"], summary: "Sorted plants by days since watering", flag: "unchecked", version: 2, at: T - 3 * 86_400_000 },
  { id: "b1", phase: "published", requests: ["A log of my plants"], summary: "Made the plant log", flag: "passing", version: 1, at: T - 5 * 86_400_000 },
]

const SI = (o: Record<string, unknown>) => ({ id: "a1", bot: "default", saved_by: "you", how: "share", kind: "read", url: "https://inkandswitch.com/local-first", file_name: null, source: "inkandswitch.com", title: "Local-first software", why: "For the sync rewrite", take: "Keep your data on your device and sync when you can. The cloud is a bonus.", summary: "An essay on apps that work offline first and sync through CRDTs, so no server owns your data.", points: ["Your data lives on your device", "CRDTs merge edits without a server", "Sync is a bonus, not a need"], tags: ["sync", "crdt"], note: null, minutes: 25, state: "ready", step: null, error: null, done: false, later_until: null, unread: true, session_id: null, created_at: T - 3 * 86_400_000, updated_at: T, parts: 2, ...o })
const SHELF = [
  SI({ id: "b1", title: "Agent tool design", url: "https://anthropic.com/engineering/tools", source: "anthropic.com", state: "reading", step: "summarising", created_at: T - 2 * 60_000, parts: 0, take: "", summary: "", points: [] }),
  SI({ id: "x1", title: "Why we left the cloud", url: "https://medium.com/@ops/left-cloud", source: "medium.com", state: "failed", error: "The page asked for a sign-in.", bot: "scribe", saved_by: "bot", created_at: T - 3 * 3_600_000, parts: 0, take: "", summary: "", points: [] }),
  SI({}),
  SI({ id: "v1", kind: "watch", title: "Building a sync engine", url: "https://youtube.com/watch?v=x", source: "youtube.com", minutes: 48, bot: "scribe", saved_by: "bot", why: "", note: "Read from the page. The video itself wasn’t heard.", created_at: T - 5 * 86_400_000 }),
  SI({ id: "n1", kind: "notes", title: "Plugin hooks, what we decided", url: null, source: "From a chat", minutes: 4, unread: false, session_id: "s1", how: "chat", created_at: T - 6 * 86_400_000 }),
  SI({ id: "d1", title: "Capacitor 8 migration guide", url: null, file_name: "capacitor-8.pdf", source: "PDF", minutes: 18, how: "upload", created_at: T - 9 * 86_400_000 }),
]
const SHELF_DETAIL = { ...SHELF[2], parts: [{ n: 0, title: "CRDTs as a foundation", minutes: 12 }, { n: 1, title: "How syncing works", minutes: 13 }], used: [{ session_id: "s1", bot: "default", at: T - 86_400_000 }] }

const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const at = url.indexOf("/api/plugins/gots")
  if (at < 0 && !url.includes(".invalid")) return realFetch(input, init)
  const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
  if (path === "/info") return new Response(JSON.stringify({ features: ["canvas", "canvas_builds", "canvas_versions", "canvas_widgets", "canvas_gallery", "canvas_transfer", "canvas_vault", "canvas_mark", "research", "research_compare", "research_verify", "research_visit", "research_literature", "research_followup", "research_rewrite", "shelf", "shelf_ask"], research: { ready: true, writers: { model: true } } }))
  if (path === "/canvases") return new Response(JSON.stringify({ canvases: CANVASES }))
  const cv = CANVASES.find((c) => path.startsWith(`/canvases/${c.id}`))
  if (cv && path.endsWith("/builds")) return new Response(JSON.stringify({ builds: cv.id === "c1" ? BUILDS : [] }))
  if (cv && path.includes("/widget")) return new Response(Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (ch) => ch.charCodeAt(0)), { headers: { "content-type": "image/png" } })
  if (cv) return new Response(JSON.stringify({ canvas: { ...cv, html: cv.id === "c2" ? PAGE_HTML.replace("</head>", "<script data-canvas-lib=\"chart\"></script></head>") : PAGE_HTML, tools: [], grants: [], can_undo: true, kept_from: 1 } }))
  if (path === "/research") return new Response(JSON.stringify({ missions: ALL.map(strip), unavailable: "" }))
  const one = ALL.find((m) => path === `/research/${m.id}`)
  if (one) return new Response(JSON.stringify({ mission: one }))
  if (path === "/shelf") return new Response(JSON.stringify({ items: SHELF, unavailable: null }))
  if (path === "/shelf/ask") return new Response(JSON.stringify({ ask: { id: "q1", question: "What did I save on sync?", state: "asking", answer: null, error: null } }))
  if (path === "/shelf/asks/q1") return new Response(JSON.stringify({ ask: { id: "q1", question: "What did I save on sync?", state: "ready", answer: { text: "Two ways to sync. The local-first essay keeps data on your device and merges with CRDTs; the sync engine talk shows the same idea with a server in the middle.", used: [{ id: "a1", title: "Local-first software", kind: "read", source: "inkandswitch.com", part: 1 }, { id: "v1", title: "Building a sync engine", kind: "watch", source: "youtube.com", part: null }], searched: 6 }, error: null } }))
  if (path === "/shelf/a1") return new Response(JSON.stringify({ item: SHELF_DETAIL }))
  const si = SHELF.find((x) => path === `/shelf/${x.id}`)
  if (si) return new Response(JSON.stringify({ item: { ...si, parts: [] } }))
  if (path.startsWith("/chats")) return new Response(JSON.stringify({ chats: {} }))
  return new Promise(() => undefined)
}) as typeof fetch

function ShelfBoard() {
  const { start } = useParams()
  return <Screen><ShelfScreen start={start as ShelfStart} /></Screen>
}

function Board() {
  const { start } = useParams()
  return <Screen><CanvasScreen start={start as CanvasStart} /></Screen>
}

if (!location.search.includes("noboard")) localStorage.setItem("gots-next:canvas-board", JSON.stringify([{ bot: "p1", id: "c1", size: "4x2" }, { bot: "p1", id: "c3", size: "2x2" }]))
await db.profiles.put({ id: "p1", name: "Hermes", baseUrl: "https://home.invalid/v1", apiKey: "k", model: "", botId: "p1", createdAt: 1, updatedAt: 1 })
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Routes>
      <Route path="/board/:start" element={<Board />} />
      <Route path="/shelfboard/:start" element={<ShelfBoard />} />
      <Route path="/bot/:botId/*" element={<BotHubScreen />} />
    </Routes>
  </BrowserRouter>,
)
