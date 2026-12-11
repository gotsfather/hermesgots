/**
 * A picker's rows for a list of bots, under one heading per host once two hosts serve the device
 * (ADR 0251). A bot reads its own name; the heading says which host it lives on, so no row has to
 * carry a host beside it. A device with one host draws one list, as it always did.
 *
 * The rows themselves are the caller's: a pick of a bot in New session draws its face and a tick, the
 * Bubble's and the Charm's draw the same face in another size, and each passes what its own list says
 * through `optionOf`.
 */
import { Bot } from "@/components/bot"
import type { PickOption, PickSection } from "@/components/pick-surface"
import { botGroups } from "@/lib/bot-groups"
import { botsByLabel, labelOf } from "@/lib/bot-name"
import type { Profile } from "@/lib/db"

/** What a picker calls its one list when no heading splits it: a list of bots, and nothing else. */
export const BOTS = "Bots"

export function botSections(
  profiles: readonly Profile[],
  labels: Map<string, string>,
  optionOf: (bot: Profile) => PickOption,
): PickSection[] {
  return botGroups(botsByLabel(profiles, labels)).map((group) => ({
    label: group.headed ? group.label : BOTS,
    heading: group.headed ? group.label : undefined,
    options: group.bots.map(optionOf),
  }))
}

/** The row most picks of a bot draw: its face, then its own name. */
export function botOption(
  profile: Profile,
  labels: Map<string, string>,
  size = "size-8",
): PickOption {
  return {
    id: profile.id,
    label: labelOf(labels, profile),
    data: { "data-bot": profile.id },
    leading: <Bot id={profile.botId} className={`${size} shrink-0`} />,
  }
}
