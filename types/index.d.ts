export type Stage = 'tavern' | 'muster' | 'scout' | 'crawl' | 'saves' | 'boss' | 'town' | 'court'

export type Edge = 'advantage' | 'disadvantage' | 'none'

export type Outcome = 'critical' | 'success' | 'cost' | 'retreat' | 'fumble'

// skill: evidence that holds only while someone in the party carries that skill.
export type Modifier = { label: string; value: number; skill?: string }

export type Member = { cls: string; buffs: string[] }

export type FogTile = { id: string; text: string; status: 'hidden' | 'confirmed' | 'wrong' }

export type Campaign = {
  quest: string
  winCondition: string
  stage: Stage
  party: Member[]
  fog: FogTile[]
  savePoint: string
  retreats: number
  // A quest roll called a retreat that the DM hasn't recorded yet, so recording it doesn't count twice.
  pendingRetreat: boolean
  // The boss rolls once per fight: set when it has, cleared when the party enters the boss stage again.
  bossRolled?: boolean
  // The crawl, room by room: a fresh Fighter per room, a short rest between.
  // started: each Fighter sent in, by room; finished: rooms a Fighter reported
  // back from; rested: rooms the party rested after; handoffs: the Bard's notes.
  crawl?: { started: { id: string; at: number; model?: string; effort?: string }[]; finished: string[]; rested: string[]; handoffs: { room: string; text: string }[] }
  // The won quest's buffs and enchantments, held in the armory until the PR merges:
  // the Court re-musters with them for its fix rounds.
  armory?: { party: Member[]; enchantments: Enchantment[] } | null
  // build: the crawl builds the rooms. plan: the crawl writes and files a plan; its tickets are built in later quests.
  questKind: QuestKind
  oracleVisits: number
  prophecies: Prophecy[]
  hermitQuestions: string[]
  // The milestone this quest moves, by id on the campaign map, or 'side'.
  milestone: string
  questDc: number
  failedLoadouts: string[][]
  completed: boolean
  // The Wizard's rooms for the chosen path, and the Fighter's ready check on them.
  rooms: PlannedRoom[]
  readiness: Readiness | null
  // The player's own knowledge on the Fighter's blade, for this quest only.
  enchantments: Enchantment[]
  // The crystal ball's blind readings of the planned rooms, and the rooms already scored.
  readings: Reading[]
  resolved: string[]
  // The Circle of Wizards: blind plans of the same quest, and the Archmage's ruling on them.
  circle?: Circle | null
  // The Keeper of the Arcanum's codex: how this is built elsewhere and where it breaks, with sources.
  codex?: Codex | null
  // The session playing this quest, and when it last saved: another session
  // leaves a quest alone while its holder has saved recently.
  holder?: { session: string; seen: number } | null
  // The PR this quest opened, and the Court held on its review comments.
  pr?: QuestPr | null
  court?: Court | null
  // A milestone waiting on the player's word that it's reached, by id.
  ask?: string
  // The player let the DM edit the project's code itself, for this stage only.
  dmEdits?: { reason: string; stage: Stage } | null
}

// The PR a quest opened: found when gh pr create ran, or named at the Court.
export type QuestPr = { number: number; repo: string; url: string; state: 'open' | 'merged' | 'closed' }

// A review comment at the Court, by its short id (c1, c2...). source: inline, on a
// line of the diff and answered in its thread; review, a review's own words;
// conversation, the PR's discussion. gh: GitHub's id for it.
export type CourtComment = { id: string; source: 'inline' | 'review' | 'conversation'; gh: string; who: string; where: string; body: string; url: string }

// The Wizard rules on each comment: fix it, answer it (no code), push back with
// the reason, or put it to the player. decision: the player's call, which wins.
export type Verdict = 'fix' | 'answer' | 'pushback' | 'player'
export type Decision = 'fix' | 'answer' | 'pushback' | 'drop'
export type CourtRuling = { id: string; verdict: Verdict; why: string; cite: string; decision?: Decision; words?: string }

// checked: when the plugin last read the PR. fixed: the commit that answered each
// comment ruled fix. answered: comments whose reply is posted.
export type Court = { comments: CourtComment[]; rulings: CourtRuling[]; fixed: { id: string; commit: string }[]; answered: string[]; checked: number }

// A quest in this campaign other than the one this session plays.
export type Underway = { slot: string; quest: string; stage: string; milestone: string; dc: number; live: boolean }

// canon: official docs, specs, the system's maintainers, our own code. field: well-known
// engineering write-ups, books, talks and postmortems from named teams. hint: a blog post
// or forum answer: a lead, not a reason.
// An oath of the party's creed: a skill every class it names keeps on every quest,
// with no buff slot. classes empty: the whole party. everywhere: from the plugin's
// options, binding every party the player leads, not sworn by this one.
export type Oath = { name: string; classes: string[]; why: string; at: number; everywhere?: boolean }

export type SourceTier = 'canon' | 'field' | 'hint'
export type CodexSource = { id: string; title: string; ref: string; tier: SourceTier; note: string }
export type CodexPitfall = { text: string; sources: string[] }
export type Codex = { topic: string; blueprint: string; pitfalls: CodexPitfall[]; sources: CodexSource[]; gaps: string; at: number }

// One way a plan breaks at the end, what stops it, and what says the stop works:
// a codex source (s2), a URL, or a path in our code. An empty stop is a gap.
export type TrialLine = { failure: string; stop: string; cite: string }

// One Wizard's blind plan: the approach in a few lines and its failure trial.
export type CirclePlan = { seat: number; approach: string; trial: TrialLine[]; at: number }

export type CircleRuling = {
  verdict: 'agree' | 'split'
  // The approach the Archmage rules for, in a few lines.
  approach: string
  why: string
  // The ruled plan's failure trial: what the build must stop. The boss tests it.
  trial: TrialLine[]
  // Fog tiles the ruling raised: splits, gaps and open questions for the scouts.
  open: string[]
  at: number
}

// size: how many Wizards plan blind; seated: how many have been sent in.
// skipped: the player's reason for planning without the Circle.
export type Circle = { size: number; reason: string; seated: number; plans: CirclePlan[]; ruling: CircleRuling | null; skipped?: string }

// One look into the crystal ball: the chance the Fighter clears a room on the first attempt.
export type Reading = { id: string; chance: number; seer: string; why: string }

// A played room, scored against every estimate made of it before the crawl.
export type CalRecord = {
  quest: string
  room: string
  cleared: boolean
  wizard: number
  fighter?: number
  ball?: number
  seer?: string
  // The room's DC, and the model and effort of the Fighter who first tried it.
  dc?: number
  builtBy?: string
  at: number
}

// An enchantment: the player's words, binding on the party for this quest.
// rooms holds the room ids it's cast on; empty means every room.
export type Enchantment = { id: string; text: string; rooms: string[] }

// mod and odds are recalculated from modifiers and edge whenever the party's loadout changes.
export type PlannedRoom = { id: string; name: string; dc: number; mod: number; odds: number; modifiers?: Modifier[]; edge?: Edge }

export type ReadyRoom = {
  id: string
  name: string
  wizardOdds: number
  confidence: number
  needs: string[]
  missing: string[]
  verdict: 'ready' | 'needs-buff' | 'replan'
  note: string
  // The enchantments on this room when the Fighter answered.
  enchantments: string[]
}

export type Readiness = { rooms: ReadyRoom[]; ready: boolean; override: string }

export type Route = { name: string; note: string; chosen: boolean; dc?: number; mod?: number; odds?: number; modifiers?: Modifier[]; edge?: Edge }

// lore: the name the map shows, in the campaign's world; name stays the real one, shown beneath.
export type Milestone = { id: string; name: string; lore?: string; check: string; linear: string; status: 'open' | 'reached'; routes: Route[] }

export type Arc = {
  id: string
  name: string
  lore?: string
  villain: string
  villainLore?: string
  // current: planned in full. next: foresight. fog: a name and a rumor. done: behind the party.
  status: 'current' | 'next' | 'fog' | 'done'
  linear: string
  milestones: Milestone[]
}

// boss: the big boss at the end of the road, known from the start even where the land is fog.
export type CampaignMap = { campaign: string; outcome: string; source: string; arcs: Arc[]; boss?: { name: string; note: string; lore?: string } }

// A key: something learned or built now that opens a later door more easily.
// It names the milestones it opens and the evidence it rests on, and adds its
// bonus to every rated road and planned room behind those doors.
export type Key = {
  id: string
  name: string
  finding: string
  opens: string[]
  bonus: number
  evidence: string
  quest: string
  status: 'held' | 'used'
  // The campaign whose map holds the milestones it opens; none for the main campaign.
  campaign?: string
}

// A mini boss: a hard problem a quest revealed at a milestone, still standing or beaten.
export type MiniBoss = { id: string; milestone: string; name: string; lore?: string; status: 'alive' | 'defeated'; quest: string; note: string; campaign?: string }

// The Herald: a question for a person, when the answer lives in someone's head
// and not in Linear, Notion or the repo. Drafted, approved by the player, sent
// by the player, and answered back into the fog tiles it settles.
export type HeraldLink = { title: string; url: string }

export type Dispatch = {
  id: string
  // Who it's for, as the player names them, and where it goes (a DM or a channel).
  to: string
  where: string
  question: string
  why: string
  known: string
  links: HeraldLink[]
  // Easy answers to pick from, and the party's best guess to confirm.
  options: string[]
  guess: string
  neededBy: string
  // Where the Herald looked first, so it never asks what's already written down.
  searched: string
  fog: string[]
  quest: string
  status: 'drafted' | 'sent' | 'answered' | 'withdrawn'
  // How the player judged the reply: only a clear one settles the fog.
  outcome?: 'clear' | 'partial' | 'unknown'
  answer: string
  // Where the answer was written back, so nobody asks again.
  recorded: string
  at: number
}

export type Prophecy = { question: string; answer: string }

export type SkillSource = 'own' | 'merchant' | 'guild'

export type SkillRecord = {
  name: string
  quests: number
  wins: number
  fails: number
  // Ranks from the forge: 0 is common, then +1, +2...
  rank?: number
  // A reforged skill earns its next rank on its next won quest.
  tempering?: boolean
  // The record when it was last forged, so flags count only what came after.
  forgedWins?: number
  forgedFails?: number
  forges?: string[]
  // Found loot: where it came from, and whether it's been identified.
  source?: SkillSource
  origin?: string
  pin?: string
  path?: string
  fingerprint?: string
  status?: 'unidentified' | 'identified' | 'cursed'
  verdict?: string
}

// Each seat says what worked and what hurt: says is the hurt, worked the glory.
export type Seat = { seat: string; says: string; worked?: string }

// A Round Table proposal. The party names what it needs and why; the Artificer
// crafts it. An approved proposal becomes a commission (commission: its id).
export type Proposal = {
  skill: string
  change: string
  status: 'proposed' | 'approved' | 'declined' | 'forged'
  why?: string
  evidence?: string
  doneWhen?: string
  isNew?: boolean
  commission?: string
}

// The Artificer's work order: what a skill must do that it doesn't, why, the
// evidence, and how the party will know it worked. rounds: Artificer visits.
export type Commission = {
  id: string
  skill: string
  isNew: boolean
  need: string
  why: string
  evidence: string
  doneWhen: string
  quest: string
  status: 'open' | 'forged' | 'withdrawn'
  rounds: number
  at: number
  note?: string
}

// opening: the Bard's limerick, a toast to the quest's best moment before the critique.
export type RoundTable = { quest: string; outcome: string; opening?: string; seats: Seat[]; proposals: Proposal[] }

export type QuestRecord = {
  quest: string
  dc: number
  outcome: 'victory' | 'defeat'
  xp: number
  loadout: string[]
  retro: string
  milestone?: string
  // The campaign it was played in; none for the main campaign.
  campaign?: string
}

export type ClassRecord = { turns: number; rolls: number; wins: number; quests: number; victories: number }

export type Progress = {
  xp: number
  skills: SkillRecord[]
  history: QuestRecord[]
  levelUp: number | null
  classes: Record<string, ClassRecord>
  roundTables: RoundTable[]
  // Every played room with its estimates: the crystal ball's track record.
  calibration?: CalRecord[]
  // The keyring and the mini bosses, kept with the party across map redraws.
  keys?: Key[]
  bosses?: MiniBoss[]
  // Questions the Herald carried to people, kept across quests until answered.
  heralds?: Dispatch[]
  // The party's creed: oaths sworn by this party, binding on every quest with no slot.
  creed?: Oath[]
  // Skill work the Round Table commissioned from the Artificer.
  commissions?: Commission[]
}

export type QuestKind = 'build' | 'plan'

// What a roll is for. Only the quest's own rolls count toward its retreats.
export type RollFor = 'quest' | 'identify' | 'forge' | 'round-table' | 'side'

export type Roll = {
  id: string
  for?: RollFor
  action: string
  roller: string
  dc: number
  mod: number
  edge: Edge
  modifiers: Modifier[]
  dice: number[]
  natural: number
  total: number
  odds: number
  outcome: Outcome
}

export type Path = {
  key: string
  name: string
  dc: number
  mod: number
  edge: Edge
  odds: number
  note: string
}

export type Tumble = { face: number; action: string; roller: string } | null

export type View = 'table' | 'map' | 'party' | 'vault' | 'ledger'

export type LedgerEntry = {
  round: number
  time: string
  actor: string
  kind: 'turn' | 'roll' | 'scry' | 'campaign' | 'save' | 'xp' | 'forge' | 'loot' | 'table' | 'map'
  text: string
}

declare module 'claude-code' {
  interface PluginState {
    dungeons: {
      campaign: Shaped<Campaign | null>
      rolls: Shaped<Roll[]>
      paths: Shaped<Path[]>
      ledger: Shaped<LedgerEntry[]>
      tumble: Tumble
      view: View
      round: number
      progress: Shaped<Progress>
      sheet: string
      // The arc the Map tab shows: an arc id, or null for the current arc.
      mapFocus: string | null
      // Why .dungeons/ledger.md stopped updating, or null while it's current.
      ledgerFileError: string | null
      // The campaign this session plays, the repository's other campaigns, the
      // quest slot this session holds in it ('' for the first), this session's
      // id, and the campaign's other quests.
      playing: { name: string; others: string[]; slot?: string; session?: string; underway?: Underway[] }
      map: Shaped<CampaignMap | null>
    }
  }
}
