# A canvas can stand in Places

A canvas you open every day was three taps away: Canvas, then its card, then the page. Places, the
sidebar's and the phone dock's shortcuts, held only the eleven destinations.

A canvas's … menu now has **Add to Places**. It puts `canvas:<bot>/<canvas>` into the same order
the destinations are kept in, so it is pinned, moved, put in More and edited exactly as they are,
and syncs with them through the linked sync server. Added, it joins the shortcuts as a pin does: at
four, it takes the fourth slot and that place moves to the head of More. **Remove from Places**
takes it out and leaves the pin count alone, so the place it pushed into More comes back.

It is a separate act from the canvas's own **Pin to the top**, which orders Canvas's grid and stays
in the grid. The two keep different icons and words (a bookmark, "Places", against a pin), since
"pin" already means "first in Canvas" there and "pinned" means "a shortcut" in Places.

The order names the bot as well as the canvas, so Lineup's Places, kept under its own name, can
hold any bot's canvas, and a bot's own Places shows only its own. Where the hub has Places it adds
to them: a bot's in Spotlight, Lineup's in Lineup.

A canvas's list is read only while Canvas shows, so Places keeps what it draws on this device
(`place-canvases`): each bot's canvases' titles and marks as last read. A canvas in Places is drawn
with its own mark on its hue's square and named by its title. A bot whose list this device has
read says which canvases are gone, and those leave Places; a bot not read yet here (an order
synced from another device) draws its canvases with the frame and the word Canvas until it is. A
canvas deleted from its menu leaves Places at once. One arrangement keeps at most 12 canvases, so
a synced order stays small; an older build reads past the ids it doesn't know, as it always has.

Opening one is a top-level move to its page, and its sidebar row or rail tile is the current place.
The page stays a nested screen: on a phone it keeps its own Back and draws no dock, as every
detail screen does (DESIGN.md). Keeping the dock under a canvas would make it a destination home
and change what Back means on the page; that is a later decision, not this one.
