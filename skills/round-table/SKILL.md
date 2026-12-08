---
name: round-table
description: The Round Table of a Dungeons & Deployments campaign. After every quest, won or lost, the Bard opens with a limerick, each seat says what worked and what hurt, the Bard turns it into proposed skill changes, and the player decides. Use after quest_result, and to write the retro for a failed attempt.
---

# The Round Table

The retro as a ritual. Hold it after every quest, won or lost. After a failed attempt it **is** the retro: hold it before `quest_result` and pass what it concludes as the `retro`.

## The Bard raises a glass

The table opens with the Bard's **limerick**: five lines, AABBA, toasting the best moment of the quest. A lost quest has one too: the room that fell first, the bug the Cleric caught, the retreat that saved the save point. Keep it kind and about the work; it never mocks the player or a person outside the party. Read it to the player before anyone else speaks.

## Who sits where

Each seat speaks **once** and says two things about its own part of the quest, a sentence each: **what worked**, then **what hurt**. Wins first, so the good calls get named before the critique. Take each line from that member's report and the ledger (`.dungeons/ledger.md`); dispatch a member again only if its lines aren't there.

| Seat | What worked | What hurt |
|---|---|---|
| Fighter | A skill or enchantment that carried a room. | Where the equipped skills slowed the build or misled it. |
| Cleric | What the tests caught in time. | What broke, and which skill should have prevented it. |
| Paladin | Where the code already held up under the lenses. | What the lenses caught that a skill should have caught earlier. |
| Boss | The part it couldn't break. | The finding that hurt most. |
| Hermit | (level 2 and up: dispatch dungeons:hermit with the ledger) | One question about what the party keeps getting wrong. |
| Bard | Writes the limerick, records it all and writes the proposals. | |

What worked counts too: a skill that carried a room is already earning attunement, and a tactic worth repeating can become a key (`keyring`) or a line added to the skill that made it work.

Seat only the members who took part. The player sits at the head of the table and speaks last, if they want to.

## Proposals

The Bard turns the lines into **proposals**. A proposal says what the party **needs** from one skill, not the edit: the party felt the pain, and the Artificer, who wasn't there, decides how to fix it. Each has:
- `skill`: the skill, or a name for a new one (`isNew`) when nothing the party carries fits.
- `change`: what it needs to do that it doesn't, in a sentence.
- `why`: what it cost this quest.
- `evidence`: where it showed (rooms, ledger lines, the boss's findings).
- `doneWhen`: how the party will know it worked: what an agent with the skill would now do.

 When the Keeper of the Arcanum opened a codex for this quest (`.dungeons/codex.md`) and it carried the plan, propose forging it into a buff for that terrain, keeping its sources, so the next quest there starts with it. Flagged skills in the Vault get a proposal or are retired.

Put each proposal to the player for a yes or no. Each approved proposal becomes a **commission** (`w1`, `w2`...) for the Artificer.

A proposal to swear a skill into the party's creed isn't a commission: it's the player's decision, recorded with `creed`. If the skill for the oath doesn't exist yet, commission it first. Then record the table once with `round_table`: the `opening` limerick, the `seats` (each with `worked` and `says`), and the `proposals` with `approved` or `declined`.

## Then

For every commission, go to the forge (dungeons:reforge): the Artificer crafts it, a fresh agent tries it, and the player approves it. Nothing changes without the player's yes, and nobody but the Artificer edits a skill.
