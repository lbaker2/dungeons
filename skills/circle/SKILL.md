---
name: circle
description: The Circle of Wizards in Dungeons & Deployments. The Keeper of the Arcanum researches a codex of how this is built and where it breaks, then several Wizards plan the same quest blind on Sonnet from it, each putting its plan through the failure trial, and the Archmage on Opus rules on them; splits and unstopped failures become fog tiles for the scouts. Needed before rooms are planned on a quest of DC 13 or more. Use in the scout stage, before the paths are scried.
---

# The Circle of Wizards

One Wizard planning alone takes the first plausible road and misses the pitfall at its end. The Circle plans the same quest several times, blind, from sources outside the models, and a stronger mind rules. Agreement reached blind is evidence; a split is fog.

0. **Open the Arcanum.** Dispatch **dungeons:arcanum** with the quest, the win condition and the fog tiles. The Keeper records a codex with `codex`: how this is usually built, where it breaks (each pitfall citing its sources), and the sources, tiered canon, field or hint. Show the player the blueprint and pitfalls in a few lines. No codex, no Circle.
1. **Convene** with `circle` `action: "convene"`. The size follows the quest DC (two Wizards, three at DC 15, four at DC 20). Pass `risky: true` for concurrency, money, data loss or anything irreversible (one more seat), or `size` if the player names one.
2. **The Wizards plan blind.** Dispatch **dungeons:wizard** once per seat, in parallel, each with the same brief: quest, win condition, fog tiles, scout findings. Never show one Wizard another's plan. The plugin runs each seat on Sonnet and hands it its seat, the codex and the failure trial to run. Each records its plan with `circle` `action: "plan"`; a stop without a citation is refused.
3. **The Archmage rules.** Dispatch **dungeons:archmage** once the plans are in; the plugin hands it every plan. It rules on where they agree and split, seals the ruled plan's trial, and records it with `circle` `action: "ruling"`. Tell the player the approach, why, and what's open.
4. **Scout what's open.** Each open question is now a hidden fog tile. Send the scouts after them before scrying (dungeons:scout): the Rogue for our code, the Ranger for docs and outside systems, the Herald when only a person knows.
5. **Scry from the ruling.** The Wizard lays out the paths with `scry_paths`, the ruled approach first. If the Circle agreed and every trial line has a stop backed by more than a hint, that path may carry "the Circle agreed" +2. A path resting on a hidden tile rolls with disadvantage.

The ruled trial goes into the spec, and the plugin hands it to the boss, who tests that the build stops each failure.

## When the Circle sits

Always on a quest of DC 13 or more (`plan_rooms` waits for the ruling), on any quest marked risky, and again after a retreat that proves the ruled plan wrong. Only the player can skip it: `circle` `action: "skip"` with their words.

## What it is not

Not a vote: the Archmage rules on reasons, and one Wizard who found the failure beats two who didn't. Not a shared draft: a Wizard that has seen another's plan isn't blind. Not memory: a pitfall nobody can cite is a hint at best. And not thrown away: a codex that carried a quest is worth forging into a buff at the Round Table (dungeons:forge-buff).
