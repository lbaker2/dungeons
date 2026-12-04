---
name: herald
description: Send the Herald in Dungeons & Deployments when a fog tile can only be settled by asking a person, because the answer isn't in Linear, Notion or the repo. The Herald searches first, drafts one short question with context and links, the player approves it, and the answer flips the fog. Use in the tavern or the scout stage when the answer lives in someone's head.
argument-hint: "[the fog tile, and who to ask]"
---

# The Herald

Some fog no scout can clear: the answer is a decision or a fact in someone's head, and the only way to it is to ask them, usually on Slack. The Herald carries that question, and carries it so it costs them a minute.

## When to send it

Only for a fog tile that matters to the plan and that the docs can't settle. Not for something the party could decide itself, and not to share news. The player names who to ask; never pick someone yourself.

## 1. Search first

Dispatch **dungeons:herald** with the fog tile, the quest, who the player wants to ask, and what the player already knows. It reads Linear, Notion and the repo before anyone is asked.

If it comes back with the answer and a source, flip the fog tile with `campaign_update` (confirmed or wrong) and quote the source to the player. Nobody gets a message.

## 2. Draft the letter

Otherwise call `herald` with `action: "draft"` and the Herald's fields: `to`, `question`, `why`, `known`, `links`, `options`, `guess`, `neededBy`, `searched`, and the `fog` tile ids it settles. The plugin holds the letter to its shape:

- **One question.** Two questions are two drafts. To the same person they go in one letter, three at most; past that, suggest a call.
- **Why it matters**, in one sentence.
- **What we know**, with links to dig in if they want and skip if they don't.
- **Easy answers**: options to pick from, "or neither, and why", and a best guess a thumbs-up can confirm.
- **When it's needed**, and what the party does meanwhile, with no false urgency.

## 3. The player approves, then it's sent

Show the player the letter word for word and ask: send it as is, change something, or hold it. Never send it without their yes on that exact text.

On their yes, send it from their own account the way they pick: through a connected Slack tool if they have one, or they paste it themselves. Then call `herald` with `action: "sent"` and the ids. If they change the wording, send their version.

## 4. While waiting

The fog tile shows "✉ awaiting" on the table. Rooms that hang on it wait, or roll with disadvantage if the party goes ahead on a guess. Work the other rooms. Don't send reminders unless the player asks for one.

## 5. When word comes back

A reply isn't always an answer. Show the player the reply and let **them** judge it, never you: a vague reply read as a yes is how fog creeps back. Call `herald` with `action: "answered"`, the id, the reply in the person's own words, and the player's `outcome`:

- **clear**: it settles the question. Pass `fogStatus` (confirmed or wrong) and the fog tiles flip.
- **partial**: ambiguous, or it answers only part. The tiles stay fogged, thinner, with what was learned written on them. Offer one sharper follow-up narrowed by what they said, or a quick call if it needs a conversation.
- **unknown**: they didn't know. The tiles stay put. If they named who would know, pass `redirect` and the question is drafted for that person, for the player to approve like any letter. If nobody knows, it may be a decision for the player to make, not a fact to find.

After a clear answer, offer, with the player's yes, to write it back where the question came from: a comment on the Linear issue, a line in the Notion page. Linear stays read-only unless the player asks. Once it's written, call `answered` with the id and `recorded`, so nobody has to ask the same question twice. If the answer makes a later milestone easier, it may be a key (`keyring`).

If the question stops mattering, `withdraw` it, and if it was already sent, tell the player so they can let the person know.
