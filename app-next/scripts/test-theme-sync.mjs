/**
 * The theme choice's account document: the local record becomes one entry on this device's clock,
 * `mergeDocs` picks the newer side, adopting a pulled entry moves both the stored choice and the
 * root element, and a write another device beat is read again.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { THEME_DOCUMENT, THEME_RECORD, readThemeRecord, setThemeChoice } from "../src/lib/theme.ts"
import { syncThemeDocument } from "../src/lib/theme-sync.ts"

const memory = new Map()
globalThis.localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
  clear: () => memory.clear(),
  key: (index) => [...memory.keys()][index] ?? null,
  get length() {
    return memory.size
  },
}
globalThis.document = { documentElement: { dataset: {} } }

/** A fake account document store, recording every read and write by name. */
function fakeStore(initial, beat) {
  let remote = initial
  const reads = []
  const writes = []
  const store = {
    async read(name) {
      reads.push(name)
      return remote
    },
    async write(name, entries, etag) {
      writes.push({ name, entries, etag })
      if (beat && writes.length === 1) {
        remote = beat()
        return false
      }
      remote = { entries, etag: "e-next" }
      return true
    },
  }
  return { store, reads, writes, remote: () => remote }
}

test("the theme document is its own, apart from today's settings document", () => {
  assert.equal(THEME_DOCUMENT, "appearance")
  assert.equal(THEME_RECORD, "theme")
})

test("a newer account theme replaces this device's choice and an older one keeps it", async () => {
  memory.clear()
  const account = fakeStore({
    entries: { theme: { at: 2000, value: "catppuccin" } },
    etag: "e0",
  })
  await syncThemeDocument(account.store)
  assert.deepEqual(account.reads, ["appearance"])
  assert.deepEqual(account.writes, [], "the account's newer record needs no write")
  assert.deepEqual(readThemeRecord(), { value: "catppuccin", at: 2000 })
  assert.equal(globalThis.document.documentElement.dataset.theme, "catppuccin")

  // This device now picks AMOLED at a later clock: its record wins and writes to the account.
  setThemeChoice("amoled", 3000)
  await syncThemeDocument(account.store)
  assert.equal(account.writes.length, 1)
  assert.equal(account.writes[0].name, "appearance")
  assert.deepEqual(account.writes[0].entries, { theme: { at: 3000, value: "amoled" } })
  assert.equal(account.writes[0].etag, "e0")
  assert.deepEqual(readThemeRecord(), { value: "amoled", at: 3000 })
})

test("a write another device beat is read again before this device's choice lands", async () => {
  memory.clear()
  setThemeChoice("catppuccin", 3000)
  const account = fakeStore(
    { entries: { theme: { at: 1000, value: "amoled" } }, etag: "e1" },
    () => ({ entries: { theme: { at: 5000, value: "amoled" } }, etag: "e2" }),
  )
  await syncThemeDocument(account.store)
  assert.equal(account.reads.length, 2, "the beaten write is read again")
  assert.equal(account.writes.length, 1)
  assert.deepEqual(readThemeRecord(), { value: "amoled", at: 5000 })
  assert.equal(globalThis.document.documentElement.dataset.theme, "amoled")
})

test("a value this build does not know leaves the device's theme alone", async () => {
  memory.clear()
  setThemeChoice("catppuccin", 1000)
  const account = fakeStore({ entries: { theme: { at: 5000, value: "neon" } }, etag: "e3" })
  await syncThemeDocument(account.store)
  assert.equal(account.writes.length, 0)
  assert.deepEqual(readThemeRecord(), { value: "catppuccin", at: 1000 })
  assert.equal(globalThis.document.documentElement.dataset.theme, "catppuccin")
})
