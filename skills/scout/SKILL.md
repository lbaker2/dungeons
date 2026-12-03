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
4. Dispatch **dungeons:wizard** to lay out two to four paths with `scry_paths`. Rooms a scout cleared get advantage. Hidden tiles a path depends on give it disadvantage.
5. If the two best paths are within about 10% of each other, offer the player a visit to the Oracle (dungeons:oracle, level 4 and up) before choosing.
6. Present the paths and ask the player to choose **or describe their own**. If they invent one, rate it with `scry_paths` too, and treat a good idea generously: a clever plan can skip rooms.
7. Have the Wizard write the spec for the chosen path: rooms in order, each with a done condition and a DC, and record them with `plan_rooms`. Keep each room to one model, one policy set or one route; a room that bundles a schema, its permissions and its API is three rooms.
8. **The Hermit's trial** (level 2 and up). Visit **dungeons:hermit** with the chosen path and the spec, and put its questions to the player. They answer in their own words. Anything they can't explain cleanly becomes a hidden fog tile, and the rooms that rest on it roll with disadvantage until it's scouted.

9. **The ready check.** Dispatch **dungeons:fighter** with the spec and its buffs, but **not** the Wizard's odds, and have it take the ready check (`ready_check`): its own confidence and the skills it needs, room by room. The plugin compares the two and calls each room:
   - **Ready**: the Fighter carries what it needs and its confidence is close to the Wizard's odds.
   - **Needs a buff**: grant the missing skill at the muster if a slot is free (`campaign_update` party), or forge one (dungeons:forge-buff), then check that room again.
   - **Re-plan**: the Fighter is far less sure than the Wizard, or the room needs more skills than it can carry. Send it back to the Wizard to split or re-rate (`plan_rooms`), then check again.

   A wide gap between the Wizard's odds and the Fighter's confidence is the most useful thing on the table: show it to the player. Only the player can wave the party through an unfinished check (`ready_check` with `override` and their reason), and the ledger records it.

**Leave when** a path is chosen, the spec is written, and the ready check has passed. Then crawl (dungeons:crawl).
