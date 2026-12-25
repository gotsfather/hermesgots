import { click, find, until } from "./component-kit"

/** Open the phone launcher before testing the existing full-page controls. */
export async function openPlaceWriter() {
  await until(() => Boolean(find("[data-place-launcher]")), "compact place launcher")
  await click(find('[data-place-launcher] [data-slot="composer-field"]'))
  await until(() => Boolean(find('[role="dialog"]')), "place writer is open")
}
