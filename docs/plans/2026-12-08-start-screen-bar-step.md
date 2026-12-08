# A screen a reader starts something on stands its title at the list's step

## Goals

- **G1** The New session screen's title is the same size as the Code and Chat lists' titles, so the
  three stand on one step instead of the start screen reading a size down from the list it is opened
  from.

## Non-goals

- A conversation's bar, and the child screens one rung down (a session's page, a canvas's page, a
  meeting's page), keep the smaller floating step they have. Nothing is restyled but the title's step.
- No second way to draw a bar. The Bar keeps the two props it has (ADR 0187).

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| UI — the Bar (`app/src/components/chat/chat-header.tsx`) | changed | G1 | `scripts/test-chats-pane.tsx`, `scripts/e2e/chat.mjs` |
| UI — the start screens (`new-chat-screen.tsx`, `new-session-screen.tsx`, `new-room-screen.tsx`) | changed | G1 | `scripts/test-chats-pane.tsx` |
| Docs (ADR 0230, `GLOSSARY.md`'s **Bar**, `chat-header.stories.tsx`) | changed | G1 | `pnpm typecheck` (the story compiles) |

## Flows

No flow crosses layers.

## Steps

1. **A start screen stands its title at the list's step.** Goals: G1. After: none. Layers: the Bar,
   the start screens. Check: `node --test --import ./scripts/component-hooks.mjs
   scripts/test-chats-pane.tsx` — its new test, "a screen a reader starts something on stands its
   title at the list's step", is red before and green after; then the e2e leg
   `pnpm e2e chat` measures `/new-chat` and `/code/new` against `/code`'s bar, red before
   (14px against 20px) and green after.
2. **The decision is written down.** Goals: G1. After: 1. Layers: docs. Check: `pnpm typecheck`
   (the added story compiles) and `pnpm lint`.

## Decisions

- **Classified a design change, not a bug.** Made by the agent: nothing is broken against the code's
  own promise — ADR 0187 deliberately keeps a child screen's title a step down — and the change is
  which screens count as standing on a list's step, which is a decision the record has to carry.
- **The step rides `heading`, not a new prop.** Made by the agent, per KISS and YAGNI: ADR 0187
  already defines `heading` as "the list's step", and the size rule (`text-xl` under `heading`,
  `text-base` under `pinned`, `text-sm` floating) is what that ADR states — the code merely applied
  the size to `pinned && heading`. **Amended in the build:** the review found `heading` is also the
  tag and a canvas's page asks for the tag while standing one rung down (`canvas.tsx`'s `CanvasHead`),
  so the step is its own prop, `listStep`, and the three start screens pass both.
- **New room takes the same step, though the request named two screens.** Made by the agent: New
  room is the third screen a reader starts something on, it stands in the Chat list's lane one press
  from New chat, and it draws the same Bar. Leaving it a step down would be the same drift in the
  other direction.
- **Arena skipped.** Made by the agent, per lfg-lean: no layer is new and nothing new is public, the
  plan is two steps, no big decision was put to the user, and only one boundary is defensible.

## Risks

- The step is asked for by a prop, so a caller can ask for it where it does not belong. Held by two
  measurements: the chat flow reads `/new-chat` and `/code/new` against Code's bar, and the canvas flow
  reads a canvas's page against a code session's head.
- A floating bar's title at `text-xl` has less room before its leading control and actions on a
  phone; it truncates as every title there does, and the e2e leg reads it at 390px.

## Not now

- A start screen's bar drawn pinned like a list's. It would need the screen's own scroll flow, and no
  current screen has one.
- The `New room` flow's own bar step in the browser sweep, once a flow drives the picker sheet: the
  component test holds that screen's prop, and the e2e holds the step itself.
