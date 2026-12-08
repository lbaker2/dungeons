---
name: muster
description: Choose the party for a Dungeons & Deployments quest and grant each member its buffs (skills for this dungeon only), within its slot limit. Use after the tavern, before scouting.
---

# Muster the party

1. Call `campaign_update` with `stage: "muster"`.
2. Read the party's level, XP and Vault with `campaign_update` (no fields). Locked classes can't join: the plugin refuses them and says when they unlock (dungeons:levels has the ladder). Read the terrain and propose a build from unlocked classes. Starting points:

| Terrain | Party |
|---|---|
| Greenfield feature | Wizard, Fighter, Cleric, Bard |
| Legacy migration | Rogue ×2, Wizard, Fighter, Cleric |
| Auth, payments, tenancy | Paladin, Wizard, Fighter, Cleric |
| Production bug hunt | Ranger, Rogue, Cleric |

   The Paladin and the boss join every quest for the saves and the boss fight; they don't need a slot in the build.

3. Grant buffs. A buff is a skill the agent loads for this dungeon only. List what's available with your knowledge of the session's skills (user-level, the repo's `.claude/skills`, plugins) and pick ones that match the terrain. Slots are the context budget, and they grow with the party's level: one per level, up to each class's cap (dungeons:levels has the numbers). The player sheets on the table show each member's slots.

   - Prefer **attuned ★** skills for the hardest rooms; they've proven themselves.
   - Don't equip a **flagged ⚠** skill until it's been reforged (dungeons:reforge).
   - Prefer higher ranks (+1, +2, Legendary) for harder rooms: they've been reforged and proven.
   - **Found loot** from outside must be identified first (dungeons:identify). The plugin refuses unidentified and cursed items, and re-checks found loot's files at every muster.
   - After a defeat, the loadout must differ from every loadout that already failed this quest.

   The Paladin always carries dungeons:lens-warding and dungeons:lens-law. From level 3 it can take extra lenses, like dungeons:lens-clarity on front-end terrain.

4. **Check the fit.** If the skills the quest needs don't fit in the party's slots at this level, stop and read the signal before forcing it: different terrains mean the quest is too big (split it in the tavern), and one terrain in fragments means the skills are too narrow (forge them into one at the next Round Table). The recipe at `${CLAUDE_PLUGIN_ROOT}/recipes/too-many-buffs.md` has the steps and an example.
   **The creed isn't mustered.** Skills in the party's creed (read it with `creed`, no fields) bind their classes on every quest with no slot: don't grant them as buffs. When the player says a skill is a standing rule (how the party writes, say), not something for this dungeon, offer to swear it into the creed with `creed` instead, in their words.
5. Show the player the party and buffs and let them swap. A buff that doesn't match the terrain gives nothing and still takes a slot.
6. Record the final party with `campaign_update` `party: [{ class, buffs }]`. Buffs over the limit are dropped and reported.

If no skill exists for a buff the party clearly needs, say so: the player can forge one (dungeons:forge-buff).

**Leave when** the party is set. Then scout (dungeons:scout).
