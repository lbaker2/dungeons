---
name: reforge
description: The Forge of Dungeons & Deployments. Apply a change the Round Table approved to a skill's SKILL.md and record it, so the skill tempers to its next rank (+1, +2, Legendary) on its next won quest. Use after the Round Table approves a change.
---

# The Forge

A reforge applies one approved change to one skill.

1. **Find the skill's file.** The repo's `.claude/skills/<name>/SKILL.md`, the player's `~/.claude/skills/<name>/SKILL.md`, or a plugin's. A skill in a plugin you don't own can't be edited in place: copy it into the repo's `.claude/skills/` as your own fork first, and say so to the player.
2. **Make the change small and specific.** Add the missing technique, fix the misleading line, or cut what the party never used. Keep the skill short: a bloated buff wastes its slot.
3. **Leave a mark.** Add one line under a `## Forged` heading at the bottom of the skill: the date and the change, in a sentence. That's the skill's own history.
4. **Record it** with `forge`: the `name` and the `change`. For found loot, pass the `path` too, so its fingerprint follows your fork.

## Ranks

| Rank | How |
|---|---|
| Common | Every skill starts here. |
| +1, +2, +3 | Each reforge **tempers** the skill: it earns the next rank on its next won quest. |
| Legendary | +3 and attuned. |

A reforge clears a flagged skill's failures, so it gets a fresh start; its old record stays in the ledger. A rank is only earned by winning with the reforged skill, never by forging alone.
