---
name: war-table
description: The war table of Dungeons & Deployments. Draw the campaign map from a Linear initiative (projects become arcs, project milestones become milestones), plan the current arc in full with foresight of the next, and redraw it when an arc ends. Use for session zero of a campaign, and after an arc's last milestone.
argument-hint: "[Linear initiative]"
---

# The war table

Before any quest, the party gathers around a map of the whole campaign. The map comes from Linear, read as it already is. Don't create or change anything in Linear, and don't ask the team for new labels or statuses, unless the player asks you to.

## Before you start

The map is read with Linear's tools (a Linear MCP server or connector). If none are available in this session, stop and tell the player how to connect one, from the plugin's README: in Claude Code, `claude mcp add --transport http linear https://mcp.linear.app/mcp/readonly`, then `/mcp` to sign in. Don't draw a map from memory or guesswork.

## Read only as deep as you plan

The map has one arc in full, one in foresight and the rest in fog, so read Linear the same way. A whole initiative, every project's issues and comments included, is far more text than the map needs, and pulling it all into the conversation can make the session slow, then fail.

- **Send the Cartographer.** Dispatch **dungeons:cartographer** to read Linear and come back with a draft of the map, so the raw Linear results stay in its context and only the draft reaches yours. Brief it with the initiative and the reading limits below, and ask for under 400 words: the outcome, each arc's name, status and target date, and for the current and next arcs their description in two lines and their milestones (name, target date, one line each).
- **Reading limits.** The initiative and its list of projects. For the **current** arc: the project and its milestones. For the **next** arc: the project's milestones only. For **fog** arcs: the name from the project list, nothing else. **Never list issues** at the war table: issues are quests, and they're read one at a time in the tavern. No comments, no documents, no updates. When a list tool has a limit, set it; when it pages, stop at the first page unless the arc you need is missing.
- **If you read Linear yourself** (no Cartographer available), keep to the same limits, one call at a time.

## Naming the land

Every arc, milestone, villain and boss gets a name from the campaign's world (`lore`, `villainLore`, `bossLore`). The map shows that name, with the real one beneath it, so nobody has to decode anything. Keep these rules:

- **Hint at the real thing.** Money is a mint, a toll or a counting house; auth is a gate or a warden; a data migration is a river crossing; performance is a long climb; a third-party API is a foreign court. Someone who knows the project should smile and recognize it.
- **One world per campaign.** Pick a setting from the campaign's subject in session zero (a trading coast for billing, a frozen north for infrastructure) and name everything from it, so the map reads as one place.
- **Two to five words.** "The Toll Gate of First Coin", not a sentence.
- **Villains and bosses are figures.** Trust becomes "the Wraith of Doubt"; a customer with impossible terms becomes "the Procurement Hydra".
- **Original only.** Never borrow names, places or characters from games, books or films.
- **Stable.** Names carry over when the map is redrawn; leave `lore` out to keep one. Rename only when the player asks, and use any names the player gives.

## Session zero: draw the map

1. **Find the campaign.** Ask the player which Linear initiative this is, or use the one they named: $ARGUMENTS. The initiative is the **campaign**. If this repository already has a campaign on another initiative, this one needs its own: call `campaigns` with a short name for it (such as `billing`) before drawing, so the other campaign's map isn't replaced. Read it within the limits above, through the Cartographer.
2. **State the outcome.** Write it as a win condition, "You'll know you've won when…", from the initiative's description. Confirm it with the player.
   **Name the big boss**: the hardest thing standing between the party and that outcome, which the team usually knows from the start even when its arc is still fog (a migration nobody wants to touch, a customer with impossible terms). Pass it as `boss` with a one-line `bossNote`. It waits at the end of the road on the map.
3. **Lay out the arcs.** Each project in the initiative is an **arc**, in the order the team plans them (target dates, then the order Linear lists them).
   - Completed projects are **done**.
   - The project the team is working in now is the **current** arc. Ask if it isn't clear.
   - The project after it is the **next** arc: you plan it in **foresight**.
   - Every project beyond that is **fog**: a name, and a rumored villain if one is obvious. Nothing more.
4. **Name the villains.** For the current and next arcs, name with the player the one problem that makes the arc hard: trust, scale, confusion, a migration, a deadline. Take it from the project's description and risks. The villain tells the muster which lenses and buffs the arc needs.
5. **Place the milestones.** Each project milestone is a **milestone**.
   - **Current arc:** give each milestone a **check**, a state of the world you can verify, not "finish these tickets". Give it two or three **routes**, each rated with a DC and modifiers like any path (dispatch **dungeons:wizard** if the routes need real thought). Where a route gets easier with a skill, tie that modifier to the skill (`skill` on the modifier): the map's odds then rise as the party equips it, and show what's missing until it does. Mark the route the team has already chosen, if any. A milestone with a single route is fragile: one bad roll stalls the campaign, so look for a second.
   - **Next arc:** list its milestones and sketch their routes by name only. Don't rate them yet; you'll rate them when the arc becomes current.
6. **Record it** with `map_update`: the campaign, the outcome, the source initiative, and every arc. The plugin enforces the depth: one current arc, one in foresight, the rest under fog.
7. Show the player the map and the Map tab on the dungeon table.

## The tavern door

Every quest earns its place. In the tavern, link the quest to the milestone it moves with `campaign_update` `milestone` (the milestone's id on the map). If the quest is a Linear issue, its project milestone is the link. A quest that moves no milestone is a **side quest** (`milestone: "side"`): still allowed, but it shows as a detour.

## When a milestone falls

In town, after the quest's XP is claimed, check the milestone it moved. When its check is verifiably true and the player agrees, call `milestone_reached` with the evidence. **The party levels up**, on top of the XP from quests. Hold a Round Table over the route that got you there.

## Redraw at an arc's end

When the last milestone of the current arc falls, or the villain turns out to be different from what you thought, come back here:

1. Read the initiative from Linear again, within the same limits: the project list, then the new current arc in full and the new next arc's milestones.
2. The current arc becomes **done**, the next arc becomes **current**, and the first fog arc comes into **foresight**.
3. Rate the new current arc's routes, give its milestones checks, and sketch the new next arc.
4. Record the whole map with `map_update`. Milestones already reached stay reached.

A villain that turned out different is a pivot, not a failure. Say so to the player.

Once the map is drawn, the Bard briefs the player on the campaign (dungeons:briefing), and the player can question the party at the council (dungeons:council).
