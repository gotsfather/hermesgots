/**
 * Live host-detail wiring (`HostDetailPlace` and `SettingsPage` host routing):
 * - hides Hermes peers and External agents on an older plugin whose `/info` doesn't advertise them,
 * - merges outbound external agents with inbound MCP tokens into one row,
 * - toggles a Hermes peer optimistically and rolls back when the host refuses the write,
 * - revokes both outbound and inbound records when deleting a two-way external agent,
 * - keeps host selection URL-driven in `SettingsPage` so Back and reload agree (ADR 0280).
 */
import assert from "node:assert/strict"
import test from "node:test"

import { db, type Profile } from "@/lib/db"
import type { LinkedHostSummary } from "@/lib/linked-hosts"
import { HostDetailPlace } from "@/screens/host-detail-place"
import { SettingsPage } from "@/screens/settings-place"
import { click, find, mount, settle } from "./component-kit"

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>): () => void {
  const original = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
    return handler(url, init)
  }) as typeof fetch
  return () => {
    globalThis.fetch = original
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

function makeBot(host: string, id = "b1", name = "Hermes"): Profile {
  const now = Date.now()
  return {
    id,
    name,
    baseUrl: `${host}/v1`,
    apiKey: "test-key",
    hermesProfile: "default",
    createdAt: now,
    updatedAt: now,
  }
}

function makeHost(host: string): LinkedHostSummary {
  return { url: host, bots: [makeBot(host)] }
}

test("an older plugin hides Hermes peers and External agents and never asks their routes", async () => {
  const host = "https://old-host.example.test:8642"
  const calls: string[] = []
  const restore = stubFetch(async (url) => {
    calls.push(url)
    if (url.endsWith("/info")) return json({ features: [] })
    return json({ error: "unexpected" }, 404)
  })
  try {
    await mount(<HostDetailPlace host={makeHost(host)} onBack={() => undefined} />, async () => {
      await settle()
      await settle()
      assert.ok(document.body.textContent?.includes("Bots on this host"))
      assert.ok(!document.body.textContent?.includes("Hermes peers"))
      assert.ok(!document.body.textContent?.includes("External agents"))
      assert.deepEqual(
        calls.filter((u) => !u.endsWith("/info")),
        [],
        "no peer or external-agent routes are called when features are absent",
      )
    })
  } finally {
    restore()
  }
})

test("a full plugin merges outbound and inbound agents, toggles peers with rollback, and revokes on delete", async () => {
  const host = "https://full-host.example.test:8642"
  const calls: { method: string; url: string; body?: string }[] = []
  let failPeerToggle = true

  const restore = stubFetch(async (url, init) => {
    const method = (init?.method ?? "GET").toUpperCase()
    const body = typeof init?.body === "string" ? init.body : undefined
    calls.push({ method, url, body })

    if (url.endsWith("/info")) {
      return json({ features: ["hermes_peers", "external_agents", "mcp_bridge", "agent_roster"] })
    }
    if (url.endsWith("/peers") && method === "GET") {
      return json({
        peers: [{ name: "mac-mini", url: "https://mac-mini.ts.net:8642", key_set: true, enabled: true }],
      })
    }
    if (url.endsWith("/peers") && method === "POST") {
      if (failPeerToggle) return json({ error: { message: "disk full" } }, 500)
      const parsed = JSON.parse(body ?? "{}") as { name: string; url: string; enabled?: boolean }
      return json({
        peer: { name: parsed.name, url: parsed.url, key_set: true, enabled: parsed.enabled !== false },
      })
    }
    if (url.endsWith("/external-agents") && method === "GET") {
      return json({
        agents: [
          {
            id: "claude",
            name: "Claude",
            kind: "anthropic",
            url: "https://api.anthropic.com/v1/messages",
            api_key_env: "ANTHROPIC_API_KEY",
            model: "claude-sonnet-4-5",
            enabled: true,
          },
        ],
      })
    }
    if (url.endsWith("/peers/mcp/tokens") && method === "GET") {
      return json({ peers: [{ id: "claude", name: "Claude", created_at: 1 }] })
    }
    if (url.endsWith("/external-agents/claude") && method === "DELETE") {
      return json({ object: "gots.external_agent.deleted", id: "claude" })
    }
    if (url.endsWith("/peers/mcp/tokens/claude") && method === "DELETE") {
      return json({ object: "gots.mcp_bridge.peer.revoked", id: "claude" })
    }
    return json({}, 404)
  })

  try {
    await mount(<HostDetailPlace host={makeHost(host)} onBack={() => undefined} />, async () => {
      await settle()
      await settle()
      assert.ok(document.body.textContent?.includes("mac-mini"))
      assert.ok(document.body.textContent?.includes("Claude"))
      assert.ok(document.body.textContent?.includes("Two-way"))

      // Toggle peer off while host refuses -> rolls back to checked.
      const toggle = find('[role="switch"][aria-label="Enable mac-mini"]')
      assert.ok(toggle, "peer switch is rendered")
      assert.equal(toggle.getAttribute("aria-checked"), "true")
      await click(toggle)
      await settle()
      assert.equal(
        toggle.getAttribute("aria-checked"),
        "true",
        "failed toggle rolls back to true",
      )

      // Retry toggle when host accepts -> stays off.
      failPeerToggle = false
      await click(toggle)
      await settle()
      assert.equal(toggle.getAttribute("aria-checked"), "false")

      // Open Claude -> Delete -> AskOnce Delete revokes both outbound and inbound.
      const claudeBtn = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Claude"),
      )
      assert.ok(claudeBtn, "Claude row is clickable")
      await click(claudeBtn)
      await settle()

      const delBtn = find('button[aria-label="Delete Claude"]')
      assert.ok(delBtn, "header Delete button is rendered")
      await click(delBtn)
      await settle()

      const confirmDel = [...document.querySelectorAll("button")].find(
        (b) => b.textContent?.trim() === "Delete",
      )
      assert.ok(confirmDel, "AskOnce Delete button is rendered")
      await click(confirmDel)
      await settle()

      assert.ok(
        calls.some((c) => c.method === "DELETE" && c.url.endsWith("/external-agents/claude")),
        "deleted outbound agent",
      )
      assert.ok(
        calls.some((c) => c.method === "DELETE" && c.url.endsWith("/peers/mcp/tokens/claude")),
        "revoked inbound MCP token",
      )
    })
  } finally {
    restore()
  }
})

test("SettingsPage renders HostDetailPlace from hostUrl and delegates Back to the router", async () => {
  const host = "https://routed-host.example.test:8642"
  await db.profiles.clear()
  await db.profiles.put(makeBot(host, "routed-1", "Hermes"))
  const restore = stubFetch(async (url) => {
    if (url.endsWith("/info")) return json({ features: [] })
    return json({}, 404)
  })
  let backed = 0
  try {
    await mount(
      <SettingsPage
        section="hosts"
        hostUrl={host}
        onOpen={() => undefined}
        onBack={() => {
          backed += 1
        }}
      />,
      async () => {
        await settle()
        await settle()
        assert.ok(document.body.textContent?.includes("routed-host.example.test"))
        const backBtn = find('button[aria-label="Back"]')
        assert.ok(backBtn, "host page Back button is drawn")
        await click(backBtn)
        assert.equal(backed, 1, "Back delegates to router onBack instead of mutating local state")
      },
    )
  } finally {
    restore()
    await db.profiles.clear()
  }
})
