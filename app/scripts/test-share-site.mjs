// Which share site a link is built on: production's, or the deploy's own staging page when its
// `share` function answers that it isn't published. The address the app is served at decides
// nothing, so a candidate reached at its deploy's own permalink still links its staging page.
import assert from "node:assert/strict"
import test from "node:test"

import { shareSiteFor } from "../src/lib/share-site.ts"

test("a published deploy links production's share site, and an unpublished one its staging page", () => {
  const stage = "https://candidate--share.example"
  assert.equal(shareSiteFor(true, undefined, stage), "https://share.hermesgots.dev")
  assert.equal(shareSiteFor(false, undefined, stage), stage)
})

test("each address can be configured, and a trailing slash is dropped", () => {
  assert.equal(shareSiteFor(true, "https://s.example/"), "https://s.example")
  assert.equal(
    shareSiteFor(false, "https://s.example", "https://stage.example/"),
    "https://stage.example",
  )
})

test("a build with no staging address can only name production's, where its links don't open", () => {
  assert.equal(shareSiteFor(false), "https://share.hermesgots.dev")
  assert.equal(shareSiteFor(false, "https://s.example"), "https://s.example")
})
