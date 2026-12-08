---
name: tavern
description: Session zero of a Dungeons & Deployments campaign. Question the quest until the ambiguity is gone, state the win condition, and log every remaining assumption as a fog tile. Use when a new quest arrives.
argument-hint: "[the quest]"
---

# The Tavern

A quest-giver has arrived: $ARGUMENTS

1. Call `campaign_update` with `stage: "tavern"` and the `quest` in a few words.
2. Read enough of the codebase to ask good questions. Don't design yet.
3. If the Hermit is unlocked (level 2 and up), visit **dungeons:hermit** with the quest and what you've read. It returns up to three questions and nothing else. Put them to the player as asked, word for word, before your own.
4. Question the player about the ambiguity: who it's for, what's in and out of scope, the constraints, the scary parts. Ask the few questions whose answers would change the plan, not every question you could ask.
5. Write the win condition as "You'll know you've won when…", get the player's agreement, and record it with `winCondition`.
6. **Name the kind of quest.** If the deliverable is a plan (drafted tickets, a breakdown, a design to approve and file) rather than built code, it's a **plan quest**: record `campaign_update` `questKind: "plan"`. Its rooms will be the planning steps, and each ticket it files gets its own quest, muster and ready check when it's built. Everything else is a build quest, the default.
7. **Rate the quest.** Load dungeons:levels if it isn't in your context. Rate the whole quest on the DC table and record it with `campaign_update` `questDc`. If the plugin says it's too big for the party's level, or the skills it needs clearly won't fit the party's buff slots (see `${CLAUDE_PLUGIN_ROOT}/recipes/too-many-buffs.md`), stop: split it with the player into smaller quests the party can win now, take the first as this quest, and leave the rest on the map.
8. **The tavern door.** If there's a campaign map (dungeons:war-table), link the quest to the milestone it moves with `campaign_update` `milestone`. A Linear issue's project milestone is its link. A quest that moves no milestone is a side quest: `milestone: "side"`.
9. Every assumption that's still unconfirmed, including each Hermit question the player couldn't answer cleanly, becomes a fog tile: `fog: [{ id: "f1", text: "...", status: "hidden" }]`. Keep ids short and stable; later stages update them by id.
10. **Send the Herald** (dungeons:herald) for a fog tile only a person can settle: the player doesn't know, the docs don't say, and someone has to be asked. The Herald searches first and drafts one short question; the player approves it before it's sent.

**State is read fresh.** Before telling the player a PR's or ticket's state (open, merged, Done, blocked), fetch it again; never quote it from earlier in the session. This holds at every stage, not just the tavern.

**Leave the tavern when** the win condition is agreed, the quest's kind is named, the quest is rated within the party's level, and every assumption is logged. Then go to the muster (dungeons:muster).
