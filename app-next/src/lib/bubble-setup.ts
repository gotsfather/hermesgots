/**
 * What the Bubble needs from the phone, and the order the app asks for it: the three Android
 * grants (microphone, draw over other apps, accessibility) as the Settings card lists them and the
 * one-at-a-time setup asks for them. Import-free, so the unit tier pins the rule without a phone.
 */

/** The three grants a Bubble needs; the order here is the order the setup walks them in. */
export const BUBBLE_GRANTS = ["microphone", "overlay", "accessibility"] as const
export type BubbleGrant = (typeof BUBBLE_GRANTS)[number]

/** What the phone reports: whether the Bubble runs, and each grant it has given. */
export interface BubbleState {
  enabled: boolean
  localTranscription: boolean
  microphone: boolean
  overlay: boolean
  accessibility: boolean
}

/** One row of the card's off list: the grant's name and whether the phone has given it. */
export interface BubbleCheck {
  grant: BubbleGrant
  title: string
  state: "Allowed" | "Not yet"
}

/** One step of the walk: which grant, its step number, and the words its panel draws. */
export interface BubbleStep {
  grant: BubbleGrant
  /** 1, 2 or 3, out of the three grants. */
  number: 1 | 2 | 3
  title: string
  why: string
  action: "Allow" | "Open"
}

const CHECKS: Record<BubbleGrant, { title: string; row: string }> = {
  microphone: { title: "Microphone", row: "Android needs 3 permissions" },
  overlay: { title: "Float over apps", row: "So the bot can hear you" },
  accessibility: { title: "Type into apps", row: "Turn on Gots in the list, then come back" },
}

const WORDS: Record<BubbleGrant, { title: string; why: string; action: "Allow" | "Open" }> = {
  microphone: { title: "Allow the microphone", why: "So the bot can hear you", action: "Allow" },
  overlay: {
    title: "Float over other apps",
    why: "Turn on Gots in the list, then come back",
    action: "Open",
  },
  accessibility: {
    title: "Type into other apps",
    why: "Turn on Gots in Accessibility. Gots sees only the box you type in and whether the keyboard is up.",
    action: "Open",
  },
}

/** The card's three rows, each Allowed or Not yet, in the design's order. */
export function bubbleChecks(state: Pick<BubbleState, BubbleGrant>): BubbleCheck[] {
  return BUBBLE_GRANTS.map((grant) => ({
    grant,
    title: CHECKS[grant].title,
    state: state[grant] ? "Allowed" : "Not yet",
  }))
}

/** The first grant the phone has not given, or nothing when the Bubble can start. */
export function firstMissing(state: Pick<BubbleState, BubbleGrant>): BubbleGrant | null {
  return BUBBLE_GRANTS.find((grant) => !state[grant]) ?? null
}

/** The one panel the setup shows for `grant`: its step number out of three and its words. */
export function bubbleStep(grant: BubbleGrant): BubbleStep {
  return {
    grant,
    number: (BUBBLE_GRANTS.indexOf(grant) + 1) as 1 | 2 | 3,
    ...WORDS[grant],
  }
}

/** How much of the walk is behind the reader: the dots fill up to the step being asked. */
export function stepDots(grant: BubbleGrant): { number: number; filled: boolean }[] {
  const at = BUBBLE_GRANTS.indexOf(grant) + 1
  return BUBBLE_GRANTS.map((_, index) => ({ number: index + 1, filled: index + 1 <= at }))
}
