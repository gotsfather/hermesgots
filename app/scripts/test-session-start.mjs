/**
 * The folders a Code session was started in reach its first workspace call, and never a later one.
 *
 * `startReposOf` is the rule the call is shaped by, and the wire under it is stubbed so the body the
 * plugin receives is read as it was sent: the chosen paths while the host has made no worktree, and
 * none once it has, since the trees it made are the session's set from then on.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import test from "node:test"

import { startReposOf } from "../src/lib/session-start.ts"

// The client speaks the app's own aliases (`@/lib/...`): a unit test is given the app's resolver, the
// one the component tier gives a screen, and nothing else of that environment.
register("./component-loader.mjs", import.meta.url)
const { ensureWorkspace } = await import("../src/lib/hermes.ts")

const tree = {
  branch: "gots/one",
  repos: [{ name: "acme/site", branch: "gots/one" }],
  instructions: "",
}

test("the chosen folders are asked for until the host has made a tree, and never after", () => {
  const chosen = ["/work/site", "/work/api"]
  assert.deepEqual(startReposOf({ startRepos: chosen }), chosen, "a session that chose its folders")
  assert.equal(
    startReposOf({ startRepos: chosen, worktree: tree }),
    undefined,
    "and once a worktree exists the host's own record answers",
  )
  assert.equal(startReposOf({}), undefined, "a session that never chose asks for nothing")
})

/** The bot's host as this app holds it, and the answer its workspace call gets. */
const HOST = { baseUrl: "https://bot.example:8642/v1", apiKey: "k" }
const ANSWER = {
  workspace: {
    session_id: "gots-1",
    project_id: "proj",
    branch: "gots/one",
    repos: [{ name: "acme/site", branch: "gots/one" }],
    mode: "accept_edits",
  },
}

/** The body one workspace call posted, with the host answering `ANSWER`. */
async function posted(options) {
  const asked = []
  globalThis.fetch = async (input, init) => {
    asked.push(JSON.parse(String(init.body)))
    return new Response(JSON.stringify(ANSWER), { status: 200 })
  }
  await ensureWorkspace(HOST, "gots-1", {
    projectId: "proj",
    task: "go",
    mode: "accept_edits",
    ...options,
  })
  return asked[0]
}

test("the call carries the chosen folders while they are the session's set", async () => {
  const body = await posted({ repos: ["/work/site", "/work/api"] })
  assert.deepEqual(body.repos, ["/work/site", "/work/api"])
})

test("the call carries no `repos` key when the host already holds the set", async () => {
  for (const repos of [undefined, []]) {
    const body = await posted({ repos })
    const why = repos === undefined ? "a later call" : "an empty choice"
    assert.ok(!("repos" in body), `${why} sends no repos key`)
  }
})
