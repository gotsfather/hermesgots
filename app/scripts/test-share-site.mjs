// Which share site a running app links to: the candidate's own staging page from the candidate, the
// configured one everywhere else, since the two run the same build.
import assert from "node:assert/strict"
import test from "node:test"

import { CANDIDATE_SHARE_SITE, shareSiteFor } from "../src/lib/share-site.ts"

test("the candidate links to the share site's candidate, and production to its own", () => {
  assert.equal(shareSiteFor("https://candidate--hermesgots.netlify.app"), CANDIDATE_SHARE_SITE)
  assert.equal(shareSiteFor("https://app.hermesgots.dev"), "https://share.hermesgots.dev")
  assert.equal(shareSiteFor("https://localhost"), "https://share.hermesgots.dev")
})

test("either address can be configured, and a bad app address falls to production's", () => {
  assert.equal(
    shareSiteFor("https://candidate--x.netlify.app", undefined, "https://stage.example/"),
    "https://stage.example",
  )
  assert.equal(shareSiteFor("https://app.example", "https://s.example/"), "https://s.example")
  assert.equal(shareSiteFor(""), "https://share.hermesgots.dev")
})
