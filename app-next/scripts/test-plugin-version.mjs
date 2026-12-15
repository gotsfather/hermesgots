import assert from "node:assert/strict"
import test from "node:test"

import { MIN_PLUGIN_VERSION, pluginOutdated } from "../src/lib/plugin-version.ts"
import { compareVersions, versionParts } from "../src/lib/version-compare.ts"

test("versions compare by their numbers, and a prerelease sits below its release", () => {
  assert.deepEqual(versionParts("v1.2.3-beta.1"), [1, 2, 3])
  assert.equal(versionParts("1.2"), null)
  assert.equal(versionParts("1.2.3.4"), null)
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1)
  assert.equal(compareVersions("0.141.0", "0.141.0"), 0)
  assert.equal(compareVersions("0.141.0-beta", "0.141.0"), -1)
  assert.equal(compareVersions("1.0.0-alpha.2", "1.0.0-alpha.10"), -1)
  assert.equal(compareVersions("1.0.0-alpha", "1.0.0-1"), 1)
  assert.equal(compareVersions("1.0.0-alpha", "1.0.0-alpha.1"), -1)
  assert.equal(compareVersions("nope", "1.0.0"), null)
})

test("a plugin below the floor is out of date; a prerelease of the floor, or an unknown one, isn't", () => {
  assert.equal(pluginOutdated("0.140.9"), true)
  assert.equal(pluginOutdated(MIN_PLUGIN_VERSION), false)
  assert.equal(pluginOutdated(`${MIN_PLUGIN_VERSION}-rc.1`), false)
  assert.equal(pluginOutdated("0.200.0"), false)
  assert.equal(pluginOutdated(undefined), false)
  assert.equal(pluginOutdated("dev"), false)
})
