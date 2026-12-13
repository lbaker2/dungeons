---
name: scout
description: The choose-your-own-adventure stage of a Dungeons & Deployments campaign. Rogues and Rangers clear fog, the Wizard lays out paths with odds, and the player picks one or invents their own. Use after the muster.
---

# Scout the paths

1. `campaign_update` with `stage: "scout"`.
2. **Scouts clear the riskiest hidden fog tiles**, in parallel where they don't overlap: **dungeons:rogue** (level 2+) for time-boxed spikes ("does this work at all?"), **dungeons:ranger** (level 3+) for research and tracing ("how does this really behave?"). At level 1 the Wizard scouts by reading the code, and what it can't confirm stays hidden.
3. Mark each scouted tile `confirmed` or `wrong`. A wrong tile that changes the quest sends you back to the tavern with the player.
4. **The Circle** (dungeons:circle) on a quest of DC 13 or more, or one marked risky. Its open questions become fog tiles: scout them as in step 2.
5. **The Wizard scries** two to four paths with `scry_paths`, from the Circle's ruling when there is one, each through the failure trial first. Scouted rooms get advantage; hidden tiles a path depends on give it disadvantage. If the best two are within about 10%, offer the Oracle (level 4+).
6. **The player chooses, or invents a path.** Rate theirs the same way, and treat a clever plan generously.
7. **The Wizard writes the spec** for the chosen path and records the rooms with `plan_rooms`: in order, each with a done condition and a DC, each one model, one policy set or one route. A room bundling a schema, its permissions and its API is three rooms.
   On a **plan quest** the rooms are the planning steps ("draft the tickets", "review them with the player", "file them"), rated on how hard they are to draft and review, not to build.
8. **The Hermit's trial** (level 2+): **dungeons:hermit** gets the path and the spec; put its questions to the player. What they can't explain becomes a hidden fog tile.
9. **The crystal ball** (`gaze`): each room's id and spec, and none of the Wizard's DCs or odds. If Jev doesn't answer, dispatch **dungeons:crystal-ball** with the specs, again without odds. Show the player any room where the ball and the Wizard are 25 points or more apart.
10. **The ready check.** Dispatch **dungeons:fighter** with the spec and its buffs, without the Wizard's odds, to take `ready_check`. For each room the plugin says:
    - **Ready.**
    - **Needs a buff:** grant it if a slot is free, or forge one (dungeons:forge-buff), and check again.
    - **Re-plan:** back to the Wizard to split or re-rate, then check again. Before a re-plan for low confidence, ask the player whether they know something that settles it: that's an **enchantment** (`enchant`, in their words, three at most, only theirs). The Fighter then answers again with it on the blade.

    A wide gap between the Wizard's odds and the Fighter's confidence is the most useful thing on the table: show it. Only the player can wave the party through (`ready_check` `override` with their reason).

**Leave when** a path is chosen, the spec is written and the ready check has passed. The Bard briefs the player (dungeons:briefing) and opens the council (dungeons:council), then crawl (dungeons:crawl).
