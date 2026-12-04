---
name: boss-fight
description: The boss fight of a Dungeons & Deployments campaign. An adversarial review by a reviewer with no stake in the work, ideally a different model, then triage into the loot table. Use after the saving throws.
---

# The boss

1. Call `campaign_update` with `stage: "boss"`.
2. Before the fight, ask **dungeons:cleric** which one buff would most help, and grant it to whoever fixes the findings.
3. Dispatch **dungeons:boss**, the adversarial reviewer. It runs on a different model from the party by default. If the player has another outside reviewer (a second model or a review bot on the pull request), use it too: a boss that isn't on your side is the point.
4. Triage the findings into the loot table, with the same rules as the saves: blockers must be slain, should-fix gets two rounds, nits become side quests.

   **The boss's dice.** The boss rolls once per fight, on its first review, at the quest's own DC (the plugin sets it, whatever DC is asked). Its roll decides costs, never a retreat: a miss by 5 or more is a heavy blow, which means an extra saving throw on the area it hit, not a fall back past work the party built. A natural 1 flips a fog tile, and the player decides whether to fix in place or go back to the tavern. Re-checks after fixes don't roll: the boss's verdict on the findings decides.
5. Dispatch the Fighter and Cleric for blockers and should-fix items.
6. **Mini bosses.** A finding bigger than this quest (a design flaw, a security hole in code the quest didn't write, a problem that needs its own quest) is a mini boss at the milestone this quest moves. Mark it with `mini_boss`, `status: "alive"`, with a `lore` name from the campaign's world (see dungeons:war-table, Naming the land), and make it a side quest. When a later quest beats it, mark it `defeated` by its id. The map shows a red skull at the keep until it falls. A retreat that uncovers one counts the same.

**Leave when** the boss's re-check finds the blockers slain and the should-fix rounds are spent. Then return to town (dungeons:town). If the rules and the evidence ever pull different ways, put it to the player and record their call with `campaign_update` `ruling`.
