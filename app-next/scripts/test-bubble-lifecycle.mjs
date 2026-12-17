/**
 * The Bubble's lifecycle wiring across the page, the plugin and the Android sources: the checks a
 * pure rule test cannot see, such as the manifest's service types and the boot receiver.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const manifest = read("android/app/src/main/AndroidManifest.xml")
const service = read("android/app/src/main/java/dev/hermesgots/BubbleService.kt")
const accessibility = read("android/app/src/main/java/dev/hermesgots/GotsAccessibilityService.kt")

test("the idle Bubble starts as specialUse and adds the microphone only from the foreground", () => {
  assert.match(manifest, /android:foregroundServiceType="specialUse\|microphone"/)
  assert.match(manifest, /PROPERTY_SPECIAL_USE_FGS_SUBTYPE/)
  assert.match(manifest, /FOREGROUND_SERVICE_SPECIAL_USE/)
  assert.match(service, /BubbleRules\.plan\(action\)/)
})

test("the setup asks Android for the battery exemption", () => {
  assert.match(manifest, /REQUEST_IGNORE_BATTERY_OPTIMIZATIONS/)
  const plugin = read("android/app/src/main/java/dev/hermesgots/BubblePlugin.kt")
  assert.match(plugin, /\.put\("battery", ignoringBatteryOptimizations\(\)\)/)
  assert.match(plugin, /fun openBattery\(call: PluginCall\)/)
})

test("a boot receiver and the app opening restore the Bubble", () => {
  assert.match(manifest, /android\.intent\.action\.BOOT_COMPLETED/)
  assert.match(manifest, /android\.intent\.action\.MY_PACKAGE_REPLACED/)
  assert.match(manifest, /BubbleBootReceiver/)
  assert.match(manifest, /RECEIVE_BOOT_COMPLETED/)
  const boot = read("android/app/src/main/java/dev/hermesgots/BubbleBootReceiver.kt")
  assert.match(boot, /BubbleRules\.restoresAtBoot\(/)
  assert.match(boot, /BubbleService\.boot\(context\)/)
  const plugin = read("android/app/src/main/java/dev/hermesgots/BubblePlugin.kt")
  assert.match(plugin, /fun ensure\(call: PluginCall\)/)
  assert.match(plugin, /BubbleRules\.reconciles\(/)
  assert.match(plugin, /\.put\("running"/)
  const bubble = read("src/lib/bubble.ts")
  assert.match(bubble, /export async function ensureBubble\(\)/)
  assert.match(bubble, /void ensureBubble\(\)/)
  assert.match(bubble, /onAppReturn\(\(\) => void ensureBubble\(\)\)/)
})

test("a take tapped after a boot start adds the microphone type", () => {
  assert.match(service, /BubbleRules\.takeNeedsMicrophone\(micReady\) && !addMicType\(\)/)
  assert.match(service, /Open Gots once to turn the microphone on\./)
})

test("a lost accessibility binding hides the mark without turning the Bubble off", () => {
  assert.match(accessibility, /BubbleService\.accessibility\(false\)/)
  assert.equal(/private fun quit\(\)/.test(service), false)
})
