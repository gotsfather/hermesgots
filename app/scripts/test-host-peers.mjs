/**
 * Host-level Hermes peer mesh rules: URL normalization and deduplicating bots on the same
 * physical host into one LinkedHost entry with unique peer slugs.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { distinctHosts, hostOriginUrl } from "../src/lib/host-peers-pure.ts"

test("hostOriginUrl strips /v1, /p/<profile>, and trailing slashes", () => {
  assert.equal(hostOriginUrl("https://mac.tail.ts.net:8642/v1"), "https://mac.tail.ts.net:8642")
  assert.equal(
    hostOriginUrl("https://mac.tail.ts.net:8642/p/reviewer/v1/"),
    "https://mac.tail.ts.net:8642",
  )
  assert.equal(hostOriginUrl("http://127.0.0.1:8642/p/work"), "http://127.0.0.1:8642")
  assert.equal(hostOriginUrl("  https://box.local/// "), "https://box.local")
})

test("distinctHosts deduplicates bots on the same host and prefers the launch profile", () => {
  const hosts = distinctHosts([
    {
      name: "Reviewer",
      baseUrl: "https://mac.tail.ts.net:8642/p/reviewer/v1",
      apiKey: "rev-key",
      hostId: "host-mac",
    },
    {
      name: "Main",
      baseUrl: "https://mac.tail.ts.net:8642/v1",
      apiKey: "main-key",
      hostId: "host-mac",
    },
    {
      name: "Linux Box",
      baseUrl: "https://linux.tail.ts.net:8642/v1",
      apiKey: "linux-key",
      hostId: "host-linux",
    },
    {
      name: "Disabled Bot",
      baseUrl: "https://old.tail.ts.net:8642/v1",
      apiKey: "old-key",
      disabled: true,
    },
  ])

  assert.equal(hosts.length, 2)
  assert.equal(hosts[0].label, "linux.tail.ts.net")
  assert.equal(hosts[0].slug, "linux.tail.ts.net")
  assert.equal(hosts[0].botCount, 1)

  assert.equal(hosts[1].label, "mac.tail.ts.net")
  assert.equal(hosts[1].slug, "mac.tail.ts.net")
  assert.equal(hosts[1].botCount, 2)
  assert.equal(hosts[1].config.apiKey, "main-key")
  assert.equal(hosts[1].url, "https://mac.tail.ts.net:8642")
})

test("distinctHosts disambiguates colliding slugs when two hosts share a hostname on different ports", () => {
  const hosts = distinctHosts([
    { name: "Local A", baseUrl: "http://127.0.0.1:8642/v1", apiKey: "a" },
    { name: "Local B", baseUrl: "http://127.0.0.1:8643/v1", apiKey: "b" },
  ])

  assert.equal(hosts.length, 2)
  const slugs = new Set(hosts.map((h) => h.slug))
  assert.equal(slugs.size, 2)
  assert.ok(slugs.has("127.0.0.1"))
  assert.ok(slugs.has("127.0.0.1-2"))
})
