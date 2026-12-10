---
name: town
description: The end of a Dungeons & Deployments quest. The Bard tells the tale in the PR, side quests become tickets, buffs expire, and the party levels up with what it learned. Use after the boss is beaten.
---

# Return to town

1. Call `campaign_update` with `stage: "town"`.
2. Dispatch **dungeons:bard** to write the PR title and description from the diff and the ledger (`.dungeons/ledger.md`): what changed, why this approach, how it was tested, what's deferred. The ledger is in game terms; the PR is not. It's in the project's plain words, with no class names, no game terms and no signature (the Bard's rule).
3. List the side quests (should-fix items past their rounds, nits, costs from "success at a cost" rolls) and offer to file them as tickets, written plainly as follow-ups.
4. Open the PR and add it to the merge queue only with the player's go-ahead. When people review it, the party answers at the Court (dungeons:court).
5. **Claim the XP** with `quest_result` `outcome: "victory"`, the number of `blockersCaught` by the saves and the boss, and `merged`. Buffs expire and equipped skills are credited on their own. If the PR isn't merged yet, the loadout is held in the armory for the Court. If the party leveled up, tell the player what unlocked, and name any skill that became attuned.
6. **Check the milestone.** If the quest moved a milestone on the campaign map, check whether the milestone's check now holds. If it does and the player agrees, call `milestone_reached` with the evidence: the party levels up. After an arc's last milestone, go back to the war table (dungeons:war-table) to redraw the map.
7. **Hold the Round Table** (dungeons:round-table): each seat says one thing, the Bard proposes skill changes, the player decides, and approved changes go to the forge (dungeons:reforge).
8. **Forge keys.** Ask the party one question: did this quest learn or build something that makes a later milestone on the map easier? A module shaped for the next vertical, a pattern proven, a finding about how a system behaves. If so, forge a key with `keyring`: name the milestones it opens, the evidence (a commit, a file, a finding), and an honest bonus (+1 head start, +2 real shortcut, +3 the hard part is solved). Its bonus counts on every road and room behind those doors until they're all reached. No evidence, no key.
9. **Keep what you learned.** Beyond skill changes, ask the player, in one question, which of these to keep:
   - Lessons from the quest written into a skill: a commission at the Round Table.
   - The boss's findings turned into a standing saving throw (a new lens), so that class of bug is checked every time: a commission for a new skill.
   - An attuned buff the party needs on nearly every quest: swear it into the party's creed (`creed`), so it stops taking a slot.
   - **Calibration**: compare the odds shown with what happened, from the ledger and `.dungeons/calibration.jsonl`. If the dice were consistently off, commission a house rule for `dungeons:dice`, such as "lower the DC by 2 for rooms rated below 85%". It goes in the repository's house rules, never into the plugin's own skill files: those are replaced by every update.
   - **Who built it**: each scored room records the model and effort of the Fighter who first tried it, and scoring shows the first-attempt clear rate for each ("sonnet medium 8 of 10 · sonnet high 3 of 4 · opus high 2 of 2"). If a cheaper tier keeps needing retreats, tell the player: the DM can name a model and effort for a room's Fighter, and the thresholds can be raised.

   Never edit a plugin's skill file (anything under the plugin's folder): it's lost on the next update. Changes to a plugin's skills are house rules (dungeons:reforge).

The quest is complete when the PR is merged or handed to the player.
