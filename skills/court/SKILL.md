---
name: court
description: The Court of a Dungeons & Deployments campaign, where people review the open PR. The Wizard rules on each comment (fix, answer, push back, or the player's call), the Fighter fixes only what's ruled fix, the Bard drafts every reply, and the player approves each reply before it's posted. The plugin reads the PR itself and opens the Court when comments arrive. Use when the plugin says the Court is in session, or the player asks about review comments.
argument-hint: "[the PR]"
---

# The Court

The tale is told; now the lords of the realm judge it. The Court is review by people (and Copilot) on the PR the quest opened. Each class keeps to its own work, and you only route between them:

| Who | Does |
|---|---|
| **Wizard** | Reads each comment against the code and rules on it: fix, answer, push back, or the player's call |
| **Fighter** | Fixes only what's ruled fix, one commit per comment |
| **Bard** | Drafts every reply, the pushbacks too, from the Wizard's reasons |
| **The player** | Makes the calls put to them, and approves each reply before it's posted |
| **You** | Send each one in turn, and carry the player's words. You don't rule, fix or write replies yourself |

## The plugin keeps the Court

- It picks up the quest's PR when `gh pr create` runs. If it missed it, name it once: `court` with `pr`.
- It reads the PR whenever the player writes. New comments open the Court: the stage moves to Court, the won quest's buffs and enchantments come back from the armory, and a note tells you what came in and who to send.
- It numbers the comments (c1, c2…), leaves out replies inside threads, the party's own comments and bot chatter, and hands each class its part in its brief.
- It holds the Fighter at the door until the Wizard has ruled on every comment.
- In the crawl and at the Court, your own edits to the project's code are refused: the Fighter writes the code. Files under `.dungeons/` stay open to you.
- It sees the merge, closes the Court, and tells you what to ask the player about the milestone.

`court` with no fields reads the PR now and shows each comment, its ruling, and the next step. Follow the next step.

## The steps

1. **The Wizard rules.** Dispatch **dungeons:wizard** with one line ("Rule on the review comments"): the comments are in its brief. It records a ruling on each with `court` `rulings`: **fix**, **answer** (a reply, no code), **pushback** (why the comment is wrong for this code, citing a path and line, the spec or a test), or **player** (it changes scope, or the call is the player's).
2. **The player's calls.** Put each comment ruled **player** to the player with the Wizard's reason, in a line each. Record their call with `court` `decide`, in their words: fix, answer, pushback or drop. The player can overrule any ruling the same way.
3. **The Fighter fixes.** Dispatch **dungeons:fighter**: its brief holds only the comments ruled fix. One commit per comment, its message in the project's plain words; it records which comment each commit answers with `court` `fixed`. Roll as in the crawl when a fix is risky. The Fighter never writes replies and never posts.
4. **The Bard drafts the replies.** Dispatch **dungeons:bard**: its brief holds each settled comment with its ruling, reason and commit. One short reply per comment, in the project's plain words.
5. **The player approves.** Show the replies together, each with the comment it answers. Post only the ones the player says yes to, as they are or as they changed them, under their name. A line comment's reply goes in its thread: `gh api repos/{owner}/{repo}/pulls/{n}/comments/{id}/replies -f body=...` (the plugin marks it answered on its own). For any other comment, post as the player says and record it with `court` `answered`. Resolve a thread only if the player says to.
6. **Push** the fixes with the player's go-ahead, and say which comments they answer.

When every blocker is answered and the reviewers approve, the PR is merged, or handed to the player to merge. The plugin sees the merge. If it couldn't (no PR known), call `campaign_update` with `merged: true`. A comment that needs a decision from someone other than the reviewer goes to the Herald (dungeons:herald).
