---
name: retreat
description: Fall back in a Dungeons & Deployments campaign after a failed roll (miss by 5+) or a natural 1. Restore the last save point, flip the fog tile if an assumption was wrong, and pick another path. Use whenever the dice call a retreat.
---

# Retreat

Retreating is a normal move. It's cheap because every cleared room left a save point.

1. Stop work on the room. Don't push on to "just try one more thing".
2. Tell the player in two lines: what failed, and what the dice said.
3. **On a natural 1**, name the assumption that broke, mark its fog tile `wrong` with `campaign_update`, and go back to the tavern (dungeons:tavern) with the player to update the map. The quest itself may change.
4. **On a miss by 5 or more**, dispatch **dungeons:cleric** to restore the last save point (show the player what will be undone and get their yes before any destructive git command). Then record it: `campaign_update` with `retreat: "<why>"`.
5. If nobody can say why the party failed, offer the player a visit to the Oracle (dungeons:oracle, level 4 and up) with that question.
6. **Count it once.** A quest roll that called the retreat has already counted it; recording the retreat with `campaign_update` `retreat` adds the reason and doesn't count it again. Rolls for side tasks (`for` set to `identify`, `forge`, `round-table` or `side`) never count. If the count is wrong anyway, correct it with `campaign_update` `fixRetreats` and the reason; the ledger keeps both.
7. **When the attempt is lost** (a third retreat on the same quest, or the player calls it), close it as a defeat. Hold the Round Table (dungeons:round-table): it is the retro. Claim it with `quest_result` `outcome: "defeat"` and what the table concluded as the `retro`: what went wrong, what was learned, and what to equip differently. No retro, no XP. Forge the approved changes (dungeons:reforge) before the party re-equips.
8. The party is back at the crossroads with its buffs expired. Re-equip with a loadout that differs from every one that failed (the plugin lists them), then scout again. If the retro says the quest is too big, split it in the tavern instead.
9. Go back to the scouting stage (dungeons:scout) and choose another path. The path that failed stays on the map with what was learned.
