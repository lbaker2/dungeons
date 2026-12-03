---
name: levels
description: The leveling rules for Dungeons & Deployments. Party levels and what each unlocks, the quest difficulty cap, buff slots by level, how XP is earned, and how skills become attuned or flagged. Load before rating a quest, mustering a party or claiming XP.
---

# Levels

The party starts small and earns its way to harder dungeons. Progress is kept per project by the plugin and shown on the dungeon table (the XP bar, the **Party** tab's player sheets, and the **Vault** tab). Read the current level and XP with `campaign_update` and no fields.

## The ladder

| Level | XP | Quests up to | Unlocks |
|---|---|---|---|
| 1 Novice | 0 | DC 10 | Fighter, Cleric, Bard, Wizard |
| 2 Adept | 100 | DC 12 | Rogue, the Hermit |
| 3 Veteran | 300 | DC 15 | Ranger, the Paladin's extra lenses |
| 4 Champion | 600 | DC 18 | The Oracle, parallel Fighters |
| 5 Legend | 1000 | DC 30 | Legendary quests: live migrations, multi-service work |

**Milestones level the party too.** Reaching a milestone on the campaign map (dungeons:war-table) raises the party one level, on top of what quests pay.

The Paladin, the Boss and the DM are at the table at every level. A locked class can't be mustered or dispatched: the plugin refuses it and says when it unlocks. Don't work around a lock; use an unlocked class.

**Buff slots** grow by one per level, up to each class's cap (Bard 2; Rogue, Fighter, Cleric 3; Wizard, Ranger 4). The Paladin's extra lens slots start at level 3; Warding and Law are always on its base sheet.

## Too big a quest

In the tavern, rate the whole quest on the DC table and record it with `campaign_update` `questDc`. If it's above the level's cap, the plugin warns that it's too big. Then don't start it: split it with the player into smaller quests the party can win now, take the first, and leave the big one on the map for later.

## XP

Claim XP with `quest_result`:

- **Victory**: DC × 5, plus 10 per blocker caught before the merge (up to 5), plus 25 if it merged. The quest ends.
- **Defeat with a retro**: 25 + DC × 2, if the retro says what was learned and what to equip differently (40 characters at least). The party goes back to the crossroads to re-equip and try again.
- **Defeat without a retro**: nothing.
- **Lucky rolls**: nothing, ever. Rolls don't pay, so there's no reason to shade a DC.

## Attunement

Every buff equipped on an attempt is credited with its outcome:

- **Attuned ★**: won 3 or more quests, and at least twice as many as it lost. Trusted on harder terrain: prefer attuned skills for high-DC rooms.
- **Flagged ⚠**: lost 2 or more, and more than it won. Rework it with the player (dungeons:forge-buff) before equipping it again.
- **Proving ◆**: everything else.

## Out of slots

If the skills a quest needs won't fit the party's slots, that's a sizing signal, not a reason to cram. Different terrains: split the quest. One terrain in fragments: forge the skills into one. The recipe is `${CLAUDE_PLUGIN_ROOT}/recipes/too-many-buffs.md`.

## Ranks and found loot

- **Ranks**: a skill reforged at the forge (dungeons:reforge) tempers to its next rank, +1, +2, +3, on its next won quest. +3 and attuned is **Legendary**.
- **Found loot**: a skill from outside arrives unidentified (?) and can't be equipped until the Paladin identifies it (dungeons:identify). Cursed loot (☠) is refused. Guild skills arrive identified.

## After a defeat

A failed attempt is recorded with the loadout it carried. At the crossroads, equip a **different** loadout than any that already failed this quest; the plugin lists them. Swap a flagged skill, add the skill the retro says was missing, or forge a new one.
