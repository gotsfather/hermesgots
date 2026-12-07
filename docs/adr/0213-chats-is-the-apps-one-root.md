# Chats is the app's one root

[ADR 0144](0144-a-chat-is-the-root.md) made a chat the root, and the screens beside it followed: Code,
Settings, a bot's list and a chat opened cold each opened as the app's only history entry, so back
from any of them left the app. Every row of the menu was, in that sense, a home of its own. A reader
who moved between Code, Projects and the Chat list had no way back across the moves; each press that
went back went out.

## Decision

**Chats is the only root, and every menu row opens on top of it.** `useNav().place` steps the whole
stack back to the root entry and pushes the screen it names over that, so a row pressed from Code, or
from a Settings section three screens deep, lands with Chats as the one thing behind it. A press on
the row already on show is no move at all, since pushing it again would only give back a step that
lands where the reader already stands. The Chat row itself steps back to the entry already holding
Chats rather than pushing a second copy over the first.

**The app's front door is Chats in either chat layout.** `/` resolved by layout before — the Chat list
under the new UX, the active bot's **Main** under Bot Chat v1 — so a device could have a different
home and a different root depending on a switch. A bot's Main is reached from its row in the menu, and
a chat from the list.

**An address opened cold is given the root behind it.** A notification's chat, a share, a reload of a
Settings section: `seedRoot` runs before the router mounts and rewrites history so the entry the app
was handed sits one step above Chats. It rewrites rather than navigates because a redirect would mount
the screen twice and draw Chats for a frame.

**The press at Chats keeps what ADR 0144 gave it.** Android's back there opens the app's menu and arms
"Press back again to exit", and the press the arm promised leaves even with that drawer in front. It
is simply the only place that press can now happen: leaving the app costs one press more than it did,
because the reader reaches Chats first.

**The Chat row is drawn under either layout.** It was the one row gated to a layout, since Bot Chat v1
opened its chats from the bots. With Chats as the home in both, a v1 device draws the row too —
otherwise the app's home would be a screen its own menu never names, and back would land the reader
somewhere they could not return to.

**A control that names a parent steps only where that parent stands.** `up` went back whenever
anything was behind it, on the old assumption that what is behind a screen is the screen that opened
it. The first step now holds the root instead: a screen an address opened cold sits there, so from
one step a control naming its parent takes that entry's place, and the root stays where it is. From
two steps up, what the app pushed is still the parent, and the press still steps.

**Nowhere else changes.** A deeper screen — a bot's list, a project, a session, a Settings section, a
run — is still pushed on its parent and still goes back with `up`; the visual order the app had is
unchanged, and only the app's edge moved.

## Consequences

- A menu press is a push, so the main pane slides in from the right where it used to fade.
- In a browser, back from a screen now reaches Chats before it reaches the site's own history, which
  is what the history genuinely holds.
- A browser that refuses the rewrite before the first render leaves a cold address with nothing behind
  it, and back there leaves the app as it did before this record. The exit toast stays the Android
  app's, since a browser's own back cannot be intercepted.
