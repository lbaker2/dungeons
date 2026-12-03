---
name: boss-fight
description: The boss fight of a Dungeons & Deployments campaign. An adversarial review by a reviewer with no stake in the work, ideally a different model, then triage into the loot table. Use after the saving throws.
---

# The boss

1. Call `campaign_update` with `stage: "boss"`.
2. Before the fight, ask **dungeons:cleric** which one buff would most help, and grant it to whoever fixes the findings.
3. Dispatch **dungeons:boss**, the adversarial reviewer. It runs on a different model from the party by default. If the player has another outside reviewer (a second model or a review bot on the pull request), use it too: a boss that isn't on your side is the point.
4. Triage the findings into the loot table, with the same rules as the saves: blockers must be slain, should-fix gets two rounds, nits become side quests.
5. Dispatch the Fighter and Cleric for blockers and should-fix items.

**Leave when** the blockers are slain and the should-fix rounds are spent. Then return to town (dungeons:town).
