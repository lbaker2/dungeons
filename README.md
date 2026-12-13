# Dungeons & Deployments

Run agentic software work as a D&D campaign. You're the player. The plugin gives you a party of class agents, buffs that are just skills, review lenses as saving throws, a Dungeon Master flow from the tavern to the merge, and a **dungeon table** pane where every decision's odds and dice rolls show up live, with a ledger that keeps itself.

## Before you start

| What | Needed for | Required? |
|---|---|---|
| **Claude Code** with mods | The dungeon table pane, dice, ledger and levels (the plugin's hooks module) | Yes. Without mods, the agents and skills still work, but there's no table. |
| **git** | Save points: the Fighter commits after every room | Yes. Play inside a git repository. |
| **Linear** (MCP server or connector) | The war table, which reads your initiative, projects and milestones | Optional. Without it every quest is a side quest. |
| **Jev** (a TypeSafe API key, in your keyring or Claude Code) | The crystal ball's first-choice seer | Optional. Without it the ball falls back to Sonnet. |
| **Slack** (connector), or Notion | The Herald sending your approved questions from your account, and searching your docs first | Optional. Without Slack you paste the Herald's letter yourself. |
| **GitHub CLI** (`gh`, signed in) | The Bard opening the pull request at the return to town | Optional. Without it the Bard writes the PR description and you open the PR. |

No API key goes into the plugin for Claude itself: it runs on your Claude Code sign-in.

## Install

1. **Install the plugin.** At the prompt of a Claude Code terminal session:

   ```
   /plugin install dungeons --marketplace lbaker2/dungeons
   ```

   or from a shell:

   ```
   claude plugin install dungeons --marketplace lbaker2/dungeons
   ```

   Answer `y` to add the marketplace, then pick a scope (user is first). Claude Code then asks for the plugin's options, all of them optional: press Enter to skip the Jev ones and set them later. In the desktop app, where `/plugin` doesn't run: click + next to the prompt box, then Plugins, Add marketplace with `lbaker2/dungeons`, then Add plugin.

2. **Connect Linear** (for the war table). The plugin only reads Linear, so the read-only endpoint is enough:

   ```
   claude mcp add --transport http linear https://mcp.linear.app/mcp/readonly
   ```

   Then run `/mcp` in a session and sign in to Linear in the browser. There's no key to copy. If you'd rather use a personal API key (Linear: Settings, Security & access, Personal API keys; give it Read only):

   ```
   claude mcp add --transport http linear https://mcp.linear.app/mcp/readonly --header "Authorization: Bearer $LINEAR_API_KEY"
   ```

   If Linear is already connected to your Claude account as a connector, skip this step: the war table uses whichever Linear tools the session has.

3. **Set up Jev** (optional, for the crystal ball). See [Jev for the crystal ball](#jev-for-the-crystal-ball) below.

4. **Check it.** In your project, run `/dungeons:setup`. It reports what's ready and what's missing, with the fix for each, and asks whether to commit the `.dungeons/` folder (the ledger and the ball's calibration file) or ignore it.

5. **Play.** `/dungeons:war-table` to draw the campaign map from a Linear initiative, or `/dungeons:campaign` with a quest.

### Bosses and keys

- **The big boss** waits at the end of the road: the hardest thing between the party and the campaign's outcome, named at the war table and shown even while its land is fog.
- **Mini bosses** are hard problems a quest revealed at a milestone, usually at the boss fight. A red skull marks one still standing; a struck-through one has been beaten.
- **Keys** are things you learned or built that make a later door easier, like shaping a module for the vertical you know comes next. A key names the milestones it opens, the evidence it rests on, and a bonus of +1 to +3 that counts on every road and room behind those doors until they're reached. The 🗝 shows on each door it opens, and the keyring shows what you hold.

### The illustrated map, and sharing it

`/dungeon-map` opens the campaign as an illustrated map in your browser: a misty landscape in perspective with one keep per project, the road winding between them, each keep's milestones cleared and the next one's odds, ⚠ where even the easiest road is above the party's level, and cloud banks over the projects still in fog. Click a keep to enter its **local map**: the hold seen from above, its milestones as places along a trail, each with its odds, ⚠, keys and mini bosses, the party's flag where a quest is underway, and links on to the neighbouring holds. Click a place to see its roads, foes and keys, and to go in: where a quest is underway, its **dungeon map** lays out the planned rooms as chambers in order, each with its DC and the Wizard's, Fighter's and crystal ball's odds, lit ✓ when cleared first time or marked ✕ for a retreat, then the Hall of Wards and the boss, with the party where it stands. A place no quest has reached shows its roads to a sealed door. Esc goes up a level. It's written to `.dungeons/map.html` and redraws as the campaign moves.

To let other people watch, ask Claude to **share the map** (`/dungeons:share-map`). It publishes the map as a Claude artifact, private until you share it from its Share menu, and pushes the campaign to it after each milestone and quest result; every open copy redraws on its own. Sharing needs Claude's artifact tools, which the Claude app has; from a terminal session, ask Claude in the app (with your computer linked) to share it. The shared map leaves out quest retros and loadouts, but it does show your project, milestone and quest names.

### Updating

```
claude plugin update dungeons
```

Then start a new session. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

### Jev for the crystal ball

[Jev](https://flaviocopes.com/jev-api-key/) is TypeSafe's classification model. The plugin calls TypeSafe's API (`https://api.typesafe.ai/v1/systemone`, model `jev-latest`) with a TypeSafe API key from [console.typesafe.ai/keys](https://console.typesafe.ai/keys).

**Keep the key in your keyring (recommended).** Set `jev_token_command` to a command that prints the key. The plugin runs it once a session, keeps the key in memory only, and reads it again if TypeSafe rejects it, so rotating the key in your keyring is all you ever do. Nothing is copied into Claude Code.

| Keyring | `jev_token_command` |
|---|---|
| 1Password | `op read op://Private/TypeSafe/credential` |
| macOS Keychain | `security find-generic-password -s typesafe -w` |
| pass | `pass show typesafe/api-key` |
| Bitwarden | `bw get password typesafe` |
| Linux Secret Service | `secret-tool lookup service typesafe` |
| An environment variable | `printenv TYPESAFE_API_KEY` |

Use your own item's name or path. Save it with:

```
claude plugin configure dungeons        # shows the options and which are unset
echo '{"jev_token_command":"op read op://Private/TypeSafe/credential"}' | claude plugin configure dungeons --values-stdin
```

The command runs with `sh -c` in your project folder, on your machine. If your keyring asks you to unlock it (Touch ID, a master password), that happens the first time the crystal ball is consulted in a session. A keyring that needs a signed-in session (`op signin`, `bw unlock`) has to be unlocked in the shell Claude Code started from.

**Or store the key in Claude Code.** Set `jev_token` instead and Claude Code keeps it in its secure storage. Pipe it in from a variable so it stays out of your shell history:

```
printf '{"jev_token":"%s"}' "$TYPESAFE_API_KEY" | claude plugin configure dungeons --values-stdin
```

Then start a new session (or `/reload-plugins`) and run `/dungeons:setup`: the crystal ball line says whether Jev is set up and where its token comes from. If Jev fails mid-quest, the ball falls back to Sonnet for that reading and the ledger says why, without ever showing the key.

## What's inside

| Part | What it is |
|---|---|
| **The dungeon table** (pane) | Quest, stage track, the d20 tumbling and settling on each roll, the odds before the roll, paths ahead with their odds, the party and its buff slots, fog tiles, save point, and recent rolls. Open it with `/dungeon-table`; it also opens on the first roll. |
| **The war table** (Map tab) | The campaign map from your Linear initiative: arcs with their villains, milestones and their routes, and the quests that moved each one. |
| **Levels** (pane tabs) | The party's level and XP bar, a level-up banner, the **Party** tab with every character's player sheet (stat block, abilities, buff slots at this level, gear, and their record of turns, rolls and quests), and the **Vault** tab with the level ladder, every skill's record (attuned ★, proving ◆, flagged ⚠), loadouts that failed the current quest, and recent quests. Kept per project across sessions. |
| **The ledger** (pane tab + file) | Every agent turn, report, roll, stage change, buff grant, fog flip, commit and retreat, grouped by round (one round per prompt you send). Written to `.dungeons/ledger.md` in the project as well. You never maintain it. |
| **Tools for the model** | `roll_check` rolls a d20 against a DC with modifiers and returns the outcome and what to do next. `scry_paths` shows the odds of two to four paths without rolling. `campaign_update` records quest, quest DC, stage, party, buffs, fog, save points and retreats. `quest_result` closes an attempt as a victory or a defeat and pays the XP. `plan_rooms` and `ready_check` run the ready check, `enchant` puts the player's own knowledge on the Fighter's blade, and `gaze` looks into the crystal ball. `codex` records the Keeper's research and `circle` runs the Circle of Wizards. `campaigns` lists the repository's campaigns and switches this session between them. `creed` reads, swears and forsakes the party's standing rules. `quests` lists the campaign's quests in parallel and takes up a parked one. `backups` lists the party's backups, taken at every session start, and restores one on your word. `map_update` and `milestone_reached` keep the campaign map. `court` keeps the Court: the Wizard's rulings on review comments, your calls, the Fighter's fixes and the replies posted. `round_table`, `forge`, `found_loot` and `identify` record the Round Table and its commissions, the Artificer's forges and outside skills. |
| **Class agents** | `dungeons:rogue` (spikes, in a throwaway worktree), `dungeons:wizard` (plans and odds), `dungeons:fighter` (builds and commits), `dungeons:cleric` (tests and repair), `dungeons:paladin` (review lenses), `dungeons:ranger` (research and tracing), `dungeons:bard` (handoffs and PRs), `dungeons:boss` (adversarial review), `dungeons:oracle` (an advisor of few words, three visits per quest), `dungeons:hermit` (answers only with questions), `dungeons:arcanum` (the Keeper of the Arcanum, who researches how a thing is built and where it breaks), `dungeons:archmage` (rules on the Circle of Wizards), `dungeons:crystal-ball` (the crystal ball's fallback seer), `dungeons:cartographer` (keeps the campaign map, from Linear), `dungeons:dungeon-master` (runs it all). |
| **Stage skills** | `/dungeons:campaign` runs the whole flow. Each stage also works alone: `tavern`, `muster`, `scout`, `crawl`, `saves`, `boss-fight`, `town`, `retreat`. `/dungeons:setup` checks what's installed and connected. |
| **Lenses** | `lens-warding` (security) and `lens-law` (conventions) are always equipped by the Paladin; `lens-clarity` (accessibility) is granted on front-end terrain. Add your own lens skills the same way. |
| **Rules** | `dice` holds the DC table, modifiers, advantage and outcomes. `levels` holds the ladder, XP and attunement. `forge-buff` is the Artificer's reference for writing a new buff skill; `round-table`, `reforge` and `identify` run the ritual, the forge and found loot. |

## Playing

Start a quest:

```
/dungeons:campaign add Stripe billing to the team plan
```

or run a whole session as the DM:

```
claude --agent dungeons:dungeon-master
```

The DM questions you in the tavern, musters a party and grants buffs, scouts and lays out paths with odds for you to choose (or invent your own), crawls room by room with a roll before each room and a commit after it, runs the saving throws and the boss fight, and returns to town with a PR. A bad roll sends the party back to the last save point; a natural 1 flips a fog tile and sends you back to the tavern.

## The war table

The planning layer above the quests, read from Linear:

| Layer | In Linear | On the map |
|---|---|---|
| Campaign | Initiative | The outcome you're marching toward, as a win condition |
| Arc | Project | A chapter with a villain: the problem that makes it hard |
| Milestone | Project milestone | A state of the world you can check, with routes to reach it |
| Quest | Issue | One shippable slice, tavern to town |

Run `/dungeons:war-table` to draw the map. The **Cartographer** keeps it: it reads Linear only as deep as the map plans (the current project and its milestones, the next project's milestones, names for the rest, never issues), names the land, and records the map itself, so neither Linear's results nor the map's upkeep land in the DM's conversation. The current arc's milestones are drawn in full; the next arc is in foresight; everything beyond is fog. Routes stay unscouted until a quest heads there: at the tavern door every quest names the milestone it moves (or is a side quest), and its DC rates it as the route there. **Reaching a milestone levels the party up**, and only on your word: when a quest that moves a milestone is won and its PR merges, the DM asks you whether the milestone's check holds. When an arc's last milestone falls, the plugin sends the Cartographer to draw the next arc, and it pushes a shared map after every result. The plugin reads Linear as it is and never writes to it unless you ask. The map shows in the **Map** tab, one chapter at a time: a road across the top with every arc (⚑ conquered, ◉ where the party is, ◌ foresight, ░ fog), then the chapter you're looking at as a trail of milestones, with its villain, the quest underway and the roads to the next milestone with their odds. ◀ and ▶ walk the road; ◉ Where we are comes back.

## Several campaigns in one repository

A repository can run several campaigns at once, such as two Linear initiatives played in parallel sessions. Each campaign has its own quest, map, ledger, rolls and shared map, with its files in `.dungeons/campaigns/<name>/` (the first campaign, `main`, keeps `.dungeons/`). Every campaign shares the one party: level, XP, the Vault, skill records, keys and mini bosses. Start or switch with `/dungeons:campaign --in billing <quest>`, or ask the DM to play another campaign; the table shows which one this session plays and what else is running.

Saves merge. Before writing, every save re-reads what's stored and applies only this session's changes on top: XP and other counters add, records merge by id, ledger lines append. Two sessions on the same repository, even on the same campaign, keep each other's progress instead of the last save winning. A worktree or subfolder counts as its repository.


A session keeps the campaign and quest slot it plays in the plugin's store, by session, so quitting and resuming picks the same campaign back up instead of falling back to `main`. The first message after a resume or a `/clear` carries a short note telling the DM which campaign and quest are underway, so it reads the table before going on.
## The Arcanum and the Circle of Wizards

One Wizard planning alone takes the first plausible road and misses the pitfall at its end. On a quest of DC 13 or more, or one you call risky, the party plans it three ways before any paths are scried:

- **The Keeper of the Arcanum** researches how this kind of thing is built elsewhere and where it breaks, from reputable sources, and writes it into a **codex**: the blueprint, the known pitfalls (late ones first, each tied to its sources) and the sources themselves, each tiered **canon** (official docs, specs, the maintainers, our code), **field** (well-known write-ups, books, talks, named postmortems) or **hint** (a blog or forum answer: a lead, not a reason). It's written to `.dungeons/codex.md` too.
- **The Circle of Wizards**: two to five Wizards, by DC and risk, each on Sonnet, plan the same quest from the codex, blind to one another. Each puts its plan through the **failure trial**: walk it to the end and play how it breaks (a crash halfway, the same thing twice, two actors at once, a failing dependency, a half-applied change, the edges), saying what stops each and **citing** what says the stop works: a codex source, a link or a path in our code. An uncited stop is refused; an honest gap is allowed.
- **The Archmage**, on Opus, reads the plans, the code and the codex, rules where they agree and where they split, and seals the ruled plan's trial. Splits it can't settle and failures nothing stops become fog tiles for the scouts. A Circle in full agreement, with every stop backed by better than a hint, earns its path a +2.

Rooms can't be planned on a DC 13+ quest until the Archmage rules, unless you skip the Circle with your reason. The boss gets the trial in its brief and tests that the build really stops each failure. After the quest, the Round Table can forge a codex that carried the plan into a buff for that terrain.

## The ready check

After the Wizard plans the rooms, the Fighter takes a turn before anything is built. It reads the spec, without the Wizard's odds, and answers for each room: its own confidence and the skills it would need. The plugin compares the two. A room is **ready**, **needs a buff** (grant it or forge it), or goes back for a **re-plan** (the Fighter is far less sure than the Wizard, or the room needs more skills than it can carry). The crawl can't start until every room is ready. Only you can wave the party through, and the ledger records it. The gap between the Wizard's odds and the Fighter's confidence shows on the table.

## The crystal ball

The Wizard and the Fighter both belong to the party, so their estimates share its blind spots. The crystal ball is a third estimate from outside it. It sees each room's spec, never anyone's odds, and gives one number: the chance the Fighter clears that room on the first attempt.

- **Jev first.** [Jev](https://flaviocopes.com/jev-api-key/), TypeSafe's classification model, answers a yes-or-no question with a calibrated probability, and costs a fraction of a cent per room. Set it up as in [Jev for the crystal ball](#jev-for-the-crystal-ball).
- **Sonnet as fallback.** With no Jev, or when Jev doesn't answer, the DM dispatches `dungeons:crystal-ball`, an agent on `sonnet` that reads the specs and the code and gives its own number per room. Change `model:` in `agents/crystal-ball.md` to use another model.
- **Clarity is earned.** After each room the DM records whether it was cleared on the first attempt. That scores the Wizard, the Fighter and the ball (Brier scores in the Vault tab), and every scored room is appended to `.dungeons/calibration.jsonl`, labelled data for training a classifier of your own later. The ball reads **cloudy** under 10 scored rooms, **hazy** after that, and **clear** at 30 once it's better calibrated than both the Wizard and the Fighter. Cloudy and hazy, it only advises. Clear, a room it reads below 50% goes back for a re-plan at the ready check.

## Quests in parallel

A campaign can run several quests at once, one per session. Open a second terminal in the repo and start the campaign there: if another session is playing the campaign's quest (it saved in the last half hour), the new session takes a quest slot of its own, `q2`, `q3` and so on. Each slot has its own table, rolls and ledger (`.dungeons/ledger-q2.md`); the campaign's map and the party are shared, and saves merge, so XP, records and the creed add up from every session. The table shows the other quests underway, and the map flags each at its milestone. A new quest never lands on a slot another session holds, even if both start at once. `quests` lists the campaign's quests and lets a session take up a parked one, whose session ended. Each quest builds in its own worktree, so the two never touch the same checkout.

## House rules

A plugin's skills live in a cache that every plugin update replaces, so a change written there is lost. A project's own amendments go in **house rules** instead: `.dungeons/house-rules.md` at the repository's root, a section per skill:

```markdown
## dungeons:dice
- Rooms rated below 85%: lower the DC by 2. Don't rate a room above 85% without a test that proves it.
```

Whenever a skill loads, in the main session or any agent, the plugin hands over that skill's house rules right after it, and they win where the two disagree. Agents get the house rules for the skills they preload in their brief. The Artificer writes them when a commission changes a plugin's skill, and calibration from the town lands here; you can edit the file by hand too. It works for any skill, not just this plugin's.

## The creed

Some rules aren't for one dungeon: how you write, how commits read, what a PR looks like. Those are the party's **creed**. Each oath is a skill, sworn once, and it binds every quest after with no buff slot: every agent it binds (the whole party, or the classes you name) is told to load it before it starts, and it counts as carried wherever a skill is checked, in modifiers, the ready check and the muster. It's credited on quest results like a buff, so an oath that keeps failing shows up flagged at the Round Table.

Swear one for this party by telling the DM ("swear my-writing-style into the creed, for the Bard"), or set the **Creed** option in the plugin's settings for every party you lead: `my-writing-style:bard, commit-style:fighter`. Only you swear or forsake an oath. If the skill brings its own hooks (a Vale check, say), those keep enforcing it; the creed makes sure every agent has the guidance in hand.

## Enchantments

An enchantment is your own knowledge put on the Fighter's blade for one quest: a constraint or a fact only you know, like "reuse the existing auth middleware" or "no new dependencies". Say it, and the DM records it in your words with `enchant`, on the rooms it touches or on every room.

- **Only you enchant.** The DM never casts one from its own idea, though it will ask before sending a low-confidence room back for a re-plan.
- **No buff slot.** The blade holds three. A fourth means it belongs in the spec, so it goes back to the tavern.
- **It binds.** The plugin adds your enchantments to the Fighter's, Cleric's and Paladin's briefs on its own. The Paladin checks the work honors them, and breaking one is a blocker.
- **It counts at the ready check.** Casting or lifting one before the crawl clears the check, so the Fighter answers again with it on the blade. One that settles a doubt raises its confidence; one that rules out the easy road may lower it.
- **It can be wrong.** If the Fighter finds one impossible, it stops and reports rather than working around it. Only you can lift it.

Enchantments show under the Fighter on the Table tab (✦) and on its player sheet. They end when the quest is won; a defeat keeps them for the next attempt.

## Leveling up

The party starts at level 1 and earns its way to harder dungeons.

| Level | XP | Quests up to | Unlocks |
|---|---|---|---|
| 1 Novice | 0 | DC 10 | Fighter, Cleric, Bard, Wizard |
| 2 Adept | 100 | DC 12 | Rogue, the Hermit |
| 3 Veteran | 300 | DC 15 | Ranger, the Paladin's extra lenses |
| 4 Champion | 600 | DC 18 | The Oracle, parallel Fighters |
| 5 Legend | 1000 | DC 30 | Legendary quests |

- **XP**: a victory pays DC × 5, +10 per blocker caught before the merge, +25 if merged. A defeat pays 25 + DC × 2, but only with a retro that says what was learned. Lucky rolls pay nothing, so there's never a reason to shade a DC.
- **Too big**: the tavern rates every quest. One above the party's cap is split into smaller quests before anything starts.
- **Buff slots** grow by one per level, up to each class's cap.
- **Attunement**: a skill equipped on three won quests (and winning twice as often as it loses) becomes attuned and is preferred for hard rooms. One that keeps losing is flagged for a rework.
- **Failing forward**: after a defeat the party goes back to the crossroads and must equip a different loadout than any that already failed.

## Recipes

Short playbooks for situations that come up mid-campaign, in `recipes/`:

- **[Too many buffs](recipes/too-many-buffs.md)**: the quest needs more skills than the party can slot. Read it as a sizing signal: different terrains mean split the quest, one terrain in fragments means forge the skills into one.

## The Round Table, the Forge and found loot

- **The Round Table** sits after every quest, won or lost. The Bard opens with a limerick toasting the quest's best moment, then each member who took part says one thing that worked and one that hurt (the Fighter on what carried and what misled the build, the Cleric on what the tests caught and what broke, the Paladin on what held up and what the lenses caught late, the Boss on what it couldn't break and the finding that hurt, the Hermit with one question). The Bard turns it into proposals: what the party needs from a skill and why, with the evidence and how you'd know it worked, not the edit itself. You decide, and each one you approve becomes a **commission**. After a failed attempt the table is the retro. The last table shows in the Vault and every line lands in the ledger.
- **The Artificer** crafts each commission. It's a fresh agent with no stake in the quest's story: it reads the commission and the evidence, makes the smallest change that meets the need (or writes a new skill), and writes a **trial**, a scenario and what right looks like. A fresh agent loads the skill and runs the trial; a failure goes back to the Artificer, three visits at most. You see the change and the trial before anything is recorded.
- **The Forge** records a commission once its trial passed and you said yes, and marks the skill as tempering. Nothing else edits a skill: the `forge` tool only records a forge on an open commission. Its next won quest earns the next rank: Common, +1, +2, +3, and Legendary at +3 and attuned. A reforge gives a flagged skill a fresh start.
- **Found loot** is any skill from outside the party: vendored from GitHub, Vercel, another repo or a marketplace. It arrives **unidentified** and can't be equipped until the Paladin reads every file through the Lens of Warding (`/dungeons:identify`) and calls it identified or **cursed**. The plugin fingerprints identified loot; if the file changes, it's unidentified again at the next muster. Skills from your organization's marketplace come from the **guild** and arrive identified.

## The Oracle

The Oracle lives apart from the party and speaks in a sentence or two. Each quest gets three visits; the table shows how many are left and the last prophecy, and a fourth visitor is turned away. A visit grants one boon: **Advantage** on a path, a **Revelation** about one fog tile, or a one-line **Answer**. The DM offers a visit when two paths have close odds, after an unexplained retreat, or before anything irreversible. The Oracle unlocks at level 4 and runs on `opus` by default; set `model:` in `agents/oracle.md` to your strongest model.

## The Hermit

The Hermit (level 2 and up) is the Socratic method with a long beard: it answers only with questions, three at most, and never hints at what it thinks. The DM visits it in the tavern to draw out hidden assumptions, and before the crawl for **the Hermit's trial**, where you explain the chosen path in your own words. Whatever you can't answer cleanly becomes a fog tile, and rooms resting on it roll with disadvantage until it's scouted. Its latest questions show on the table.

## The briefing and the council

Before a campaign, and before each quest's crawl, the Bard tells you what you're getting into: the objective, what winning looks like, the road or the rooms with their odds, where it's hardest, what binds the party, and what you'll be asked to decide. Then the council: ask any class how it will tackle something, or what worries it ("Fighter, how will you handle the webhook room?"), and it answers in its own voice from the real plan, building nothing.

## A fresh Fighter for every room

The crawl sends one Fighter into one room. When it has built, tested and committed, it reports and stops, and the party takes a **short rest**: the Bard writes a few lines of handoff (what was built, the commit, what surprised, what the next room needs), the DM records it with `short_rest` and checks in with you, and a fresh Fighter takes the next room with that handoff in its brief. No Fighter carries the whole dungeon in its head. The plugin holds a Fighter whose brief names no single room, and holds the next one until the party has rested. The table shows which room is underway and how many fresh Fighters have gone in; the dungeon map shows each room's handoff.

## The Court

When people (or Copilot) review the PR the party opened, the quest goes to the Court, and nobody has to say so: the plugin picks up the PR as `gh pr create` opens it, reads it whenever you write, and opens the Court when comments arrive. Each class keeps to its part. The **Wizard** reads each comment against the code and rules on it: fix, answer (a reply, no code), push back (why the comment is wrong for this code, with what shows it), or your call (it changes scope). The **Fighter** fixes only what's ruled fix, one commit per comment, and the plugin holds it at the door until the Wizard has ruled on everything. The **Bard** drafts every reply, the pushbacks too. You make the calls put to you and approve each reply before it's posted under your name. The DM only routes between them: in the crawl and at the Court the plugin refuses the DM's own edits to the project's code (files under `.dungeons/` stay open to it). When you want the DM to make a change itself, say so: it records your word with your reason, and that lasts until the stage changes. The Court musters with the quest's own buffs and enchantments, held in the armory from town until the PR merges, and the plugin sees the merge too.

## The Herald

Some fog no scout can clear: the answer is in someone's head, not in Linear, Notion or the repo. The Herald (every level) carries the question, so it costs the person a minute, not an afternoon. It searches your docs first and comes back with the answer if it's written down. If it isn't, it drafts a short letter with one question, why it matters in a sentence, what's already known with links to dig into, easy answers to pick from, a best guess a thumbs-up can confirm, and when it's needed. Questions to the same person go in one letter, three at most; more than that, and it suggests a call.

You read every letter before it goes, and it's sent from your account only on your yes, through Slack if it's connected or by you pasting it. The fog tile shows ✉ awaiting on the table and the party works other rooms meanwhile. When word comes back, you judge it, not the party: a **clear** answer flips the tile, and the DM offers to write it back to the Linear issue or Notion page so nobody has to ask again; a **partial** or ambiguous one leaves the tile fogged with what was learned, and the Herald offers one sharper follow-up or a call; an **unknown** leaves it put, and if they named who would know, the question is drafted for that person.

## Buffs

A buff is any skill, granted by name for one dungeon and limited by the class's slots, which grow with the party's level. Keep buffs where they fit:

- **Repo**: `.claude/skills/<name>/SKILL.md`, committed, for knowledge about that codebase.
- **User**: `~/.claude/skills/<name>/SKILL.md`, for your own techniques in every project.
- **Organization**: in a plugin from your organization's marketplace, shared across teams.

A buff the party keeps needing every quest belongs in the party's creed (`creed`): it binds every quest with no slot, and outlasts plugin updates.

## Short reports

Every class agent except the Oracle, the Hermit, the Bard, the Herald, the Cartographer and the crystal ball ends its report with a `## Report` block of at most eight short lines. A long report is filed whole under `.dungeons/reports/`, and the DM gets only that block and where the rest is, so the main conversation re-reads a few lines on every turn instead of the whole report. The DM opens the file only when something doesn't add up. Paths, ids, commits and numbers stay exact, and so do the words that carry the logic (not, unless, only, because).

## Models and effort

Every class has its own model and effort, so the party's cost doesn't follow whatever your main session runs. Opus is kept for the calls where judgment decides the quest, and high effort only for the ones that come once or a few times a quest at a deciding moment; the work that runs every room is on Sonnet.

| Class | Model | Effort | Why |
|---|---|---|---|
| Archmage | Opus | high | Rules on the Circle's plans, once a hard quest |
| Oracle | Opus | high | Three visits a quest, at the real crossroads |
| Boss | Opus | high | The last review before merge, on a different model from the Fighter who built it |
| Wizard | Opus | medium | Plans and writes the spec, several times a quest. Hard quests get the Circle (seats on Sonnet) and the Archmage on top |
| Artificer | Opus | medium | Crafts skills; mostly careful writing, and the trial catches a weak craft |
| Fighter | by the room | by the room | Sonnet at medium below DC 12, Sonnet at high from 12, Opus at high from 15. Each scored room records who built it, and scoring shows the first-try clear rate per tier |
| Cleric | by the room | by the room | Fixes when the build breaks, on the same tiers as the Fighter, keyed to the room it's mending |
| Paladin, Rogue | Sonnet | medium, high from quest DC 15 | Saves and spikes: they think harder on a hard quest, and the boss and the Archmage check them after |
| Keeper of the Arcanum | Sonnet | medium | Research, only on hard or risky quests |
| Bard, Ranger | Sonnet | low | Writing, and looking things up |
| Hermit, crystal ball | Sonnet | low | Questions, and one number per room |
| Herald, Cartographer | Haiku | default | One short letter you approve; the map from Linear, which you see on the Map tab |
| Dungeon Master | your session's | your session's | It's the session you play in |

The DM is your main session, so its model is yours: run it on Sonnet to make the whole table cheaper still, or Opus when the campaign needs it.

## Tuning

- **The boss** runs on a different model from the Fighter so its review is independent. Point the boss-fight stage at an outside reviewer if you have one.
- **Levels, XP and buff slots** live in `hooks/levels.ts`; the player sheets in `hooks/classes.ts`.
- **The ledger file** is `.dungeons/ledger.md`. Commit it as the quest's story, or add `.dungeons/` to `.gitignore`.
