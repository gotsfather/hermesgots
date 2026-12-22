import { db, type Profile } from "@/lib/db"

// The perf bench's fixture: one bot with two chats and a code session, each with a transcript of
// whole turns (tool calls, a todo, a reply with a list and a code block), and a host that answers
// from memory after `?delay=` ms. The same records every run, so startup, a chat's opening, typing
// and repeated visits are compared like for like.
const now = Date.UTC(2026, 11, 22, 12, 0, 0)
const sec = now / 1000
const profiles: Profile[] = [
  {
    id: "p1",
    name: "Hermes",
    baseUrl: "https://perf.invalid/v1",
    apiKey: "perf",
    model: "",
    botId: "p1",
    createdAt: 1,
    updatedAt: 1,
  },
]
await db.settings.put({ key: "setupDone", value: true })
await db.profiles.bulkPut(profiles)
await db.conversations.clear()
const chat = (
  id: string,
  title: string,
  minutesAgo: number,
  lastLine: string,
  projectId?: string,
) => ({
  id,
  profileId: "p1",
  hermesSessionId: `s-${id}`,
  title,
  createdAt: now - 864e5,
  updatedAt: now - minutesAgo * 6e4,
  changedAt: now - minutesAgo * 6e4,
  lastLine,
  ...(projectId ? { projectId } : {}),
})
await db.conversations.bulkPut([
  chat("chat-a", "Plan the weekend trip", 1, "Here's a plan."),
  chat("code-a", "Fix the login redirect", 2, "Done, PR opened.", "proj-1"),
  chat("chat-b", "Summarise the paper", 3, "Summary below."),
])

let n = 1000
const row = (session: string, role: string, extra: Record<string, unknown>) => ({
  id: n++,
  session_id: session,
  role,
  content: "",
  tool_call_id: null,
  tool_calls: null,
  tool_name: null,
  timestamp: sec - 3600 + n,
  token_count: null,
  finish_reason: null,
  reasoning: null,
  ...extra,
})
const call = (session: string, id: string, name: string, args: unknown, output: unknown) => [
  row(session, "assistant", {
    tool_calls: [
      { id, call_id: id, type: "function", function: { name, arguments: JSON.stringify(args) } },
    ],
  }),
  row(session, "tool", { content: JSON.stringify(output), tool_call_id: id, tool_name: name }),
]
function turns(session: string, count: number, code: boolean) {
  const out: unknown[] = []
  for (let t = 0; t < count; t++) {
    out.push(
      row(session, "user", {
        content: `Request number ${t + 1}: please look at the thing and change it so it works.`,
      }),
    )
    if (code && t === count - 1) {
      const todos = [
        { id: "1", content: "Find the redirect", status: "completed" },
        { id: "2", content: "Fix the guard", status: "completed" },
        { id: "3", content: "Run the tests", status: "in_progress" },
      ]
      out.push(...call(session, `todo_${session}_${t}`, "todo", { todos }, { todos }))
    }
    for (let c = 0; c < (code ? 4 : 2); c++) {
      const name = ["read_file", "terminal", "patch", "search_files"][c % 4]
      const args =
        name === "terminal"
          ? { command: "pnpm test" }
          : name === "patch"
            ? { path: `src/app${t}.ts`, old_string: "a", new_string: "b" }
            : { path: "src/app.ts", pattern: "login" }
      const output =
        name === "patch"
          ? { success: true, diff: `--- a/src/app${t}.ts\n+++ b/src/app${t}.ts\n-old\n+new\n+more` }
          : { output: "ok ".repeat(40) }
      out.push(...call(session, `call_${session}_${t}_${c}`, name, args, output))
    }
    out.push(
      row(session, "assistant", {
        content: `Here is the answer for request ${t + 1}.\n\n- One point that matters\n- Another point\n\n\`\`\`ts\nconst x = ${t}\n\`\`\`\n\nThat should do it.`,
        finish_reason: "stop",
      }),
    )
  }
  return out
}
const transcripts: Record<string, unknown[]> = {
  "s-chat-a": turns("s-chat-a", 6, false),
  "s-code-a": turns("s-code-a", 6, true),
  "s-chat-b": turns("s-chat-b", 3, false),
}

const params = new URLSearchParams(location.search)
const DELAY = Number(params.get("delay") ?? 50)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = new URL(String(input instanceof Request ? input.url : input), location.origin)
  const path = url.pathname
  const messages = path.match(/\/api\/sessions\/([^/]+)\/messages$/)
  if (messages) {
    await sleep(DELAY)
    const rows = (transcripts[decodeURIComponent(messages[1])] ?? []).slice().reverse()
    const limit = Number(url.searchParams.get("limit") ?? 50)
    const offset = Number(url.searchParams.get("offset") ?? 0)
    return json({ object: "list", data: rows.slice(offset, offset + limit).reverse() })
  }
  await sleep(DELAY / 2)
  if (path.endsWith("/health")) return json({ ok: true, version: "perf" })
  if (path.endsWith("/info"))
    return json({ features: ["sessions", "projects", "library", "prs_batch"] })
  if (path.endsWith("/runs/live")) return json({ runs: [], waiting: [], live: [] })
  if (path.includes("/projects"))
    return json({ projects: [{ id: "proj-1", name: "webapp", repos: [] }] })
  if (path.includes("/api/plugins/gots")) return json({})
  return json({}, 404)
}) as typeof fetch

history.replaceState({}, "", params.get("path") ?? "/bot/p1/threads")
await import("@/main")
