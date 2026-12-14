# Changelog

Claude Code updates an installed plugin only when this version changes, so every release bumps `version` in `.claude-plugin/plugin.json`.

## 0.12.1 (2026-12-13)

**Fixed**
- **The table note comes only to a new conversation.** The note naming the campaign and quest was added to the first message after every plugin start, and some hosts restart the plugin between turns, so the DM was told to re-read the table and reload the campaign skill on message after message. Now only a conversation with no history here gets it (a `/clear`, or a fresh terminal); a resumed one already knows the quest.

**New**
- **A fresh start after each quest.** Once a won quest's Round Table is recorded, the DM suggests you run `/clear` before the next quest: the plugin keeps the table, the party and the ledger, and a fresh conversation costs far less on every turn.

## 0.12.0 (2026-12-13)

**New**
- **Short reports.** Class agents end their report with a `## Report` block of at most eight lines. A long report is filed whole under `.dungeons/reports/`, and the DM gets only the block and where the rest is, so the main conversation stops re-reading long reports on every turn. The Oracle, the Hermit, the Bard, the Herald, the Cartographer and the crystal ball still report whole, since their words are read out or approved as written.
- **Leaner skills.** The campaign, scout and circle skills, which the DM loads every quest, are about half their size, with no rule dropped: what they repeated lives in the tool descriptions, the agents and the briefs the plugin writes.

**Fixed**
- **Quitting and resuming keeps the campaign.** Which campaign and quest slot a session plays lived only in memory, so a session quit and resumed started over on `main`. It's now kept in the plugin's store by session, picked back up on resume, and let go after a month of quiet.
- **You can let the DM touch the code.** The guard on the DM's own edits in the crawl and at the Court (0.11.0) also stopped work you asked the main session for directly. On your yes, the DM records your word with your reason (`campaign_update` `dmEdits`), and it can edit until the stage changes.
- **The DM knows what's underway after a resume or a `/clear`.** The first message after carries a one-time note naming the campaign, the quest and the stage, so the DM reads the table before going on. It rides beside the message, not in the system prompt, so the prompt cache stays warm.

## 0.11.0 (2026-12-12)

**New**
- **The Court runs itself, and each class keeps to its part.** The plugin picks up the quest's PR when `gh pr create` opens it, reads it whenever the player writes, and opens the Court when review comments arrive (Copilot's included): nobody has to tell the DM a review came in. The **Wizard** now rules on each comment, after reading the code: fix, answer (a reply, no code), push back (why it's wrong for this code, citing what shows it), or the player's call. The **Fighter** fixes only what's ruled fix, and is held at the door until every comment has a ruling. The **Bard** drafts every reply from the rulings and commits. The player makes the calls put to them and approves each reply. Each class gets its part of the review in its brief. The new `court` tool records rulings, the player's calls, fixes and replies; a reply posted in a line comment's thread is marked answered on its own, and the plugin sees the merge. The DM only routes, where it used to sort the comments itself.
- **The DM keeps its hands off the code in the crawl and at the Court.** Its own edits to the project's files there are refused, with where the change should go instead. Files under `.dungeons/` stay open to it, and a subagent's edits are untouched.
- **The map keeps itself.** The Cartographer now records the map from Linear itself, names the land, and leaves routes unrated, so the DM no longer handles Linear drafts or `map_update`. A quest heading to a milestone becomes the rated route there, from its DC, and keeps its rating through redraws. When an arc's last milestone falls, the plugin sends the Cartographer to draw the next arc. After a quest result, a milestone or a redraw, it sends the Cartographer to push a shared map.
- **A milestone is reached only on the player's word.** When a quest that moves a milestone is won and its PR merges, the plugin gives the DM the question to ask, in so many words, and the table shows it waiting.

**Changed**
- **`campaign_update` answers a write with what changed**, in two or three lines, instead of the whole table each time. Call it with no fields for the whole table.

**Fixed**
- **The plain-words check sees through command wrappers.** A commit, PR or reply run through `rtk`, `env`, `command`, `time`, `nice` or `nohup` was missed; now it's checked like any other.

## 0.10.4 (2026-12-12)

**Fixed**
- **Auto mode can send the Fighter, and seat the Circle, whatever the size of the brief.** Auto mode reviews an Agent call as the DM wrote it, then reviews again any call a plugin's hook rewrites. The plugin appended every brief (the room and its handoff, the creed, house rules, enchantments, the loadout, the codex, a Circle seat, a commission) in the hook that runs before that review, so each dispatch had to pass a second review at its full size, and a long one was too large to show back and was blocked. Now the hook before the review only refuses a dispatch the rules forbid, and sets the agent's effort, a one-word change. The briefs, the model, and every count and ledger line (a room's attempts, a Circle seat, the Artificer's visits, a class's turns, the Oracle's visits) are added once the call is approved and the agent starts, which auto mode doesn't review again. A dispatch the review turns down now counts nothing, so the re-issue matching from 0.9.1 is gone; a section the DM pasted into a brief is still never added twice.

## 0.10.3 (2026-12-11)

**Fixed**
- **`/clear` no longer empties the party** (#11). A `/clear` (and `/resume`, `/branch` or a rewind) swaps the conversation without reloading the plugin or raising its session start, and the session's values start over: the table's copy of the party came back blank while the saves' base still held the whole record, so the next save merged blank against full. Now the plugin saves before a swap, writes nothing during it, and reads the party and the table back from the store after it. The quest the cleared conversation was playing stays this terminal's, under the new conversation's id.
- **A save can no longer empty the party or drive XP negative** (#11), whatever else leaves a session's copy blank. Merging saves (0.7.0) apply what a session changed since it last read the store. A session whose copy of the party went blank while its base stayed full, as under a reload that failed part way, read every missing skill, history entry, Round Table and creed oath as deleted and its lost XP as a negative change, and saved that; several sessions in turn took 1465 XP to -1720. Now a session's copy must be a real continuation of what it loaded before anything is merged from it: XP never falls, and skill records, the history and the Round Tables never shrink, nor more than one creed oath at a time. If it isn't, nothing is written: the stored record stands, the session takes it up, and the ledger and a toast say what happened. A merged record is also refused if it would put XP below what's stored or below zero, or empty the skill records.
- **Ledgers and rolls never lose lines.** Below their caps they only grow, so a save that would drop lines a session had loaded keeps the stored list and adds only that session's new lines. `ledger.md` never loses a line either: any that roll off it go to `ledger-archive.md` first.
- **A reload never counts the party twice.** A reload whose read came back without the party kept the copy it held from before against a blank base, and its next save added the whole record on top of what was stored, doubling XP and repeating ledger lines. A session now holds exactly what it loaded, blank where nothing came back.

**New**
- **Backups of the party.** Every session start snapshots the party's record, keeping the last eight distinct ones per repository. The new `backups` tool lists them and restores one on the player's word, keeping the record it replaces as a backup too.

## 0.10.2 (2026-12-10)

**Changed**
- **The forge's trial runs on the model that will use the skill.** Most of the party now builds, fixes, reviews and writes on Sonnet, so a skill's trial runs on Sonnet at medium effort by default, and only skills for the Opus classes alone are tried on Opus. A skill passes only if the class that loads it can follow it. The forge records the model it passed on, and the Artificer writes for that reader: plain steps, in order.

## 0.10.1 (2026-12-10)

**Changed**
- **Every class has its own model and effort.** Most of the party had none and inherited the main session's, so a session on Opus at high effort ran every Fighter room, Cleric fix and Bard write-up on Opus at high effort. Now the Archmage, Oracle and boss run on Opus at high effort: each comes once or a few times a quest, at a deciding moment. The Wizard and Artificer run on Opus at medium, since the Wizard plans several times a quest (hard quests get the Circle and the Archmage on top) and the Artificer's work is checked by its trial. The Fighter's model and effort follow its room's DC: Sonnet at medium below 12, Sonnet at high from 12, Opus at high from 15. Each scored room records the model and effort that built it, and scoring shows the first-attempt clear rate for each, so the ledger shows whether the cheaper tiers hold up. The Cleric scales the same way, keyed to the room it's mending. The Paladin and Rogue run on Sonnet at medium effort, high on quests of DC 15 and up; the Keeper of the Arcanum on Sonnet at medium; the Bard, Ranger, Hermit and crystal ball on Sonnet at low; the Herald and Cartographer on Haiku, since their work is narrow and you check it (you approve every letter, and the war table reviews the map). The boss moves from Sonnet to Opus, so it stays a different model from the Fighter whose work it reviews. The README has the table.

## 0.10.0 (2026-12-09)

**New**
- **Quests in parallel.** A campaign can run several quests at once, one per session. Each quest has its own slot (q1, q2...) with its own table, rolls and ledger (`.dungeons/ledger-q2.md`, and its own codex); the campaign map and the party are shared, and saves merge across sessions. A quest carries its session's mark whenever it saves: a session that starts while another session is playing the campaign's quest (saved in the last half hour) takes a slot of its own, and a new quest never lands on a slot another session holds, even when both start at once. The table shows the other quests underway, and the map flags them at their milestones. The new `quests` tool lists them and takes up a parked one, whose session ended; taking one another session is still playing needs the player's word. Agents on a parallel quest are told its own ledger and codex.

**Fixed**
- The plain-words check reads only what a command actually publishes: each publishing command as it runs (at the start of a line or after `&&`, `||` or `;`) and its own heredoc. A branch name in a `git push` after a commit, or a script that only mentions `gh pr create`, no longer trips it.

## 0.9.1 (2026-12-09)

**Fixed**
- **Auto mode can approve class dispatches** (#10). The Agent hook appended its sections again each time a refused dispatch was re-issued with the hook's own output, so the prompt never settled. A prompt that already holds the plugin's sections is now a re-issue: it gets only the sections it lacks, and moves no counter (the Circle seat, the Artificer's visits, a room's attempts, a class's turns) and writes no ledger line. A re-issued Circle seat keeps its seat and its Sonnet model.
- **Project rules outlast plugin updates** (#9). New **house rules**: `.dungeons/house-rules.md` at the repository's root, a section per skill. Whenever a skill loads, the plugin hands over that skill's house rules right after it, and agents get them for the skills they preload. The Artificer writes changes to a plugin's own skills there instead of in the plugin's cache, and the town's calibration step commissions a house rule for `dungeons:dice` instead of editing the dice table. An attuned buff the party needs every quest now goes into the creed, not an agent file.

## 0.9.0 (2026-12-08)

**New**
- **The Artificer** (`dungeons:artificer`). The party no longer edits its own skills. At the Round Table the Bard writes what the party **needs** from a skill and why (`why`, `evidence`, `doneWhen`, and `isNew` for a new skill), not the edit, and each proposal you approve becomes a numbered **commission**. The Artificer, a fresh agent with no stake in the quest's story, crafts it: the smallest change that meets the need, or a new skill, with a `## Forged` line and a **trial** (a scenario and what right looks like). The DM tries it with a fresh agent that loads the skill and nothing else; a failed trial goes back to the Artificer, three visits at most, and then to you. The plugin briefs the Artificer with the commission and counts its visits, and the table shows commissions waiting at its bench.

**Changed**
- **The forge records only commissions.** `forge` needs an open commission and a trial that passed, or one you chose to skip with your reason. A commission nobody needs can be withdrawn. The forge skill (`dungeons:reforge`) runs the new flow; `forge-buff` is now the Artificer's reference.

## 0.8.0 (2026-12-08)

**New**
- **The party's creed.** Standing rules the party keeps on every quest, such as how it writes, with no buff slot. Each oath is a skill: every agent it binds (the whole party, or the classes named) is told to load it before it starts, and it counts as carried wherever a skill is checked: modifiers, the ready check and the muster, which no longer spends a slot on a sworn skill. Oaths are credited on quest results like buffs, so one that keeps failing shows up flagged. The new `creed` tool reads, swears and forsakes oaths, only on the player's word, and the table shows the creed. The new **Creed** option in the plugin's settings swears skills for every party you lead, such as `my-writing-style:bard`.

## 0.7.1 (2026-12-08)

**Fixed**
- **Game words no longer leak into the repository** (#8). The Bard has a new rule: everything that leaves the table (PR titles and descriptions, review replies, changelogs, commit messages, tickets) uses the project's plain language, with no class names, no game terms and no signature. "The player's ruling" is "the owner's decision" or the person's name. The Court, the town, the Fighter's commits and the Lens of Law repeat it. While a campaign is underway, the plugin stops a `gh pr`, `gh issue`, `gh api` comment or reply, `gh release` or `git commit` whose text (or body file) carries game words, and says what to write instead. Words that are a project's own language aren't on the list (a sports app's "player"), and the player can wave a command through with `DUNGEONS_PLAIN_OK=1`. The plugin's own repository is exempt.
- **The crawl works in the quest's own worktree** (#7). The party makes a worktree for the quest's branch before the first room and sends every Fighter there, never switching branches in the main checkout, where another session may be working.
- **State is read fresh** (#7). Before telling the player a PR's or ticket's state, the DM fetches it again instead of quoting an earlier check. In the tavern, the campaign's rules for every stage, and the DM.

## 0.7.0 (2026-12-06)

**New**
- **Several campaigns in one repository** (#3). Each campaign has its own quest, map, ledger, rolls and shared map, and they all share the one party: level, XP, the Vault, skill records, keys and mini bosses. The new `campaigns` tool lists the repository's campaigns and switches a session to one, starting it if it's new; `/dungeons:campaign --in billing` plays the `billing` campaign. A named campaign's files live in `.dungeons/campaigns/<name>/`. The table shows the campaign this session plays and the others running in the repo, and a reload keeps the session on its campaign. Keys, mini bosses and quests are tagged with their campaign, so one campaign's milestones never pick up another's.

**Fixed**
- **Saves merge instead of overwrite.** Each save re-reads what's stored and applies only this session's changes since its last save: XP and other counters add, records merge by id, and ledger lines and rolls append. Two sessions in the same repository, on different campaigns or the same one, no longer erase each other's XP, records or ledger. Writes are versioned: if another session saves between a save's read and its write, the save merges again onto theirs.

**Migrating**
- Nothing to do. A repository's existing campaign becomes `main` and keeps its stored state and `.dungeons/` files.

## 0.6.0 (2026-12-06)

**New**
- **The Keeper of the Arcanum** (`dungeons:arcanum`). Before a hard quest is planned, the Keeper researches how this kind of thing is built elsewhere and where it breaks, from reputable sources, and records a **codex** with the new `codex` tool: the blueprint, the pitfalls (each citing its sources) and the sources, tiered canon, field or hint. Every Wizard and the Archmage get it in their brief, it's written to `.dungeons/codex.md`, and the table shows its topic and how many sources are canon or field.
- **The Circle of Wizards** (`/dungeons:circle`). On a quest of DC 13 or more, or one marked risky, two to five Wizards plan the same quest blind, each on Sonnet, and **the Archmage** (`dungeons:archmage`, on Opus) rules on their plans. The new `circle` tool convenes it, records each plan and the ruling, and seats each Wizard on its own. Splits the code can't settle become fog tiles for the scouts, and a Circle in full agreement earns its path a +2. `plan_rooms` waits for the ruling unless the player skips the Circle with their reason.
- **The failure trial.** Every plan walks to its end and plays how it breaks: a crash halfway, the same thing twice, two actors at once, a failing dependency, a half-applied change, the edges. Each stop cites a codex source, a link or a path in our code; uncited stops are refused, and failures nothing stops become fog. The boss gets the ruled trial in its brief and tests that the build really stops each one.

**Changed**
- The Wizard puts every path through the failure trial before rating it. The scout stage, the briefing, the DM and the Round Table know the Arcanum and the Circle; the Round Table can forge a codex that carried a quest into a buff.

## 0.5.1 (2026-12-05)

**Fixed**
- **The party could seem to reset to level 1.** Its record was kept per folder, so a session started in a worktree, a subfolder or another clone of the same repository found no party and began a new one at level 1. The record is now kept per repository (the folder that holds its shared `.git`). At the start of a session the plugin also looks for the party under this repository's other folders, worktrees and clones, including the keys older versions wrote, and brings back the one furthest along, with a line in the ledger saying where it was found. A party never loses XP: nothing is written until the stored record has been read, and a stored record further along than the one in hand is restored, never overwritten.

## 0.5.0 (2026-12-05)

**New**
- **A fresh Fighter for every room, with a short rest between.** The crawl used to send one Fighter with every room, so a long dungeon was one agent whose context kept filling. Now each Fighter takes one room, named on a `Room:` line in its brief, then reports and stops. Before the next room the party rests: the Bard writes the handoff, the DM records it with the new `short_rest` tool and checks in with you, and the next fresh Fighter gets the handoff in its brief on its own. The plugin holds a brief that names no single room, and holds the next Fighter until the party has rested after every room one came back from. Rooms that don't depend on each other can still go in side by side. The table shows the room underway and the count of fresh Fighters and rests, and the dungeon map shows each room's Fighters and handoff.
- **The Bard's briefing** (`/dungeons:briefing`): before a campaign and before a crawl, what you're getting into, in a fixed shape with the real numbers from the table.
- **The council** (`/dungeons:council`): question any class before you go in, and each answers in its own voice from the real plan, without building anything.

**Fixed**
- The Bard's sheet listed Answer the Court twice.

## 0.4.6 (2026-12-04)

**Changed**
- **The world map, repainted** to match: shaded relief with mountain ranges, snow on the high ground and flatter lowlands, each hold's land inside a dotted border, a lake and a river kept clear of the holds, the road with a dark casing, and more land toward the horizon so the far holds don't sit on the world's edge.
- **Smoke and haze.** Clouds and the fog over uncharted holds are real drifting smoke now: a texture drawn once when the page loads, rolled in two layers at different speeds. A misty haze sits on the horizon and follows it as you pan and zoom. In the dungeons, mist drifts through the dark and smoke curls off every torch. All of it stops for people who ask their system for reduced motion.
- **The local and dungeon maps, repainted.** A hold's local map is shaded relief now, hills lit from the north-west in the world map's cold greys, with a dotted hold border, the land beyond it fading out, a river, thin pale roads, white place markers and names set on a soft dark glow. Dungeons are dark stone: rough rock, flagstone floors, chambers of different shapes and sizes, torchlight pooling in the rooms the party has been through and darkness over the rest, flickering torches, a rune circle in the Hall of Wards and a sigil in the boss's chamber. Each chamber shows its number, name and one line of state; click it for the Wizard's, the Fighter's and the crystal ball's odds with bars, the ready check and its enchantments.

## 0.4.5 (2026-12-04)

**New**
- **Local maps.** Click a keep on the illustrated map to enter its hold: a top-down map of its land with each milestone as a place on the trail through it, drawn cleared, current or ahead, with its odds, ⚠ when it's above the party's level, keys, mini bosses standing or beaten, and a flag where a quest is underway. Click a place to open its roads and foes in the panel, step on to the neighbouring holds, or press Esc for the world map. The view survives the map's refreshes, and on a phone the hold is drawn tall and scrolls.
- **Dungeon maps.** Click into the place where a quest is underway and its planned rooms are chambers along a corridor: each with its DC, the Wizard's odds, the Fighter's confidence and the crystal ball's reading, lit when cleared on the first attempt or marked for a retreat, with the ready check's verdict and enchantments; then the Hall of Wards and the boss's chamber, the party's marker where it stands, and any mini boss still standing there. A place no quest has reached yet shows its rated roads to a sealed door. Esc steps up a level.

## 0.4.4 (2026-12-04)

**Fixed**
- **The Court musters.** A won quest's buffs expired in town, so the Court's fix rounds rolled without them. Now, when the PR isn't merged yet, the quest's buffs and enchantments are held in the armory and come back when the party enters the Court. `campaign_update` `merged: true` ends the Court and lets them expire; a new quest clears the armory.

## 0.4.3 (2026-12-04)

**Changed**
- **The Lens of Law treats documents as code.** Every structured file a change writes (Markdown frontmatter, YAML, JSON, TOML, manifests, CI workflows) is parsed with a real parser and read back: a file that doesn't parse is a blocker, and the lens checks what the parser actually saw (unquoted colons, `yes` read as true, `1.10` read as 1.1, duplicate keys) against the keys and types its reader expects.

**Fixed**
- The Cartographer agent's frontmatter didn't parse as YAML (an unquoted `: ` in its description). The new lens caught it on its first run; Claude Code's own loader had been forgiving it.

## 0.4.2 (2026-12-04)

**Fixed**
- **The boss can't undo verified work** (#4). The boss rolls once per fight, on its first review; re-checks after fixes don't roll, and its verdict on the findings decides the stage. A miss by 5 or more at the boss is a heavy blow (an extra saving throw on the area it hit), never a retreat past the party's save points, and it doesn't count as a lost attempt.
- **The boss's DC is the quest's own** (#5), set by the plugin, instead of a fixed DC 15 that could sit above the party's level cap.
- **The ledger file keeps up** (#6). `.dungeons/` files are written under the folder the session started in, even after the shell moves into a worktree, and a failed ledger write is retried once and then reported on the table, instead of being swallowed.

**New**
- **The Court**, a stage for review on the open PR. The DM sorts the comments like loot, the Fighter only fixes (one commit per comment), and the Bard drafts the replies, which you approve before they're posted. Before, the Fighter wrote the replies too. `/dungeons:court`, and the Bard's new ability, Answer the Court.
- `campaign_update` takes a `ruling`: the player's call where the rules and the evidence disagree, kept in the ledger as a ruling.

## 0.4.1 (2026-12-04)

**Changed**
- **A Round Table that celebrates too.** The Bard opens every table with a limerick toasting the quest's best moment, won or lost, and each seat now says one thing that worked before one thing that hurt. The Vault shows both, and the ledger keeps the limerick.

## 0.4.0 (2026-12-04)

**New**
- **The Herald**, for fog only a person can settle. It searches Linear, Notion and the repo first, and if the answer isn't written down it drafts one short letter: the question, why it matters, what's known with links, easy answers, a best guess and when it's needed. Questions to the same person share a letter, three at most. You approve every letter before it's sent from your account, and the table shows what's awaiting word. You judge each reply: only a clear answer flips the fog; a partial one thins it and invites a sharper follow-up; an "I don't know" leaves it and can ride on to whoever they named. `/dungeons:herald`, the `herald` tool and the Herald's player sheet.

## 0.3.1 (2026-12-03)

**Changed**
- **One keep per project** on the illustrated map. Each arc (a Linear project) is now a single keep on its own patch of land, laid out across the map with the road winding back and forth between them, instead of every milestone strung along one long line. The keep's label shows the chapter, its lore and real names, the villain, milestones cleared, the next milestone's odds, ⚠ when it's above the party's level, keys and mini bosses still standing.
- Click a keep and the panel lists the milestones inside it; each opens to show its roads, odds, foes, keys and quests. The party's current milestone opens first.
- Long names wrap to two lines instead of being cut off, and labels make way for each other on large campaigns.

## 0.3.0 (2026-12-03)

**New**
- **The illustrated map**: `/dungeon-map` opens the campaign in your browser as a misty landscape in perspective, with keeps for milestones, cloud banks over the arcs in fog, a compass bar, and a panel for each milestone's roads, quests and foes. It's written to `.dungeons/map.html` and redraws as the campaign moves.
- **Shared maps**: `/dungeons:share-map` publishes the map as a Claude artifact, private until you share it, and pushes the campaign to it after milestones and quest results so watchers see it redraw.
- **Odds on every milestone**, on both maps, with ⚠ when even the easiest road is above the party's level.
- **Odds that move with your loadout**: evidence can name the skill it depends on, and counts only while the party carries it (one more if attuned, −1 if flagged). The maps show what an unequipped skill would buy. The Wizard is briefed with the party's loadout and each skill's record.
- **The big boss** waits at the end of the road, past the fog.
- **Mini bosses**: hard problems a quest reveals at a milestone, shown standing until a quest beats them.
- **Keys**: what you learn or build now that opens a later door, with evidence and a +1 to +3 bonus on every road and room behind it.
- **Lore names**: arcs, milestones, villains and bosses get names from the campaign's world, with the real names beneath.

**To update**: `claude plugin update dungeons`, then start a new session.

## 0.2.0 (2026-12-03)

**New**
- **The war table**: a campaign map read from a Linear initiative (projects are arcs, project milestones are milestones). Reaching a milestone levels the party. A Cartographer reads Linear for it, only as deep as the map plans.
- **The ready check**: before the crawl, the Fighter rates its own confidence and needs for each room, blind to the Wizard's odds. The crawl waits until every room is ready.
- **Enchantments**: your own knowledge for one quest, put on the Fighter's blade. No buff slot, three at most, and binding on the Fighter, Cleric and Paladin.
- **The crystal ball**: a blind estimate of each room from Jev (TypeSafe's classifier), or from Sonnet when Jev isn't set up. Played rooms are scored, and the ball earns a say once it proves better calibrated than the party.
- **Plan quests**: a quest whose deliverable is a plan is judged on writing and filing it, not on building every ticket in it.
- **`/dungeons:setup`** checks the pane, Linear, Jev, git and the GitHub CLI, and names the fix for anything missing.
- **The Map tab** shows one chapter at a time: a road across the campaign, then one arc as a trail of milestones.
- The too-many-buffs recipe, issue forms, and install instructions with prerequisites.

**Fixed**
- Text cut to length could split an emoji, which breaks every later request in a session. Saved state is repaired on load.
- A side task's rolls (such as identifying found loot) no longer count as the quest's retreats, and a retreat is counted once. `fixRetreats` corrects a wrong count, with a reason in the ledger.
- Reading a whole Linear initiative into the conversation at the war table.

**Changed**
- Jev's key can stay in your keyring: `jev_token_command` runs a lookup once a session.

**To update**: `claude plugin update dungeons`, then start a new session.

## 0.1.0 (2026-12-02)

The first campaign: class agents, buffs as skills, review lenses as saving throws, the stages from the tavern to town, the dungeon table pane with dice, the automatic ledger, levels and XP, the Round Table, the Forge, found loot, the Oracle and the Hermit.
