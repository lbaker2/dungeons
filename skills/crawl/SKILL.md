---
name: crawl
description: The build stage of a Dungeons & Deployments campaign. The Fighter clears the spec room by room, rolling before each room and committing after it as a save point, with the Cleric on call. Use once a path and spec exist.
---

# The crawl

1. Call `campaign_update` with `stage: "crawl"`.
2. Dispatch **dungeons:fighter** with the spec, its buffs and the rooms to clear. Independent rooms can go to parallel Fighters. The plugin adds the player's enchantments to the brief on its own.
3. Each room: the Fighter rolls with `roll_check`, follows the outcome, builds, tests and commits. The commit is the save point; the ledger records it on its own.
4. When the build breaks or tests go red, dispatch **dungeons:cleric** (capped at three attempts per wound).
5. Handle outcomes as the dice say:
   - **Success at a cost**: note the side quest and carry on.
   - **Retreat or a natural 1**: go to dungeons:retreat.
   - **Critical success**: ask the player whether to skip the room the shortcut makes unnecessary.
   - **An enchantment breaks**: the Fighter stops and reports that one is wrong or impossible. Put it to the player. Lift it (`enchant` with `lift`) only on their word, or keep it and re-plan the room.
6. **Score the room** as soon as it's settled, with `campaign_update` `roomResults`: `cleared: true` if it was built and met its done condition on the first attempt, `false` if it needed a retreat. This scores the Wizard, the Fighter and the crystal ball on it, and it's how the ball earns its clarity. Score honestly, never to flatter an estimate.
7. Between rooms, show the player progress in a line: rooms cleared of total, last roll, anything surprising.

The plugin holds the Fighter at the door until the ready check has passed (dungeons:scout). If it holds, go back and finish the check rather than working around it.

**Leave when** every room in the spec is cleared and the suite is green. Then the saving throws (dungeons:saves).
