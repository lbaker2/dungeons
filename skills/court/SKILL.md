---
name: court
description: The Court of a Dungeons & Deployments campaign, where people review the open PR. The DM sorts each review comment like loot, the Fighter fixes, the Bard drafts the replies, and the player approves every reply before it's posted. Use when a PR the party opened gets review comments.
argument-hint: "[the PR]"
---

# The Court

The tale is told; now the lords of the realm judge it. The Court is review by people on the PR the party opened in town. Each class keeps to its own work: the DM sorts, the Fighter fixes, the Bard answers, and the player speaks for the party.

1. Call `campaign_update` with `stage: "court"`. The Court musters again on its own: the won quest's buffs and enchantments come back from the armory for the fix rounds, so the Fighter and Cleric roll with the same loadout that built the work. If the comments need a buff the quest didn't carry, grant it with `campaign_update` `party`, within the slot limits.
2. **Read the court.** Fetch the PR's review comments and reviews (`gh api repos/{owner}/{repo}/pulls/{n}/comments` and `.../reviews`). Skip threads already resolved and comments already answered.
3. **Sort each comment** like loot from the boss:
   - **blocker**: must change before merge.
   - **should-fix**: worth changing now; two rounds, then a follow-up ticket.
   - **nit**: change it if it's cheap, otherwise a side quest.
   - **question**: the reviewer asks something; the answer is a reply, maybe no code.
   - **disagree**: the party thinks the comment is wrong, or it changes the quest's scope. Don't fix it and don't argue: put it to the player with the reason in a line, and let them decide.

   Show the player the sorted list before anyone fixes anything.
4. **The Fighter fixes, the Cleric keeps it green.** Dispatch **dungeons:fighter** with the blockers, should-fix items and cheap nits: one commit per comment, the commit message naming the comment. Roll as in the crawl when a fix is risky. The Fighter only fixes: it never writes replies and never posts.
5. **The Bard answers.** Dispatch **dungeons:bard** with each comment, its commit (or the owner's decision on it) and the ledger. It drafts one short reply per thread, in the project's plain words (the Bard's rule: no class names, no game terms, no signature):
   - **Changed**: what changed, in a sentence, and the commit.
   - **Not changed**: why, in a sentence, and the side quest or ticket it became, if any.
   - **Question**: the answer, or a question back.

   Plain and specific. No thanks-for-the-feedback padding, no apologies, no claims the fix didn't earn.
6. **The player approves.** Show the replies together, each with the thread it answers. Post only the ones the player says yes to, as they are or as they changed them, under their name: `gh api repos/{owner}/{repo}/pulls/{n}/comments/{id}/replies -f body=...`. Resolve a thread only if the player says to.
7. **Push** the fixes with the player's go-ahead, and say which comments they answer.

When every blocker is answered and the reviewers approve, the PR is merged, or handed to the player to merge. Once it merges, call `campaign_update` with `merged: true`: the buffs and enchantments held for the Court expire. A comment that needs a decision from someone other than the reviewer goes to the Herald (dungeons:herald).
