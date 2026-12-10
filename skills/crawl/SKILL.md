---
name: crawl
description: The build stage of a Dungeons & Deployments campaign. The Fighter clears the spec room by room, rolling before each room and committing after it as a save point, with the Cleric on call. Use once a path and spec exist.
---

# The crawl

1. Call `campaign_update` with `stage: "crawl"`.
2. **Work in the quest's own worktree.** Before the first room, make a worktree for the quest's branch (`git worktree add`), and send every Fighter there. Never switch branches in the main checkout: another session may be working in it.
3. **One room, one fresh Fighter.** The plugin sets each Fighter's model and effort by the room's DC: Sonnet at medium below DC 12, Sonnet at high from 12, Opus at high from 15. Pass `model` and `effort` on the dispatch only when the player asks for something else for a room. Dispatch **dungeons:fighter** for a single room, its brief starting with a line `Room: <id>`, then the spec for that room and its buffs. The plugin adds the room's DC and odds, the Bard's handoff from the last short rest and the player's enchantments on its own. It holds a Fighter whose brief names no single room. Rooms that don't depend on each other can each get their own Fighter at the same time.
4. In its room, the Fighter rolls with `roll_check`, follows the outcome, builds, tests and commits. The commit is the save point; the ledger records it on its own. Then it reports, starting with `Room: <id>`, and stops.
5. When the build breaks or tests go red, dispatch **dungeons:cleric** (capped at three attempts per wound).
6. Handle outcomes as the dice say:
   - **Success at a cost**: note the side quest and carry on.
   - **Retreat or a natural 1**: go to dungeons:retreat.
   - **Critical success**: ask the player whether to skip the room the shortcut makes unnecessary.
   - **An enchantment breaks**: the Fighter stops and reports that one is wrong or impossible. Put it to the player. Lift it (`enchant` with `lift`) only on their word, or keep it and re-plan the room.
7. **Score the room** as soon as it's settled, with `campaign_update` `roomResults`: `cleared: true` if it was built and met its done condition on the first attempt, `false` if it needed a retreat. This scores the Wizard, the Fighter and the crystal ball on it, and it's how the ball earns its clarity. Score honestly, never to flatter an estimate.
8. **The short rest.** Before the next room, the party regroups:
   - Dispatch **dungeons:bard** with the Fighter's report, the commit and the next room's spec. It writes the handoff in a few lines: what was built, the commit, what surprised, and what the next room needs to know.
   - Record it with `short_rest` (room and handoff). The plugin holds the next Fighter until the party has rested after every room a Fighter came back from, retreats included.
   - Show the player where things stand in a line: rooms cleared of total, the last roll, anything surprising. If anything looks off (a surprise that changes the plan, a room that ran long, an enchantment under strain), stop and ask before going on.
   - Then send a fresh Fighter into the next room.

The plugin holds the Fighter at the door until the ready check has passed (dungeons:scout). If it holds, go back and finish the check rather than working around it.

**Leave when** every room in the spec is cleared and the suite is green. Then the saving throws (dungeons:saves).
