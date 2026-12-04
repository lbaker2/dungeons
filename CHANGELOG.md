# Changelog

Claude Code updates an installed plugin only when this version changes, so every release bumps `version` in `.claude-plugin/plugin.json`.

## 0.2.0 (2026-12-03)

**New**
- **The war table**: a campaign map read from a Linear initiative (projects are arcs, project milestones are milestones). Reaching a milestone levels the party. A Cartographer reads Linear for it, only as deep as the map plans.
- **The ready check**: before the crawl, the Fighter rates its own confidence and needs for each room, blind to the Wizard's odds. The crawl waits until every room is ready.
- **Enchantments**: your own knowledge for one quest, put on the Fighter's blade. No buff slot, three at most, and binding on the Fighter, Cleric and Paladin.
- **The crystal ball**: a blind estimate of each room from Jev (TypeSafe's classifier), or from Sonnet when Jev isn't set up. Played rooms are scored, and the ball earns a say once it proves better calibrated than the party.
- **Plan quests**: a quest whose deliverable is a plan is judged on writing and filing it, not on building every ticket in it.
- **`/dungeons:setup`** checks the pane, Linear, Jev, git and the GitHub CLI, and names the fix for anything missing.
- **The Map tab** shows one chapter at a time: a road across the campaign, then one arc as a trail of milestones.
- The too-many-buffs recipe, issue forms, and install instructions with prerequisites.

**Fixed**
- Text cut to length could split an emoji, which breaks every later request in a session. Saved state is repaired on load.
- A side task's rolls (such as identifying found loot) no longer count as the quest's retreats, and a retreat is counted once. `fixRetreats` corrects a wrong count, with a reason in the ledger.
- Reading a whole Linear initiative into the conversation at the war table.

**Changed**
- Jev's key can stay in your keyring: `jev_token_command` runs a lookup once a session.

**To update**: `claude plugin update dungeons`, then start a new session.

## 0.1.0 (2026-12-02)

The first campaign: class agents, buffs as skills, review lenses as saving throws, the stages from the tavern to town, the dungeon table pane with dice, the automatic ledger, levels and XP, the Round Table, the Forge, found loot, the Oracle and the Hermit.
