---
name: forge-buff
description: Forge a new buff for Dungeons & Deployments, a skill an agent loads for one dungeon. Covers where buffs live (user, repo or organization), naming, and writing the SKILL.md. Use when the party needs a buff that doesn't exist yet.
argument-hint: "[what the buff should teach]"
---

# Forge a buff

A buff is an ordinary skill: a folder with a `SKILL.md`. The DM grants it by name for one dungeon, and the agent loads it with the Skill tool. The Artificer crafts new buffs on a commission from the Round Table (dungeons:reforge); this is its reference for where they live and how they're written. Forge one for: $ARGUMENTS

## Where it lives

Ask the player which armoury it belongs in:

- **Repo** (`.claude/skills/<name>/SKILL.md` in the project, committed): knowledge about this codebase, such as its migrations or a vendor it integrates. Everyone who works in the repo gets it.
- **User** (`~/.claude/skills/<name>/SKILL.md`): the player's own techniques, carried into every project.
- **Organization**: shared across teams by packaging it in a plugin from the organization's marketplace. Write it in the repo first, then the player can move it.

## Writing it

- **Name**: short, kebab-case, named for the terrain (`rails-migrations`, `stripe-api`, `tenant-scoping`). The name is how the DM grants it.
- **Description**: one sentence on when it helps. That's what the DM reads when choosing buffs.
- **Body**: what an agent needs to do better in that terrain and nothing else: the codebase's patterns, the traps, the commands, links to the docs. Keep it under about 150 lines. A buff that's too big wastes its slot.

Show the player the draft before writing it, then write the file where they chose.
