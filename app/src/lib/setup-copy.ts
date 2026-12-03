/**
 * The words of the first run, in one table (ADR 0196): one entry per state, so a step cannot be drawn
 * without words and a new state cannot be added without saying what it does to the reader.
 * `scripts/test-setup-copy.mjs` holds the table to that.
 *
 * Every card is a promise about what the app does, so each is checked against the code it describes:
 * signing in proves the account and stores nothing (`account.ts`), sync seals the bots and their keys
 * but not the chat lists, which stay on each bot's host (`sync.ts`), and a passkey exists only where
 * the platform has one, which Android does not (`vault.ts`, ADR 0005). The code that always opens a
 * vault is the recovery code, so that is the one every card names.
 */
export type SetupState =
  | "sign-in"
  | "turn-on"
  | "unlock"
  | "sync-error"
  | "recovery-code"
  | "leaderboard"
  | "link"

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
      title: "It proves the account is yours",
      body: "Nothing is sealed or sent yet. Signing in ties this device to your account, and your bots and chats are held in the vault that comes next — the one your recovery code opens.",
    },
  },
  "turn-on": {
    title: "Turn on sync",
    support: "Your bots and keys, sealed here and copied to your account.",
    card: {
      eyebrow: "What sync does",
      title: "Sealed on this device, before it leaves",
      body: "Your bots, their API keys and your app's own settings are encrypted here. The sync server keeps a copy, and never the key.",
    },
  },
  unlock: {
    title: "Unlock sync",
    support: "This device needs the key to open your bots.",
    card: {
      eyebrow: "Why it's locked",
      title: "This device holds no key yet",
      body: "It is new, or it signed out and cleared what it held. Open it with the recovery code you saved, or with a passkey if you added one here.",
    },
  },
  "sync-error": {
    title: "Sync didn't answer",
    support: "Gots couldn't read your vault on this account.",
    card: {
      eyebrow: "What this means",
      title: "Nothing has been lost",
      body: "Your vault is still on the server, and nothing here is written until it answers. Check the connection, then try again.",
    },
  },
  "recovery-code": {
    title: "Your recovery code",
    support: "Save it before you go on.",
    card: {
      eyebrow: "Why it matters",
      title: "The only way into your chats on a new device",
      body: "A passkey, if you add one, unlocks this device alone and goes when the device does. This code opens your chats anywhere, so keep it somewhere that is not this phone.",
    },
  },
  leaderboard: {
    title: "The leaderboard",
    support: "Climb the public board with your token counts.",
    card: {
      eyebrow: "What's published",
      title: "Your counts, and nothing you write",
      body: "Only if you leave the switch on. Turn it off and the board never hears from you.",
    },
  },
  link: {
    title: "Link your bots",
    support: "A bot is a Hermes host, answering for you.",
    card: {
      eyebrow: "How a bot arrives",
      title: "It lands here once its host is linked",
      body: "Run the command on the machine that runs Hermes. This screen keeps asking the registry, so the bot lands here on its own.",
    },
  },
}
