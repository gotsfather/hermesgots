/**
 * The words of the first run, in one table: what each step is called, the line under its heading, and
 * the consequence its nested card states. A reviewer reads the whole flow's promises here, and the
 * frame draws whatever a state's entry holds rather than a step wording itself.
 *
 * One entry per state, so a step cannot be drawn without words and a new state cannot be added
 * without saying what it does to the reader. `scripts/test-setup-copy.mjs` holds the table to that.
 */
export type SetupState = "sign-in" | "turn-on" | "unlock" | "recovery-code" | "leaderboard" | "link"

export interface SetupCopy {
  title: string
  support: string
  card: { eyebrow: string; title: string; body: string }
}

export const SETUP_COPY: Record<SetupState, SetupCopy> = {
  "sign-in": {
    title: "Welcome to Gots",
    support: "Sign in to get started.",
    card: {
      eyebrow: "What signing in does",
      title: "Your bots and chats follow you to any device",
      body: "Signing in also stores the key that unlocks them. That key is sealed by your passkey or your recovery code, so the server never holds it in a form it can read.",
    },
  },
  "turn-on": {
    title: "Turn on sync",
    support: "Your bots, keys and chats, on every device you sign in to.",
    card: {
      eyebrow: "What sync does",
      title: "Sealed on this device, before it leaves",
      body: "Your bots, API keys and chat titles are encrypted here. The sync server holds a copy, and never the key.",
    },
  },
  unlock: {
    title: "Unlock sync",
    support: "This device needs the key to open your bots.",
    card: {
      eyebrow: "Why it's locked",
      title: "This device holds no key yet",
      body: "It is new, or it signed out and cleared what it held. Unlock with a passkey on this device, or with the recovery code you saved.",
    },
  },
  "recovery-code": {
    title: "Your recovery code",
    support: "Save it before you go on.",
    card: {
      eyebrow: "Why it matters",
      title: "The only way into your chats on a new device",
      body: "A passkey unlocks this device, and goes when the device does. This code opens your chats anywhere, so keep it somewhere that is not this phone.",
    },
  },
  leaderboard: {
    title: "The leaderboard",
    support: "Climb the public board with your token counts.",
    card: {
      eyebrow: "What's published",
      title: "Your counts, and nothing you write",
      body: "Your GitHub name, and the tokens your bots use.",
    },
  },
  link: {
    title: "Link your bots",
    support: "A bot is a Hermes host, answering for you.",
    card: {
      eyebrow: "How a bot arrives",
      title: "It appears once its host answers",
      body: "Run the command on the machine that runs Hermes. This screen keeps asking the registry, so the bot lands here on its own.",
    },
  },
}
