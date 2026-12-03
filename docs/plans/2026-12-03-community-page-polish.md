# Community page polish

## Goals

- The Community page's description sits under its title, in one column, and reads as a paragraph.
- The three leaderboard cards hold the same space above and below their contents, with the card
  heading and the labels under it centred.
- A custom provider's model id is read apart: `litellm/opencode-go/deepseek-v4-1-flash` counts under
  provider `opencode-go` and model `deepseek-v4-1-flash`, on the host and on the board.

## Change map

- `website/src/pages/community.astro`, `website/src/styles/board.css` — the hero and the cards.
- `plugin/community.py` — the provider a custom endpoint's model id names.
- `plugin/tests/test_community.py`, `app/scripts/test-community.mjs` — the checks.

## Steps

1. The hero is one column at every width — the eyebrow and title, then the description under them in
   the page's own measure — so the heading is on top and the paragraph below it. Done.
2. A card's padding is the same above the heading as below the list, and the card's heading and its
   legend are centred. Done.
3. One parsing rule: split the id by `/`, take its last segment as the model and the segment before
   it as the provider, when the hook named a custom endpoint. It lives on the host, which sees the id
   first; the board still checks the name against its catalogue, so `opencode-go` is drawn because
   models.dev lists it, and a person's own address is still dropped. Done.
4. Run the checks: the website build, the community node test, the plugin's Python tests, and the
   page measured before and after. Done.
