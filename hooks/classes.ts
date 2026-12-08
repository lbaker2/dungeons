// The player sheets: who each character is. Their record lives in progress.

export type Sheet = {
  key: string
  name: string
  role: string
  kind: 'class' | 'npc' | 'foe'
  stats: [number, number, number, number, number, number]
  abilities: { name: string; text: string }[]
  signature: string
  weakness: string
  base: string[]
}

export const ABILITY_NAMES = [
  { short: 'STR', long: 'Throughput' },
  { short: 'DEX', long: 'Speed' },
  { short: 'CON', long: 'Endurance' },
  { short: 'INT', long: 'Design' },
  { short: 'WIS', long: 'Judgment' },
  { short: 'CHA', long: 'Communication' },
] as const

export const SHEETS: Sheet[] = [
  {
    key: 'fighter',
    name: 'Fighter',
    role: 'Implementer',
    kind: 'class',
    stats: [18, 12, 16, 10, 10, 8],
    abilities: [
      { name: 'Hold the Line', text: 'Builds exactly what the spec says.' },
      { name: 'Cleave', text: 'Sweeps a mechanical change across many files.' },
      { name: 'Action Surge', text: 'Splits independent rooms across parallel workers.' },
      { name: 'Second Wind', text: 'Bisects its own changes when the build breaks.' },
      { name: 'Ready Check', text: 'Rates its own confidence and needs for every room before the crawl.' },
      { name: 'Enchanted Blade', text: 'Carries up to three enchantments from the player: their own knowledge, binding, no slot.' },
    ],
    signature: 'Commits after every cleared room, leaving a save point.',
    weakness: 'Will brute-force a bad plan.',
    base: ['dice'],
  },
  {
    key: 'wizard',
    name: 'Wizard',
    role: 'Architect',
    kind: 'class',
    stats: [8, 12, 12, 18, 14, 12],
    abilities: [
      { name: 'Divination', text: 'Maps the code a change will touch.' },
      { name: 'Scry the Paths', text: 'Lays out two to four approaches with odds.' },
      { name: 'The Failure Trial', text: 'Walks the plan to its end and names what stops each way it breaks.' },
      { name: 'Inscribe the Spellbook', text: 'Writes the spec the party builds from.' },
      { name: 'Counterspell', text: 'Vetoes an approach that breaks the architecture.' },
    ],
    signature: 'Lowers a DC by splitting one hard room into two easier ones.',
    weakness: 'Low STR. Stalls on bulk code.',
    base: ['dice'],
  },
  {
    key: 'cleric',
    name: 'Cleric',
    role: 'Healer',
    kind: 'class',
    stats: [10, 10, 14, 12, 18, 12],
    abilities: [
      { name: 'Diagnose', text: 'Reproduces the problem as a failing test first.' },
      { name: 'Cure Wounds', text: 'Fixes a broken build or a red suite.' },
      { name: 'Ward', text: 'Adds regression tests against the same monster.' },
      { name: 'Revivify', text: 'Restores the party from the last save point.' },
    ],
    signature: 'A green suite after its pass gives +2 in that area.',
    weakness: 'Heals forever unless its rounds are capped.',
    base: ['dice'],
  },
  {
    key: 'bard',
    name: 'Bard',
    role: 'Chronicler',
    kind: 'class',
    stats: [8, 12, 10, 13, 12, 18],
    abilities: [
      { name: 'Bardic Inspiration', text: 'Writes the handoff the next agent needs.' },
      { name: 'Song of Rest', text: 'Summarizes a long session.' },
      { name: 'Tell the Tale', text: 'The PR description, from the ledger.' },
      { name: 'Cutting Words', text: 'Turns findings into clear comments.' },
      { name: 'Answer the Court', text: 'Drafts the reply to each review comment, from the fix and the ledger.' },
      { name: 'Short Rest', text: 'Writes the handoff between rooms, so each fresh Fighter starts knowing what the last one learned.' },
      { name: 'The Briefing', text: 'Tells the player what they\u2019re getting into before a campaign or a crawl.' },
    ],
    signature: 'A good handoff gives +1 on the next agent’s first roll.',
    weakness: 'Can make weak work sound finished.',
    base: ['dice'],
  },
  {
    key: 'paladin',
    name: 'Paladin',
    role: 'Guardian',
    kind: 'class',
    stats: [14, 8, 14, 12, 16, 13],
    abilities: [
      { name: 'Divine Sense', text: 'The security save, through the Lens of Warding.' },
      { name: 'Oath of Conventions', text: 'The conventions save, through the Lens of Law.' },
      { name: 'Aura of Protection', text: 'Names the guardrails the party keeps.' },
      { name: 'Smite', text: 'Raises a blocker that stops the party.' },
      { name: 'Identify', text: 'Reads found loot before anyone equips it. Some is cursed.' },
    ],
    signature: 'Calls the saving throws every quest must pass.',
    weakness: 'Slow and strict. Overkill for a spike.',
    base: ['dice', 'lens-warding', 'lens-law'],
  },
  {
    key: 'rogue',
    name: 'Rogue',
    role: 'Scout',
    kind: 'class',
    stats: [10, 18, 10, 14, 13, 8],
    abilities: [
      { name: 'Scout Ahead', text: 'A time-boxed spike in a throwaway worktree.' },
      { name: 'Detect Traps', text: 'Hunts the assumptions behind the plan.' },
      { name: 'Pick the Lock', text: 'Reverse-engineers legacy code and APIs.' },
      { name: 'Sneak Attack', text: 'Finds the smallest possible fix.' },
    ],
    signature: 'Rooms it scouted roll with advantage.',
    weakness: 'Its code never ships.',
    base: ['dice'],
  },
  {
    key: 'ranger',
    name: 'Ranger',
    role: 'Tracker',
    kind: 'class',
    stats: [10, 14, 14, 13, 16, 8],
    abilities: [
      { name: 'Track', text: 'Follows a request across services.' },
      { name: 'Survey the Land', text: 'Researches docs, versions and prior art.' },
      { name: 'Hunter’s Mark', text: 'Pins down a regression with numbers.' },
      { name: 'Favored Terrain', text: 'Rolls with a bonus in its domain.' },
    ],
    signature: 'Turns fog tiles into known terrain.',
    weakness: 'Finds things but doesn’t fix them.',
    base: ['dice'],
  },
  {
    key: 'hermit',
    name: 'The Hermit',
    role: 'Questioner',
    kind: 'npc',
    stats: [6, 8, 12, 14, 18, 8],
    abilities: [
      { name: 'The Question', text: 'Up to three questions, never a hint.' },
      { name: 'The Hermit’s Trial', text: 'Asks the player to explain the chosen path.' },
    ],
    signature: 'What the player can’t answer becomes fog.',
    weakness: 'Never gives an answer, even when you want one.',
    base: [],
  },
  {
    key: 'oracle',
    name: 'The Oracle',
    role: 'Advisor',
    kind: 'npc',
    stats: [6, 8, 10, 16, 20, 10],
    abilities: [
      { name: 'Advantage', text: 'On one path, with the reason.' },
      { name: 'Revelation', text: 'One fog tile, true or false.' },
      { name: 'Answer', text: 'A plain yes or no.' },
    ],
    signature: 'Three visits per quest, one boon each.',
    weakness: 'A fourth visitor is turned away.',
    base: [],
  },
  {
    key: 'artificer',
    name: 'The Artificer',
    role: 'Skill crafter',
    kind: 'npc',
    stats: [8, 12, 14, 18, 14, 10],
    abilities: [
      { name: 'Read the Commission', text: 'The party names what it needs and why; the Artificer decides how.' },
      { name: 'The Smallest Change', text: 'Meets the need with as few words as it takes, so the skill earns its slot.' },
      { name: 'Craft Anew', text: 'Writes a new skill when nothing the party carries fits.' },
      { name: 'The Proving', text: 'Every forge is tried by a fresh agent before it is recorded.' },
    ],
    signature: 'The party says what hurt; the Artificer makes sure it never hurts the same way twice.',
    weakness: 'Crafts only what was commissioned: a need nobody named stays unmet.',
    base: [],
  },
  {
    key: 'arcanum',
    name: 'The Keeper of the Arcanum',
    role: 'Librarian',
    kind: 'npc',
    stats: [4, 10, 14, 18, 16, 10],
    abilities: [
      { name: 'The Blueprint', text: 'How this is built by people who have built it before.' },
      { name: 'The Pitfalls', text: 'Where it broke for them, the late traps first, each with its source.' },
      { name: 'Tiers of Trust', text: 'Canon, field-tested or a hint: every source weighed honestly.' },
      { name: 'The Codex', text: 'One brief every Wizard plans from and cites, so their agreement isn’t memory repeated.' },
    ],
    signature: 'Sources over training: the party plans from what is written down.',
    weakness: 'Only as good as what is published; new terrain leaves gaps.',
    base: [],
  },
  {
    key: 'archmage',
    name: 'The Archmage',
    role: 'Planning arbiter',
    kind: 'npc',
    stats: [6, 8, 12, 20, 18, 12],
    abilities: [
      { name: 'Convene the Circle', text: 'Two to five Wizards plan the same quest, blind to one another.' },
      { name: 'Weigh the Plans', text: 'Rules on where they agree, where they split, and which side is right.' },
      { name: 'Name the Unknown', text: 'A split the code can’t settle becomes a fog tile for the scouts.' },
      { name: 'Seal the Trial', text: 'The failures the plan promised to stop go to the boss to test.' },
    ],
    signature: 'Agreement is evidence; a split is fog.',
    weakness: 'Rules only on what the Wizards brought: a pitfall none of them saw stays hidden.',
    base: [],
  },
  {
    key: 'cartographer',
    name: 'The Cartographer',
    role: 'Map reader',
    kind: 'npc',
    stats: [8, 14, 12, 14, 14, 8],
    abilities: [
      { name: 'Survey', text: 'Reads Linear only as deep as the map plans.' },
      { name: 'Sketch', text: 'Brings back a draft under 400 words, never raw results.' },
    ],
    signature: 'Keeps Linear’s firehose out of the main conversation.',
    weakness: 'Draws what Linear says, even when Linear is stale.',
    base: [],
  },
  {
    key: 'herald',
    name: 'The Herald',
    role: 'Messenger',
    kind: 'npc',
    stats: [6, 16, 10, 12, 14, 18],
    abilities: [
      { name: 'Search the Archives', text: 'Reads Linear, Notion and the repo first, so it never asks what is written down.' },
      { name: 'The Sealed Letter', text: 'One question, why it matters, what is known, links, easy answers and a date.' },
      { name: 'Ride Out', text: 'Carries the letter only once the player has read it and said send.' },
      { name: 'Word Returns', text: 'The answer flips the fog tiles it settles and goes back where it belongs.' },
    ],
    signature: 'Costs the person a minute, never an afternoon.',
    weakness: 'Waits on people: the party works other rooms meanwhile.',
    base: [],
  },
  {
    key: 'crystal-ball',
    name: 'The Crystal Ball',
    role: 'Blind estimator',
    kind: 'npc',
    stats: [1, 1, 20, 14, 18, 3],
    abilities: [
      { name: 'Gaze', text: 'One number per room: the chance it clears first time.' },
      { name: 'Blind', text: 'Never sees the Wizard’s odds or the Fighter’s confidence.' },
      { name: 'Clarity', text: 'Cloudy, hazy, then clear as its track record proves out.' },
    ],
    signature: 'Jev reads it when set up; a different model when not.',
    weakness: 'Advisory until it has earned the party’s trust.',
    base: [],
  },
  {
    key: 'boss',
    name: 'The Boss',
    role: 'Adversarial reviewer',
    kind: 'foe',
    stats: [16, 14, 16, 16, 14, 6],
    abilities: [
      { name: 'Fresh Eyes', text: 'Reads the change before the party’s reasoning.' },
      { name: 'Attack', text: 'Concrete scenarios that break the code.' },
      { name: 'Loot Table', text: 'Sorts findings into blocker, should-fix, nit.' },
    ],
    signature: 'Runs on a different model than the party.',
    weakness: 'None it will admit to.',
    base: ['dice'],
  },
  {
    key: 'dungeon-master',
    name: 'Dungeon Master',
    role: 'Orchestrator',
    kind: 'npc',
    stats: [10, 10, 12, 16, 16, 16],
    abilities: [
      { name: 'Set the Scene', text: 'What’s known, what’s fog, the obvious paths.' },
      { name: 'Honest DCs', text: 'Rates every decision before anyone rolls.' },
      { name: 'Grant Buffs', text: 'Slots skills for the dungeon at the muster.' },
      { name: 'Reward Creativity', text: 'Rates the player’s own path like any other.' },
    ],
    signature: 'Keeps the table current, so you never take notes.',
    weakness: 'Only as honest as its dice.',
    base: ['dice', 'campaign'],
  },
]

export const modifierOf = (score: number): number => Math.floor((score - 10) / 2)

export const sheetKeyOf = (name: string): string => {
  const k = name.toLowerCase().replace(/^dungeons:/, '').replace(/^the /, '').trim()
  return k === 'dm' ? 'dungeon-master' : k
}
