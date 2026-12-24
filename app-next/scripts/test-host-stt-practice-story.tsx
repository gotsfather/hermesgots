import assert from "node:assert/strict"
import test from "node:test"
import { HostSttPracticePreview } from "@/components/host-stt-practice-preview"
import { DeviceProvider, type Device } from "@/components/responsive"
import { click, find, mount } from "./component-kit"

const tip = () => find("[data-setup-tip]")?.textContent ?? ""
const field = () => find("form textarea") as HTMLTextAreaElement
const done = () =>
  Array.from(document.querySelectorAll("[data-setup-tip] button")).find(
    (button) => button.textContent === "Done",
  ) ?? null

for (const device of ["phone", "tablet", "desktop"] as Device[]) {
  test(`Host STT practice Storybook walks the actual composer controls on ${device}`, async () => {
    await mount(
      <DeviceProvider device={device}>
        <HostSttPracticePreview start="mic" />
      </DeviceProvider>,
      async () => {
        assert.match(tip(), /Try dictation/)
        assert.equal(field().value, "")
        await click(find('[data-setup-anchor="host-stt-mic"]'))
        assert.match(tip(), /Stop when you’re done/)
        await click(find('[data-setup-anchor="host-stt-stop"]'))
        assert.equal(field().value, "Help me plan my day.")
        assert.match(tip(), /You’ve dictated a draft/)
        await click(done())
        assert.equal(tip(), "")
        assert.equal(field().value, "Help me plan my day.")
      },
    )
    await mount(
      <DeviceProvider device={device}>
        <HostSttPracticePreview start="failed" />
      </DeviceProvider>,
      async () => {
        assert.match(tip(), /Try again/)
        const retry =
          Array.from(document.querySelectorAll("button")).find(
            (button) => button.textContent?.trim() === "Retry",
          ) ?? null
        await click(retry)
        assert.match(tip(), /You’ve dictated a draft/)
        assert.equal(field().value, "Help me plan my day.")
      },
    )
  })
}
