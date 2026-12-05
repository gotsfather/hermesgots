# AGENTS.md becomes a map, and its reference moves beside it

## Goals

- **G1** The root `AGENTS.md` is small: it keeps the rules an agent applies before it knows which area it is in, and names a file for everything else.
- **G2** Nothing is lost: every claim the file held is still in the repository, in the doc named for its topic, and the map says when to read it.
- **G3** What reads `AGENTS.md` keeps working: the plugin's doc test, Prettier's ignore list and the in-repo skills' `**Settings UX**` reference.

## Non-goals

- Condensing, rewording or re-verifying what the file says. The text moves; it is not edited.
- A per-area `AGENTS.md` (`app/`, `plugin/`, `website/`).
- A new CI gate that holds the docs to their size or their links.
- An ADR: this changes where the record sits, not what it decides.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| `AGENTS.md` (the map) | changed | G1, G2 | the preservation check |
| `docs/agents/*.md` (twelve reference docs) | new | G2 | the preservation check |
| `plugin/tests/test_notice.py` (reads the doc's push categories) | changed | G3 | `python3 -m unittest plugin.tests.test_notice` |
| `.prettierignore` (the file's tables are never re-wrapped) | changed | G3 | from `app/`, `npx prettier --check --ignore-path ../.prettierignore ../docs/agents/app-layout.md` is clean while the same command with `--ignore-path /dev/null` warns: the entry is what skips it |

No flow crosses layers.

## Steps

1. **Move the reference out, and leave a map behind.** The sections `Layout`, `Hermes API`, `Plugin`, `Research missions`, `Meetings on the host`, `Sync`, `Linking bots`, `Community`, `Sharing into Gots` and `Charm` move whole into `docs/agents/<slug>.md`; the CI and deploy paragraph of `Commands`, and the bench, website and Storybook paragraphs of `Repository`, move into `docs/agents/ci.md` and `docs/agents/repository.md`. Each doc opens by saying what it is, that paths are relative to `app/` unless they start with `plugin/`, `bench/` or `website/`, and that `AGENTS.md` is where a run starts. `AGENTS.md` keeps `Repository` (one line an area), `Plugin first`, `Commands`, `Git commits`, `Stack`, `Components`, `Settings UX` and `Conventions`, and gains one table: doc, and when to read it. Every sentence that pointed at a moved section now names its file. Goals: G1, G2. After: none. Layers: `AGENTS.md`, `docs/agents/*.md`. Check: a script that holds every non-blank line of `HEAD:AGENTS.md` to being present verbatim in the new tree, less the pointer lines it rewrote, and that every path the map names exists.
2. **Point the readers at the new home.** `plugin/tests/test_notice.py` reads the push categories out of the doc that holds the push table; it now reads `docs/agents/sync.md` as well, with its docstring saying so. `.prettierignore` stops Prettier re-wrapping `docs/agents/app-layout.md`, whose table is the one the file's own comment describes. Goals: G3. After: 1. Layers: `plugin/tests/test_notice.py`, `.prettierignore`. Check: `python3 -m unittest plugin.tests.test_notice` is red after step 1 and green after this step.
3. **The whole suite, once.** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `python3 -m unittest discover -s plugin/tests -t .` from the repository root. Goals: G1. After: 2. Layers: none. Check: each of the five passes.

## Decisions

- **One folder, `docs/agents/`, rather than a doc inside each area.** Made by the agent, because Claude Code reads `CLAUDE.md` and Codex reads `AGENTS.md`: a per-area pair would be invisible to one of them or written twice, and this repo already keeps its agent-facing docs in that folder.
- **The rules stay in the root; the reference leaves.** Made by the agent, because `Plugin first`, `Commands`, `Git commits`, `Stack`, `Components`, `Settings UX` and `Conventions` are applied before an agent knows which area its task is in, while the rest answers a question about one area and is read on demand.
- **`app-layout.md` stays one table, not four.** Made by the agent, because the rows are found by grepping a path, and a reader that has the path does not care which file it sits in.
- **Paths in the moved docs stay relative to `app/`.** Made by the agent, because every claim was written that way and rewriting them would edit five hundred kilobytes of text for no gain; each doc restates the convention in its opening line instead.
- **Hands-free.** The user asked for the file to be split and left the boundary to the agent, so the layout questions above are the agent's, recorded here rather than put as a round of questions.

## Risks

- A cross-reference between two moved sections can point at a file the reader is not in. The step's check cannot see this; step 1's pointers were written by reading every reference, and the review stage reads them again.
- The docs now have to be kept in step by hand as the code moves, as the one file did. The map's one-line summaries are what a stale doc is noticed by.

## Not now

- Condensing the prose itself, from the review's own note.
- A CI check that every doc the map names exists and no doc is orphaned.
- Splitting `app-layout.md` by directory.
