/** The independent native guide's Storybook fixture uses the real settings and picker controls. */
import assert from "node:assert/strict"
import test from "node:test"
import { AIDictationSetupPreview } from "@/components/ai-dictation-setup-preview"
import { Screen } from "@/components/screen-story"
import { find, mount } from "./component-kit"

test("all ten native guide moments draw their actual controls", async () => {
  for (const start of [
    "intro",
    "model",
    "picker",
    "downloading",
    "downloaded",
    "try",
    "practice",
    "heard",
    "done",
    "failed",
  ] as const) {
    await mount(
      <Screen>
        <AIDictationSetupPreview start={start} />
      </Screen>,
      async () => {
        assert.ok(find('[role="switch"][aria-label="AI Dictation"]'), start)
        assert.ok(find("[data-setup-tip]"), start)
        assert.equal(find("[data-host-stt-tip]"), null)
        if (start === "picker") assert.ok(find('[data-setup-anchor="ai-dictation-picker"]'))
        if (start === "practice" || start === "heard")
          assert.ok(find('[aria-label="Record practice take"]'))
      },
    )
  }
})
