/**
 * The words of the first run, in one table: what each step is called, the line under its heading, and
 * the consequence its nested card states. A reviewer reads the whole flow's promises here, and the
 * frame draws whatever a state's entry holds rather than a step wording itself.
 *
 * Partial while the steps are moved onto the frame, one at a time: only sign-in is here, and a state
 * with no entry is still drawn by the old layout. It becomes total when the last step wears the frame.
 */
export type SetupState = "sign-in" | "turn-on" | "unlock" | "recovery-code" | "leaderboard" | "link"

export interface SetupCopy {
  title: string
  support: string
  card: { eyebrow: string; title: string; body: string }
}

export const SETUP_COPY: Partial<Record<SetupState, SetupCopy>> = {
  "sign-in": {
    title: "Welcome to Gots",
    support: "Sign in to get started.",
    card: {
      eyebrow: "What signing in does",
      title: "Your bots and chats follow you to any device",
      body: "Signing in also stores the key that unlocks them. That key is sealed by your passkey or your recovery code, so the server never holds it in a form it can read.",
    },
  },
}
