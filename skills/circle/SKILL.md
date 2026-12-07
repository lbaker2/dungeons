---
name: circle
description: The Circle of Wizards in Dungeons & Deployments. The Keeper of the Arcanum researches a codex of how this is built and where it breaks, then several Wizards plan the same quest blind on Sonnet from it, each putting its plan through the failure trial, and the Archmage on Opus rules on them; splits and unstopped failures become fog tiles for the scouts. Needed before rooms are planned on a quest of DC 13 or more. Use in the scout stage, before the paths are scried.
---

# The Circle of Wizards

One Wizard planning alone goes down the first plausible road and doesn't see the pitfall at its end. The Circle plans the same quest several times, blind, and lets a stronger mind rule on the plans. Agreement reached blind is evidence. A split is fog.

Blind Wizards planning from memory share the same training, so their agreement can be one habit repeated. The Arcanum breaks that: every Wizard plans from sources outside the models, and every claim that a failure is stopped cites what says so.

0. **Open the Arcanum.** Dispatch **dungeons:arcanum** with the quest, the win condition and the fog tiles. The Keeper researches how this kind of thing is built elsewhere and where it breaks, from reputable sources, and records the codex with `codex`: the blueprint, the pitfalls (each citing its sources) and the sources, tiered canon, field or hint. Show the player the blueprint and pitfalls in a few lines. The Circle doesn't convene without a codex.

1. **Convene.** Call `circle` with `action: "convene"`. The plugin sets the size from the quest DC: two Wizards, three at DC 15, four at DC 20. Pass `risky: true` when the player or you think the quest is riskier than its DC (concurrency, money, data loss, anything irreversible), and it seats one more. If the player asks for a number, pass `size`.
2. **The Wizards plan blind.** Dispatch **dungeons:wizard** once per seat, in parallel, with the same brief: the quest, the win condition, the fog tiles, the enchantments and any scout findings so far. Never give one Wizard another's plan. The plugin runs each seat on Sonnet and tells it its seat number. Each Wizard reads the code, plans, and puts its plan through the failure trial:
   - a crash or kill halfway through
   - the same thing happening twice (a retry, a duplicate, a replay)
   - two actors at once (a race, a stale read, a slow worker waking after someone else took over)
   - a dependency that's slow, down or wrong
   - old data, old clients or a half-applied change
   - the edges: empty, huge, malformed, unauthorized, another tenant

   For each failure that applies, it says what in the plan stops it and **cites what says the stop works**: a codex source by id (`s2`), an https link it found itself, or a path in our code (`src/outbox.ts:42`). A stop with no citation is refused; a failure nothing stops is left empty. Each records its plan with `circle` (`action: "plan"`).
3. **The Archmage rules.** When the plans are in, dispatch **dungeons:archmage**. The plugin hands it every plan. It reads the code and the codex, weighs each stop by what it cites (our code and canon over field write-ups, field over hints), rules on where the plans agree and split, seals the ruled plan's failure trial, and records the ruling with `circle` (`action: "ruling"`). Read the ruling to the player: the approach, why, and what's open.
4. **Scout what's open.** Every open question, whether it's a split the code couldn't settle or a failure nothing stops, is now a hidden fog tile (`c1`, `c2`...). Send the scouts after them before scrying (dungeons:scout): the Rogue to spike our own code, the Ranger for docs and how outside systems behave, the Herald when only a person knows. Record what they find with `campaign_update`.
5. **Scry from the ruling.** Dispatch **dungeons:wizard** to lay out the paths with `scry_paths`: the ruled approach first, and any seat's approach the Archmage didn't rule out beside it. When the Circle agreed and every trial line has a stop backed by something better than a hint, the ruled path may carry the modifier "the Circle agreed" +2. A path resting on a tile still hidden rolls with disadvantage.

The ruled trial goes into the spec the Wizard writes, and the plugin hands it to the boss, who tests that the build really stops each failure.

## When the Circle sits

- **Always** on a quest of DC 13 or more: `plan_rooms` waits for the ruling.
- **On any quest** the player or you mark risky.
- **Again** after a retreat that proves the ruled plan wrong: convene a new Circle with what the retreat taught in the brief.

Only the player can skip it, with their reason: `circle` with `action: "skip"` and their words.

## What the Circle is not

- **Not a vote.** The Archmage rules on reasons, not a count. One Wizard who found the failure the others missed beats two who didn't.
- **Not a shared draft.** A Wizard who has seen another's plan is no longer blind, and its agreement proves nothing.
- **Not memory.** A pitfall the Wizards "just know" and can't cite is a hint at best. The codex and the citations are how the Circle plans from what's written down, not from what a model remembers.
- **Not thrown away.** A codex that carried a quest is a buff waiting to be forged: at the Round Table, propose forging it (dungeons:forge-buff) so the next quest on the same terrain starts with it.
