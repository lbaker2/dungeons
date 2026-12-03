---
name: round-table
description: The Round Table of a Dungeons & Deployments campaign. After every quest, won or lost, each seat says one thing, the Bard turns it into proposed skill changes, and the player decides. Use after quest_result, and to write the retro for a failed attempt.
---

# The Round Table

The retro as a ritual. Hold it after every quest, won or lost. After a failed attempt it **is** the retro: hold it before `quest_result` and pass what it concludes as the `retro`.

## Who sits where

Each seat speaks **once**, one or two sentences, about its own part of the quest. Take each line from that member's report and the ledger (`.dungeons/ledger.md`); dispatch a member again only if its line isn't there.

| Seat | Says |
|---|---|
| Fighter | Where the equipped skills slowed the build or misled it. |
| Cleric | What broke, and which skill should have prevented it. |
| Paladin | What the lenses caught that a skill should have caught earlier. |
| Boss | The finding that hurt most. |
| Hermit | One question about what the party keeps getting wrong (level 2 and up: dispatch dungeons:hermit with the ledger). |
| Bard | Records it all and writes the proposals. |

Seat only the members who took part. The player sits at the head of the table and speaks last, if they want to.

## Proposals

The Bard turns the lines into **proposals**, each a change to one skill: what to add, fix or cut, in a sentence. Name a new skill to forge when no existing skill fits (dungeons:forge-buff). Flagged skills in the Vault get a proposal or are retired.

Put each proposal to the player for a yes or no. Then record the table once with `round_table`: the `seats`, and the `proposals` with `approved` or `declined`.

## Then

For every approved proposal, go to the forge (dungeons:reforge). Nothing changes without the player's yes.
