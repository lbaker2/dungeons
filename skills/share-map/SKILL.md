---
name: share-map
description: Share the campaign map as a Claude artifact that people can watch. Publishes the illustrated map once, then pushes the campaign's latest state to it so every open copy redraws. Use when the player asks to share the map or their progress, and after a milestone or quest result once a shared map exists.
---

# Share the campaign map

The plugin keeps three files in the campaign's folder whenever the campaign is saved: `.dungeons/` for the main campaign, `.dungeons/campaigns/<name>/` for another (the `campaigns` tool says which this session plays). Read and write the files below in that folder, and keep each campaign's `share.json` in its own folder, so each campaign has its own shared map:

- `map.html`: the local map that `/dungeon-map` opens.
- `map.json`: the campaign as data (the map, the quest underway, quests fought, the party's level).
- `map-share.html`: the page for a Claude artifact. It carries no campaign of its own: it reads the artifact's database document `campaign/state` and redraws whenever that changes.

Sharing needs Claude's artifact tools: `Artifact` to publish, and `ArtifactData` to write the database. Look for them in this session (load them with ToolSearch if they're deferred). **If this session doesn't have them**, say so in one line and tell the player to ask Claude in the Claude app, with this computer linked, to "share my campaign map": that session can read these files and publish. Don't try another way to host the map.

## Before the first share

Tell the player, in two lines, what the page will show: Linear project and milestone names, quest titles, the villains they've named, odds, the party's level, and the rooms of the quest underway with their estimates. Quest retros and loadouts are left out. Ask whether that's fine to share, and with whom. Don't publish until they say yes.

## Publish (first time)

1. Read `map-share.html` and `map.json` from the campaign's folder.
2. Publish the page with `Artifact`: `file_path` the share page, `icon: "map"`, a one-line `description` ("The live campaign map for <campaign>"), and these capabilities exactly:
   `{ "db": { "rules": [{ "path": "", "read": "view", "write": "admin" }] } }`
   Everyone the player shares it with can read the campaign; only the player and the artifact's editors can change it.
3. Write the campaign to the page's database with `ArtifactData`: action `set`, `url` the artifact's URL, `collection: "campaign"`, `doc_id: "state"`, and `file_path` pointing at `map.json`, so the campaign doesn't pass through the conversation.
4. Record the URL in `share.json` in the campaign's folder as `{ "url": "<artifact url>", "campaign": "<campaign name>" }` so later updates find it.
5. Check it once: `ArtifactData` `get` of `campaign/state` returns the campaign.
6. Tell the player the page is private until they share it from its Share menu (with their team, or anyone with the link). Mention that the link opens in Claude, which is what lets it update live.

## Update (every time after)

When the campaign's `share.json` exists, push the latest `map.json`: `ArtifactData` `get` of `campaign`/`state` at that `url` for its `version`, then `set` with `file_path` set to `map.json` and `if_version` set to that version. Every open copy of the map redraws within moments, keeping each viewer's own camera. Don't republish the page for an update; only the data changes.

The plugin pushes updates itself: after a quest result, a milestone or a redraw, it sends the Cartographer to push `map.json`, so you don't. Push by hand only when the player asks. Not after every roll: the people watching want progress, not noise.

If the page itself needs a new version (the plugin was updated and `map-share.html` changed), republish it to the same `url` without passing `capabilities`, so the declared rules carry over.
