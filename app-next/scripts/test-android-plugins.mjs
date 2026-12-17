/**
 * Every Capacitor plugin in the Android app is registered in MainActivity: without that line
 * Capacitor never puts the plugin on the bridge, so the page's calls fail as if the phone could not
 * do it at all.
 */
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import test from "node:test"

const PLUGINS = new URL("../android/app/src/main/java/dev/hermesgots/", import.meta.url)
const MAIN = new URL(
  "../android/app/src/main/java/dev/hermesgots/MainActivity.java",
  import.meta.url,
)

test("every local Capacitor plugin is registered in MainActivity", () => {
  const registered = readFileSync(MAIN, "utf8")
  const plugins = readdirSync(PLUGINS).filter((name) => {
    if (!/\.(kt|java)$/.test(name)) return false
    return readFileSync(new URL(name, PLUGINS), "utf8").includes("@CapacitorPlugin")
  })
  assert.ok(plugins.length > 0, "the app has local plugins")
  for (const file of plugins) {
    const className = file.replace(/\.(kt|java)$/, "")
    assert.match(
      registered,
      new RegExp(`registerPlugin\\(${className}\\.class\\)`),
      `${className} must be registered in MainActivity so the page can reach it`,
    )
  }
})
