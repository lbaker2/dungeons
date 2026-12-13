---
name: war-table
description: The war table of Dungeons & Deployments. The Cartographer draws the campaign map from a Linear initiative (projects become arcs, project milestones become milestones) and records it; the plugin keeps it from there. Use for session zero of a campaign, or when the player wants the map redrawn or renamed.
argument-hint: "[Linear initiative]"
---

# The war table

Before any quest, the party gathers around a map of the whole campaign. The map comes from Linear, read as it already is, and the **Cartographer** keeps it: it reads Linear, names the land, and records the map itself. You don't read Linear for the map and you don't call `map_update`. Don't create or change anything in Linear unless the player asks.

## Before you start

The Cartographer reads with Linear's tools (a Linear MCP server or connector). If none are available in this session, stop and tell the player how to connect one, from the plugin's README: in Claude Code, `claude mcp add --transport http linear https://mcp.linear.app/mcp/readonly`, then `/mcp` to sign in. Don't draw a map from memory or guesswork.

## Session zero: draw the map

1. **Find the campaign.** Ask the player which Linear initiative this is, or use the one they named: $ARGUMENTS. If this repository already has a campaign on another initiative, this one needs its own: call `campaigns` with a short name for it (such as `billing`) first, so the other campaign's map isn't replaced.
2. **Send the Cartographer.** Dispatch **dungeons:cartographer** with the initiative and any names or a big boss the player has in mind, in their words. It reads only as deep as the map plans, names the land, records the map, and reports back in two lines.
3. **Show the player** the Map tab on the dungeon table (or `/dungeon-map`), and the outcome the Cartographer wrote: "You'll know you've won when…". If they want an outcome, a villain or a name changed, send the Cartographer again with their words.

Routes stay unrated on the map. A route is rated when a quest heads to its milestone: in the tavern, `campaign_update` `milestone` with the quest's DC records the quest as the route there, with its odds.

## The tavern door

Every quest earns its place. In the tavern, link the quest to the milestone it moves with `campaign_update` `milestone` (the milestone's id on the map). If the quest is a Linear issue, its project milestone is the link. A quest that moves no milestone is a **side quest** (`milestone: "side"`): still allowed, but it shows as a detour.

## What the plugin does from here

- **A milestone falls only on the player's word.** When a quest that moves a milestone is won and its PR merges, the plugin tells you the question to put to the player: "Is <milestone> reached? Its check: …". Ask it in those words. Only on their yes, call `milestone_reached` with the evidence. **The party levels up**, on top of the XP from quests.
- **An arc's end redraws the map.** When the last milestone of the current arc falls, the plugin sends the Cartographer to Linear in the background to draw the next arc. Hold a Round Table over the whole arc meanwhile.
- **A shared map stays current.** After a quest result, a milestone or a redraw, the plugin sends the Cartographer to push the shared map, if there is one (dungeons:share-map).

A villain that turned out different from what the map says is a pivot, not a failure. Say so to the player, and send the Cartographer to redraw with what was learned.

Once the map is drawn, the Bard briefs the player on the campaign (dungeons:briefing), and the player can question the party at the council (dungeons:council).
