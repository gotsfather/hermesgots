# Dictation, and the Bubble over the keyboard

Settings › Dictation's Bubble section, as the Bubble board draws it. The Bubble is the
bot over the keyboard in any app: tap it, talk, and your words are typed into the field you are in.
The section shows the bot's coin and switch, the three Android permissions it needs while it is off,
one setup step at a time while it is being turned on, and the Bot row once it runs. Below the card
is History, every bot's dictations under Today, Yesterday and the day they were said on, 25 at a
time as the reader scrolls.
Every frame says what the app does today and what is new.

- **Screen:** `DictationScreen` in `src/components/dictation-screen.tsx`
- **Stories:** `Redesign/Screens/Dictation` in `src/components/redesign-screen-dictation.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the bots it draws and the device it was drawn on where they
matter (no device means a phone). The note under it is what the moment shows.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

- **Off** · `off` · New in the app
  The Bubble card with the bot's offline coin, its name and switch, the Local Transcription switch, and the three Android grants: Microphone Allowed, Float over apps and Type into apps Not yet.
- **Turning it on** · `setup` · New in the app
  One grant at a time: the dots, “Step 3 of 3”, what the grant is for, and Open beside Not now.
- **On** · `on` · Works today
  The ready coin, the Local Transcription switch, the Bot row (“Hears your recordings”) and the line that it works with Gots closed.
- **Bot for the Bubble** · `pick` · Works today
  The sheet of bots grouped by host, each with its speech model or “Dictation off”.
- **Local Transcription** · `local` · New in the app
  Local Transcription switched on, the Bot row saying “Cleans up your recording.”, and the model card showing Fluid Speech Pro downloaded with its Delete icon and Choose model.
- **Transcription model** · `models` · New in the app
  The model sheet on an older phone: Fluid Speech Pro Lite marked Recommended and chosen, Fluid Speech Pro saying it is the Pro model for newer phones, each line starting with its size.

## Rules

- The card is one 24 px card with 18 px padding: a 56 px dark disc holding the 42 px coin, “Bubble”
  over “Talk into any app. The bot floats over your keyboard.”, and the switch at its end.
- Off lists the 3 permissions as rows of 48 px: a 32 px mark, the grant, and an Allowed or Not yet
  pill. Grants stay Allowed after the Bubble is turned off.
- Turning on asks only the grants still missing, in order: microphone (Allow), float over apps
  (Open), type into apps (Open). Not now leaves the Bubble off.
- The Local Transcription switch sits under the Bubble header in every state, above the Bot row
  once the Bubble is on: Title “Local Transcription”, Subtext “Transcribe your recordings locally.”
  When it is on, the Bot row's subtext is “Cleans up your recording.” and otherwise “Hears your
  recordings”. The Bot row carries no coin (the coin is in the card's header), and changing the bot
  shows no toast. The line below the Bot row reads: “Works with Gots closed. To turn it off, drag it
  to the bottom or use the notification.”
- Under the Bubble card and above History sits the Transcription model card: the phone's selected
  model with its size and detail, a status pill only while it is not downloaded, downloading or
  failed, a Download button or an icon-only Delete button once ready, and a Choose model row (no
  size on the row) that opens the model sheet. The card draws no Recommended chip and no Downloaded
  pill. Fluid Speech Pro (Full, 3.7 GB) runs on the GPU or NPU and is recommended from 8 GB of RAM;
  Fluid Speech Pro Lite (1.9 GB) runs on the CPU and is recommended under 8 GB. The model sheet has
  no explanatory line, and each row's line starts with its size: on newer phones Pro says
  “Recommended” and Lite says “Lite model for older phones”; on older phones Lite says
  “Recommended” and Pro says “Pro model for newer phones”. A downloaded model says “Downloaded”
  beside the chosen tick.
- History is not a page of its own: it sits below the Bubble card on the Dictation page. Rows are
  grouped under Today, Yesterday, then the day and month (“Dec 15”), each row the first two lines of
  the words over “<bot> · <N> words”. 25 rows load at a time; the next 25 load when the bottom
  scrolls into view.
- A row opens its sheet: the time as its title; **Transcribed** as a title with
  “<bot> · <N> words · <duration> spoken” as its subtext, then the words as heard; **Cleaned up** as a
  title with “<level> · provider/model” as its subtext, then the words that landed when they differ;
  then Delete and Copy. Delete asks “Delete this dictation?” first.
- The Bot for the Bubble sheet says “This phone only. Switching chats won’t change it.”, a host
  heading over its bots, and a 36 px coin by each name; the chosen bot wears a tick.
- The page is centred at 600 px at its widest, on a phone and a tablet alike.
- A browser has no Bubble window or accessibility service: there the row and the section are not
  drawn at all.

## What the phone draws over other apps

- Rest: a 52 px dark disc with the bot's 40 px coin, docked to the left or right edge, 20 px in.
  It shows while the keyboard is up, during a take, and 5 s after; a one-time tip beside it says
  “Tap to talk” and “Drag to the bottom to turn off”.
- Listening: a 252 px pill with a cancel cross, the 32 px coin in `listening`, live level bars, a
  `m:ss` clock and the green Done. Tap Done or the pill to stop; a take stops at 10 minutes.
- Turning into text: the 38 px coin in `thinking` inside a spinning ring; tap cancels it.
- Typed: the coin in `done` for a moment while the words land in the focused field, once.
- Turning off: dragging onto the 56 px bottom-centre circle turns it red; the toast says “Bubble
  turned off”. The notification says “<bot> is ready for dictation” and keeps its Turn off action.
- Toasts: “Didn’t hear anything” and “Couldn’t type here. Saved to History.”

## What’s already in the app

- The Bubble over other apps, the drag to turn off, the notification and the grants.
- Typing into the focused field, with a paste fallback, never retried.
- Recordings written to History by the phone itself, even with Gots closed.
- Its own bot, picked on this phone, never moved by opening a chat.

## What changes

- The grey disc with a wave becomes the bot's coin.
- A clock in the pill, a smile when words land, and a one-time tip.
- Settings shows the three Android grants and asks for one at a time.
- History sits on the Dictation page under the Bubble card, grouped by day, 25 rows at a time, with
  a detail sheet that can Copy or Delete a take.
- Toast words get shorter.
