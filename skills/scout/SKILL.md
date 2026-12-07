---
name: scout
description: The choose-your-own-adventure stage of a Dungeons & Deployments campaign. Rogues and Rangers clear fog, the Wizard lays out paths with odds, and the player picks one or invents their own. Use after the muster.
---

# Scout the paths

1. Call `campaign_update` with `stage: "scout"`.
2. Send out scouts for the riskiest hidden fog tiles, in parallel where they don't overlap:
   - **dungeons:rogue** (level 2 and up) for spikes ("does this approach work at all?"), time-boxed.
   - **dungeons:ranger** (level 3 and up) for research and tracing ("how does this really behave?").
   - At level 1, neither is unlocked: the Wizard scouts by reading the code, and tiles it can't confirm stay hidden, so their rooms roll with disadvantage.
3. Update each scouted tile to `confirmed` or `wrong` with `campaign_update`. A wrong tile may change the quest: if it does, go back to the tavern with the player.
4. **The Arcanum and the Circle of Wizards** (dungeons:circle), on a quest of DC 13 or more, or any quest marked risky. The Keeper of the Arcanum researches a codex from reputable sources, then several Wizards plan blind on Sonnet from it, citing a source or our code for every stop, each putting its plan through the failure trial, and the Archmage rules. Its open questions become fog tiles: send the scouts after them as in step 2 before going on. Rooms can't be recorded on a DC 13+ quest until the Archmage has ruled, unless the player skips the Circle with their reason.
5. Dispatch **dungeons:wizard** to lay out two to four paths with `scry_paths`, starting from the Circle's ruling when there is one. Every path goes through the failure trial before it's rated. Rooms a scout cleared get advantage. Hidden tiles a path depends on give it disadvantage.
6. If the two best paths are within about 10% of each other, offer the player a visit to the Oracle (dungeons:oracle, level 4 and up) before choosing.
7. Present the paths and ask the player to choose **or describe their own**. If they invent one, rate it with `scry_paths` too, and treat a good idea generously: a clever plan can skip rooms.
8. Have the Wizard write the spec for the chosen path: rooms in order, each with a done condition and a DC, and record them with `plan_rooms`. Keep each room to one model, one policy set or one route; a room that bundles a schema, its permissions and its API is three rooms.

   **On a plan quest**, the rooms are the planning steps, not the tickets: for example "draft the schema and RLS tickets", "review the drafts with the player", "file the approved tickets". The future tickets are the content of those rooms. Rate each room on how hard it is to draft, review or file well, not on how hard the ticket will be to build. At the ready check the Fighter (or whoever writes the plan) judges the same thing; the skills each ticket will need are recorded with it for its own quest and don't count against slots now. Give the crystal ball the planning step's spec too, not the build spec.
9. **The Hermit's trial** (level 2 and up). Visit **dungeons:hermit** with the chosen path and the spec, and put its questions to the player. They answer in their own words. Anything they can't explain cleanly becomes a hidden fog tile, and the rooms that rest on it roll with disadvantage until it's scouted.

10. **The crystal ball.** Look into it with `gaze`: each planned room's id and spec (what it builds and its done condition), and **none** of the Wizard's DCs or odds. Jev reads it when the player has set Jev up. Otherwise, or if Jev doesn't answer, the result says so: dispatch **dungeons:crystal-ball** with the quest, the win condition and the specs, again with no odds, and it records its own readings. Show the player any room where the ball and the Wizard are 25 points or more apart. While the ball is cloudy or hazy it only advises; once it's clear, it can send a room back at the ready check.

11. **The ready check.** Dispatch **dungeons:fighter** with the spec and its buffs, but **not** the Wizard's odds, and have it take the ready check (`ready_check`): its own confidence and the skills it needs, room by room. The plugin compares the two and calls each room:
   - **Ready**: the Fighter carries what it needs and its confidence is close to the Wizard's odds.
   - **Needs a buff**: grant the missing skill at the muster if a slot is free (`campaign_update` party), or forge one (dungeons:forge-buff), then check that room again.
   - **Re-plan**: the Fighter is far less sure than the Wizard, or the room needs more skills than it can carry. Send it back to the Wizard to split or re-rate (`plan_rooms`), then check again.

   Before a re-plan for low confidence, ask the player one question: do they know something that settles it? If they do, that's an **enchantment** (see below), and the Fighter answers the room again with it on the blade.

   A wide gap between the Wizard's odds and the Fighter's confidence is the most useful thing on the table: show it to the player. Only the player can wave the party through an unfinished check (`ready_check` with `override` and their reason), and the ledger records it.

## Enchantments

An enchantment is the player's own knowledge put on the Fighter's blade for this quest: a constraint or a fact only they know, such as "reuse the existing auth middleware" or "no new dependencies". Record it with `enchant`, in the player's words, on the rooms it touches or on every room.

- **Only the player enchants.** Never cast one from your own idea or the Wizard's. You may ask for one when a room is heading for a re-plan.
- **No slot.** It isn't a buff and doesn't count against the Fighter's slots. The blade holds three; a fourth means the knowledge belongs in the spec, so take it back to the tavern.
- **It binds.** The plugin adds the enchantments to the brief of the Fighter, the Cleric and the Paladin when they're dispatched. The Paladin checks the work honors them under the Lens of Law.
- **It counts.** Casting or lifting one before the crawl clears the last ready check, so the Fighter answers again with it on the blade.
- **It can be wrong.** If the Fighter finds one wrong or impossible, it stops and reports. Put that to the player, and lift it (`enchant` with `lift` and their reason) only on their word.
- Enchantments last until the quest is won. A defeat keeps them for the next attempt; the retro may lift one.

**Leave when** a path is chosen, the spec is written, and the ready check has passed. Then crawl (dungeons:crawl).

When the ready check passes, the Bard briefs the player on the crawl ahead (dungeons:briefing) and opens the council (dungeons:council) before the first Fighter goes in.
