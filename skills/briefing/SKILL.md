---
name: briefing
description: The Bard's briefing in Dungeons & Deployments. Before a campaign, and before a quest's crawl, the Bard tells the player what they're getting into, the objective, what winning looks like, the road and where it's hardest, then opens the council so the player can question the party. Use after the war table, and after the ready check passes, before the crawl.
---

# The briefing

Before anyone walks into a campaign or a dungeon, the player should know what they're getting into. The Bard tells it plainly; then the player can question the party at the council (dungeons:council).

## When

- **Before a campaign**: after the war table draws the map.
- **Before a quest's crawl**: after the ready check passes, before the first Fighter goes in.
- **Whenever the player asks** "what are we getting into?" or "where are we?".

## How

Read the table with `campaign_update` (no fields) and, for a campaign, the map. Dispatch **dungeons:bard** with that state and the shape below. Show the player the briefing as the Bard writes it.

**Before a campaign**, under 250 words:

1. **The objective**, in one line: the initiative's outcome.
2. **You'll know you've won when**: the win condition.
3. **The road**: each arc in order, one line each: its name, its villain, and the odds of its next milestone where they're rated.
4. **Where it's hardest**: the lowest odds, anything marked ⚠ above the party's level, the big boss.
5. **What we're assuming**: the fog that matters most.
6. **What you'll be asked to decide**: the calls coming up for the player.

**Before a crawl**, under 250 words:

1. **The quest**, in one line, and its DC.
2. **You'll know you've won when**: the win condition.
3. **The rooms**, in order, one line each: what it builds, the Wizard's odds, the Fighter's confidence, the crystal ball's reading where there is one.
4. **Where it's hardest**: the lowest odds, any gap between the estimates, rooms that needed a buff.
   When the Arcanum was opened, name the codex's topic and how strong its sources are. When the Circle of Wizards sat, add its ruling in a line (agreed or split) and the failure trial the build must pass, and say which open questions the scouts settled and which are still open.
5. **What binds us**: the player's enchantments and the fog tiles still hidden.
6. **How it'll run**: a fresh Fighter per room, a short rest between, the saves and the boss at the end, and where the player will be asked to decide.

Plain words and the real numbers from the table. No hype, and nothing the table doesn't say.

Then offer the council in a line: "Want to question the party before we go in?"
