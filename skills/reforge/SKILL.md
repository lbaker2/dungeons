---
name: reforge
description: The Forge of Dungeons & Deployments. The Artificer crafts each commission the Round Table approved, a fresh agent tries the skill, the player approves the change, and the forge records it so the skill tempers to its next rank (+1, +2, Legendary) on its next won quest. Use after the Round Table approves a commission.
---

# The Forge

The party names what it needs at the Round Table; the Artificer crafts it. One commission at a time:

1. **Send for the Artificer.** Dispatch **dungeons:artificer** with the commission id (`w1`) in the brief. The plugin hands it the commission: the need, why, the evidence and what done looks like. Don't edit the skill yourself, and don't tell the Artificer how: the commission is the what, the Artificer owns the how.
2. **Read the report.** The Artificer brings back the change (the diff), and a **trial**: a scenario and what right looks like.
3. **Run the trial.** Dispatch a fresh **general-purpose** agent with only this: "Load the skill `<name>` with the Skill tool. Then: `<scenario>`. Don't edit any files; say what you would do and why." Don't give it the commission, the quest or what right looks like.

   Run it on the model that will use the skill, so a skill only passes if the class that loads it can follow it: `model: "sonnet"`, `effort: "medium"` by default, since most of the party builds, fixes, reviews and writes on Sonnet. Use `model: "opus"` only when the skill is only for the Opus classes (the Wizard, Archmage, Oracle, boss or Artificer). For a skill both use, try it on Sonnet: if Sonnet can follow it, so can Opus.
4. **Judge it** against what right looks like.
   - **Passed**: go on.
   - **Failed**: dispatch the Artificer again with the same commission id and the trial's answer. It gets three visits; after that the plugin sends the commission back to the player, to sharpen the need, skip the trial on their word, or withdraw it.
5. **The player approves.** Show the change and the trial's answer. Only on their yes:
6. **Record it** with `forge`: the `commission`, the `change`, `trial: "passed"`, the `trialModel` it passed on and a `trialNote`. For found loot, pass the `path` too, so its fingerprint follows your fork.

**A plugin's own skills** (`dungeons:dice`, `dungeons:town`...) are never edited in place: the plugin's folder is a cache that every update replaces. The Artificer writes the change as **house rules** in `.dungeons/house-rules.md` at the repository's root, under the skill's name; the plugin hands them over every time the skill loads, and they win where the two disagree. The player can edit that file by hand too. A trial the player chose to skip goes as `trial: "skipped"` with their `skipReason`.

To drop a commission nobody needs now, call `forge` with the `commission` and `withdraw`: the player's reason.

## Ranks

| Rank | How |
|---|---|
| Common | Every skill starts here. |
| +1, +2, +3 | Each forge **tempers** the skill: it earns the next rank on its next won quest. |
| Legendary | +3 and attuned. |

A forge clears a flagged skill's failures, so it gets a fresh start; its old record stays in the ledger. A rank is only earned by winning with the forged skill, never by forging alone.
