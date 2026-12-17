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
  Local Transcription switched on with the Model row (Fluid Speech Pro and its chevron) above the line that works with Gots closed; the Bot row is removed.
- **Not selected** · `empty` · New in the app
  Local Transcription on before any model is downloaded: the Model row reads “Not selected”, the sheet is closed, and the Bot row stays removed.
- **Model, nothing downloaded** · `missing` · New in the app
  The Model sheet with neither model downloaded: Fluid Speech Pro over “1.2 GB · Slower, more accurate transcription” with its Download button, Fluid Speech Pro Lite over “0.7 GB · Faster, good for everyday use” with its Download button, and no model ticked or selectable.
- **Model** · `models` · New in the app
  The Model sheet with Fluid Speech Pro Lite chosen and showing its delete icon, Fluid Speech Pro over its static line, each line starting with its size and no Recommended or phone wording.

## Rules

- The card is one 24 px card with 18 px padding: a 56 px dark disc holding the 42 px coin, “Bubble”
  over “Talk into any app. The bot floats over your keyboard.”, and the switch at its end. While
  Local Transcription is on the disc holds a neutral Lucide waveform instead of the coin.
- Off lists the 3 permissions as rows of 48 px: a 32 px mark, the grant, and an Allowed or Not yet
  pill. Grants stay Allowed after the Bubble is turned off.
- Turning on asks only the grants still missing, in order: microphone (Allow), float over apps
  (Open), type into apps (Open). Not now leaves the Bubble off.
- The Local Transcription switch sits under the Bubble header in every state, above the Bot row
  once the Bubble is on: Title “Local Transcription”, Subtext “Transcribe your recordings locally.”
  When Local Transcription is on, the Bot row is removed entirely. The Bot row carries no coin (the
  coin is in the card's header), and changing the bot shows no toast. The line below the rows
  reads: “Works with Gots closed. To turn it off, drag it to the bottom or use the notification.”
- When the Bubble is on and Local Transcription is on, a Model section replaces the Bot row above
  the footer line: Title “Model”, Subtext “Local model for transcription”, the chosen model's name
  and a chevron on the right; tapping the row opens the Model sheet. The picker has no explanatory
  line, and each row's line starts with its size and ends in one static line, the same on every
  phone: Pro says “Slower, more accurate transcription” and Lite says “Faster, good for everyday
  use”; no row says Recommended or names older or newer phones. A missing model's whole row starts its download (a ghost download icon closes the row), a downloading row shows its percent and takes no press, a ready model shows an icon-only delete button (never a Downloaded text), and
  the chosen model wears a tick. No model is chosen automatically: the Model row reads “Not
  selected” until a downloaded model is chosen, and only a downloaded (ready) model can be chosen on
  the sheet — a missing or downloading row takes no press. Downloads continue in the background with
  an ongoing notification showing progress and Cancel, and resume after a dropped connection. Fluid
  Speech Pro (Full, 1.2 GB) is recommended from 8 GB of RAM; Fluid Speech Pro Lite (0.7 GB) under
  8 GB. Only the 20 s encoder and mel files are downloaded for each set; audio over 20 s is cut
  into consecutive 20 s windows and the texts joined. Local transcription runs Fluid Speech Pro's
  clean mode on the phone; no cleanup model is called.
- History is not a page of its own: it sits below the Bubble card on the Dictation page. Rows are
  grouped under Today, Yesterday, then the day and month (“Dec 15”), each row the first two lines of
  the words over “<bot> · <N> words”. 25 rows load at a time; the next 25 load when the bottom
  scrolls into view.
- A row opens its sheet: the time as its title; **Transcribed** as a title with
  “<bot> · <N> words · <duration> spoken · <provider>/<model>” as its subtext (a local take reads
  just its model, “Fluid Speech Pro”), then the words as heard; **Cleaned up** as a
  title with “<level> · provider/model” as its subtext, then the words that landed when they differ;
  then Delete and Copy. Delete asks “Delete this dictation?” first.
- The Bot for the Bubble sheet says “This phone only. Switching chats won’t change it.”, a host
  heading over its bots, and a 36 px coin by each name; the chosen bot wears a tick.
- The page is centred at 600 px at its widest, on a phone and a tablet alike.
- A browser has no Bubble window or accessibility service: there the row and the section are not
  drawn at all.

## What the phone draws over other apps

- Rest: a 52 px dark disc with the bot's 40 px coin — or, while Local Transcription is on, a
  neutral waveform — docked to the left or right edge, 20 px in.
  It shows while the keyboard is up, during a take, and 5 s after; a one-time tip beside it says
  “Tap to talk” and “Drag to the bottom to turn off”.
- Listening: a 252 px pill with a cancel cross, live level bars in a neutral grey (no bot image),
  a `m:ss` clock and the green Done. Tap Done or the pill to stop; a take stops at 10 minutes.
- Turning into text: a spinning ring around the empty disc while the host hears the take, or the
  app's working thinking orb while the local model transcribes; tap cancels it.
- Typed: the coin in `done` — or the neutral waveform while Local Transcription is on — for a
  moment while the words land in the focused field, once.
- Turning off: dragging onto the 56 px bottom-centre circle turns it red; the toast says “Bubble
  turned off”. The notification says “<bot> is ready for dictation” and keeps its Turn off action.
- Toasts: “Didn’t hear anything” and “Couldn’t type here. Saved to History.”

## What’s already in the app

- The Bubble over other apps, the drag to turn off, the notification and the grants.
- Typing into the focused field, with a paste fallback, never retried.
- Recordings written to History by the phone itself, even with Gots closed.
- Its own bot, picked on this phone, never moved by opening a chat.

## What changes

- The grey disc with a wave becomes the bot's coin; with Local Transcription on it stays a neutral
  waveform, the pill drops the coin and the local wait is the app's working orb.
- The composer's mic follows the Local Transcription switch: on with a ready model, the phone's
  model transcribes the take; off, the host does.
- A clock in the pill, a smile when words land, and a one-time tip.
- Settings shows the three Android grants and asks for one at a time.
- History sits on the Dictation page under the Bubble card, grouped by day, 25 rows at a time, with
  a detail sheet that can Copy or Delete a take.
- Toast words get shorter.
