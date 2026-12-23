/**
 * Appearance's Bots cards: whether the app shows one bot at a time, with Roster to switch, or every
 * bot's work in the same places, with no bot to switch.
 */
import { botById } from "./bots"
import { PickerCard } from "./appearance-settings"
import { CoinFace } from "./coin-face"

export type BotsMode = "solo" | "together"

export function BotsModePicker({
  mode,
  onPick,
}: {
  mode: BotsMode
  onPick: (mode: BotsMode) => void
}) {
  return (
    <section aria-label="Bots" className="flex flex-col gap-2">
      <h3 className="px-5 text-sm font-semibold text-muted-foreground">Bots</h3>
      <div className="grid grid-cols-3 gap-3">
        <PickerCard label="Solo" pressed={mode === "solo"} onPress={() => onPick("solo")}>
          <span
            aria-hidden
            className="flex size-full flex-col items-center gap-2 bg-background pt-2.5"
          >
            <CoinFace coin={botById("hermes")} size={30} cue={false} />
            <span className="h-1.5 w-3/5 rounded-full bg-muted" />
            <span className="h-1.5 w-2/5 rounded-full bg-muted" />
          </span>
        </PickerCard>
        <PickerCard
          label="Together"
          pressed={mode === "together"}
          onPress={() => onPick("together")}
        >
          <span
            aria-hidden
            className="flex size-full flex-col justify-center gap-1.5 bg-background px-3"
          >
            {["hermes", "scout", "courier"].map((id) => (
              <span key={id} className="flex items-center gap-2">
                <CoinFace coin={botById(id)} size={16} cue={false} />
                <span className="h-1.5 flex-1 rounded-full bg-muted" />
              </span>
            ))}
          </span>
        </PickerCard>
      </div>
    </section>
  )
}
