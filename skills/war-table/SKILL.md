---
name: war-table
description: The war table of Dungeons & Deployments. Draw the campaign map from a Linear initiative (projects become arcs, project milestones become milestones), plan the current arc in full with foresight of the next, and redraw it when an arc ends. Use for session zero of a campaign, and after an arc's last milestone.
argument-hint: "[Linear initiative]"
---

# The war table

Before any quest, the party gathers around a map of the whole campaign. The map comes from Linear, read as it already is. Don't create or change anything in Linear, and don't ask the team for new labels or statuses, unless the player asks you to.

## Before you start

The map is read with Linear's tools (a Linear MCP server or connector). If none are available in this session, stop and tell the player how to connect one, from the plugin's README: in Claude Code, `claude mcp add --transport http linear https://mcp.linear.app/mcp/readonly`, then `/mcp` to sign in. Don't draw a map from memory or guesswork.

## Session zero: draw the map

1. **Find the campaign.** Ask the player which Linear initiative this is, or use the one they named: $ARGUMENTS. Read it with the Linear tools. The initiative is the **campaign**.
2. **State the outcome.** Write it as a win condition, "You'll know you've won when…", from the initiative's description. Confirm it with the player.
3. **Lay out the arcs.** Each project in the initiative is an **arc**, in the order the team plans them (target dates, then the order Linear lists them).
   - Completed projects are **done**.
   - The project the team is working in now is the **current** arc. Ask if it isn't clear.
   - The project after it is the **next** arc: you plan it in **foresight**.
   - Every project beyond that is **fog**: a name, and a rumored villain if one is obvious. Nothing more.
4. **Name the villains.** For the current and next arcs, name with the player the one problem that makes the arc hard: trust, scale, confusion, a migration, a deadline. Take it from the project's description and risks. The villain tells the muster which lenses and buffs the arc needs.
5. **Place the milestones.** Each project milestone is a **milestone**.
   - **Current arc:** give each milestone a **check**, a state of the world you can verify, not "finish these tickets". Give it two or three **routes**, each rated with a DC and modifiers like any path (dispatch **dungeons:wizard** if the routes need real thought). Mark the route the team has already chosen, if any. A milestone with a single route is fragile: one bad roll stalls the campaign, so look for a second.
   - **Next arc:** list its milestones and sketch their routes by name only. Don't rate them yet; you'll rate them when the arc becomes current.
6. **Record it** with `map_update`: the campaign, the outcome, the source initiative, and every arc. The plugin enforces the depth: one current arc, one in foresight, the rest under fog.
7. Show the player the map and the Map tab on the dungeon table.

## The tavern door

Every quest earns its place. In the tavern, link the quest to the milestone it moves with `campaign_update` `milestone` (the milestone's id on the map). If the quest is a Linear issue, its project milestone is the link. A quest that moves no milestone is a **side quest** (`milestone: "side"`): still allowed, but it shows as a detour.

## When a milestone falls

In town, after the quest's XP is claimed, check the milestone it moved. When its check is verifiably true and the player agrees, call `milestone_reached` with the evidence. **The party levels up**, on top of the XP from quests. Hold a Round Table over the route that got you there.

## Redraw at an arc's end

When the last milestone of the current arc falls, or the villain turns out to be different from what you thought, come back here:

1. Read the initiative from Linear again.
2. The current arc becomes **done**, the next arc becomes **current**, and the first fog arc comes into **foresight**.
3. Rate the new current arc's routes, give its milestones checks, and sketch the new next arc.
4. Record the whole map with `map_update`. Milestones already reached stay reached.

A villain that turned out different is a pivot, not a failure. Say so to the player.
