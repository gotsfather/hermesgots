---
status: accepted
---

# A session's pull requests are its branch's pull requests

Nothing records which pull request belongs to a session. `prs_of` takes each repo's `branch` from the
session's own row and asks GitHub for `GET /repos/{origin}/pulls?head={owner}:{branch}&state=all`, and
that answer is the session's list: what the app's outputs drawer draws, what `merges.check` resolves a
chat from, and what `ship.close` closes when the session is archived. The tool that opened a pull
request is nowhere in it. A run whose shell can authenticate — the host's own git credential helper, or
a `gh` login — that pushes and opens one from the session's branch puts the pull request at the
session's door exactly as `pull_request`'s `ship` does, and a person pressing *Compare & pull request*
after a push does too. The next read lists it, and the only thing that delayed it is the cache's
`PR_CACHE_S`.

So this is not a decision to change, and the reason to write it down is that the opposite is easy to
assume. `pull_request` reads as the thing that registers a pull request, and a later change that wants
to show one in the app could reasonably start recording it. That record would then have to be kept in
step with GitHub, would be wrong for a pull request opened from a screen this host never sees, and
would make the branch a second name for something the branch already says.

**The branch is the key, and it is the only one.** A session's identity on GitHub is `owner:hermes/<task-slug>`,
made by `_setup_worktree` under the name the app asked for. Its pull requests are the ones whose head is
that ref, oldest or newest, merged or closed, draft or not. Every reader already keys on it. The app
asks per session by id and the host answers from the branch. `merges.check` reads the same newest row to
know a merge resolves the chat. `ship.close` closes the live row it finds there and deletes the ref. Two
names for one thing would be two chances to disagree.

**What the key cannot reach.** A pull request whose head is a fork is answered under the fork's owner,
and the lookup names the base repo's owner, so it is not this session's list — the same is true of one
whose branch somebody renamed on GitHub after the session started, since the session's row keeps the
name it made. Both stay out. A marker in the commit or the description could reach the first, and a
record of every name a branch has had could reach the second, but no reader would use either: the app
draws a session's pull requests, not a claim about who wrote them, and the work a fork holds is on
GitHub where its author reads it.

**Considered options.**

- **A registry the tool writes, and the app reads instead of GitHub.** Rejected. It is a second source
  of truth for a list GitHub already keeps, it has to be refreshed, and it is wrong the moment a pull
  request is opened where this host isn't looking — which is the case that started this.
- **A `Session:` trailer on every commit, read back by ancestry.** Rejected. It costs a walk over each
  candidate pull request's commits on every read, and it buys only the fork and the renamed branch,
  which no reader needs. `_credit` already writes the one trailer every commit carries, and it names
  the product, not the session.
- **A webhook receiver, so a pull request records itself when GitHub opens it.** Rejected. It needs a
  reachable public endpoint per host and a secret per repo, and it adds an event that can be missed.
  The read is already the reconciliation.
- **Refusing a pull request this host did not open.** Rejected, and it was never possible: the branch
  is public once pushed, and GitHub will open one from any screen. A rule the product cannot enforce is
  not a rule, so the list accepts what the branch carries.
- **Attributing by author, or by the mark on the description.** Rejected. The mark is the tool's
  (ADR 0089) precisely so that a description says who wrote it, not so that a list can filter on it.
  A run that shipped by hand would then be invisible rather than merely unmarked, which is the failure
  this record exists to prevent.

**Consequences.** `plugin/tests/test_pr_attribution.py` pins it: the read asks for the branch and for
nothing about who opened it, no author, no label and no mark in the query, and a row the host never
recorded comes back as the session's. `state=all` is part of the same claim, because a merged pull
request is still the session's history. The prompt keeps `pull_request` as the only way out, and for
reasons the tool owns rather than the list: the watermark, the co-author trailer, the `Closes` line, the
merge guarded on the commit its checks judged, and closing the branch with the session. An outside pull
request is tolerated where it happens, not invited. A session with no GitHub `origin` lists nothing,
which is the same empty answer as a branch nobody pushed, and a host that cannot reach GitHub answers a
failure rather than an empty list (ADR 0087).
