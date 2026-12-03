---
name: saves
description: The review stage of a Dungeons & Deployments campaign. The Paladin rolls one saving throw per equipped review lens (security and conventions always, more by terrain), with capped rounds of fixes. Use after the crawl.
---

# Saving throws

1. Call `campaign_update` with `stage: "saves"`.
2. Decide the lenses. Lens of Warding (security) and Lens of Law (conventions) are always equipped. Add lenses that fit the terrain, such as Lens of Clarity (dungeons:lens-clarity) for front-end work, and record them as the Paladin's buffs.
3. Dispatch **dungeons:paladin** with the diff and its lenses. It rolls one save per lens and sorts findings into the loot table. The plugin adds the player's enchantments to its brief, and work that breaks one is a blocker.
4. Fix what it found with the Fighter (and the Cleric for tests):
   - **Blockers**: must be fixed. No round limit.
   - **Should-fix**: at most two rounds, then they become side quests.
   - **Nits**: side quests, logged for later. Don't fix them now.
5. Re-run only the saves that failed, within the round cap.
6. When a save's rounds run out, decide with the player: fix anyway, accept the risk with their sign-off, or make it a side quest. Record the decision with `campaign_update` `note`.

**Leave when** every save passes or its rounds are spent. Then the boss fight (dungeons:boss-fight).
