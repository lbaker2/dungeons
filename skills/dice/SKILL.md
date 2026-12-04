---
name: dice
description: The dice rules for a Dungeons & Deployments campaign. The difficulty table, the modifiers that count as evidence, advantage and disadvantage, and what each outcome means. Load before calling roll_check or scry_paths.
---

# The dice

The odds come from evidence, not luck. Every risky decision gets a Difficulty Class (DC) and modifiers, and is rolled with `roll_check` (the `mcp__dungeons__roll_check` tool) **before** the party acts. The player watches the roll on the dungeon table and it lands in the ledger.

## Difficulty Class

| DC | Difficulty | Example room |
|---|---|---|
| 5 | Trivial | Rename a field, fix copy |
| 10 | Routine | An endpoint that follows an existing pattern |
| 15 | Hard | A new third-party integration |
| 20 | Very hard | A live data migration across services |
| 25 | Legendary | Rewriting a core system with no downtime |

Raise the DC one step for a wide blast radius (many services, shared data, money, auth, tenancy).

## Modifiers (evidence)

Each modifier needs a short label the player can read. Typical values:

- +2 tests already cover this area
- +2 a similar change shipped before
- +2 the party carries a buff for this terrain
- +1 a Wizard wrote the spec for this room
- +1 a Bard's handoff note (first roll only)
- −2 no rollback path
- −3 touches many services
- −2 an unfamiliar library or API

**Evidence that rests on a skill names it.** When a modifier is really "the party carries a buff for this terrain", put the skill's name in the modifier's `skill` field: `{ label: "Stripe know-how", value: 2, skill: "stripe-billing" }`. The plugin counts it only while someone in the party carries that skill, and recalculates the odds on the table and the map whenever the loadout changes. A skill's record weighs in: an attuned skill (★) counts one more, and a flagged one (⚠) counts −1, whatever its value. Rate skills the party doesn't carry yet the same way: the map shows the player what equipping them would buy.

## Advantage and disadvantage

- **Advantage**: a Rogue or Ranger scouted this room, or the Oracle granted it. Roll two dice, keep the higher.
- **Disadvantage**: an assumption this room depends on is still a hidden fog tile. Roll two, keep the lower.
- Both at once cancel out.

## Outcomes

| Roll | Outcome | What the party does |
|---|---|---|
| Natural 20 | Critical success | Clear the room and look for a room to skip. |
| Total ≥ DC | Success | Clear the room, commit (save point), move on. |
| Miss by 1–4 | Success at a cost | Proceed, but add a side quest or an extra saving throw, and say which. |
| Miss by 5+ | Retreat | Fall back to the last save point and pick another path. |
| Natural 1 | A fog tile flips | An assumption was wrong. Name it, mark it wrong, go back to the tavern. |

**The boss is different.** At the boss stage the dice decide costs only: the boss rolls once per fight at the quest's own DC, and a miss by 5 or more means an extra saving throw, not a retreat (dungeons:boss-fight).

## Rules of the table

- Roll before acting, never after, and never re-roll a result you don't like.
- Don't shade DCs or invent modifiers to make a plan look better. Honest dice are the point.
- Use `scry_paths` to show the odds of several paths without rolling, when the player has a choice to make.

## What a roll is for

Pass `for` on `roll_check` when the roll isn't the quest's own work: `identify` (a save on found loot), `forge` (checking a reforged skill), `round-table`, or `side` for anything else. Side rolls show on the table and in the ledger, but they never count toward the quest's retreats and never send the party back to a save point. Leave `for` out for the quest's own rooms, paths and saves.
