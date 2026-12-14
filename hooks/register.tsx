import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {
  Arc,
  Campaign,
  Court,
  CourtRuling,
  Decision,
  Verdict,
  CampaignMap,
  Circle,
  Underway,
  Commission,
  Oath,
  Milestone,
  Edge,
  CalRecord,
  Enchantment,
  Dispatch,
  HeraldLink,
  Key,
  MiniBoss,
  FogTile,
  LedgerEntry,
  Member,
  Modifier,
  Outcome,
  Path,
  PlannedRoom,
  Progress,
  QuestKind,
  RollFor,
  Reading,
  Proposal,
  ReadyRoom,
  Roll,
  RoundTable,
  Route,
  Seat,
  SkillRecord,
  Stage,
  View,
} from '../types'
import { ABILITY_NAMES, SHEETS, modifierOf, sheetKeyOf } from './classes'
import { CLEAR_VETO, brierText, clarityOf } from './crystal'
import { CIRCLE, CODEX, TIER_WORDS, archmageBrief, citeProblem, circleNeeded, circleSize, codexBrief, codexOf, gaps, onHints, seatBrief, trialBrief, trialOf } from './circle'
import { HERALD_LIMITS, composeLetter, firstName, letterProblem } from './herald'
import { merge3 } from './merge'
import { droppedEntries, linesAdded, linesLost, partyBroken, partyLoss } from './guard'
import { fighterGear } from './gear'
import { DECISIONS, VERDICTS, addComments, bardCourtBrief, blankCourt, courtLines, courtNext, fighterCourtBrief, finalOf, prOf, readPr, toFix, unruled, wizardCourtBrief } from './court'
import { HOUSE_FILE, houseBrief, houseNote, houseSections, rulesFor } from './house'
import { WORKSHOP, commissionBrief, commissionsFrom, commissionsNamed } from './artificer'
import { CREED, binds, creedBrief, creedFor, creedOf, creedOption, whoLine } from './creed'
import { PLAIN_OK, bodyFiles, leakNote, leaks, publishes, scannable } from './plain'
import { type DungeonRoom, renderMapHtml, renderSharedMapPage } from './map-html'
import {
  ALWAYS,
  LEVELS,
  RETRO_MIN,
  blankProgress,
  blankRecord,
  bump,
  defeatXp,
  effectiveMod,
  isAttuned,
  isEquippable,
  isFlagged,
  type Loadout,
  isUnlocked,
  rankLabel,
  levelOf,
  nextLevelOf,
  recordSkills,
  skillState,
  slotsFor,
  sumMods,
  unlockLevelOf,
  victoryXp,
} from './levels'

// ---------------------------------------------------------------------------
// State. Change a shape tag when that value's fields change: it declines what
// an earlier version stored, which outlives a reload.
// ---------------------------------------------------------------------------

const campaign = atom({ plugin: 'dungeons', key: 'campaign' } as const, null, { shape: 'campaign-9' })
const rolls = atom({ plugin: 'dungeons', key: 'rolls' } as const, [], { shape: 'rolls-1' })
const paths = atom({ plugin: 'dungeons', key: 'paths' } as const, [], { shape: 'paths-1' })
const ledger = atom({ plugin: 'dungeons', key: 'ledger' } as const, [], { shape: 'ledger-1' })
const tumble = atom({ plugin: 'dungeons', key: 'tumble' } as const, null)
const view = atom({ plugin: 'dungeons', key: 'view' } as const, 'table')
const round = atom({ plugin: 'dungeons', key: 'round' } as const, 0)
const progress = atom({ plugin: 'dungeons', key: 'progress' } as const, blankProgress(), { shape: 'progress-3' })
const campaignMap = atom({ plugin: 'dungeons', key: 'map' } as const, null, { shape: 'map-1' })
const sheet = atom({ plugin: 'dungeons', key: 'sheet' } as const, 'fighter')
const mapFocus = atom({ plugin: 'dungeons', key: 'mapFocus' } as const, null as string | null)
// Why the ledger file stopped updating, shown once on the table; null while it's current.
const ledgerFileError = atom({ plugin: 'dungeons', key: 'ledgerFileError' } as const, null as string | null)
// The campaign this session plays. Several can share a repository: each has its
// own quest, map, ledger and rolls, and they share the one party.
const MAIN = 'main'
const playing = atom({ plugin: 'dungeons', key: 'playing' } as const, { name: MAIN, others: [] as string[] } as { name: string; others: string[]; slot?: string; session?: string; underway?: Underway[] })

const PANE = 'dungeons-table'
const PLUGIN = 'dungeons'
const TOOL = (name: string) => `mcp__${PLUGIN}__${name}`
// A campaign's files: .dungeons/ for the main campaign, .dungeons/campaigns/<name>/ for another.
const campaignDir = (name = active) => (name === MAIN ? '.dungeons' : `.dungeons/campaigns/${name}`)
const fileOf = (file: string) => `${campaignDir()}/${file}`
// A quest's own files (its ledger and codex) in its campaign's folder: ledger.md for the first, ledger-q2.md for a parallel one.
const questFile = (file: string) => fileOf(slot ? file.replace(/(\.\w+)$/, `-${slot}$1`) : file)
// The project's files are written under the folder the session started in, not
// wherever a shell has wandered since (a worktree inside the project, say).
const inProject = (rel: string): string => (cwd ? `${cwd.replace(/\/+$/, '')}/${rel}` : rel)
const ORACLE_VISITS = 3

// First-attempt clear rate by who built the room, from the scored rooms.
function builtByRates(cal: CalRecord[]): string {
  const by = new Map<string, { n: number; won: number }>()
  for (const r of cal) {
    if (!r.builtBy) continue
    const x = by.get(r.builtBy) ?? { n: 0, won: 0 }
    x.n++
    if (r.cleared) x.won++
    by.set(r.builtBy, x)
  }
  return [...by.entries()].map(([k, x]) => `${k} ${x.won} of ${x.n}`).join(' · ')
}
// The skills each class preloads from its agent file: they load without a Skill
// call, so their house rules go into the class's brief instead.
const PRELOADS: Record<string, string[]> = {
  archmage: ['dungeons:dice'],
  artificer: ['dungeons:forge-buff'],
  bard: ['dungeons:dice'],
  boss: ['dungeons:dice'],
  cleric: ['dungeons:dice'],
  'dungeon-master': ['dungeons:dice', 'dungeons:campaign', 'dungeons:levels'],
  fighter: ['dungeons:dice'],
  paladin: ['dungeons:dice', 'dungeons:lens-warding', 'dungeons:lens-law'],
  ranger: ['dungeons:dice'],
  rogue: ['dungeons:dice'],
  wizard: ['dungeons:dice'],
}
// The crystal ball's seer. Jev when the player set an endpoint and token; a
// fallback agent otherwise. Set from the plugin's options at load.
// Jev is called on TypeSafe's own API. The key comes from the option, or from
// tokenCommand (a keyring lookup) run once a session.
const JEV_ENDPOINT = 'https://api.typesafe.ai/v1/systemone'
let jev = { token: '', tokenCommand: '', model: 'jev-latest' }
let jevTokenCache = ''
// The creed in the plugin's options: binds every party the player leads.
let creedEverywhere: Oath[] = []
const jevReady = (): boolean => jev.token !== '' || jev.tokenCommand !== ''
const BALL_FALLBACK = `${'dungeons'}:crystal-ball`
const CALIBRATION_FILE = '.dungeons/calibration.jsonl'

const ROLL_FOR: RollFor[] = ['quest', 'identify', 'forge', 'round-table', 'side']
const SIDE_GUIDE: Partial<Record<RollFor, string>> = {
  identify: 'A failed save on found loot goes into the Paladin\'s verdict (identify): read it again, or call it cursed.',
  forge: 'A failed roll at the forge means the change isn\'t ready: rework it before calling forge.',
  'round-table': 'Note it at the Round Table; it changes nothing on the quest.',
  side: 'Settle it within the side task.',
}

// A blade holds three enchantments. Past that, it's a spec: take it to the tavern.
const MAX_ENCHANTMENTS = 3
// The classes that carry the enchantments into their turn, and what each does with them.
// The Wizard rates with the party's real loadout in front of it.
function loadoutBrief(c: Campaign, records: SkillRecord[]): string {
  const mark = (name: string) => {
    const r = records.find(x => x.name === name)
    return r ? (isFlagged(r) ? `${name} ⚠ flagged` : isAttuned(r) ? `${name} ★ attuned` : `${name} ◆ proving`) : `${name} (new)`
  }
  const lines = c.party.map(m => `- ${m.cls}: ${m.buffs.length ? m.buffs.map(mark).join(', ') : 'no buffs'}`)
  return [
    '## The party\'s loadout',
    'When a DC or modifier rests on one of these skills, name it in the modifier\'s skill field: the plugin counts it only while the party carries the skill, gives one more for an attuned skill, and turns a flagged skill\'s modifier into -1. Rate a skill the party lacks the same way: it shows the player what equipping it would buy.',
    ...(lines.length ? lines : ['- Nobody has been mustered yet.']),
  ].join('\n')
}

// What the plugin appends to a class's brief is a set of sections, each named by
// its heading up to the first ':' or '('. A brief that already holds a section
// (the DM pasted one in) doesn't get it twice.
const briefKey = (section: string) => (section.split('\n')[0] ?? '').replace(/[:(].*$/, '').trim()
// A quest in a parallel slot keeps its own ledger and codex: the agents are told
// where, since the skills name the first slot's files.
const questFilesBrief = () =>
  slot
    ? `## This quest's files\nThis quest runs alongside others in the campaign, in slot ${slot}. Its ledger is ${questFile('ledger.md')} and its codex ${questFile('codex.md')}: read those wherever a skill says .dungeons/ledger.md or .dungeons/codex.md. Leave the other quests' files alone.`
    : ''
const freshSections = (prompt: string, sections: string[]) => sections.filter(x => x && !prompt.includes(briefKey(x)))

const ENCHANTMENT_BRIEF: Record<string, string> = {
  fighter: 'Build within them. If one turns out wrong or impossible, stop and report it rather than working around it: only the player can lift an enchantment.',
  cleric: 'Repairs stay within them too. If a fix would break one, stop and report it.',
  paladin: 'Check the work honors each one under the Lens of Law, and raise a blocker where it doesn\'t.',
}

const STAGES: { id: Stage; name: string }[] = [
  { id: 'tavern', name: 'Tavern' },
  { id: 'muster', name: 'Muster' },
  { id: 'scout', name: 'Scout' },
  { id: 'crawl', name: 'Crawl' },
  { id: 'saves', name: 'Saves' },
  { id: 'boss', name: 'Boss' },
  { id: 'town', name: 'Town' },
  // Review on the open PR: the DM sorts the comments, the Fighter fixes, the Bard answers.
  { id: 'court', name: 'Court' },
]

const OUTCOME_TEXT: Record<Outcome, { title: string; guide: string }> = {
  critical: {
    title: 'Natural 20. Critical success.',
    guide:
      'A shortcut appears. Clear the room and look for a room the party can skip. Tell the player what the shortcut is.',
  },
  success: {
    title: 'Success.',
    guide: 'Room cleared. Commit to leave a save point, then move to the next room.',
  },
  cost: {
    title: 'Success at a cost.',
    guide:
      'Proceed, but pay for it: add a side quest (a follow-up ticket) or an extra saving throw before the boss, and tell the player which.',
  },
  retreat: {
    title: 'Failure. Retreat.',
    guide:
      'Do not push on. Fall back to the last save point, record the retreat with campaign_update, and choose another path from the scouting stage.',
  },
  fumble: {
    title: 'Natural 1. A fog tile flips.',
    guide:
      'An assumption was wrong. Stop, name the assumption, mark its fog tile "wrong" with campaign_update, and go back to the tavern to update the map with the player.',
  },
}

// ---------------------------------------------------------------------------
// Dice
// ---------------------------------------------------------------------------

const d20 = (): number => ((crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 20) + 1

const singleOdds = (dc: number, mod: number): number => {
  let wins = 0
  for (let r = 1; r <= 20; r++) {
    if (r === 20 || (r !== 1 && r + mod >= dc)) wins++
  }
  return wins / 20
}

export const oddsOf = (dc: number, mod: number, edge: Edge): number => {
  const p = singleOdds(dc, mod)
  if (edge === 'advantage') return 1 - (1 - p) * (1 - p)
  if (edge === 'disadvantage') return p * p
  return p
}

export const outcomeOf = (natural: number, total: number, dc: number): Outcome => {
  if (natural === 20) return 'critical'
  if (natural === 1) return 'fumble'
  if (total >= dc) return 'success'
  if (dc - total <= 4) return 'cost'
  return 'retreat'
}

const pct = (p: number) => `${Math.round(p * 100)}%`
const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)
const edgeOf = (v: unknown): Edge => (v === 'advantage' || v === 'disadvantage' ? v : 'none')
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : dflt
  return Math.min(hi, Math.max(lo, n))
}
// Cuts text without splitting an emoji (a surrogate pair): a lone half of one
// makes the request invalid, and every later request in that session with it.
// Stray halves already in the text are replaced too.
const cut = (s: string, max: number): string => {
  const clean = s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
  if (clean.length <= max) return clean
  const end = /[\uD800-\uDBFF]/.test(clean.charAt(max - 1)) ? max - 1 : max
  return clean.slice(0, end)
}
// Repairs saved state written before cut(): every string, however deep.
const scrub = <T,>(v: T): T => {
  if (typeof v === 'string') return cut(v, v.length) as T
  if (Array.isArray(v)) return v.map(x => scrub(x)) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)])) as T
  return v
}
const str = (v: unknown, max = 200) => (typeof v === 'string' ? cut(v.trim(), max) : '')
const modsOf = (v: unknown): Modifier[] =>
  Array.isArray(v)
    ? v
        .filter((m): m is { label: unknown; value: unknown; skill?: unknown } => typeof m === 'object' && m !== null)
        .map(m => {
          const skill = str(m.skill, 60)
          return { label: str(m.label, 80) || 'modifier', value: clampInt(m.value, -10, 10, 0), ...(skill ? { skill } : {}) }
        })
        .slice(0, 8)
    : []
// The Hermit's questions from its report: lines that end in a question mark,
// three at most, or the whole text when it wrote none that way.
export const hermitQuestionsOf = (text: string): string[] => {
  const asked = text
    .split('\n')
    .map(line => line.replace(/^[\s>*\-\d.)]+/, '').trim())
    .filter(line => line.endsWith('?'))
    .slice(0, 3)
  return asked.length > 0 ? asked : [cut(text.trim(), 300)]
}
const classKey = (cls: string) => cls.toLowerCase().replace(/^dungeons:/, '').trim()
const titleCase = (s: string) => (s.toLowerCase() === 'dm' ? 'DM' : s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// ---------------------------------------------------------------------------
// Tool specs the model reads
// ---------------------------------------------------------------------------

const MOD_SCHEMA = {
  type: 'array',
  description:
    'Evidence that moves the odds, each with a short label and a value from -10 to +10. ' +
    'When the evidence is a skill the party would carry (a buff for this terrain), name it in skill: it counts only while someone in the party carries it, one more if the skill is attuned, and -1 instead if it is flagged.',
  items: {
    type: 'object',
    properties: {
      label: { type: 'string' },
      value: { type: 'integer', minimum: -10, maximum: 10 },
      skill: { type: 'string', description: 'The skill this evidence depends on, by the name it is granted with.' },
    },
    required: ['label', 'value'],
  },
}
const EDGE_SCHEMA = {
  type: 'string',
  enum: ['advantage', 'disadvantage', 'none'],
  description: 'advantage when a Rogue scouted this room; disadvantage while key assumptions are unconfirmed; both cancel.',
}

// ---------------------------------------------------------------------------
// Persistence and the ledger
// ---------------------------------------------------------------------------

let cwd = ''
// Where the party's record is kept: the repository, not the folder the session
// happened to start in, so a worktree or a subfolder of the same repository
// finds the same party. Falls back to the folder outside git.
let partyHome = ''
// Set once the stored record has been read at session start; until then
// nothing is written, so a failed read can never overwrite the party.
let loaded = false
// The campaign this session plays, and each stored value as this session last
// read or wrote it: the base a save merges from, so two sessions saving to the
// same key keep each other's changes.
let active = MAIN
// The quest slot this session plays in its campaign: '' for the first quest,
// q2, q3... for quests other sessions run in parallel. me: this session's id.
let slot = ''
let me = ''
// A holder that hasn't saved for this long has left its quest parked.
const HOLD_MS = 30 * 60 * 1000
// This repository is the game's own (the plugin's source), where its words are the project's language.
let gameRepo = false
const base = new Map<string, unknown>()
// Keys, mini bosses and quests belong to the campaign whose map they sit on.
const inThisCampaign = (x: { campaign?: string }) => (x.campaign ?? MAIN) === active
const tagged = () => (active === MAIN ? {} : { campaign: active })
// Questions taken up the mountain, in order, waiting for the Oracle's answer.
const pendingQuestions: string[] = []

// The enchantments cast on one room: those on every room and those on this one.
function enchantmentsOn(list: Enchantment[], roomId: string): Enchantment[] {
  return list.filter(x => x.rooms.length === 0 || x.rooms.includes(roomId))
}

function enchantmentBrief(c: Campaign, lead: string): string {
  const lines = c.enchantments.map(x => {
    const where = x.rooms.length ? x.rooms.map(r => c.rooms.find(room => room.id === r)?.name ?? r).join(', ') : 'every room'
    return `- ${x.id} (${where}): ${x.text}`
  })
  return ['## Enchantments on the blade', 'These come from the player and bind this quest. ' + lead, ...lines].join('\n')
}

// The Jev token: the option if set, else the keyring command's first line,
// kept in memory for the session and never stored, logged or shown.
async function jevToken($: EngineInterface): Promise<string | { error: string }> {
  if (jev.token) return jev.token
  if (jevTokenCache) return jevTokenCache
  if (!jev.tokenCommand) return { error: 'no token or token command in the plugin\'s options' }
  try {
    const run = await $.process.run(['sh', '-c', jev.tokenCommand], { timeoutMs: 60000 })
    const token = run.stdout.split('\n')[0]?.trim() ?? ''
    if (run.exitCode !== 0 || !token) return { error: `the token command exited ${run.exitCode}${token ? '' : ' with no token'}` }
    jevTokenCache = token
    return token
  } catch {
    return { error: 'the token command didn\'t finish' }
  }
}

// Asks Jev one yes-or-no question per room and reads back its probability.
// Returns the readings, or why the ball stayed dark.
async function askJev($: EngineInterface, c: Campaign, rooms: { id: string; spec: string }[]): Promise<Reading[] | string> {
  if (!jevReady()) return 'Jev isn\'t set up (no token or token command in the plugin\'s options; /dungeons:setup says how).'
  const token = await jevToken($)
  if (typeof token !== 'string') return `Jev's token couldn't be read: ${token.error}.`
  const hidden = c.fog.filter(t => t.status === 'hidden').map(t => t.text)
  const out: Reading[] = []
  for (const room of rooms) {
    const name = c.rooms.find(r => r.id === room.id)?.name ?? room.id
    const constraints = enchantmentsOn(c.enchantments, room.id).map(x => x.text)
    const state = [
      `Quest: ${c.quest}`,
      c.winCondition ? `Win condition: ${c.winCondition}` : '',
      `Room: ${name}`,
      `Spec: ${room.spec}`,
      constraints.length ? `Constraints from the player: ${constraints.join('; ')}` : '',
      hidden.length ? `Unconfirmed assumptions: ${hidden.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    const questions = {
      clears: {
        type: 'noul',
        instructions:
          c.questKind === 'plan'
            ? 'This room is a planning step: drafting, reviewing or filing part of a plan, not building it. Will an AI agent complete this step and meet its done condition on the first attempt?'
            : 'Will an AI coding agent build this room and meet its done condition on the first attempt?',
        criteria: {
          true: 'The room is built and meets its done condition on the first attempt, with no retreat to an earlier save point.',
          false: 'The first attempt fails, stalls, or has to retreat and try again.',
        },
      },
    }
    const body = JSON.stringify({ model: jev.model, state, questions })
    let res
    try {
      res = await $.http.fetch(JEV_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body,
        timeoutMs: 20000,
      })
    } catch (err) {
      return `Jev couldn't be reached: ${err instanceof Error ? cut(err.message, 120) : 'no answer'}.`
    }
    if (!res.ok) {
      // A rejected token may have been rotated in the keyring: read it again next time.
      if (res.status === 401 || res.status === 403) jevTokenCache = ''
      return `Jev answered ${res.status}.`
    }
    let p: unknown
    try {
      const j = JSON.parse(res.text) as { result?: { answers?: Record<string, { noul?: unknown }> }; answers?: Record<string, { noul?: unknown }> }
      p = (j.result?.answers ?? j.answers)?.clears?.noul
    } catch {
      return 'Jev\'s answer wasn\'t JSON.'
    }
    if (typeof p !== 'number' || !(p >= 0 && p <= 1)) return 'Jev\'s answer had no probability for the room.'
    out.push({ id: room.id, chance: p, seer: 'Jev', why: '' })
  }
  return out
}

// Appends played rooms to the calibration file, the crystal ball's training data.
async function appendCalibration($: EngineInterface, records: CalRecord[]): Promise<void> {
  if (records.length === 0) return
  let prior = ''
  try {
    prior = await $.fs.read(inProject(CALIBRATION_FILE))
  } catch {
    prior = ''
  }
  try {
    await $.fs.write(inProject(CALIBRATION_FILE), prior + records.map(r => JSON.stringify(r)).join('\n') + '\n')
  } catch {
    // The record still lives in the store.
  }
}

// The party's record: one per repository, shared by every campaign in it.
function storeKey(name: string, home = partyHome || cwd): string {
  return `${name}:${home}`
}

// A campaign's own table (quest, rolls, ledger, map). The main campaign keeps
// the keys older versions wrote, so a repository's first campaign needs no move.
// A quest's own state (its campaign record, rolls and ledger) is keyed by its
// slot too; the map is the campaign's.
function tableKey(name: string, home = partyHome || cwd, which = active, s = slot): string {
  const k = which === MAIN ? `${name}:${home}` : `${name}:${home}#${which}`
  return s && name !== 'map' ? `${k}@${s}` : k
}

// The quest slots stored for the campaign this session plays.
async function slotsOf($: EngineInterface): Promise<string[]> {
  const k = tableKey('campaign', undefined, active, '')
  const out = new Set([''])
  for (const key of await $.store.keys()) if (key.startsWith(`${k}@`)) out.add(key.slice(k.length + 1))
  return [...out].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : Number(a.slice(1)) - Number(b.slice(1))))
}

// A quest another session is playing right now: unfinished, and its holder saved recently.
function heldElsewhere(c: Partial<Campaign> | null | undefined): boolean {
  return !!c && !!c.quest && !c.completed && !!c.holder && c.holder.session !== me && Date.now() - c.holder.seen < HOLD_MS
}

// The campaign's quests other than this session's, for the table and the map.
async function underwayOf($: EngineInterface): Promise<Underway[]> {
  const out: Underway[] = []
  for (const s of await slotsOf($)) {
    if (s === slot) continue
    const c = (await $.store.get(tableKey('campaign', undefined, active, s))) as Partial<Campaign> | null | undefined
    if (!c || !c.quest || c.completed) continue
    out.push({ slot: s, quest: c.quest, stage: c.stage ?? 'tavern', milestone: c.milestone ?? '', dc: c.questDc ?? 0, live: heldElsewhere(c) })
  }
  return out
}

// Take up a quest slot in this session: its campaign record, rolls and ledger
// come from the store, and saves go there from now on.
async function loadSlot($: EngineInterface, s: string): Promise<void> {
  slot = s
  const stored = await Promise.all([$.store.get(tableKey('campaign')), $.store.get(tableKey('rolls')), $.store.get(tableKey('ledger'))])
  const [c, r, l] = scrub([...stored, undefined, undefined])
  base.set(tableKey('campaign'), c ?? null)
  base.set(tableKey('rolls'), r ?? [])
  base.set(tableKey('ledger'), l ?? [])
  await update($, campaign, () => (c && typeof c === 'object' ? { ...blankCampaign(), ...(c as Partial<Campaign>) } : null))
  await update($, rolls, () => (Array.isArray(r) ? (r as Roll[]) : []))
  const entries = Array.isArray(l) ? (l as LedgerEntry[]) : []
  await update($, ledger, () => entries)
  await update($, round, () => entries.reduce((n, x) => Math.max(n, x.round), 0))
  await update($, paths, () => [])
  const underway = await underwayOf($)
  await update($, playing, p => ({ ...p, slot, session: me, underway }))
}

// A slot for a new quest when this one is held by another session: the first
// empty or finished slot, else the next number. Parked quests are left alone.
async function freeSlot($: EngineInterface): Promise<string> {
  const slots = await slotsOf($)
  for (const s of slots) {
    if (s === slot) continue
    const c = (await $.store.get(tableKey('campaign', undefined, active, s))) as Partial<Campaign> | null | undefined
    if (!c || !c.quest || c.completed) return s
  }
  let n = 2
  while (slots.includes(`q${n}`)) n++
  return `q${n}`
}

const CAMPAIGN_NAME = /^[a-z0-9][a-z0-9-]{0,30}$/

// The campaigns stored for this repository, by name.
async function campaignNames($: EngineInterface): Promise<string[]> {
  const prefix = `campaign:${partyHome || cwd}`
  const names = new Set<string>()
  for (const key of await $.store.keys()) {
    if (key === prefix || key.startsWith(`${prefix}@`)) names.add(MAIN)
    else if (key.startsWith(`${prefix}#`)) names.add(key.slice(prefix.length + 1).split('@')[0] ?? '')
  }
  names.delete('')
  return [...names].sort((a, b) => (a === MAIN ? -1 : b === MAIN ? 1 : a.localeCompare(b)))
}

// Saves one value: re-reads what's stored with its version, merges this
// session's changes since its base onto it, and writes that only while the key
// still stands at that version. If another session wrote in between, it merges
// again onto theirs. The merged value is the new base.
async function saveKey($: EngineInterface, key: string, mine: unknown, check?: (theirs: unknown, merged: unknown) => string): Promise<unknown> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const held = (await $.store.get(key, { isVersioned: true })) as { value: unknown; version: number }
    const merged = merge3(base.get(key), mine, held.value)
    // A merge that would break what can't break isn't written: the stored value
    // stands, and this session takes it up.
    const broken = check ? check(held.value, merged) : ''
    if (broken) {
      base.set(key, held.value)
      await guardWarning($, `a save would have broken the party's record (${broken}), so it wasn't written. The stored record stands, and this session has taken it up`)
      return held.value
    }
    const res = await $.store.set(key, merged, { ifVersion: held.version })
    if (res.isSet) {
      base.set(key, merged)
      return merged
    }
  }
  throw new Error(`the store kept changing under ${key}`)
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// The repository a folder belongs to: the folder holding its shared .git,
// the same for every worktree and subfolder of it. '' when it isn't one.
async function repoRemote($: EngineInterface, dir: string): Promise<string> {
  try {
    const run = await $.process.run(['git', '-C', dir, 'remote', 'get-url', 'origin'], { timeoutMs: 5000 })
    return run.exitCode === 0 ? (run.stdout.split('\n')[0] ?? '').trim().replace(/\.git$/, '') : ''
  } catch {
    return ''
  }
}

async function repoHome($: EngineInterface, dir: string): Promise<string> {
  try {
    const run = await $.process.run(['git', '-C', dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { timeoutMs: 5000 })
    const common = run.exitCode === 0 ? (run.stdout.split('\n')[0] ?? '').trim() : ''
    if (!common) return ''
    return common.replace(/\/+$/, '').replace(/\/\.git$/, '') || common
  } catch {
    return ''
  }
}

function blankCampaign(): Campaign {
  return {
    quest: '',
    winCondition: '',
    stage: 'tavern',
    party: [],
    fog: [],
    savePoint: '',
    retreats: 0,
    pendingRetreat: false,
    questKind: 'build',
    oracleVisits: ORACLE_VISITS,
    prophecies: [],
    hermitQuestions: [],
    questDc: 0,
    failedLoadouts: [],
    completed: false,
    milestone: '',
    rooms: [],
    readiness: null,
    enchantments: [],
    readings: [],
    resolved: [],
  }
}

function lockMessage(cls: string, level: number, xp: number): string {
  const at = unlockLevelOf(cls) ?? 1
  const need = LEVELS.find(l => l.level === at)
  return `${titleCase(cls)} unlocks at level ${at}${need ? ` (${need.xp} XP)` : ''}. The party is level ${level} with ${xp} XP.`
}

// The party's creed: its own oaths and those in the plugin's options.
async function creedNow($: EngineInterface): Promise<Oath[]> {
  return creedOf((await read($, progress)).creed, creedEverywhere)
}

// The repository's house rules file: at the root of its main checkout, so every
// worktree and campaign shares it.
const housePath = () => `${(partyHome || cwd).replace(/\/+$/, '')}/${HOUSE_FILE}`

async function houseRules($: EngineInterface): Promise<Map<string, string>> {
  for (const path of [housePath(), inProject(HOUSE_FILE)]) {
    try {
      const text = await $.fs.read(path)
      if (typeof text === 'string') return houseSections(text)
    } catch {
      // No house rules here.
    }
  }
  return new Map()
}

async function houseRulesBrief($: EngineInterface, cls: string): Promise<string> {
  const skills = PRELOADS[cls] ?? []
  return skills.length ? houseBrief(skills, await houseRules($), housePath()) : ''
}

// What the party carries right now, with each skill's record. An oath of the
// creed is carried by every class it binds, with no slot.
async function loadoutOf($: EngineInterface): Promise<Loadout> {
  const c = await read($, campaign)
  const prog = await read($, progress)
  const party = c?.party ?? []
  const sworn = creedOf(prog.creed, creedEverywhere).filter(o => party.length === 0 || party.some(m => binds(o, m.cls))).map(o => o.name)
  return { carried: new Set([...party.flatMap(m => m.buffs), ...sworn]), records: prog.skills }
}

// Odds that rest on skills move with the loadout: recalculate the planned rooms
// and the map's rated roads from their modifiers before anything is saved or drawn.
async function refreshOdds($: EngineInterface): Promise<void> {
  const load = await loadoutOf($)
  const keys = ((await read($, progress)).keys ?? []).filter(k => k.status === 'held')
  const keyBonus = (msId: string) => keys.filter(k => inThisCampaign(k) && k.opens.includes(msId)).reduce((s, k) => s + k.bonus, 0)
  // Odds come from the stored modifiers each time, so nothing is counted twice:
  // a road rated before modifiers were kept gets its old total as one modifier.
  const redo = <T extends { dc?: number; mod?: number; odds?: number; modifiers?: Modifier[]; edge?: Edge }>(x: T, msId: string): T => {
    if (typeof x.dc !== 'number') return x
    const modifiers = x.modifiers ?? [{ label: 'Rated', value: x.mod ?? 0 }]
    const mod = sumMods(modifiers, load) + keyBonus(msId)
    const odds = oddsOf(x.dc, mod, x.edge ?? 'none')
    return mod === x.mod && odds === x.odds && x.modifiers ? x : { ...x, modifiers, mod, odds }
  }
  const c = await read($, campaign)
  if (c && c.rooms.length > 0) {
    await update($, campaign, cur => (cur ? { ...cur, rooms: cur.rooms.map(r => redo(r, cur.milestone)) } : cur))
  }
  const map = await read($, campaignMap)
  if (map) {
    await update($, campaignMap, cur =>
      cur ? { ...cur, arcs: cur.arcs.map(a => ({ ...a, milestones: a.milestones.map(m => ({ ...m, routes: m.routes.map(r => redo(r, m.id)) })) })) } : cur,
    )
  }
}

// A ledger or roll list only grows until its cap. One that lost lines it was
// loaded with went wrong under this session: the stored list comes back, with
// only the lines this session added on top.
async function keepLines<T>($: EngineInterface, key: string, mine: T[], cap: number, what: string): Promise<T[]> {
  const was = base.get(key)
  const lost = linesLost(was, mine, cap)
  if (lost === 0) return mine
  const theirs = ((await $.store.get(key)) as T[] | undefined) ?? []
  const added = linesAdded(Array.isArray(was) ? was : [], mine) as T[]
  base.set(key, theirs)
  const kept = [...theirs, ...added]
  if (what === 'ledger') await update($, ledger, () => kept as unknown as LedgerEntry[])
  else await update($, rolls, () => kept as unknown as Roll[])
  await guardWarning($, `this session's ${what} lost ${lost} line${lost === 1 ? '' : 's'} it had loaded, so they weren't saved away. The stored ${what} stands, with this session's new lines added`)
  return kept
}

// Tell the player once per session per reason, in the ledger and as a toast.
const warned = new Set<string>()
async function guardWarning($: EngineInterface, text: string): Promise<void> {
  if (warned.has(text)) return
  warned.add(text)
  await log($, 'DM', 'campaign', `⚠ ${text}. A backup of the party is kept at every session start (backups).`)
  try {
    await $.ui.toast(`Dungeons: ${text}.`)
  } catch {
    // The ledger has it.
  }
}

// Snapshots of the party record, taken whenever a session loads it, so a bad
// save or an update gone wrong can be undone with the backups tool. The last
// eight distinct ones are kept; the calibration lines live in their own file.
const BACKUPS = 8
type Backup = { at: number; xp: number; skills: number; creed: number; value: Partial<Progress> }
const backupKey = () => `backup:${partyHome || cwd}`
async function backupParty($: EngineInterface, value: unknown): Promise<void> {
  if (!value || typeof value !== 'object') return
  const v = { ...(value as Partial<Progress>) }
  delete v.calibration
  try {
    const list = ((await $.store.get(backupKey())) as Backup[] | undefined) ?? []
    const last = list.at(-1)
    if (last && JSON.stringify(last.value) === JSON.stringify(v)) return
    const snap: Backup = { at: Date.now(), xp: v.xp ?? 0, skills: (v.skills ?? []).length, creed: (v.creed ?? []).length, value: v }
    await $.store.set(backupKey(), [...list, snap].slice(-BACKUPS))
  } catch {
    // A backup that can't be written doesn't stop the session.
  }
}

// A save in progress: a ledger line written during it (a guard's warning) is
// saved by it, not by a second save started inside the first.
let saving = false

async function persist($: EngineInterface): Promise<void> {
  if (!cwd || !loaded || saving) return
  saving = true
  try {
    await persistNow($)
  } finally {
    saving = false
  }
}

async function persistNow($: EngineInterface): Promise<void> {
  await refreshOdds($)
  await rememberSeat($)
  // Every save merges: another session in this repository may have saved the
  // party (or this campaign) since, and its XP, records and ledger lines stay.
  // A read that fails writes nothing, so a party never loses what it earned.
  try {
    // The party record this session holds must be a real continuation of what
    // it loaded: XP never falls and records are never removed. If it isn't (it
    // went blank under a reload), nothing is merged from it: the stored record
    // stands and this session takes it up.
    const pkey = storeKey('progress')
    let pr = await read($, progress)
    const loss = partyLoss(base.get(pkey), pr)
    if (loss) {
      const theirs = (await $.store.get(pkey)) as Partial<Progress> | undefined
      base.set(pkey, theirs ?? blankProgress())
      pr = { ...blankProgress(), ...(theirs ?? {}) }
      await update($, progress, () => pr)
      await guardWarning($, `this session's copy of the party went wrong (${loss}), so it wasn't saved. The stored record stands, and this session has taken it up`)
    }
    const p = (await saveKey($, pkey, pr, partyBroken)) as Partial<Progress>
    if (!sameValue(p, pr)) await update($, progress, () => ({ ...blankProgress(), ...p }))
    // A quest underway carries its holder's mark, so other sessions leave it alone.
    const held = await read($, campaign)
    const c = held && held.quest && !held.completed ? { ...held, holder: { session: me, seen: Date.now() } } : held
    const cm = (await saveKey($, tableKey('campaign'), c)) as Campaign | null
    if (!sameValue(cm, c)) await update($, campaign, () => (cm ? { ...blankCampaign(), ...cm } : null))
    const r = await keepLines($, tableKey('rolls'), await read($, rolls), 50, 'rolls')
    const rm = (await saveKey($, tableKey('rolls'), r.slice(-50))) as Roll[]
    if (!sameValue(rm, r)) await update($, rolls, () => rm)
    const l = await keepLines($, tableKey('ledger'), await read($, ledger), 500, 'ledger')
    const lm = (await saveKey($, tableKey('ledger'), l.slice(-500))) as LedgerEntry[]
    if (!sameValue(lm, l)) await update($, ledger, () => lm)
    const m = await read($, campaignMap)
    const mm = (await saveKey($, tableKey('map'), m)) as CampaignMap | null
    if (!sameValue(mm, m)) await update($, campaignMap, () => mm)
  } catch {
    return
  }
  await writeMapFile($)
}

// The illustrated map, redrawn whenever the campaign is saved.
async function writeMapFile($: EngineInterface): Promise<void> {
  const map = await read($, campaignMap)
  if (map === null) return
  const c = await read($, campaign)
  const prog = await read($, progress)
  const lvl = levelOf(prog.xp)
  const load = await loadoutOf($)
  // Each road's skills the party doesn't carry yet: what equipping them would buy.
  const withBoosts = {
    ...map,
    arcs: map.arcs.map(a => ({
      ...a,
      milestones: a.milestones.map(m => ({
        ...m,
        routes: m.routes.map(r => ({
          ...r,
          boosts: (r.modifiers ?? []).filter(md => md.skill && !effectiveMod(md, load).active).map(md => ({ skill: md.skill as string, value: md.value })),
        })),
      })),
    })),
  }
  const data = {
    map: withBoosts,
    quest:
      c && c.quest && !c.completed
        ? {
            name: c.quest,
            dc: c.questDc,
            milestone: c.milestone,
            stage: c.stage,
            retreats: c.retreats,
            rooms: c.rooms.map((r): DungeonRoom => {
              const ready = c.readiness?.rooms.find(x => x.id === r.id)
              const reading = c.readings.find(x => x.id === r.id)
              const scored = c.resolved.includes(r.id) ? (prog.calibration ?? []).filter(k => k.quest === c.quest && k.room === r.name).at(-1) : undefined
              return {
                id: r.id,
                name: r.name,
                dc: r.dc,
                odds: r.odds,
                fighter: ready ? Math.round(ready.confidence * 100) : null,
                verdict: ready ? ready.verdict : null,
                ball: reading ? Math.round(reading.chance * 100) : null,
                result: scored ? (scored.cleared ? 'cleared' : 'retreat') : null,
                enchanted: c.enchantments.some(x => x.rooms.length === 0 || x.rooms.includes(r.id)),
                fighters: (c.crawl?.started ?? []).filter(x => x.id === r.id).length,
                handoff: (c.crawl?.handoffs ?? []).find(h => h.room === r.id)?.text ?? null,
              }
            }),
          }
        : null,
    history: prog.history.filter(inThisCampaign).map(q => ({ ...q, loadout: [], retro: '' })),
    // The campaign's other quests, run by other sessions, flagged at their milestones.
    underway: ((await read($, playing)).underway ?? []).map(q => ({ name: q.quest, dc: q.dc, milestone: q.milestone, stage: q.stage })),
    level: { level: lvl.level, title: lvl.title, maxDc: lvl.maxDc },
    ladder: LEVELS.map(l => ({ level: l.level, maxDc: l.maxDc })),
    updated: await $.clock.now(),
    keys: (prog.keys ?? []).filter(k => k.status === 'held' && inThisCampaign(k)).map(k => ({ id: k.id, name: k.name, finding: k.finding, opens: k.opens, bonus: k.bonus })),
    bosses: (prog.bosses ?? []).filter(inThisCampaign).map(b => ({ id: b.id, milestone: b.milestone, name: b.name, lore: b.lore ?? '', status: b.status, note: b.note })),
  }
  try {
    await $.fs.write(inProject(fileOf('map.html')), renderMapHtml(data))
    // For sharing as a Claude artifact (dungeons:share-map): the campaign as
    // data, and the page that reads it from the artifact's database.
    await $.fs.write(inProject(fileOf('map.json')), JSON.stringify(data))
    await $.fs.write(inProject(fileOf('map-share.html')), renderSharedMapPage(map.campaign))
  } catch {
    // The map in the pane still works.
  }
}

async function writeLedgerFile($: EngineInterface): Promise<void> {
  const entries = await read($, ledger)
  const c = await read($, campaign)
  const lines: string[] = [
    `# Campaign ledger${c?.quest ? `: ${c.quest}` : ''}`,
    '',
    'Kept by the Dungeons & Deployments plugin. Every turn, roll, stage change and save point lands here on its own.',
  ]
  let lastRound = -1
  for (const entry of entries) {
    if (entry.round !== lastRound) {
      lines.push('', `## Round ${entry.round}`, '')
      lastRound = entry.round
    }
    lines.push(`- \`${entry.time}\` **${entry.actor}** · ${entry.text}`)
  }
  const text = `${lines.join('\n')}\n`
  const path = inProject(questFile('ledger.md'))
  // The file never loses a line: any the new text would drop (the oldest, past
  // the ledger's cap) go to the archive first.
  try {
    const existing = await $.fs.read(path)
    const dropped = typeof existing === 'string' ? droppedEntries(existing, text) : []
    if (dropped.length > 0) {
      const archive = inProject(questFile('ledger-archive.md'))
      let prior = ''
      try {
        prior = await $.fs.read(archive)
      } catch {
        prior = '# Campaign ledger archive\n\nLines that rolled off ledger.md, oldest first.\n'
      }
      await $.fs.write(archive, `${prior.replace(/\n*$/, '\n')}${dropped.join('\n')}\n`)
    }
  } catch {
    // No file yet, or it couldn't be read: nothing to archive.
  }
  let failure = ''
  // One retry: a write can collide with another of this session's own (EBUSY).
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await $.fs.write(path, text)
      failure = ''
      break
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err)
    }
  }
  const was = await read($, ledgerFileError)
  if (failure && !was) {
    // The ledger still lives in the pane and the store; say once that the file is stale.
    await update($, ledgerFileError, () => cut(`${path}: ${failure}`, 200))
    $.ui.toast(`dungeons: couldn't write ${questFile('ledger.md')}, so the file is behind. The ledger on the table is current.`)
  } else if (!failure && was) {
    await update($, ledgerFileError, () => null)
  }
}

async function log($: EngineInterface, actor: string, kind: LedgerEntry['kind'], text: string): Promise<void> {
  const time = `${new Date(await $.clock.now()).toISOString().slice(11, 16)} UTC`
  const entry: LedgerEntry = { round: await read($, round), time, actor, kind, text: cut(text, 400) }
  await update($, ledger, list => [...list, entry].slice(-500))
  await writeLedgerFile($)
  await persist($)
}

function openPane($: EngineInterface): void {
  void $.ui.open({ id: PANE, title: 'Dungeon table' })
}

// A fingerprint of a found skill's file, so a change upstream (or anywhere)
// sends it back to unidentified.
async function fingerprintOf($: EngineInterface, path: string): Promise<string> {
  try {
    const text = await $.fs.read(path)
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16)
  } catch {
    return ''
  }
}

// Re-reads every identified piece of found loot and un-identifies what changed.
async function recheckLoot($: EngineInterface): Promise<string[]> {
  const prog = await read($, progress)
  const changed: string[] = []
  const skills: SkillRecord[] = []
  for (const sk of prog.skills) {
    if (sk.source && sk.source !== 'own' && sk.status === 'identified' && sk.path && sk.fingerprint) {
      const now = await fingerprintOf($, sk.path)
      if (now && now !== sk.fingerprint) {
        changed.push(sk.name)
        skills.push({ ...sk, status: 'unidentified', verdict: `Changed since it was identified (${sk.fingerprint} → ${now}).` })
        continue
      }
    }
    skills.push(sk)
  }
  if (changed.length > 0) {
    await update($, progress, p => ({ ...p, skills }))
    for (const name of changed) await log($, 'Paladin', 'loot', `found that **${name}** changed since it was identified. It is unidentified again.`)
  }
  return changed
}

function upsertSkill(skills: SkillRecord[], name: string, patch: Partial<SkillRecord>): SkillRecord[] {
  const found = skills.some(s => s.name === name)
  const base: SkillRecord = { name, quests: 0, wins: 0, fails: 0 }
  return found ? skills.map(s => (s.name === name ? { ...s, ...patch } : s)) : [...skills, { ...base, ...patch }]
}

// ---------------------------------------------------------------------------
// Module
// ---------------------------------------------------------------------------

// The class agents' dispatch: what refuses one and what effort it carries.
const roomNamed = (prompt: string) => /^\s*room:\s*([A-Za-z0-9_-]+)\s*$/im.exec(prompt)?.[1] ?? ''
const crawlOf = (c: Campaign) => c.crawl ?? { started: [], finished: [], rested: [], handoffs: [] }
const crawling = (c: Campaign | null): c is Campaign => !!c && c.stage === 'crawl' && (c.readiness?.ready ?? false) && c.rooms.length > 0
// The effort the gate set, by tool call, so the room's record names it.
const effortSet = new Map<string, string>()

// Why this dispatch can't go, or undefined. Both steps ask: the gate first,
// then agent.spawn again, in case the table moved between them.
async function refusal($: EngineInterface, cls: string, prompt: string): Promise<string | undefined> {
  const prog = await read($, progress)
  const lvl = levelOf(prog.xp)
  if (!ALWAYS.includes(cls) && !isUnlocked(cls, lvl.level)) {
    await log($, titleCase(cls), 'turn', `is still locked: ${lockMessage(cls, lvl.level, prog.xp)}`)
    return `${lockMessage(cls, lvl.level, prog.xp)} Use an unlocked class for this.`
  }
  const cur = await read($, campaign)
  if (cls === 'fighter' && cur && cur.stage === 'crawl') {
    if (!(cur.readiness?.ready ?? false)) {
      await log($, 'Fighter', 'turn', 'was held at the door: the ready check hasn\'t passed')
      return 'The Fighter is held at the door: the ready check hasn\'t passed. Have the Wizard record the rooms (plan_rooms), dispatch the Fighter in the scout stage to take the ready check (ready_check), and resolve every room. Only the player can wave the party through.'
    }
    if (cur.rooms.length > 0) {
      // One room per Fighter, and a short rest between rooms, so no Fighter
      // carries a whole dungeon in its head.
      const room = cur.rooms.find(r => r.id === roomNamed(prompt))
      if (!room) {
        await log($, 'Fighter', 'turn', 'was held at the door: the brief named no single room')
        return `One room per Fighter. Start the brief with a line "Room: <id>" naming the one room this Fighter clears (${cur.rooms.map(r => r.id).join(', ')}). Each room gets a fresh Fighter, with a short rest between rooms (dungeons:crawl).`
      }
      const cr = crawlOf(cur)
      const startedIds = [...new Set(cr.started.map(x => x.id))]
      const owed = startedIds.filter(id => id !== room.id && (cur.resolved.includes(id) || cr.finished.includes(id)) && !cr.rested.includes(id))
      if (owed.length > 0) {
        await log($, 'Fighter', 'turn', `was held at the door of ${room.id}: the party hasn't rested after ${owed.join(', ')}`)
        return `Take a short rest first. The Bard writes the handoff for ${owed.join(', ')} (what was built, the commit, what surprised, what the next room needs), and the DM records it with short_rest. Then send a fresh Fighter into ${room.id}.`
      }
    }
  }
  // At the Court the Wizard rules on every comment before the Fighter fixes any.
  if (cls === 'fighter' && cur && cur.stage === 'court' && cur.court && cur.court.comments.length > 0) {
    const open = unruled(cur.court)
    if (open.length > 0) {
      await log($, 'Fighter', 'turn', `waited at the Court: the Wizard hasn't ruled on ${open.map(x => x.id).join(', ')}`)
      return `The Wizard rules first. Send the Wizard (dungeons:wizard) to rule on ${open.map(x => x.id).join(', ')}: fix, answer, push back, or the player's call. The comments are in its brief.`
    }
    if (toFix(cur.court).length === 0) {
      await log($, 'Fighter', 'turn', 'waited at the Court: nothing is ruled fix')
      return `Nothing at the Court is ruled fix and still unfixed. ${courtNext(cur.court)}`
    }
  }
  if (cls === 'artificer' && !prompt.includes('## Your commission')) {
    const open = ((await read($, progress)).commissions ?? []).filter(x => x.status === 'open')
    const mine = commissionsNamed(prompt, open)
    if (mine.length === 0) {
      await log($, 'Artificer', 'turn', 'stayed at the workbench: no commission named')
      return open.length
        ? `The Artificer crafts one commission at a time: name it in the brief (${open.map(x => `${x.id} ${x.skill}`).join(', ')}).`
        : 'The Artificer crafts commissions, and none is open. Skill changes start at the Round Table: the party names the need and why, and the player approves it.'
    }
    const spent = mine.filter(x => x.rounds >= WORKSHOP.rounds)
    if (spent.length > 0) {
      await log($, 'Artificer', 'turn', `set down ${spent.map(x => x.id).join(', ')}: ${WORKSHOP.rounds} visits without a passing trial`)
      return `${spent.map(x => x.id).join(', ')} had ${WORKSHOP.rounds} visits without a passing trial. Bring it back to the player: sharpen the need, skip the trial on their word, or withdraw it (forge, withdraw).`
    }
  }
  if (cls === 'archmage') {
    const ci = cur?.circle ?? null
    if (!ci || ci.skipped || ci.plans.length < 2) {
      await log($, 'Archmage', 'turn', 'was not disturbed: the Circle has fewer than two plans')
      return ci && !ci.skipped
        ? `The Archmage rules on the Circle's plans, and ${ci.plans.length} of ${ci.size} are in. Wait for the Wizards to record theirs (circle, action "plan").`
        : 'The Archmage rules on the Circle\'s plans, and no Circle is sitting. Convene one first (circle, action "convene").'
    }
  }
  if (cls === 'oracle') {
    const c = (await read($, campaign)) ?? blankCampaign()
    if (c.oracleVisits <= 0) {
      await log($, 'Oracle', 'turn', `turned away a visitor: no visits left this quest`)
      return `The Oracle has spoken ${ORACLE_VISITS} times this quest and will not speak again until the next one. Decide with the player, or let the dice decide.`
    }
  }
  return undefined
}

// The effort a dispatch should carry, when the DM named none: the Fighter's
// and the Cleric's follow the room's DC; the Paladin and Rogue think harder on
// a hard quest.
async function effortFor($: EngineInterface, cls: string, prompt: string): Promise<'medium' | 'high' | undefined> {
  const cur = await read($, campaign)
  if (!cur) return undefined
  if (cls === 'fighter' && crawling(cur)) {
    const room = cur.rooms.find(r => r.id === roomNamed(prompt))
    return room ? fighterGear(room.dc).effort : undefined
  }
  if (cls === 'cleric') return fighterGear(mendingDc(cur)).effort
  if ((cls === 'paladin' || cls === 'rogue') && cur.questDc >= 15) return 'high'
  return undefined
}
// The Cleric mends the room a Fighter is still in, or the quest as a whole.
const mendingDc = (cur: Campaign) => {
  const cr = crawlOf(cur)
  const open = [...cr.started].reverse().find(x => !cr.finished.includes(x.id))
  return cur.rooms.find(r => r.id === open?.id)?.dc ?? cur.questDc
}

// Which campaign and quest slot each session plays, kept in the store by session
// id: a session quit and resumed starts a new process, which remembers nothing,
// and would otherwise fall back to the main campaign.
const SEAT_DAYS = 30
const seatKey = (id: string) => `seat:${partyHome}:${id}`
let seatSaved = ''
async function rememberSeat($: EngineInterface): Promise<void> {
  if (!me || !partyHome) return
  const now = `${me}|${active}|${slot}`
  if (seatSaved === now) return
  try {
    await $.store.set(seatKey(me), { campaign: active, slot, at: await $.clock.now() })
    seatSaved = now
  } catch {
    // The next save tries again.
  }
}
async function seatOf($: EngineInterface, id: string): Promise<{ campaign: string; slot: string } | null> {
  try {
    const s = (await $.store.get(seatKey(id))) as { campaign?: unknown; slot?: unknown } | null | undefined
    if (!s || typeof s.campaign !== 'string' || !/^[a-z0-9-]+$/.test(s.campaign)) return null
    return { campaign: s.campaign, slot: typeof s.slot === 'string' && /^[a-z0-9-]*$/.test(s.slot) ? s.slot : '' }
  } catch {
    return null
  }
}
// Seats of sessions gone quiet for a month are let go.
async function pruneSeats($: EngineInterface): Promise<void> {
  try {
    const cutoff = (await $.clock.now()) - SEAT_DAYS * 86_400_000
    for (const key of await $.store.keys()) {
      if (!key.startsWith(`seat:${partyHome}:`)) continue
      const s = (await $.store.get(key)) as { at?: unknown } | null | undefined
      if (!s || typeof s.at !== 'number' || s.at < cutoff) await $.store.delete(key)
    }
  } catch {
    // Pruning is housekeeping.
  }
}

// A conversation that starts in the middle of a quest (a resume, a /clear)
// knows nothing of it: the first message after carries a note saying where
// the table stands. Once, beside the message, so the system prompt never changes.
let freshNote = ''
function tableNote(c: Campaign | null): string {
  if (!c || !c.quest || c.completed) return ''
  return `Dungeons & Deployments: this session plays the campaign "${active}"${slot ? `, quest slot ${slot}` : ''}: "${c.quest}", at the ${STAGES.find(s => s.id === c.stage)?.name ?? c.stage} stage. The plugin kept the table, the party and the ledger. Read the table with campaign_update (no fields) and load dungeons:campaign before going on.`
}

// What an agent sends back, the DM re-reads on every turn after. Each agent ends
// with a short "## Report" block; the plugin files the whole report and hands the
// DM the block. Reports read out or approved word for word stay whole.
const WHOLE_REPORTS = new Set(['oracle', 'hermit', 'bard', 'herald', 'cartographer', 'crystal-ball'])
const REPORT_SHORT = 900
const REPORT_MAX = 1500
const REPORT_BRIEF = [
  '## How to report',
  'Your report goes back to the DM, who re-reads it on every turn after, so keep it short. End with a section headed exactly "## Report": at most 8 lines, each "Label: value": what you did, what you found, the commit or files, what is still open, what the next step needs.',
  'Keep paths, ids, commits, numbers and error text exact, and keep the words that carry the logic (not, unless, only, because, before, after). Anything longer (evidence, logs, your reasoning) goes above that section: the plugin files the whole report where the DM can open it, and hands the DM only the Report.',
].join('\n')
function reportBlock(text: string): string {
  const at = text.search(/^#{1,3}\s*Report\s*$/im)
  if (at < 0) return ''
  const block = text.slice(at).trim()
  return block.length > REPORT_MAX ? `${block.slice(0, REPORT_MAX - 1)}…` : block
}

// The campaign_update fields that change the table; a call with none reads it.
const UPDATE_FIELDS = ['quest', 'questDc', 'questKind', 'winCondition', 'stage', 'party', 'fog', 'savePoint', 'retreat', 'note', 'fixRetreats', 'merged', 'ruling', 'milestone', 'roomResults', 'dmEdits'] as const

// --- The Court and the map, run from the table's state ---------------------

// The Court musters again: the won quest's buffs and enchantments come back from
// the armory for the fix rounds, unless the party has been mustered since.
function courtRemuster(c: Campaign): string[] {
  const held = c.armory
  if (!held) return []
  const notes: string[] = []
  if (held.party.some(m => m.buffs.length)) {
    c.party = held.party.map(m => ({ ...m, buffs: [...m.buffs] }))
    notes.push(`re-mustered for the Court: ${held.party.filter(m => m.buffs.length).map(m => `${m.cls} (${m.buffs.join(', ')})`).join(', ')}`)
  }
  if (held.enchantments.length) {
    c.enchantments = held.enchantments.map(x => ({ ...x, rooms: [] }))
    notes.push(`the blade carries its enchantments again at the Court: ${held.enchantments.map(x => x.text).join('; ')}`)
  }
  return notes
}

const milestoneOf = (map: CampaignMap | null, id: string) => map?.arcs.flatMap(a => a.milestones).find(m => m.id === id)

// The words the DM puts to the player when a quest's PR merges at a milestone.
function askLine(map: CampaignMap | null, id: string): string {
  const ms = milestoneOf(map, id)
  return ms ? `Ask the player, in these words: "Is ${ms.name} reached? Its check: ${(ms.check || '(none written)').replace(/[.\s]+$/, '')}." Call milestone_reached only on their yes.` : ''
}

// The PR merged: the Court rises, its loadout expires, and a won quest's
// milestone waits on the player's word.
function mergeNow(c: Campaign, map: CampaignMap | null): string[] {
  const notes: string[] = []
  if (c.armory || c.stage === 'court') {
    c.armory = null
    c.party = c.party.map(m => ({ ...m, buffs: [] }))
    c.enchantments = []
    notes.push('saw the PR merge: the Court rises, and the buffs and enchantments expire')
  }
  if (c.pr) c.pr = { ...c.pr, state: 'merged' }
  const ms = c.completed && c.milestone && c.milestone !== 'side' ? milestoneOf(map, c.milestone) : undefined
  if (ms && ms.status !== 'reached' && c.ask !== ms.id) {
    c.ask = ms.id
    notes.push(`waits on the player's word: is **${ms.name}** reached?`)
  }
  return notes
}

// The repository the session works in, as owner/name, for a PR named by number.
async function repoSlug($: EngineInterface): Promise<string> {
  try {
    const r = await $.process.run(['gh', 'repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], { ...(cwd ? { cwd } : {}), timeoutMs: 8000 })
    return r.exitCode === 0 ? r.stdout.trim() : ''
  } catch {
    return ''
  }
}

// The plugin reads the quest's PR itself, so nobody has to say a review came in:
// new comments open the Court, and a merge closes it. At most every 90 seconds
// unless asked. Returns what the DM needs to hear, or ''.
let prChecked = 0
const PR_EVERY = 90_000
async function checkPr($: EngineInterface, force = false): Promise<string> {
  const c = await read($, campaign)
  const pr = c?.pr
  if (!c || !pr || pr.state !== 'open') return ''
  const now = await $.clock.now()
  if (!force && now - prChecked < PR_EVERY) return ''
  prChecked = now
  let view: unknown
  let inline: unknown = []
  try {
    const at = cwd ? { cwd } : {}
    const [v, l] = await Promise.all([
      $.process.run(['gh', 'pr', 'view', String(pr.number), '--repo', pr.repo, '--json', 'state,author,url,comments,reviews'], { ...at, timeoutMs: 8000 }),
      $.process.run(['gh', 'api', `repos/${pr.repo}/pulls/${pr.number}/comments?per_page=100`], { ...at, timeoutMs: 8000 }),
    ])
    if (v.exitCode !== 0) return ''
    view = JSON.parse(v.stdout)
    if (l.exitCode === 0) inline = JSON.parse(l.stdout)
  } catch {
    return ''
  }
  const { state, found } = readPr(view, inline)
  const cur = (await read($, campaign)) ?? c
  if (cur.pr?.number !== pr.number) return ''
  const { court, added } = addComments(cur.court ?? blankCourt(), found)
  const next: Campaign = { ...cur, party: [...cur.party], court: { ...court, checked: now }, pr: { ...pr, state } }
  const notes: string[] = []
  const say: string[] = []
  const map = await read($, campaignMap)
  if (added.length && state === 'open') {
    if (next.completed && next.stage !== 'court') {
      next.stage = 'court'
      notes.push('moved the party to **Court**', ...courtRemuster(next))
    }
    const who = [...new Set(added.map(x => x.who))].join(', ')
    notes.push(`saw ${added.length} new review comment${added.length === 1 ? '' : 's'} on PR #${pr.number}, from ${who}`)
    say.push(`${added.length} new review comment${added.length === 1 ? '' : 's'} on PR #${pr.number}, from ${who}. The Court is in session (dungeons:court). ${courtNext(next.court ?? blankCourt())}`)
  }
  if (state === 'merged') {
    notes.push(...mergeNow(next, map))
    say.push(`PR #${pr.number} merged. The Court rises.${next.ask ? ` ${askLine(map, next.ask)}` : ''}`)
  } else if (state === 'closed') {
    notes.push(`saw PR #${pr.number} closed without merging`)
    say.push(`PR #${pr.number} was closed without merging. Ask the player what they want to do with the quest.`)
  }
  await update($, campaign, () => next)
  if (notes.length) openPane($)
  for (const n of notes) await log($, 'Court', 'campaign', n)
  return say.join('\n')
}

// Agents the plugin sends on its own, in the background: the DM doesn't manage them.
async function sendAgent($: EngineInterface, subagentType: string, description: string, prompt: string): Promise<string> {
  try {
    const r = await $.agent.spawn({ prompt, description, subagentType })
    return 'deny' in r && typeof r.deny === 'string' ? r.deny : ''
  } catch (err) {
    return err instanceof Error ? err.message : 'the agent could not start'
  }
}

function mapListing(map: CampaignMap): string {
  const lines = [`Campaign: ${map.campaign}${map.outcome ? ` · outcome: ${map.outcome}` : ''}${map.boss ? ` · big boss: ${map.boss.name}${map.boss.lore ? ` (${map.boss.lore})` : ''}` : ''}`]
  for (const a of map.arcs) {
    lines.push(`${a.id} [${a.status}] ${a.name}${a.lore ? ` (${a.lore})` : ''}${a.linear ? ` · Linear: ${a.linear}` : ''}${a.villain ? ` · villain: ${a.villain}${a.villainLore ? ` (${a.villainLore})` : ''}` : ''}`)
    for (const m of a.milestones) lines.push(`  ${m.id} ${m.name}${m.lore ? ` (${m.lore})` : ''}${m.status === 'reached' ? ' [reached]' : ''}${m.check ? ` · check: ${m.check}` : ''}${m.linear ? ` · Linear: ${m.linear}` : ''}`)
  }
  return lines.join('\n')
}

// The arc's last milestone fell: the Cartographer draws the next arc.
async function redrawMap($: EngineInterface, map: CampaignMap, arc: Arc): Promise<string> {
  if (!map.source) return `That was the last milestone of ${arc.name}. The map has no Linear initiative to redraw from: go back to the war table (dungeons:war-table).`
  const prompt = [
    `The arc "${arc.name}" is complete. Redraw the campaign map for what comes next, from the Linear initiative ${map.source}.`,
    'Read only as deep as the war table allows (the skill dungeons:war-table has the limits): the arc that becomes current in full, the one after it as milestones, names for everything beyond.',
    'Then record the whole map yourself with map_update:',
    `- keep every arc and milestone id already on the map, and mark ${arc.id} done;`,
    '- the next arc becomes current, and the one after it comes out of the fog in foresight;',
    '- name what is new in the campaign\'s world (lore, villainLore), in keeping with the names already there;',
    '- leave every route unrated: a route is rated when a quest heads to its milestone.',
    'Report back in two lines: the arc now current, and its milestones.',
    '',
    'The map now:',
    mapListing(map),
  ].join('\n')
  const no = await sendAgent($, `${PLUGIN}:cartographer`, `Redraw the map after ${arc.name}`, prompt)
  if (no) return `That was the last milestone of ${arc.name}. The Cartographer couldn't be sent to redraw the map (${no}): go back to the war table (dungeons:war-table).`
  return `That was the last milestone of ${arc.name}. The Cartographer has gone to Linear to draw the next arc, in the background; the map redraws when it's back.`
}

// A shared map gets the campaign's latest state, pushed by the Cartographer.
async function pushShare($: EngineInterface): Promise<void> {
  let url = ''
  try {
    const raw = await $.fs.read(inProject(fileOf('share.json')))
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as { url?: unknown }) : {}
    url = typeof parsed.url === 'string' && parsed.url.startsWith('https://claude.ai/') ? parsed.url : ''
  } catch {
    return
  }
  if (!url) return
  await writeMapFile($)
  await sendAgent(
    $,
    `${PLUGIN}:cartographer`,
    'Push the shared map',
    [
      `Push the campaign's latest state to the shared map, the artifact at ${url}.`,
      `Use ArtifactData (load it with ToolSearch if it's deferred): get collection "campaign", doc_id "state" at that url for its version, then set it with file_path ${inProject(fileOf('map.json'))} and if_version set to that version. Don't republish the page.`,
      'If this session has no ArtifactData tool, say so in one line and stop. Report in one line.',
    ].join('\n'),
  )
}

// In the crawl and at the Court, the Fighter writes the code: the DM's own edits
// to the project are refused. Files under .dungeons/ stay open to it.
async function editRefusal($: EngineInterface, agentId: string | undefined, path: string): Promise<string | undefined> {
  if (agentId || !cwd || !path) return undefined
  const c = await read($, campaign)
  if (!c || (c.stage !== 'crawl' && c.stage !== 'court')) return undefined
  if (c.dmEdits && c.dmEdits.stage === c.stage) return undefined
  const root = cwd.replace(/\/+$/, '')
  const abs = path.startsWith('/') ? path : `${root}/${path}`
  if (!abs.startsWith(`${root}/`) || abs.startsWith(`${root}/.dungeons/`)) return undefined
  const rel = abs.slice(root.length + 1)
  await log($, 'DM', 'turn', `kept its hands off ${rel}: the Fighter writes the code`)
  return c.stage === 'crawl'
    ? `In the crawl the Fighter writes the code, not the DM. Send a Fighter (dungeons:fighter) into the room this change belongs to. Files under .dungeons/ stay open to you. If the player wants you to make changes yourself, ask them; only on their yes, record it with campaign_update dmEdits and their reason (it lasts until the stage changes).`
    : `At the Court the Fighter writes the code, not the DM. A review comment goes to the Wizard to rule on, then to the Fighter (court). Files under .dungeons/ stay open to you. If the player wants you to make changes yourself, ask them; only on their yes, record it with campaign_update dmEdits and their reason (it lasts until the stage changes).`
}

export const register: Register = (on, options) => {
  const opt = (k: string): string => (typeof options[k] === 'string' ? (options[k] as string).trim() : '')
  jev = {
    token: opt('jev_token'),
    tokenCommand: opt('jev_token_command'),
    model: opt('jev_model') || 'jev-latest',
  }
  jevTokenCache = ''
  creedEverywhere = creedOption(opt('creed'))
  // --- Session ------------------------------------------------------------

  // A conversation swap (/clear, /resume, /branch, a rewind) doesn't reload the
  // plugin or raise session.start, but the session's values start over: what the
  // table held is blank afterwards while the saves' base still holds the party.
  // Saved before the swap, nothing is written during it, and the party and the
  // table are read back from the store after it, under the new session's id.
  // The quest the cleared conversation was playing is still this terminal's.
  on('session.load', async ($, e, next) => {
    const wasLoaded = loaded
    if (wasLoaded) {
      try {
        await persist($)
      } catch {
        // The store keeps what was last saved.
      }
    }
    loaded = false
    let r: Awaited<ReturnType<typeof next>>
    try {
      r = await next(e)
    } catch (err) {
      // The swap didn't happen: this conversation goes on as it was.
      loaded = wasLoaded
      throw err
    }
    if (r.skip !== undefined) {
      loaded = wasLoaded
      return r
    }
    if (!wasLoaded || !cwd) return r
    try {
      const prior = me
      me = r.id
      // A conversation resumed here plays the campaign it played; a cleared one
      // keeps this session's.
      const seat = await seatOf($, me)
      if (seat) {
        active = seat.campaign
        slot = seat.slot
      }
      base.clear()
      const [cRaw, rRaw, lRaw, pRaw, mRaw] = await Promise.all([
        $.store.get(tableKey('campaign')),
        $.store.get(tableKey('rolls')),
        $.store.get(tableKey('ledger')),
        $.store.get(storeKey('progress')),
        $.store.get(tableKey('map')),
      ])
      const [c, rl, l, pr, mp] = scrub([cRaw, rRaw, lRaw, pRaw, mRaw])
      base.set(storeKey('progress'), pRaw ?? blankProgress())
      base.set(tableKey('campaign'), c ?? null)
      base.set(tableKey('rolls'), rl ?? [])
      base.set(tableKey('ledger'), l ?? [])
      base.set(tableKey('map'), mp ?? null)
      await update($, progress, () => ({ ...blankProgress(), ...(pr && typeof pr === 'object' ? (pr as Partial<Progress>) : {}) }))
      // The quest the cleared conversation held is this one's now.
      const quest = c && typeof c === 'object' ? ({ ...blankCampaign(), ...(c as Partial<Campaign>) } as Campaign) : null
      if (quest?.holder && quest.holder.session === prior) quest.holder = { session: me, seen: Date.now() }
      await update($, campaign, () => quest)
      await update($, rolls, () => (Array.isArray(rl) ? (rl as Roll[]) : []))
      const entries = Array.isArray(l) ? (l as LedgerEntry[]) : []
      await update($, ledger, () => entries)
      await update($, round, () => entries.reduce((m, x) => Math.max(m, x.round), 0))
      await update($, campaignMap, () => (mp && typeof mp === 'object' ? (mp as CampaignMap) : null))
      const names = await campaignNames($)
      const underway = await underwayOf($)
      await update($, playing, () => ({ name: active, others: names.filter(n => n !== active), slot, session: me, underway }))
      loaded = true
      await rememberSeat($)
      // A conversation resumed with its history knows the quest; only a new one
      // (a /clear) gets the note.
      freshNote = seat ? '' : tableNote(quest)
      await log($, 'DM', 'campaign', 'picked the table back up from the store after the conversation was swapped')
    } catch {
      // Left unloaded: this conversation writes nothing over the party until a session start reads it.
    }
    return r
  })

  on('session.start', async ($, e, next) => {
    cwd = e.cwd
    loaded = false
    base.clear()
    partyHome = (await repoHome($, cwd)) || cwd
    // A reload keeps the campaign and quest this session chose; a new session starts on the main one.
    const was = await read($, playing)
    active = was.name || MAIN
    try {
      me = await $.session.id()
    } catch {
      me = ''
    }
    // A session resumed in a new process takes up the campaign and slot it played.
    const seat = !was.session && me ? await seatOf($, me) : null
    if (seat) active = seat.campaign
    const reload = (!!was.session && was.session === me) || !!seat
    slot = seat ? seat.slot : reload ? (was.slot ?? '') : ''
    try {
      const manifest = await $.fs.read(`${partyHome}/.claude-plugin/plugin.json`)
      gameRepo = typeof manifest === 'string' && /"name"\s*:\s*"dungeons"/.test(manifest)
    } catch {
      gameRepo = false
    }
    const readAt = (home: string) =>
      Promise.all([
        $.store.get(tableKey('campaign', home)),
        $.store.get(tableKey('rolls', home)),
        $.store.get(tableKey('ledger', home)),
        $.store.get(storeKey('progress', home)),
        $.store.get(tableKey('map', home)),
      ])
    let found: unknown[]
    let homeProgress: unknown
    try {
      found = await readAt(partyHome)
      homeProgress = found[3]
    } catch {
      // The store couldn't be read: play on, but write nothing over the party.
      found = []
    }
    // Look for the party elsewhere: records kept under this repository's other
    // folders (an older plugin keyed them by folder), or its worktrees. The one
    // furthest along wins, so a fresh level 1 never hides a seasoned party.
    let movedFrom = ''
    try {
      const xpOf = (v: unknown) => (v && typeof v === 'object' && typeof (v as Progress).xp === 'number' ? (v as Progress).xp : -1)
      let best = xpOf(found[3])
      const myRemote = await repoRemote($, cwd)
      for (const key of await $.store.keys()) {
        if (!key.startsWith('progress:')) continue
        const home = key.slice('progress:'.length)
        if (home === partyHome) continue
        // The same repository: a folder inside it, one of its worktrees, or another clone of it.
        const related = home.startsWith(`${partyHome}/`) || (await repoHome($, home)) === partyHome || (myRemote !== '' && (await repoRemote($, home)) === myRemote)
        if (!related) continue
        const theirs = await $.store.get(key)
        if (xpOf(theirs) > best) {
          best = xpOf(theirs)
          movedFrom = home
        }
      }
      if (movedFrom) {
        const there = await readAt(movedFrom)
        // The party's record comes over; the table comes too when there's none here.
        found = [found[0] ?? there[0], found[1] ?? there[1], found[2] ?? there[2], there[3], found[4] ?? there[4]]
      }
    } catch {
      // Nothing more to find.
    }
    if (found.length === 5) loaded = true
    const [c, r, l, pr, mp] = scrub(found.length === 5 ? found : [undefined, undefined, undefined, undefined, undefined])
    if (loaded) {
      // What's stored here now is the base each save merges from. The blank
      // values stand in for nothing stored, so a counter another session starts
      // meanwhile adds to this one's instead of replacing it.
      base.set(storeKey('progress'), homeProgress ?? blankProgress())
      base.set(tableKey('campaign'), c ?? null)
      base.set(tableKey('rolls'), r ?? [])
      base.set(tableKey('ledger'), l ?? [])
      base.set(tableKey('map'), mp ?? null)
    }
    try {
      await update($, playing, () => ({ name: active, others: [] }))
      const names = await campaignNames($)
      await update($, playing, () => ({ name: active, others: names.filter(n => n !== active) }))
    } catch {
      // The list of other campaigns is a convenience.
    }
    if (mp && typeof mp === 'object') await update($, campaignMap, () => mp as CampaignMap)
    if (loaded) {
      await backupParty($, homeProgress)
      if (movedFrom) await backupParty($, found[3])
    }
    // What this session holds is exactly what it loaded, blank where nothing was
    // stored: a copy kept from before a reload, saved against a blank base, would
    // be added on top of the stored record a second time.
    if (loaded) {
      await update($, progress, () => ({ ...blankProgress(), ...(pr && typeof pr === 'object' ? (pr as Partial<Progress>) : {}) }))
      await update($, campaign, () => (c && typeof c === 'object' ? { ...blankCampaign(), ...(c as Partial<Campaign>) } : null))
      await update($, rolls, () => (Array.isArray(r) ? (r as Roll[]) : []))
      const entries = Array.isArray(l) ? (l as LedgerEntry[]) : []
      await update($, ledger, () => entries)
      await update($, round, () => entries.reduce((m, x) => Math.max(m, x.round), 0))
      if (!mp || typeof mp !== 'object') await update($, campaignMap, () => null)
    }
    if (movedFrom && loaded) {
      const lvl = levelOf((await read($, progress)).xp)
      await log($, 'DM', 'campaign', `found the party's record under ${movedFrom} and brought it here: level ${lvl.level}, ${(await read($, progress)).xp} XP`)
    }
    // Another session is playing this campaign's quest right now: this session
    // takes its own slot, so the two quests run side by side.
    try {
      if (loaded && !reload && heldElsewhere(c as Partial<Campaign> | null)) {
        const taken = (c as Partial<Campaign>).quest ?? ''
        await loadSlot($, await freeSlot($))
        await log($, 'DM', 'campaign', `another session is playing "${taken}" in this campaign, so this session takes its own quest slot (${slot})`)
      } else {
        await update($, playing, p => ({ ...p, slot, session: me }))
        const underway = await underwayOf($)
        await update($, playing, p => ({ ...p, underway }))
      }
    } catch {
      // The other quests are a convenience.
    }
    if (loaded) {
      await rememberSeat($)
      await pruneSeats($)
      // Only a session with no history here gets the note: a resumed one (and a
      // host that restarts the plugin between turns) already knows the quest.
      freshNote = seat ? '' : tableNote(await read($, campaign))
      if (seat && (active !== MAIN || slot)) await log($, 'DM', 'campaign', `took this session's campaign back up after a resume: ${active}${slot ? `, slot ${slot}` : ''}`)
    }

    await $.command.register({
      name: 'dungeon-table',
      description: 'Open the Dungeons & Deployments table: quest, party, dice and ledger',
    })
    await $.command.register({
      name: 'dungeon-map',
      description: 'Open the illustrated campaign map in your browser',
    })

    await $.tool.register({
      name: 'roll_check',
      title: 'Roll check',
      isDeferred: false,
      description:
        'Roll a d20 check before committing to a risky decision in the campaign (a room, a path, a migration, a merge). ' +
        'Set the DC from the difficulty table (5 trivial, 10 routine, 15 hard, 20 very hard, 25 legendary) and list the evidence as modifiers. ' +
        'The result shows the odds and an outcome (critical, success, cost, retreat, fumble) with what to do next. Follow it. ' +
        'The dice are shown to the player on the dungeon table, so roll before acting, never after.',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', description: 'What the party is attempting, in a few words.' },
          roller: { type: 'string', description: 'The class making the roll: Rogue, Wizard, Fighter, Cleric, Paladin, Ranger, Bard or DM.' },
          dc: { type: 'integer', minimum: 1, maximum: 30, description: 'Difficulty Class.' },
          modifiers: MOD_SCHEMA,
          edge: EDGE_SCHEMA,
          for: {
            type: 'string',
            enum: ['quest', 'identify', 'forge', 'round-table', 'side'],
            description: 'What the roll is for. quest (the default) is the current quest\'s own work; anything else is a side task, such as the Paladin identifying found loot, and never counts toward the quest\'s retreats.',
          },
        },
        required: ['action', 'dc'],
      },
    })

    await $.tool.register({
      name: 'scry_paths',
      title: 'Scry paths',
      isDeferred: false,
      isReadOnly: true,
      description:
        'Lay out two to four approaches to the next decision, each with a DC and modifiers, and show their odds to the player on the dungeon table without rolling. ' +
        'Use it before a fork in the road, then ask the player to pick a path or propose their own. Rate a path the player invents the same way.',
      inputSchema: {
        type: 'object',
        properties: {
          paths: {
            type: 'array',
            minItems: 1,
            maxItems: 4,
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                dc: { type: 'integer', minimum: 1, maximum: 30 },
                modifiers: MOD_SCHEMA,
                edge: EDGE_SCHEMA,
                note: { type: 'string', description: 'One line on the tradeoff.' },
              },
              required: ['name', 'dc'],
            },
          },
        },
        required: ['paths'],
      },
    })

    await $.tool.register({
      name: 'quest_result',
      title: 'Quest result',
      isDeferred: false,
      description:
        'Close an attempt at the current quest and claim its XP. victory: the quest is won (merged or handed to the player); pass blockersCaught and merged. ' +
        `defeat: the attempt failed; pass a retro of at least ${RETRO_MIN} characters saying what was learned and what to equip differently, or it earns no XP. ` +
        'A defeat sends the party back to the crossroads to re-equip; a victory ends the quest. Equipped buffs are credited and expire either way.',
      inputSchema: {
        type: 'object',
        properties: {
          outcome: { type: 'string', enum: ['victory', 'defeat'] },
          blockersCaught: { type: 'integer', minimum: 0, maximum: 20, description: 'Blockers the saves and the boss caught before the merge.' },
          merged: { type: 'boolean' },
          retro: { type: 'string', description: 'For a defeat: what went wrong, what was learned, what to equip next time.' },
        },
        required: ['outcome'],
      },
    })

    await $.tool.register({
      name: 'found_loot',
      title: 'Found loot',
      isDeferred: false,
      description:
        'Register a skill that came from outside the party (vendored from GitHub, Vercel, another repo or a marketplace). ' +
        'A merchant\'s skill arrives unidentified and cannot be equipped until the Paladin identifies it; a guild skill (your organization\'s own marketplace) arrives identified. ' +
        'Pass the path of its SKILL.md in this project so the plugin can fingerprint it: if the file changes, it goes back to unidentified.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'The skill name the DM grants it by.' },
          origin: { type: 'string', description: 'Where it came from: a repository, URL or marketplace.' },
          pin: { type: 'string', description: 'The version, tag or commit it was taken at.' },
          path: { type: 'string', description: 'Its SKILL.md in this project, such as .claude/skills/<name>/SKILL.md.' },
          source: { type: 'string', enum: ['merchant', 'guild'] },
        },
        required: ['name', 'origin', 'source'],
      },
    })

    await $.tool.register({
      name: 'identify',
      title: 'Identify',
      isDeferred: false,
      description:
        'Record the Paladin\'s verdict on a piece of found loot after reading it through the Lens of Warding (dungeons:identify has the checklist). ' +
        'identified: safe to equip, and its current file is fingerprinted. cursed: refused, with the reason kept in the ledger.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          verdict: { type: 'string', enum: ['identified', 'cursed'] },
          findings: { type: 'string', description: 'What the Paladin found, in a few lines.' },
        },
        required: ['name', 'verdict', 'findings'],
      },
    })

    await $.tool.register({
      name: 'forge',
      title: 'Forge',
      isDeferred: false,
      description:
        'Record a forge: the Artificer (dungeons:artificer) crafted an open commission from the Round Table, the trial passed, and the player approved the change. ' +
        'Only the Artificer edits skills, and only on a commission: name it in commission. A trial that failed goes back to the Artificer, never to the forge. ' +
        'The skill is tempering and earns its next rank (+1, +2…) on its next won quest; a new skill starts its record. A flagged skill\'s failures are cleared to start fresh. ' +
        'Reforging found loot makes it your own fork: its fingerprint is updated to the new file. To drop a commission nobody needs now, pass commission and withdraw with the player\'s reason.',
      inputSchema: {
        type: 'object',
        properties: {
          commission: { type: 'string', description: 'The commission crafted, such as w1.' },
          name: { type: 'string', description: 'The skill, as the commission names it.' },
          change: { type: 'string', description: 'What changed in the skill, in one or two lines.' },
          path: { type: 'string', description: 'The SKILL.md that was edited, for found loot.' },
          trial: { type: 'string', enum: ['passed', 'skipped'], description: 'The trial: a fresh agent loaded the skill on the Artificer\'s scenario and did what the commission needs (passed), or the player chose to skip it (skipped, with skipReason).' },
          trialNote: { type: 'string', description: 'What the trial showed, in a line.' },
          trialModel: { type: 'string', enum: ['sonnet', 'opus', 'haiku'], description: 'The model the trial agent ran on: sonnet unless the skill is only for the Opus classes.' },
          skipReason: { type: 'string', description: 'For a skipped trial: the player\'s reason.' },
          withdraw: { type: 'string', description: 'Drop the commission instead of forging it: the player\'s reason.' },
        },
        required: ['commission'],
      },
    })

    await $.tool.register({
      name: 'round_table',
      title: 'Round Table',
      isDeferred: false,
      description:
        'Record the Round Table held after a quest or a failed attempt. The Bard opens with a limerick toasting the quest\'s best moment; then each seat that took part (Fighter, Cleric, Paladin, Boss, Hermit, Bard) says one thing that worked and one thing that hurt; then the skill changes it proposes, with the player\'s decision on each. ' +
        'Each line lands in the ledger and on the table. A proposal names what the party needs from a skill and why, not the edit: each one the player approves becomes a commission (w1, w2...) for the Artificer (dungeons:artificer), who crafts it.',
      inputSchema: {
        type: 'object',
        properties: {
          opening: { type: 'string', description: 'The Bard\'s limerick: five lines (AABBA) toasting the best moment of this quest, even a lost one. Lines separated by newlines.' },
          seats: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                seat: { type: 'string' },
                worked: { type: 'string', description: 'One thing that worked, from this seat: a skill that carried a room, a call that paid off.' },
                says: { type: 'string', description: 'One thing that hurt, from this seat.' },
              },
              required: ['seat', 'says'],
            },
          },
          proposals: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                skill: { type: 'string', description: 'The skill, or the name for a new one.' },
                change: { type: 'string', description: 'What the party needs from it that it doesn\'t do now, in a sentence. The need, not the edit: the Artificer decides how.' },
                why: { type: 'string', description: 'Why: what it cost this quest.' },
                evidence: { type: 'string', description: 'Where it showed: rooms, ledger lines, the boss\'s findings.' },
                doneWhen: { type: 'string', description: 'How the party will know it worked: what an agent with the skill now does.' },
                isNew: { type: 'boolean', description: 'A new skill, not a change to one.' },
                status: { type: 'string', enum: ['proposed', 'approved', 'declined'] },
              },
              required: ['skill', 'change'],
            },
          },
        },
        required: ['seats'],
      },
    })

    await $.tool.register({
      name: 'plan_rooms',
      title: 'Plan rooms',
      isDeferred: false,
      description:
        'The Wizard records the rooms of the chosen path, in order, each rated with a DC and modifiers, before the ready check. ' +
        'Recording rooms again replaces the plan and clears the last ready check, so re-plan a room that failed the check this way.',
      inputSchema: {
        type: 'object',
        properties: {
          rooms: {
            type: 'array',
            minItems: 1,
            maxItems: 12,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Short stable id, such as r1.' },
                name: { type: 'string', description: 'What the room builds, in a few words.' },
                dc: { type: 'integer', minimum: 1, maximum: 30 },
                modifiers: MOD_SCHEMA,
                edge: EDGE_SCHEMA,
              },
              required: ['id', 'name', 'dc'],
            },
          },
        },
        required: ['rooms'],
      },
    })

    await $.tool.register({
      name: 'ready_check',
      title: 'Ready check',
      isDeferred: false,
      description:
        'The Fighter\'s turn before the crawl. For each planned room, give your own confidence (0 to 100) that you can build it, and the skills you would need for it. ' +
        'Judge from the spec, not from the Wizard\'s odds. The plugin compares your confidence with the Wizard\'s odds and with the buffs you carry, and calls each room ready, needs a buff, or needs a re-plan. ' +
        'The crawl can\'t start until every room is ready. Only the player can wave it through: pass override with their reason.',
      inputSchema: {
        type: 'object',
        properties: {
          rooms: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'The room id from the plan.' },
                confidence: { type: 'integer', minimum: 0, maximum: 100 },
                needs: { type: 'array', items: { type: 'string' }, description: 'Skill names this room needs.' },
                note: { type: 'string', description: 'Why, in a line: what worries you or what you\'d need.' },
              },
              required: ['id', 'confidence'],
            },
          },
          override: { type: 'string', description: 'Only with the player\'s yes: their reason for starting the crawl anyway.' },
        },
      },
    })

    await $.tool.register({
      name: 'gaze',
      title: 'Crystal ball',
      isDeferred: false,
      description:
        'Look into the crystal ball: a blind estimate, from a model outside the party, of the chance the Fighter clears each planned room on the first attempt. ' +
        'Pass rooms with each one\'s spec (what it builds and its done condition), never the Wizard\'s DC or odds or the Fighter\'s confidence. Jev reads them when the player set it up; otherwise the result says to dispatch dungeons:crystal-ball, which reads them and calls gaze with readings. ' +
        'The ball is advisory until its track record proves it: score every played room with campaign_update roomResults.',
      inputSchema: {
        type: 'object',
        properties: {
          rooms: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'The room id from the plan.' },
                spec: { type: 'string', description: 'What the room builds and its done condition. No odds.' },
              },
              required: ['id', 'spec'],
            },
          },
          readings: {
            type: 'array',
            description: 'For the fallback seer: its own reading of each room.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                chance: { type: 'integer', minimum: 0, maximum: 100, description: 'Chance in percent the Fighter clears it on the first attempt.' },
                why: { type: 'string', description: 'One line.' },
              },
              required: ['id', 'chance'],
            },
          },
          seer: { type: 'string', description: 'For the fallback seer: the model reading, such as Sonnet.' },
        },
      },
    })

    const TRIAL_SCHEMA = {
      type: 'array',
      maxItems: CIRCLE.trialMax,
      description: 'The failure trial: each way the plan breaks at the end, and what in the plan stops it. Leave stop empty where nothing does.',
      items: {
        type: 'object',
        properties: {
          failure: { type: 'string', description: 'How it breaks, such as "a worker stalls past its lease and writes after another took the job".' },
          stop: { type: 'string', description: 'What in the plan stops it, or empty if nothing does yet.' },
          cite: { type: 'string', description: 'What says the stop works: a codex source id (s2), an https link, or a path in our code (src/outbox.ts:42). Needed for every stop.' },
        },
        required: ['failure'],
      },
    }

    await $.tool.register({
      name: 'backups',
      title: "The party's backups",
      isDeferred: false,
      description:
        "Snapshots of the party's record (level, XP, the Vault, skill records, the creed, keys and mini bosses), taken whenever a session loads it; the last eight distinct ones are kept for this repository. " +
        "Call with no fields to list them. To put one back, pass restore with its number and the player's reason: only on the player's word. Restoring replaces the stored party record with the snapshot (the crystal ball's calibration stays as it is), and every session takes it up on its next save.",
      inputSchema: {
        type: 'object',
        properties: {
          restore: { type: 'integer', minimum: 1, maximum: 8, description: 'The snapshot to put back, by its number in the list.' },
          reason: { type: 'string', description: "The player's reason, in their words." },
        },
      },
    })

    await $.tool.register({
      name: 'quests',
      title: 'Quests in parallel',
      isDeferred: false,
      description:
        'A campaign can run several quests at once, each in its own session (a terminal each). Each quest has its own slot (q1, q2...) with its own table, rolls and ledger; the campaign map and the party are shared. ' +
        'A session that starts while another session is playing the campaign\'s quest takes a slot of its own on its own, and a new quest never lands on a slot another session holds. ' +
        'Call with no fields to list the campaign\'s quests and who holds each. Pass take with a slot to play a parked quest in this session (one whose session ended or went quiet). ' +
        'A quest another session saved in the last half hour is refused unless the player says to take it over: pass force with their reason.',
      inputSchema: {
        type: 'object',
        properties: {
          take: { type: 'string', description: 'The slot to play in this session, such as q2.' },
          force: { type: 'string', description: "Take a quest another session is still playing: the player's reason." },
        },
      },
    })

    await $.tool.register({
      name: 'creed',
      title: "The party's creed",
      isDeferred: false,
      description:
        "The party's creed: standing rules the party keeps on every quest, such as how it writes. Each oath is a skill. Unlike a buff it's sworn once, not granted per dungeon, and it takes no slot: " +
        'every agent it binds is told to load it before it starts, and it counts as carried wherever a skill is checked (modifiers, the ready check, the muster). ' +
        'Only the player swears or forsakes an oath: record their words, never your own idea. swear: the skill by the name it loads with, the classes it binds (leave out for the whole party), and why. ' +
        "forsake: the skill and the player's reason. Oaths in the plugin's creed option bind every party the player leads and are changed there. Call with no fields to read the creed.",
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['swear', 'forsake'] },
          name: { type: 'string', description: 'The skill, by the name it loads with, such as "my-writing-style".' },
          classes: { type: 'array', items: { type: 'string' }, description: 'For swear: the classes it binds, such as ["bard"]. Leave out for the whole party.' },
          why: { type: 'string', description: "For swear: the player's reason, in their words." },
          reason: { type: 'string', description: "For forsake: the player's reason." },
        },
      },
    })

    await $.tool.register({
      name: 'campaigns',
      title: 'Campaigns',
      isDeferred: false,
      description:
        'Several campaigns can run in one repository, such as two Linear initiatives played in parallel sessions. Each has its own quest, map, ledger, rolls and shared map; every campaign shares the one party (level, XP, the Vault, skill records, keys and mini bosses). ' +
        'Call with no fields to list this repository\'s campaigns and see which one this session plays. Pass name to play that campaign in this session, starting it if it\'s new: the current one is saved first, and the table switches. ' +
        `The first campaign is "${MAIN}". When the player names a campaign (such as /dungeons:campaign --in billing), switch to it before anything else.`,
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'The campaign to play: lowercase letters, digits and dashes, such as "billing".' },
        },
      },
    })

    await $.tool.register({
      name: 'codex',
      title: 'The Arcanum',
      isDeferred: false,
      description:
        'The Keeper of the Arcanum (dungeons:arcanum) records the codex for this quest: how this kind of thing is usually built (the blueprint), where it is known to break (pitfalls, each citing its sources), and the sources themselves, tiered: ' +
        `canon (${TIER_WORDS.canon}), field (${TIER_WORDS.field}), hint (${TIER_WORDS.hint}). ` +
        'Every Wizard and the Archmage get the codex in their brief, and cite its sources by id in their failure trials. The Circle doesn\'t sit without one. Call with no fields to read it.',
      inputSchema: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'What was researched, in a line, such as "lease-based job claiming over a message queue".' },
          blueprint: { type: 'string', description: 'How this is usually built, in a few lines, as the sources describe it.' },
          pitfalls: {
            type: 'array',
            maxItems: CODEX.pitfalls,
            items: {
              type: 'object',
              properties: {
                text: { type: 'string', description: 'Where it breaks, in a line, especially late: the trap that only shows at the end.' },
                sources: { type: 'array', items: { type: 'string' }, description: 'The source ids that describe it, such as s1.' },
              },
              required: ['text', 'sources'],
            },
          },
          sources: {
            type: 'array',
            maxItems: CODEX.sources,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Your id for it, such as s1; the plugin numbers them in order.' },
                title: { type: 'string' },
                ref: { type: 'string', description: 'An https link, or a path in our code when the code is the reference.' },
                tier: { type: 'string', enum: ['canon', 'field', 'hint'] },
                note: { type: 'string', description: 'What it is good for, in a line.' },
              },
              required: ['title', 'ref', 'tier'],
            },
          },
          gaps: { type: 'string', description: 'What the Keeper looked for and could not find a good source for.' },
        },
      },
    })

    await $.tool.register({
      name: 'circle',
      title: 'Circle of Wizards',
      isDeferred: false,
      description:
        'The Circle of Wizards plans a quest before the paths are scried. convene (the DM): seat the Circle; its size grows with the quest DC, and risky adds one. ' +
        'Then dispatch dungeons:wizard once per seat, each blind to the others; the plugin runs them on Sonnet and briefs each with its seat. ' +
        'plan (a Wizard in the Circle): record your approach and its failure trial, the ways it breaks at the end and what stops each. ' +
        'ruling (the Archmage, dungeons:archmage): rule on the plans: agree or split, the approach, why, the ruled plan\'s trial, and the open questions, which become fog tiles for the scouts. ' +
        `skip: plan without the Circle, only with the player's reason. A quest of DC ${CIRCLE.minDc} or more needs a ruling or a skip before plan_rooms. Call with no fields to see the Circle.`,
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['convene', 'plan', 'ruling', 'skip'] },
          risky: { type: 'boolean', description: 'For convene: the player or the DM marks the quest risky, and one more Wizard sits.' },
          size: { type: 'integer', minimum: 2, maximum: CIRCLE.max, description: 'For convene: seat this many Wizards instead, when the player asks for more.' },
          seat: { type: 'integer', minimum: 1, maximum: CIRCLE.max, description: 'For plan: your seat, from your brief.' },
          approach: { type: 'string', description: 'For plan and ruling: the approach in a few lines: what it builds, in what order, and the key decision.' },
          trial: TRIAL_SCHEMA,
          verdict: { type: 'string', enum: ['agree', 'split'], description: 'For ruling: the plans agree on the approach and its hard parts, or they split.' },
          why: { type: 'string', description: 'For ruling: why this approach, in a few lines, naming what decided it.' },
          open: {
            type: 'array',
            maxItems: CIRCLE.open,
            description: 'For ruling: questions the code can\'t settle yet: a split between the plans, or a trial line nobody can stop. Each becomes a hidden fog tile for the scouts.',
            items: { type: 'string' },
          },
          reason: { type: 'string', description: 'For skip: the player\'s reason, in their words.' },
        },
      },
    })

    await $.tool.register({
      name: 'keyring',
      title: 'Keyring',
      isDeferred: false,
      description:
        'Forge a key: something the party learned or built that makes a later milestone easier, such as shaping code to be reusable for a vertical the map says comes next. ' +
        'A key names the milestones (doors) it opens, the evidence it rests on (a commit, a module, a finding), and a bonus of +1 to +3. ' +
        'It adds its bonus to every rated road to those milestones, and to the rooms of a quest that moves one, until every door it opens is reached. ' +
        'Be honest: a key needs real evidence and a named door, never a hope. Drop a key that turned out not to help, with why. Call with no fields to read the keyring.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'A few words, such as "Billing module ready for usage".' },
          finding: { type: 'string', description: 'What was learned or built, in a line.' },
          opens: { type: 'array', items: { type: 'string' }, description: 'Milestone ids on the map this key makes easier.' },
          bonus: { type: 'integer', minimum: 1, maximum: 3, description: '+1 a head start, +2 a real shortcut, +3 the hard part is already solved.' },
          evidence: { type: 'string', description: 'What shows the key is real: a commit, file, module or recorded finding.' },
          drop: { type: 'string', description: 'The id of a key to drop.' },
          reason: { type: 'string', description: 'Why it was dropped.' },
        },
      },
    })

    await $.tool.register({
      name: 'mini_boss',
      title: 'Mini boss',
      isDeferred: false,
      description:
        'Mark a mini boss at a milestone: a hard problem a quest revealed there (a blocker the boss fight or a retreat uncovered that this quest did not beat). ' +
        'It shows on the map as still standing until a quest beats it. Pass status defeated, with its id, when it is beaten.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The mini boss id, to update one already marked.' },
          milestone: { type: 'string', description: 'The milestone id on the map where it stands.' },
          name: { type: 'string', description: 'What it is, in a few words.' },
          lore: { type: 'string', description: 'Its name in the campaign\'s world, such as "the Replay Revenant" for webhook replay attacks.' },
          status: { type: 'string', enum: ['alive', 'defeated'] },
          note: { type: 'string', description: 'One line: what makes it hard, or how it was beaten.' },
        },
      },
    })

    await $.tool.register({
      name: 'short_rest',
      title: 'Short rest',
      isDeferred: false,
      description:
        'The party rests after a room, before a fresh Fighter takes the next one. Record the Bard\'s handoff: what was built, the commit, what surprised, and what the next room needs to know, in a few lines. ' +
        'The next Fighter gets it in its brief on its own. The plugin holds the next Fighter at the door until the party has rested after every room a Fighter came back from. Rest after a retreat too: the handoff says what went wrong.',
      inputSchema: {
        type: 'object',
        properties: {
          room: { type: 'string', description: 'The room the party just came out of.' },
          handoff: { type: 'string', description: 'The Bard\'s handoff, a few lines, under 600 characters.' },
        },
        required: ['room', 'handoff'],
      },
    })

    await $.tool.register({
      name: 'court',
      title: 'Court',
      isDeferred: false,
      description:
        'The Court: people review the PR the quest opened. The plugin reads the PR itself (it is picked up when gh pr create runs) and opens the Court when comments arrive; it sees the merge too. ' +
        'Each class keeps to its part. The Wizard rules on every comment (rulings): fix, answer (a reply, no code), pushback (the comment is wrong for this code: why, and cite what shows it), or player (it changes scope, or the call is the player\'s). ' +
        'The player\'s call on any comment (decide) wins over the ruling. The Fighter fixes only what is ruled fix, one commit per comment, and records each (fixed). The Bard drafts every reply; the player approves each before it is posted, and replies posted in a line comment\'s thread are noticed on their own (answered for others). ' +
        'Call with no fields to read the PR now and see the Court and what comes next. Name the PR with pr if the plugin missed it.',
      inputSchema: {
        type: 'object',
        properties: {
          pr: { type: 'string', description: 'The quest\'s PR: its URL, or its number in this repository.' },
          rulings: {
            type: 'array',
            description: 'The Wizard: a ruling on each comment, by its id (c1...).',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                verdict: { type: 'string', enum: ['fix', 'answer', 'pushback', 'player'] },
                why: { type: 'string', description: 'Why, in a line.' },
                cite: { type: 'string', description: 'What shows it: a path and line, the spec, a test. Needed for pushback.' },
              },
              required: ['id', 'verdict', 'why'],
            },
          },
          decide: {
            type: 'object',
            description: 'The player\'s call on a comment, in their words. It wins over the Wizard\'s ruling.',
            properties: {
              id: { type: 'string' },
              decision: { type: 'string', enum: ['fix', 'answer', 'pushback', 'drop'] },
              words: { type: 'string', description: 'The player\'s words.' },
            },
            required: ['id', 'decision'],
          },
          fixed: {
            type: 'object',
            description: 'The Fighter: the commit that fixed these comments.',
            properties: { ids: { type: 'array', items: { type: 'string' } }, commit: { type: 'string' } },
            required: ['ids', 'commit'],
          },
          answered: { type: 'array', items: { type: 'string' }, description: 'Comments whose reply the player approved and that were posted.' },
        },
      },
    })

    await $.tool.register({
      name: 'herald',
      title: 'Herald',
      isDeferred: false,
      description:
        'The Herald carries a question to a person, for a fog tile only someone\'s knowledge can settle: the answer isn\'t in Linear, Notion or the repo, so somebody has to be asked, usually on Slack. ' +
        'draft: compose the letter (one question, why it matters, what we know with links, easy answers, a best guess, when it\'s needed). Pass searched, where you looked first, so nobody is asked what\'s already written down. Drafts to the same person go in one letter, three at most. ' +
        'Read the letter to the player word for word. Never send it yourself unasked: send only once the player says send, the way they pick, then call with sent. ' +
        'answered: record the person\'s reply in their words, with the player\'s judgement of it: only a clear answer flips the fog tiles; a partial one thins them; unknown leaves them and can redirect to who would know. withdraw: drop a question nobody needs answered now. Call with no fields to see what\'s drafted and what\'s awaiting word.',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['draft', 'sent', 'answered', 'withdraw'] },
          to: { type: 'string', description: 'Who it\'s for, as the player names them, such as "Dana" or "@dana.k". Only someone the player named.' },
          where: { type: 'string', description: 'Where it goes: "DM" (the default) or a channel such as #billing.' },
          question: { type: 'string', description: `One question, under ${HERALD_LIMITS.question} characters.` },
          why: { type: 'string', description: 'Why it matters, in one sentence: what we are building and what this decides.' },
          known: { type: 'string', description: 'What we already know, in a line or two.' },
          links: {
            type: 'array',
            maxItems: HERALD_LIMITS.links,
            description: 'Where they can dig in if they want: the Notion page, Linear ticket or PR. https only.',
            items: { type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' } }, required: ['title', 'url'] },
          },
          options: { type: 'array', maxItems: HERALD_LIMITS.options, items: { type: 'string' }, description: 'Easy answers to pick from. "Or neither, and why" is added for them.' },
          guess: { type: 'string', description: 'The party\'s best guess, so a thumbs-up can answer it.' },
          neededBy: { type: 'string', description: 'When it\'s needed and what happens without a reply, such as "Friday; until then we build the rest and leave this open". No false urgency.' },
          searched: { type: 'string', description: 'Where the party looked first and didn\'t find the answer: Linear tickets, Notion pages, repo paths.' },
          fog: { type: 'array', items: { type: 'string' }, description: 'The fog tile ids this question settles.' },
          ids: { type: 'array', items: { type: 'string' }, description: 'For sent: the questions that went out, such as h1 and h2.' },
          id: { type: 'string', description: 'For answered or withdraw: the question.' },
          answer: { type: 'string', description: 'For answered: the reply in the person\'s own words.' },
          outcome: {
            type: 'string',
            enum: ['clear', 'partial', 'unknown'],
            description: 'For answered, as the player judges the reply: clear (it settles the question; the fog tiles flip), partial (ambiguous or only part of it; the tiles stay fogged with what was learned), unknown (they didn\'t know; the tiles stay put).',
          },
          fogStatus: { type: 'string', enum: ['confirmed', 'wrong'], description: 'For a clear answer: whether it confirms the fog tiles\' assumption or proves it wrong.' },
          redirect: { type: 'string', description: 'For unknown: who they said would know. The question is drafted again for that person.' },
          recorded: { type: 'string', description: 'For answered: where the answer was written back (a Linear comment, a Notion page), once it was.' },
          reason: { type: 'string', description: 'For withdraw: why.' },
        },
      },
    })

    await $.tool.register({
      name: 'enchant',
      title: 'Enchant',
      isDeferred: false,
      description:
        'Put the player\'s own knowledge on the Fighter\'s blade for this quest: a constraint or a fact only they know, such as "reuse the existing auth middleware" or "no new dependencies". ' +
        'Only the player enchants: record their words, never your own idea, and don\'t suggest one unless a room is heading for a re-plan. ' +
        `An enchantment takes no buff slot, binds the Fighter, Cleric and Paladin (each gets it in their brief), and counts at the ready check. A blade holds ${MAX_ENCHANTMENTS}. ` +
        'Cast it on room ids, or on every room by leaving rooms out. Lift one with lift and the player\'s reason. Enchantments end when the quest is won.',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The player\'s words, as close to how they said them as you can.' },
          rooms: { type: 'array', items: { type: 'string' }, description: 'Room ids from the plan. Leave out for every room.' },
          lift: { type: 'string', description: 'The id of an enchantment to lift, such as e1.' },
          reason: { type: 'string', description: 'Why the player lifted it.' },
        },
      },
    })

    await $.tool.register({
      name: 'map_update',
      title: 'Campaign map',
      isDeferred: false,
      description:
        'Draw or redraw the campaign map at the war table, from the Linear initiative: the campaign and its outcome, its arcs (Linear projects) with their villains, and each arc\'s milestones (Linear project milestones) with a check and the routes to reach them. ' +
        'Pass the whole map; it replaces the last one, but milestones already reached stay reached. Planning depth is enforced: one current arc, with its milestones in full; one next arc in foresight, with milestones sketched; every arc beyond it is fog, a name and a rumored villain only. Leave routes unrated: a route is rated when a quest heads to its milestone (campaign_update milestone, with the quest\'s DC). The Cartographer (dungeons:cartographer) records the map; the DM doesn\'t.',
      inputSchema: {
        type: 'object',
        properties: {
          campaign: { type: 'string', description: 'The campaign: the Linear initiative.' },
          outcome: { type: 'string', description: 'The outcome as a win condition: "You\'ll know you\'ve won when…"' },
          source: { type: 'string', description: 'The Linear initiative it came from: its name, key or URL.' },
          boss: { type: 'string', description: 'The big boss at the end of the road: the hardest thing standing between the party and the outcome, known from the start even if its land is still fog.' },
          bossNote: { type: 'string', description: 'One line on why it is the big boss.' },
          bossLore: { type: 'string', description: 'The big boss as a figure of the campaign\'s world.' },
          arcs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Short stable id, such as a1.' },
                name: { type: 'string' },
                lore: { type: 'string', description: "The name the map shows, in the campaign's world, with the real name beneath it: two to five words that hint at the real thing." },
                villain: { type: 'string', description: 'The problem that makes this arc hard.' },
                villainLore: { type: 'string', description: 'The villain as a figure of the campaign\'s world, such as "the Wraith of Doubt" for trust.' },
                status: { type: 'string', enum: ['current', 'next', 'fog', 'done'] },
                linear: { type: 'string', description: 'The Linear project.' },
                milestones: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string', description: 'Short stable id, such as m1.' },
                      name: { type: 'string' },
                      lore: { type: 'string', description: "The name the map shows, in the campaign's world, with the real name beneath it: two to five words that hint at the real thing." },
                      check: { type: 'string', description: 'How you\'ll know it\'s reached: a state of the world you can verify.' },
                      linear: { type: 'string', description: 'The Linear project milestone.' },
                      routes: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            name: { type: 'string' },
                            dc: { type: 'integer', minimum: 1, maximum: 30 },
                            modifiers: MOD_SCHEMA,
                            edge: EDGE_SCHEMA,
                            note: { type: 'string' },
                            chosen: { type: 'boolean' },
                          },
                          required: ['name'],
                        },
                      },
                    },
                    required: ['id', 'name'],
                  },
                },
              },
              required: ['id', 'name', 'status'],
            },
          },
        },
        required: ['campaign', 'arcs'],
      },
    })

    await $.tool.register({
      name: 'milestone_reached',
      title: 'Milestone reached',
      isDeferred: false,
      description:
        'Mark a milestone on the campaign map as reached, once its check is verifiably true and the player agrees. This is a story beat: the party levels up. Pass the evidence that the check holds.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The milestone id on the map.' },
          evidence: { type: 'string', description: 'What shows the check is true now.' },
        },
        required: ['id', 'evidence'],
      },
    })

    await $.tool.register({
      name: 'campaign_update',
      title: 'Campaign update',
      isDeferred: false,
      description:
        'Record the campaign state shown on the dungeon table and in the ledger: the quest and its win condition, the stage, the party and the buffs each member carries, fog tiles (assumptions), the save point, a retreat, or a note. ' +
        'Pass only what changed. Fog tiles merge by id. Buffs past a class\'s slot limit are dropped and reported. Call with no fields to read the state.',
      inputSchema: {
        type: 'object',
        properties: {
          quest: { type: 'string' },
          questDc: {
            type: 'integer',
            minimum: 1,
            maximum: 30,
            description: 'How hard the whole quest is, on the same DC table. A quest above the party level\'s cap is too big: split it.',
          },
          questKind: {
            type: 'string',
            enum: ['build', 'plan'],
            description: 'build (the default): the crawl builds the rooms. plan: the deliverable is a plan, such as drafted and filed tickets; the rooms are planning steps, and each ticket gets its own quest, muster and ready check when it\'s built.',
          },
          merged: {
            type: 'boolean',
            description: 'The PR this quest opened has merged: the Court is over, and the buffs and enchantments held for it expire.',
          },
          dmEdits: {
            type: 'string',
            description: 'Only on the player\'s word: in the crawl or at the Court, let the DM edit the project\'s code itself, with their reason in their words. It lasts until the stage changes.',
          },
          ruling: {
            type: 'string',
            description: 'The player\'s ruling where the rules or the dice conflict with the evidence, in their words with their reason, such as "the boss confirmed every finding fixed, so we go to town". Recorded in the ledger as a ruling, not a note.',
          },
          fixRetreats: {
            type: 'object',
            description: 'Correct a miscounted retreat count, such as a side task\'s retreat recorded on the quest. Needs a reason; it lands in the ledger.',
            properties: {
              count: { type: 'integer', minimum: 0, maximum: 99 },
              reason: { type: 'string' },
            },
            required: ['count', 'reason'],
          },
          winCondition: { type: 'string', description: '"You\'ll know you\'ve won when…"' },
          milestone: {
            type: 'string',
            description: 'The tavern door: the id of the milestone on the campaign map that this quest moves, or "side" for a side quest.',
          },
          roomResults: {
            type: 'array',
            description: 'After a planned room is played: cleared on the first attempt (true) or it needed a retreat (false). Scores the Wizard, the Fighter and the crystal ball on it.',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, cleared: { type: 'boolean' } },
              required: ['id', 'cleared'],
            },
          },
          stage: { type: 'string', enum: STAGES.map(s => s.id) },
          party: {
            type: 'array',
            description: 'The whole party. Replaces the current one.',
            items: {
              type: 'object',
              properties: {
                class: { type: 'string' },
                buffs: { type: 'array', items: { type: 'string' }, description: 'Skill names granted for this dungeon.' },
              },
              required: ['class'],
            },
          },
          fog: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
                status: { type: 'string', enum: ['hidden', 'confirmed', 'wrong'] },
              },
              required: ['id'],
            },
          },
          savePoint: { type: 'string', description: 'The commit or checkpoint to fall back to.' },
          retreat: { type: 'string', description: 'Why the party is retreating to the last save point.' },
          note: { type: 'string', description: 'A line for the ledger in the DM\'s words.' },
          actor: { type: 'string', description: 'Who is recording this: DM or a class name.' },
        },
      },
    })

    return next(e)
  })

  // --- Rounds: each prompt from the player starts one ---------------------

  on('prompt.submit', async ($, e, next) => {
    if (e.origin?.kind === 'composer' && (await read($, campaign)) !== null) {
      await update($, round, n => n + 1)
    }
    // While the quest's PR is open the plugin reads it, so nobody has to say a
    // review came in: what's new reaches the DM beside the player's message.
    const notes: string[] = []
    if (freshNote) {
      notes.push(freshNote)
      freshNote = ''
    }
    if (!e.command) {
      const news = await checkPr($)
      if (news) notes.push(news)
    }
    return notes.length ? next({ ...e, context: [...(e.context ?? []), ...notes] }) : next(e)
  }).catch(($, e, next) => next(e))

  // --- Commands -----------------------------------------------------------

  on('command.run', { command: 'dungeon-map' }, async $ => {
    if ((await read($, campaignMap)) === null) return { text: 'There is no campaign map yet. Draw one at the war table: /dungeons:war-table.' }
    await writeMapFile($)
    const path = inProject(fileOf('map.html'))
    try {
      const { platform } = await $.session.info()
      const opener = platform === 'macos' ? 'open' : platform === 'windows' ? 'explorer' : 'xdg-open'
      const run = await $.process.run([opener, path], { timeoutMs: 10000 })
      if (run.exitCode === 0) return { text: `The map is open in your browser. It redraws itself as the campaign moves: ${path}` }
    } catch {
      // Fall through to the path.
    }
    return { text: `Open the map in a browser: ${path}` }
  })

  on('command.run', { command: 'dungeon-table' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Dungeon table', focus: true })
    return { text: 'The dungeon table is open.' }
  })

  // --- roll_check ---------------------------------------------------------

  on('tool.run', { tool: 'mcp__dungeons__roll_check' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const action = str(a.action, 120) || 'a check'
    const roller = titleCase(classKey(str(a.roller, 40) || 'DM'))
    const asked = clampInt(a.dc, 1, 30, 15)
    const cNow = await read($, campaign)
    // The boss's roll: its DC is the quest's own, it rolls once per fight, and it
    // never sends the party back past work (#4, #5).
    const isBoss = roller === 'Boss' || (cNow?.stage === 'boss' && /\bboss\b/i.test(action))
    if (isBoss && cNow?.bossRolled)
      return {
        result:
          'No roll: the boss rolls once per fight, on its first review. On a re-check, its verdict on the findings decides the stage: when the blockers are slain and the should-fix rounds are spent, return to town (dungeons:town). A finding still open goes back to the loot table.',
      }
    const dc = isBoss && cNow && cNow.questDc > 0 ? cNow.questDc : asked
    const modifiers = modsOf(a.modifiers)
    const load = await loadoutOf($)
    const mod = sumMods(modifiers, load)
    const idle = modifiers.filter(m => m.skill && !effectiveMod(m, load).active)
    const edge = edgeOf(a.edge)
    const odds = oddsOf(dc, mod, edge)
    const rollFor: RollFor = ROLL_FOR.includes(a.for as RollFor) ? (a.for as RollFor) : 'quest'

    openPane($)

    // Tumble the die on the table before it settles.
    for (let i = 0; i < 10; i++) {
      await update($, tumble, () => ({ face: d20(), action, roller }))
      await $.clock.sleep(55 + i * 14)
    }

    const dice = edge === 'none' ? [d20()] : [d20(), d20()]
    const natural = edge === 'advantage' ? Math.max(...dice) : edge === 'disadvantage' ? Math.min(...dice) : (dice[0] ?? 1)
    const total = natural + mod
    const rolled = outcomeOf(natural, total, dc)
    // The boss's dice decide costs, never a retreat past the party's own save points.
    const outcome: Outcome = isBoss && rolled === 'retreat' ? 'cost' : rolled
    const roll: Roll = {
      id: e.tool_use_id ?? String(await $.clock.now()),
      action,
      roller,
      dc,
      mod,
      edge,
      modifiers,
      dice,
      natural,
      total,
      odds,
      outcome,
      for: rollFor,
    }

    await update($, rolls, list => [...list, roll].slice(-50))
    await update($, tumble, () => null)
    const landed = outcome === 'critical' || outcome === 'success' || outcome === 'cost'
    await update($, progress, p => bump(p, sheetKeyOf(roller), { rolls: 1, wins: landed ? 1 : 0 }))

    if (outcome === 'critical') $.ui.toast(`Natural 20 on ${action}. Critical success.`)
    if (outcome === 'fumble') $.ui.toast(`Natural 1 on ${action}. A fog tile flips.`)
    // Only the quest's own rolls move the quest. The retreat is counted here, once:
    // recording it with campaign_update afterwards doesn't count it again.
    if (outcome === 'retreat' && rollFor === 'quest') {
      await update($, campaign, c => (c ? { ...c, retreats: c.retreats + 1, pendingRetreat: true } : c))
    }
    if (isBoss) await update($, campaign, c => (c ? { ...c, bossRolled: true } : c))

    const { title, guide: plainGuide } = OUTCOME_TEXT[outcome]
    const guide = !isBoss
      ? plainGuide
      : rolled === 'retreat'
        ? `A heavy blow, but no retreat: the boss's roll decides costs, never a fall back past work the party built. Triage the findings into the loot table, fix the blockers, add one extra saving throw on the area the boss hit hardest, and name it. The boss re-checks the findings without rolling again. Only the player can call a retreat (campaign_update retreat).`
        : outcome === 'fumble'
          ? 'A natural 1: the boss exposed an assumption that was wrong. Name the fog tile and mark it wrong. The player decides whether to fix it in place or go back to the tavern; there is no automatic retreat at the boss.'
          : outcome === 'cost'
            ? 'Triage the findings into the loot table and add one extra saving throw or a side quest, and say which. The boss re-checks the findings without rolling again.'
            : 'Triage the findings into the loot table: blockers must be slain, should-fix gets two rounds, nits become side quests. The boss re-checks the findings without rolling again.'
    const diceText = dice.length === 2 ? `rolled ${dice[0]} and ${dice[1]}, kept ${natural}` : `rolled ${natural}`
    const side = rollFor === 'quest' ? '' : ` (side task: ${rollFor})`
    await log($, roller, 'roll', `rolled for **${action}**${side}: ${diceText} ${signed(mod)} = ${total} vs DC ${dc} (${pct(odds)} odds) → ${title}`)

    const text = [
      `${title} ${roller} ${diceText} ${signed(mod)} = ${total} vs DC ${dc}. The odds were ${pct(odds)}${edge !== 'none' ? ` with ${edge}` : ''}.`,
      isBoss && dc !== asked ? `The boss's DC is the quest's own, DC ${dc} (not the ${asked} asked for).` : '',
      idle.length ? `Not counted, because nobody carries the skill: ${idle.map(m => `${signed(m.value)} ${m.label} (${m.skill})`).join(', ')}.` : '',
      rollFor === 'quest'
        ? `Next: ${guide}`
        : `Next: this roll was for a side task (${rollFor}), so the quest doesn't retreat and its count doesn't change. ${SIDE_GUIDE[rollFor] ?? ''} Don't record it with campaign_update retreat.`,
    ]
      .filter(Boolean)
      .join('\n')

    return { result: text }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- scry_paths ---------------------------------------------------------

  on('tool.run', { tool: 'mcp__dungeons__scry_paths' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const raw = Array.isArray(a.paths) ? a.paths.slice(0, 4) : []
    const load = await loadoutOf($)
    const list: Path[] = raw
      .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
      .map((p, i) => {
        const modifiers = modsOf(p.modifiers)
        const mod = sumMods(modifiers, load)
        const dc = clampInt(p.dc, 1, 30, 15)
        const edge = edgeOf(p.edge)
        return {
          key: String.fromCharCode(65 + i),
          name: str(p.name, 80) || `Path ${i + 1}`,
          dc,
          mod,
          edge,
          odds: oddsOf(dc, mod, edge),
          note: str(p.note, 160),
        }
      })

    await update($, paths, () => list)
    openPane($)
    await log($, 'Wizard', 'scry', `scried ${list.length} paths: ${list.map(p => `${p.key}) ${p.name} ${pct(p.odds)}`).join(', ')}`)

    const text = [
      'The paths are on the dungeon table. Present them to the player and ask which to take, or whether they have a path of their own:',
      ...list.map(p => `${p.key}) ${p.name}: DC ${p.dc}, ${signed(p.mod)}${p.edge !== 'none' ? `, ${p.edge}` : ''} → ${pct(p.odds)}${p.note ? `. ${p.note}` : ''}`),
    ].join('\n')

    return { result: text }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- campaign_update ----------------------------------------------------

  on('tool.run', { tool: 'mcp__dungeons__campaign_update' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const actor = titleCase(classKey(str(a.actor, 40) || 'DM'))
    // A new quest never lands on one another session is playing: if that session
    // took this slot meanwhile, this session moves to a slot of its own first.
    const asked = str(a.quest, 160)
    if (asked && loaded && asked !== ((await read($, campaign))?.quest ?? '')) {
      try {
        const stored = (await $.store.get(tableKey('campaign'))) as Partial<Campaign> | null | undefined
        if (heldElsewhere(stored) && stored?.quest !== asked) {
          await loadSlot($, await freeSlot($))
          await log($, 'DM', 'campaign', `another session took up "${stored?.quest}" in this slot, so this quest gets its own (${slot})`)
        }
      } catch {
        // The store couldn't be read: carry on in this slot.
      }
    }
    const before = (await read($, campaign)) ?? blankCampaign()
    const c: Campaign = { ...before, fog: [...before.fog], party: [...before.party] }
    const notes: string[] = []
    const warnings: string[] = []

    const quest = str(a.quest, 160)
    if (Array.isArray(a.party)) await recheckLoot($)
    const prog = await read($, progress)
    const lvl = levelOf(prog.xp)
    if (quest && quest !== c.quest) {
      c.quest = quest
      c.oracleVisits = ORACLE_VISITS
      c.prophecies = []
      c.hermitQuestions = []
      c.questDc = 0
      c.failedLoadouts = []
      c.completed = false
      c.milestone = ''
      c.rooms = []
      c.readiness = null
      c.enchantments = []
      c.readings = []
      c.resolved = []
      c.retreats = 0
      c.pendingRetreat = false
      c.bossRolled = false
      c.crawl = { started: [], finished: [], rested: [], handoffs: [] }
      c.circle = null
      c.codex = null
      // The last quest's Court is over: its buffs go back to the armory's shelves.
      if (before.stage === 'court') c.party = c.party.map(m => ({ ...m, buffs: [] }))
      c.armory = null
      c.pr = null
      c.court = null
      c.questKind = 'build'
      c.stage = 'tavern'
      notes.push(`took the quest **${quest}**`)
    }
    if (typeof a.questDc === 'number') {
      const dc = clampInt(a.questDc, 1, 30, 10)
      if (dc !== c.questDc) {
        c.questDc = dc
        notes.push(`rated the quest DC ${dc}`)
      }
      if (dc > lvl.maxDc) {
        warnings.push(
          `Too big: a level ${lvl.level} party takes on quests up to DC ${lvl.maxDc}, and this one is DC ${dc}. Split it into smaller quests and take the first, or come back at a higher level.`,
        )
        notes.push(`judged the quest too big for a level ${lvl.level} party`)
      }
    }
    if (a.questKind === 'plan' || a.questKind === 'build') {
      const kind = a.questKind as QuestKind
      if (kind !== c.questKind) {
        c.questKind = kind
        notes.push(kind === 'plan' ? 'called this a plan quest: the crawl writes and files the plan, and each ticket is built in a quest of its own' : 'called this a build quest')
      }
    }
    if (a.fixRetreats && typeof a.fixRetreats === 'object') {
      const fix = a.fixRetreats as Record<string, unknown>
      const reason = str(fix.reason, 200)
      if (!reason) warnings.push('A retreat correction needs a reason. Nothing was changed.')
      else {
        const to = clampInt(fix.count, 0, 99, c.retreats)
        if (to !== c.retreats) notes.push(`corrected the retreat count from ${c.retreats} to ${to}: ${reason}`)
        c.retreats = to
        c.pendingRetreat = false
      }
    }
    // The PR merged: the Court is over, and the armory's loadout expires.
    let asking = ''
    if (a.merged === true) {
      const map = await read($, campaignMap)
      notes.push(...mergeNow(c, map))
      if (c.ask && c.ask !== before.ask) asking = askLine(map, c.ask)
    }
    const ruling = str(a.ruling, 300)
    if (ruling) notes.push(`⚖ the player ruled: ${ruling}`)
    const win = str(a.winCondition, 240)
    if (win && win !== c.winCondition) {
      c.winCondition = win
      notes.push(`set the win condition: ${win}`)
    }
    const stage = STAGES.find(s => s.id === a.stage)
    if (stage && stage.id !== c.stage) {
      c.stage = stage.id
      notes.push(`moved the party to **${stage.name}**`)
      // A new boss fight gets its one roll.
      if (stage.id === 'boss') c.bossRolled = false
      // The Court musters again: the won quest's buffs and enchantments come back
      // for the fix rounds, unless the party has been mustered since.
      if (stage.id === 'court' && c.armory && !Array.isArray(a.party)) notes.push(...courtRemuster(c))
      if (stage.id === 'crawl' && !(c.readiness?.ready ?? false)) {
        warnings.push('The party is in the crawl without a passed ready check. The Fighter can\'t be dispatched until the Wizard records the rooms (plan_rooms) and the Fighter passes the ready check, or the player waves it through.')
      }
      if (stage.id !== 'scout') await update($, paths, () => [])
    }
    if (Array.isArray(a.party)) {
      const party: Member[] = []
      for (const m of a.party) {
        if (typeof m !== 'object' || m === null) continue
        const rec = m as Record<string, unknown>
        const cls = titleCase(classKey(str(rec.class, 40)))
        if (!cls) continue
        if (!isUnlocked(cls, lvl.level)) {
          warnings.push(lockMessage(cls, lvl.level, prog.xp))
          continue
        }
        const sworn = creedFor(cls, creedOf(prog.creed, creedEverywhere)).map(o => o.name)
        const wanted = Array.isArray(rec.buffs) ? rec.buffs.map(b => str(b, 60)).filter(Boolean) : []
        const asked = wanted.filter(b => !sworn.includes(b))
        if (asked.length < wanted.length) {
          notes.push(`${cls} keeps ${wanted.filter(b => sworn.includes(b)).join(', ')} by the creed, so it takes no slot`)
        }
        const slots = slotsFor(cls, lvl.level)
        const usable: string[] = []
        for (const b of asked) {
          const sk = prog.skills.find(x => x.name === b)
          if (isEquippable(sk)) usable.push(b)
          else if (sk?.status === 'cursed') warnings.push(`${b} is cursed and can't be equipped.`)
          else warnings.push(`${b} is unidentified found loot: have the Paladin identify it first (dungeons:identify).`)
        }
        if (usable.length > slots) {
          warnings.push(`${cls} has ${slots} buff slot${slots === 1 ? '' : 's'}; dropped ${usable.slice(slots).join(', ')}.`)
        }
        party.push({ cls, buffs: usable.slice(0, slots) })
      }
      c.party = party
      notes.push(
        `mustered the party: ${party.map(p => (p.buffs.length ? `${p.cls} (${p.buffs.join(', ')})` : p.cls)).join(', ')}`,
      )
    }
    if (Array.isArray(a.fog)) {
      for (const f of a.fog) {
        if (typeof f !== 'object' || f === null) continue
        const rec = f as Record<string, unknown>
        const id = str(rec.id, 40)
        if (!id) continue
        const status: FogTile['status'] =
          rec.status === 'confirmed' || rec.status === 'wrong' ? rec.status : 'hidden'
        const i = c.fog.findIndex(t => t.id === id)
        const existing = c.fog[i]
        const text = str(rec.text, 200) || existing?.text || id
        const tile: FogTile = { id, text, status }
        if (existing) {
          if (existing.status !== status) notes.push(`fog tile "${text}" is now ${status}`)
          c.fog[i] = tile
        } else {
          c.fog.push(tile)
          notes.push(`added fog tile "${text}"`)
        }
      }
      c.fog = c.fog.slice(-40)
    }
    const save = str(a.savePoint, 120)
    if (save && save !== c.savePoint) {
      c.savePoint = save
      notes.push(`left a save point: ${save}`)
    }
    const retreat = str(a.retreat, 200)
    if (retreat) {
      // A quest roll that called the retreat already counted it.
      if (c.pendingRetreat) c.pendingRetreat = false
      else c.retreats += 1
      notes.push(`retreated to ${c.savePoint || 'the last save point'}: ${retreat}`)
    }
    const msArg = str(a.milestone, 20)
    if (msArg) {
      const map = await read($, campaignMap)
      const found = map?.arcs.flatMap(arc => arc.milestones).find(m => m.id === msArg)
      if (msArg === 'side') {
        if (c.milestone !== 'side') notes.push('called this a side quest: it moves no milestone')
        c.milestone = 'side'
      } else if (found) {
        if (c.milestone !== msArg) notes.push(`linked the quest to the milestone **${found.name}**`)
        c.milestone = msArg
      } else {
        warnings.push(`There's no milestone ${msArg} on the campaign map. Pass a milestone id from the map, or "side".`)
      }
    }
    // A quest heading to a milestone is the route there, rated by its DC: routes
    // on the map stay unscouted until a quest takes one.
    if ((msArg || typeof a.questDc === 'number' || quest) && c.quest && c.questDc && c.milestone && c.milestone !== 'side') {
      const map = await read($, campaignMap)
      if (milestoneOf(map, c.milestone)) {
        const route: Route = { name: cut(c.quest, 80), note: 'the quest underway', chosen: true, dc: c.questDc, mod: 0, modifiers: [], edge: 'none', odds: oddsOf(c.questDc, 0, 'none') }
        await update($, campaignMap, m =>
          m
            ? {
                ...m,
                arcs: m.arcs.map(x => ({
                  ...x,
                  milestones: x.milestones.map(y =>
                    y.id === c.milestone ? { ...y, routes: [route, ...y.routes.filter(r => r.name !== route.name).map(r => ({ ...r, chosen: false }))].slice(0, 4) } : y,
                  ),
                })),
              }
            : m,
        )
      }
    }
    // The player's word lets the DM touch the code for this stage; a new stage ends it.
    const handsOn = str(a.dmEdits, 300)
    if (handsOn) {
      c.dmEdits = { reason: handsOn, stage: c.stage }
      notes.push(`⚖ the player let the DM edit the code itself at the ${STAGES.find(s => s.id === c.stage)?.name ?? c.stage}: “${handsOn}”`)
    } else if (c.dmEdits && c.dmEdits.stage !== c.stage) c.dmEdits = null
    const note = str(a.note, 400)
    if (note) notes.push(note)

    const scored: CalRecord[] = []
    if (Array.isArray(a.roomResults)) {
      const now = await $.clock.now()
      for (const x of a.roomResults) {
        if (typeof x !== 'object' || x === null) continue
        const rec = x as Record<string, unknown>
        const id = str(rec.id, 20)
        const room = c.rooms.find(r => r.id === id)
        if (!room) {
          warnings.push(`There's no room ${id || '(blank)'} in the plan to score.`)
          continue
        }
        if (c.resolved.includes(id)) continue
        const cleared = rec.cleared === true
        const fighter = c.readiness?.rooms.find(r => r.id === id)
        const reading = c.readings.find(r => r.id === id)
        const first = (c.crawl?.started ?? []).find(x => x.id === id)
        scored.push({
          quest: c.quest,
          room: room.name,
          cleared,
          wizard: room.odds,
          ...(fighter ? { fighter: fighter.confidence } : {}),
          ...(reading ? { ball: reading.chance, seer: reading.seer } : {}),
          dc: room.dc,
          ...(first?.model ? { builtBy: `${first.model} ${first.effort ?? ''}`.trim() } : {}),
          at: now,
        })
        c.resolved = [...c.resolved, id]
        notes.push(`scored **${room.name}**: ${cleared ? 'cleared on the first attempt' : 'needed a retreat'}`)
      }
      if (scored.length > 0) {
        await update($, progress, p => ({ ...p, calibration: [...(p.calibration ?? []), ...scored].slice(-1000) }))
        await appendCalibration($, scored)
        const rates = builtByRates((await read($, progress)).calibration ?? [])
        if (rates) notes.push(`rooms cleared on the first attempt, by who built them: ${rates}`)
      }
    }

    await update($, campaign, () => c)
    openPane($)
    for (const n of notes) await log($, actor, 'campaign', n)
    if (notes.length === 0) await persist($)

    // A write answers with what changed; the whole table comes back on a read.
    const wrote = UPDATE_FIELDS.some(k => a[k] !== undefined)
    if (wrote) {
      const short = [
        notes.length ? `Recorded: ${notes.join('; ')}.` : 'Nothing changed.',
        `Quest: ${c.quest || '(none yet)'} · Stage: ${STAGES.find(s => s.id === c.stage)?.name}${c.questDc ? ` · DC ${c.questDc}` : ''}${c.milestone ? ` · ${c.milestone === 'side' ? 'side quest' : `milestone ${c.milestone}`}` : ''}`,
        ...(asking ? [asking] : []),
        ...warnings.map(w => `Warning: ${w}`),
      ]
      return { result: short.join('\n') }
    }
    const hidden = c.fog.filter(t => t.status === 'hidden').length
    const text = [
      `Quest: ${c.quest || '(none yet)'} · Stage: ${STAGES.find(s => s.id === c.stage)?.name}`,
      c.winCondition ? `Win when: ${c.winCondition}` : 'No win condition yet: set one in the tavern.',
      `Party: ${c.party.map(p => `${p.cls}${p.buffs.length ? ` [${p.buffs.join(', ')}]` : ''}`).join(', ') || '(none)'}`,
      `Fog: ${hidden} hidden, ${c.fog.filter(t => t.status === 'confirmed').length} confirmed, ${c.fog.filter(t => t.status === 'wrong').length} wrong`,
      `Save point: ${c.savePoint || '(none)'} · Retreats: ${c.retreats}`,
      ...((c.enchantments ?? []).length > 0
        ? [`Enchantments on the Fighter's blade: ${c.enchantments.map(x => `${x.id} “${x.text}”${x.rooms.length ? ` (${x.rooms.join(', ')})` : ''}`).join('; ')}`]
        : []),
      `Oracle: ${c.oracleVisits} of ${ORACLE_VISITS} visits left`,
      `Crystal ball: ${jevReady() ? `Jev is set up (key from ${jev.token ? 'the plugin\'s options' : 'the token command'})` : 'the fallback seer (dungeons:crystal-ball) reads; Jev isn\'t set up'}`,
      `Milestone: ${c.milestone === 'side' ? 'side quest' : c.milestone || '(not linked yet: link it at the tavern door)'}`,
      `Party level ${lvl.level} (${lvl.title}), ${prog.xp} XP · quests up to DC ${lvl.maxDc}${c.questDc ? ` · this quest DC ${c.questDc}` : ''}`,
      ...(c.failedLoadouts.length > 0
        ? [`Loadouts that already failed this quest (equip differently): ${c.failedLoadouts.map(l => `[${l.join(', ') || 'no buffs'}]`).join(' ')}`]
        : []),
      ...warnings.map(w => `Warning: ${w}`),
    ].join('\n')

    return { result: text }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- quest_result: XP, levels and attunement ----------------------------

  on('tool.run', { tool: 'mcp__dungeons__quest_result' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) {
      return { result: 'There is no quest on the table. Start one in the tavern with campaign_update.' }
    }
    if (c.completed) {
      return { result: `The XP for "${c.quest}" was already claimed. Start the next quest in the tavern.` }
    }
    const won = a.outcome === 'victory'
    const dc = c.questDc || 10
    const retro = str(a.retro, 600)
    const blockers = clampInt(a.blockersCaught, 0, 20, 0)
    const merged = a.merged === true
    const xp = won ? victoryXp(dc, blockers, merged) : defeatXp(dc, retro)
    // The creed is credited with the buffs: an oath that keeps failing shows up flagged at the Round Table.
    const creedSkills = (await creedNow($)).filter(o => c.party.some(m => binds(o, m.cls))).map(o => o.name)
    const loadout = [...new Set([...c.party.flatMap(m => m.buffs), ...creedSkills])]

    const before = await read($, progress)
    const fromLevel = levelOf(before.xp)
    const skills = recordSkills(before.skills, loadout, won)
    const newlyAttuned = skills
      .filter(sk => skillState(sk) === 'attuned' && !before.skills.some(b => b.name === sk.name && skillState(b) === 'attuned'))
      .map(sk => sk.name)
    const rankedUp = skills
      .filter(sk => (sk.rank ?? 0) > (before.skills.find(b => b.name === sk.name)?.rank ?? 0))
      .map(sk => `${sk.name} ${rankLabel(sk)}`)
    const newlyFlagged = skills
      .filter(sk => skillState(sk) === 'flagged' && !before.skills.some(b => b.name === sk.name && skillState(b) === 'flagged'))
      .map(sk => sk.name)
    const totalXp = before.xp + xp
    const toLevel = levelOf(totalXp)
    const leveled = toLevel.level > fromLevel.level

    const members = [...new Set(c.party.map(m => sheetKeyOf(m.cls)))]
    await update($, progress, p => ({
      ...members.reduce((acc, k) => bump(acc, k, { quests: 1, victories: won ? 1 : 0 }), p),
      xp: totalXp,
      skills,
      history: [...p.history, { quest: c.quest, dc, outcome: won ? 'victory' : 'defeat', xp, loadout, retro, milestone: c.milestone, ...tagged() } as const].slice(-30),
      levelUp: leveled ? toLevel.level : p.levelUp,
    }))
    await update($, campaign, cur =>
      cur
        ? {
            ...cur,
            completed: won,
            stage: (won ? 'town' : 'scout') as Stage,
            party: cur.party.map(m => ({ ...m, buffs: [] })),
            // Enchantments end with the quest; a defeat keeps them for the next attempt.
            enchantments: won ? [] : cur.enchantments,
            // A won quest's loadout waits in the armory for the Court, until the PR merges.
            armory: won && !merged ? { party: cur.party.map(m => ({ ...m, buffs: [...m.buffs] })), enchantments: [...cur.enchantments] } : null,
            failedLoadouts: won ? cur.failedLoadouts : [...cur.failedLoadouts, loadout],
          }
        : cur,
    )
    // Won and merged: the milestone waits on the player's word. Won with the PR
    // still open: the plugin asks when it sees the merge.
    const map = await read($, campaignMap)
    const ms = won && c.milestone && c.milestone !== 'side' ? milestoneOf(map, c.milestone) : undefined
    const waiting = !!ms && ms.status !== 'reached' && merged
    if (waiting && ms) await update($, campaign, cur => (cur ? { ...cur, ask: ms.id } : cur))
    if (!won) await update($, paths, () => [])
    openPane($)

    const how = won
      ? `won **${c.quest}** (DC ${dc}${blockers ? `, ${blockers} blockers caught` : ''}${merged ? ', merged' : ''})`
      : `lost an attempt at **${c.quest}**${retro.length >= RETRO_MIN ? ' and wrote the retro' : ' with no retro'}`
    await log($, 'Party', 'xp', `${how}: +${xp} XP (${totalXp} total)`)
    if (leveled) {
      await log($, 'Party', 'xp', `reached **level ${toLevel.level}, ${toLevel.title}**. Unlocked: ${LEVELS.filter(l => l.level > fromLevel.level && l.level <= toLevel.level).map(l => l.note).join('; ')}`)
      $.ui.toast(`Level up! The party is level ${toLevel.level}, ${toLevel.title}.`)
    }
    for (const name of newlyAttuned) await log($, 'Party', 'xp', `attuned **${name}**: proven on ${skills.find(sk => sk.name === name)?.wins} quests`)
    for (const name of newlyFlagged) await log($, 'Party', 'xp', `flagged **${name}** for a rework at the crossroads`)
    for (const r of rankedUp) await log($, 'Forge', 'forge', `tempered **${r}**: the reforged skill proved itself`)

    const next = nextLevelOf(totalXp)
    const lines = [
      `${won ? 'Victory' : 'Defeat'}: +${xp} XP. The party has ${totalXp} XP and is level ${toLevel.level} (${toLevel.title}).`,
      next ? `${next.xp - totalXp} XP to level ${next.level}, which unlocks ${next.note}.` : 'The party is at the highest level.',
      ...(leveled ? [`LEVEL UP. Unlocked: ${LEVELS.filter(l => l.level > fromLevel.level && l.level <= toLevel.level).map(l => l.note).join('; ')}. Tell the player.`] : []),
      ...(newlyAttuned.length ? [`Attuned (trusted on harder terrain): ${newlyAttuned.join(', ')}.`] : []),
      ...(rankedUp.length ? [`Tempered by the forge: ${rankedUp.join(', ')}.`] : []),
      ...(newlyFlagged.length ? [`Flagged for rework (failing more than winning): ${newlyFlagged.join(', ')}.`] : []),
      won
        ? !ms
          ? 'Buffs have expired. The quest is complete. It was a side quest: it moved no milestone.'
          : ms.status === 'reached'
            ? `Buffs have expired. The quest is complete. ${ms.name} was already reached.`
            : waiting
              ? `Buffs have expired. The quest is complete. ${askLine(map, ms.id)}`
              : `Buffs have expired. The quest is complete. ${ms.name} waits for the merge: when the plugin sees the PR merge, it asks the player whether the milestone is reached.${c.pr ? '' : ' No PR is known for this quest yet: it is picked up when gh pr create runs, or name it with court pr.'}`
        : retro.length >= RETRO_MIN
          ? `The party is back at the crossroads. Re-equip with a different loadout than [${loadout.join(', ') || 'no buffs'}], re-scout and try again, or split the quest.`
          : `No XP without a retro of at least ${RETRO_MIN} characters. Write what was learned and what to equip differently, then the party goes back to the crossroads.`,
      'Next: hold the Round Table (dungeons:round-table).',
    ]
    if (won) await pushShare($)
    return { result: lines.join('\n') }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- Found loot, Identify, the Forge and the Round Table ----------------

  on('tool.run', { tool: 'mcp__dungeons__found_loot' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const name = str(a.name, 80)
    if (!name) return { result: 'Name the skill.' }
    const source = a.source === 'guild' ? 'guild' : 'merchant'
    const path = str(a.path, 300)
    const fingerprint = path ? await fingerprintOf($, path) : ''
    const status = source === 'guild' ? 'identified' : 'unidentified'
    await update($, progress, p => ({
      ...p,
      skills: upsertSkill(p.skills, name, {
        source,
        origin: str(a.origin, 200),
        pin: str(a.pin, 80),
        path,
        fingerprint,
        status,
        verdict: source === 'guild' ? 'Vouched for by the guild.' : '',
      }),
    }))
    openPane($)
    await log(
      $,
      'Party',
      'loot',
      source === 'guild'
        ? `took **${name}** from the guild hall (${str(a.origin, 200)})`
        : `found **${name}** at a merchant (${str(a.origin, 200)}${a.pin ? ` @ ${str(a.pin, 80)}` : ''}). It is unidentified.`,
    )
    const lines = [
      source === 'guild'
        ? `${name} is identified: the guild vouches for it. It starts as proving in the Vault.`
        : `${name} is unidentified and can't be equipped yet. Dispatch dungeons:paladin to identify it (dungeons:identify has the checklist), then record the verdict with the identify tool.`,
      path && !fingerprint ? `Warning: couldn't read ${path}, so it isn't fingerprinted. Pass the path of its SKILL.md in this project.` : '',
      !path ? 'Warning: no path given, so a later change to the file won\'t be noticed. Pass the path of its SKILL.md.' : '',
    ].filter(Boolean)
    return { result: lines.join('\n') }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__identify' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const name = str(a.name, 80)
    const prog = await read($, progress)
    const sk = prog.skills.find(s => s.name === name)
    if (!sk || !sk.source || sk.source === 'own') {
      return { result: `${name} isn't found loot. Register it with found_loot first, or equip it as one of your own.` }
    }
    const cursed = a.verdict === 'cursed'
    const findings = str(a.findings, 500)
    const fingerprint = sk.path ? await fingerprintOf($, sk.path) : ''
    await update($, progress, p => ({
      ...p,
      skills: upsertSkill(p.skills, name, {
        status: cursed ? 'cursed' : 'identified',
        verdict: findings,
        fingerprint: fingerprint || sk.fingerprint || '',
      }),
    }))
    openPane($)
    await log($, 'Paladin', 'loot', cursed ? `found **${name}** cursed: ${findings}` : `identified **${name}**: ${findings}`)
    if (cursed) $.ui.toast(`${name} is cursed. The party won't equip it.`)
    return {
      result: cursed
        ? `${name} is cursed and will be refused at the muster. Tell the player what the Paladin found.`
        : `${name} is identified${fingerprint ? ` and fingerprinted (${fingerprint})` : ''}. It can be equipped, and starts as proving in the Vault.`,
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__forge' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const prog = await read($, progress)
    const id = str(a.commission, 10).toLowerCase()
    const open = (prog.commissions ?? []).filter(x => x.status === 'open')
    const cm = (prog.commissions ?? []).find(x => x.id === id)
    if (!cm) {
      return {
        result: open.length
          ? `Forging is the Artificer's work on a commission. Open commissions: ${open.map(x => `${x.id} ${x.skill}`).join(', ')}. Name one.`
          : 'Forging is the Artificer\'s work on a commission, and none is open. A skill change starts at the Round Table: the party names the need and why, the player approves, and the Artificer crafts it.',
      }
    }
    if (cm.status !== 'open') return { result: `Commission ${cm.id} is already ${cm.status}.` }
    const withdraw = str(a.withdraw, 300)
    if (withdraw) {
      await update($, progress, p => ({ ...p, commissions: (p.commissions ?? []).map(x => (x.id === cm.id ? { ...x, status: 'withdrawn' as const, note: withdraw } : x)) }))
      await log($, 'Forge', 'forge', `commission ${cm.id} (${cm.skill}) withdrawn: ${withdraw}`)
      return { result: `Commission ${cm.id} is withdrawn.` }
    }
    const name = str(a.name, 80) || cm.skill
    const change = str(a.change, 300)
    if (!change) return { result: 'Say what changed in the skill, in a line or two.' }
    if (name !== cm.skill) return { result: `Commission ${cm.id} is for ${cm.skill}, not ${name}. Forge each skill on its own commission.` }
    const trial = a.trial === 'passed' || a.trial === 'skipped' ? a.trial : ''
    const skipReason = str(a.skipReason, 300)
    if (!trial) return { result: `Every forge is tried before it's recorded: a fresh agent loads ${name} on the Artificer's scenario. Pass trial "passed" once it did what the commission needs. A failed trial goes back to the Artificer (${cm.rounds} of ${WORKSHOP.rounds} visits used).` }
    if (trial === 'skipped' && !skipReason) return { result: 'Only the player skips the trial. Pass their reason in skipReason.' }
    const trialNote = str(a.trialNote, 300)
    const trialModel = a.trialModel === 'sonnet' || a.trialModel === 'opus' || a.trialModel === 'haiku' ? a.trialModel : ''
    const sk = prog.skills.find(s => s.name === name) ?? { name, quests: 0, wins: 0, fails: 0 }
    if (sk.status === 'cursed') return { result: `${name} is cursed. Don't reforge a cursed item: remove it and find another.` }
    const path = str(a.path, 300) || sk.path || ''
    const isLoot = sk.source !== undefined && sk.source !== 'own'
    const fingerprint = isLoot && path ? await fingerprintOf($, path) : sk.fingerprint
    await update($, progress, p => ({
      ...p,
      skills: upsertSkill(p.skills, name, {
        tempering: true,
        forgedWins: sk.wins,
        forgedFails: sk.fails,
        forges: [...(sk.forges ?? []), change].slice(-8),
        ...(isLoot ? { path, fingerprint, origin: `${sk.origin ?? ''} (forked)`.trim() } : {}),
      }),
      roundTables: p.roundTables.map(t => ({
        ...t,
        proposals: t.proposals.map(pr => (pr.commission === cm.id || (!pr.commission && pr.skill === name && pr.status === 'approved') ? { ...pr, status: 'forged' as const } : pr)),
      })),
      commissions: (p.commissions ?? []).map(x => (x.id === cm.id ? { ...x, status: 'forged' as const, note: change } : x)),
    }))
    openPane($)
    await log($, 'Artificer', 'forge', `${cm.isNew ? 'crafted' : 'reforged'} **${name}** on commission ${cm.id}: ${change} (trial ${trial === 'passed' ? `passed${trialModel ? ` on ${trialModel}` : ''}${trialNote ? `: ${trialNote}` : ''}` : `skipped on the player's word: ${skipReason}`})`)
    return {
      result: `${name} is ${cm.isNew ? 'crafted' : 'reforged'} and tempering. It earns its next rank on its next won quest${isLoot ? ', and is now your own fork of the found item' : ''}. Commission ${cm.id} is done.`,
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__round_table' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    const seats: Seat[] = (Array.isArray(a.seats) ? a.seats : [])
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .map(x => {
        const worked = str(x.worked, 300)
        return { seat: titleCase(classKey(str(x.seat, 40) || 'Seat')), says: str(x.says, 300), ...(worked ? { worked } : {}) }
      })
      .filter(x => x.says || x.worked)
      .slice(0, 12)
    const proposals: Proposal[] = (Array.isArray(a.proposals) ? a.proposals : [])
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .map(x => {
        const why = str(x.why, WORKSHOP.why)
        const evidence = str(x.evidence, WORKSHOP.evidence)
        const doneWhen = str(x.doneWhen, WORKSHOP.doneWhen)
        return {
          skill: str(x.skill, 80),
          change: str(x.change, 300),
          status: (x.status === 'approved' ? 'approved' : x.status === 'declined' ? 'declined' : 'proposed') as Proposal['status'],
          ...(why ? { why } : {}),
          ...(evidence ? { evidence } : {}),
          ...(doneWhen ? { doneWhen } : {}),
          ...(x.isNew === true ? { isNew: true } : {}),
        }
      })
      .filter(x => x.skill && x.change)
      .slice(0, 12)
    const prog = await read($, progress)
    const last = prog.history.at(-1)
    const opening = str(a.opening, 500)
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .slice(0, 6)
      .join('\n')
    const quest = c?.quest ?? last?.quest ?? ''
    // Every approved proposal becomes a commission for the Artificer.
    const { proposals: numbered, added } = commissionsFrom(proposals, prog.commissions ?? [], quest, Date.now())
    const table: RoundTable = {
      quest,
      outcome: last?.outcome ?? 'in progress',
      ...(opening ? { opening } : {}),
      seats,
      proposals: numbered,
    }
    await update($, progress, p => ({ ...p, roundTables: [...p.roundTables, table].slice(-10), commissions: [...(p.commissions ?? []), ...added].slice(-30) }))
    openPane($)
    await log($, 'Round Table', 'table', `convened after **${table.quest || 'the quest'}** (${table.outcome})`)
    if (opening) await log($, 'Bard', 'table', `raised a glass to open the Round Table:\n> ${opening.split('\n').join('\n> ')}`)
    for (const s of seats) {
      if (s.worked) await log($, s.seat, 'table', `at the Round Table, what worked: “${s.worked}”`)
      if (s.says) await log($, s.seat, 'table', `at the Round Table, what hurt: “${s.says}”`)
    }
    for (const pr of numbered) await log($, 'Round Table', 'table', `${pr.status}${pr.commission ? ` as commission ${pr.commission}` : ''}: ${pr.skill}, ${pr.change}${pr.why ? ` (why: ${pr.why})` : ''}`)
    const approved = numbered.filter(p => p.status === 'approved')
    const open = proposals.filter(p => p.status === 'proposed')
    return {
      result: [
        `The Round Table is recorded: ${seats.length} seats spoke, ${proposals.length} changes proposed.`,
        opening ? '' : 'No opening this time: the Bard opens the next one with a limerick toasting the quest\'s best moment.',
        seats.some(x => !x.worked) ? `Seats with nothing that worked: ${seats.filter(x => !x.worked).map(x => x.seat).join(', ')}. Every seat names one win, even on a lost quest.` : '',
        open.length ? `Put these to the player for a yes or no: ${open.map(p => `${p.skill} (${p.change})`).join('; ')}.` : '',
        approved.length
          ? `Commissioned for the Artificer: ${approved.map(p => `${p.commission} ${p.skill}`).join(', ')}. Go to the forge (dungeons:reforge): dispatch dungeons:artificer with the commission id. Don't edit the skills yourself.`
          : '',
        added.some(x => !x.why || !x.doneWhen) ? `Commissions missing why or done-when: ${added.filter(x => !x.why || !x.doneWhen).map(x => x.id).join(', ')}. The Artificer crafts better from the reason and the test: ask the player for them.` : '',
        // A won quest's conversation is spent: the next quest starts cheaper in a fresh one.
        c?.completed
          ? 'Once the forge and the Court are done, suggest the player run /clear before the next quest: the plugin keeps the table, the party and the ledger, and a fresh conversation costs far less on every turn.'
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The ready check: the Wizard plans, the Fighter answers -------------

  on('tool.run', { tool: 'mcp__dungeons__plan_rooms' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) return { result: 'There is no quest on the table. Start one in the tavern first.' }
    if (circleNeeded(c)) {
      await log($, 'Wizard', 'campaign', `was held at the spellbook: a DC ${c.questDc} quest needs the Circle's ruling before rooms are planned`)
      return {
        result: c.circle && !c.circle.skipped
          ? `The Circle is still sitting (${c.circle.plans.length} of ${c.circle.size} plans in${c.circle.plans.length >= 2 ? ', waiting for the Archmage' : ''}). Rooms are planned once the Archmage rules.`
          : `This quest is DC ${c.questDc}: at DC ${CIRCLE.minDc} and up, the Circle of Wizards plans it before rooms are recorded. Convene it (circle, action "convene"), or skip it only with the player's reason (circle, action "skip"). No rooms were recorded.`,
      }
    }
    const load = await loadoutOf($)
    const rooms: PlannedRoom[] = (Array.isArray(a.rooms) ? a.rooms : [])
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .slice(0, 12)
      .map((x, i) => {
        const modifiers = modsOf(x.modifiers)
        const mod = sumMods(modifiers, load)
        const dc = clampInt(x.dc, 1, 30, 10)
        const edge = edgeOf(x.edge)
        return { id: str(x.id, 20) || `r${i + 1}`, name: str(x.name, 120) || `Room ${i + 1}`, dc, mod, odds: oddsOf(dc, mod, edge), modifiers, edge }
      })
    await update($, campaign, cur => (cur ? { ...cur, rooms, readiness: null, readings: [] } : cur))
    openPane($)
    await log($, 'Wizard', 'campaign', `planned ${rooms.length} rooms: ${rooms.map(r => `${r.id} ${r.name} (${pct(r.odds)})`).join(', ')}`)
    return {
      result: [
        `${rooms.length} rooms planned. The last ready check and crystal ball readings are cleared.`,
        'Next: look into the crystal ball (gaze, with each room\'s spec and none of these odds), then the ready check: dispatch dungeons:fighter with the spec and its buffs, but not these odds, and have it call ready_check.',
      ].join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__ready_check' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) return { result: 'There is no quest on the table.' }
    const override = str(a.override, 300)
    if (override && !Array.isArray(a.rooms)) {
      const prior = c.readiness ?? { rooms: [], ready: false, override: '' }
      await update($, campaign, cur => (cur ? { ...cur, readiness: { ...prior, ready: true, override } } : cur))
      await log($, 'Player', 'campaign', `waved the party through the ready check: ${override}`)
      return { result: `The player waved the party through: ${override}. The crawl can start, and the ledger records the override.` }
    }
    if (c.rooms.length === 0) {
      return { result: 'No rooms are planned. Have the Wizard record them with plan_rooms first.' }
    }
    const prog = await read($, progress)
    const lvl = levelOf(prog.xp)
    const fighter = c.party.find(m => m.cls.toLowerCase() === 'fighter')
    const carried = new Set([...(fighter?.buffs ?? []), ...creedFor('fighter', creedOf(prog.creed, creedEverywhere)).map(o => o.name)])
    const slots = slotsFor('fighter', lvl.level)
    const answers = (Array.isArray(a.rooms) ? a.rooms : []).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    const enchantments = c.enchantments ?? []
    const clarity = clarityOf(prog.calibration ?? [])
    const planQuest = c.questKind === 'plan'
    const checked: ReadyRoom[] = c.rooms.map(room => {
      const ans = answers.find(x => str(x.id, 20) === room.id)
      const cast = enchantmentsOn(enchantments, room.id).map(x => x.id)
      if (!ans) {
        return { id: room.id, name: room.name, wizardOdds: room.odds, confidence: 0, needs: [], missing: [], verdict: 'replan', note: 'The Fighter gave no answer for this room.', enchantments: cast }
      }
      const confidence = clampInt(ans.confidence, 0, 100, 0) / 100
      const needs = Array.isArray(ans.needs) ? ans.needs.map(n => str(n, 60)).filter(Boolean).slice(0, 8) : []
      // A plan quest's rooms write and file the plan: the skills its tickets will
      // need are recorded for their own quests, not counted against slots now.
      const missing = planQuest ? [] : needs.filter(n => !carried.has(n))
      const gap = room.odds - confidence
      let verdict: ReadyRoom['verdict'] = 'ready'
      let why = str(ans.note, 200)
      if (!planQuest && needs.length > slots) {
        verdict = 'replan'
        why = `Needs ${needs.length} skills and the Fighter has ${slots} slots: split the room (recipe: too many buffs).${why ? ` ${why}` : ''}`
      } else if (confidence < 0.5 || gap > 0.2) {
        verdict = 'replan'
        why = `${gap > 0.2 ? `The Wizard rated it ${pct(room.odds)}, the Fighter ${pct(confidence)}. ` : ''}${why}`.trim()
      } else if (clarity.label === 'Clear' && (c.readings.find(r => r.id === room.id)?.chance ?? 1) < CLEAR_VETO) {
        verdict = 'replan'
        why = `The crystal ball, proven on ${clarity.read} rooms, reads ${pct(c.readings.find(r => r.id === room.id)?.chance ?? 0)}.${why ? ` ${why}` : ''}`
      } else if (missing.length > 0) {
        verdict = 'needs-buff'
      }
      return { id: room.id, name: room.name, wizardOdds: room.odds, confidence, needs, missing, verdict, note: why, enchantments: cast }
    })
    const ready = checked.every(r => r.verdict === 'ready')
    await update($, campaign, cur => (cur ? { ...cur, readiness: { rooms: checked, ready, override: '' } } : cur))
    openPane($)
    const counts = {
      ready: checked.filter(r => r.verdict === 'ready').length,
      buff: checked.filter(r => r.verdict === 'needs-buff').length,
      replan: checked.filter(r => r.verdict === 'replan').length,
    }
    await log(
      $,
      'Fighter',
      'campaign',
      `took the ready check: ${counts.ready} ready, ${counts.buff} need a buff, ${counts.replan} need a re-plan${ready ? '. The party is ready.' : ''}`,
    )
    for (const r of checked.filter(x => x.verdict !== 'ready')) {
      await log($, 'Fighter', 'campaign', `${r.verdict === 'needs-buff' ? 'needs' : 'sent back'} **${r.name}**: ${r.verdict === 'needs-buff' ? r.missing.join(', ') : r.note}`)
    }
    const lines = [
      ready ? 'Ready check passed: every room is ready. The crawl can start.' : 'Ready check not passed. The crawl waits.',
      planQuest
        ? 'A plan quest: each room is judged as writing and filing its part of the plan. The skills a ticket will need are kept with it for its own quest, not counted against slots now.'
        : '',
      ...checked.map(r => {
        const gap = Math.round((r.wizardOdds - r.confidence) * 100)
        const ball = c.readings.find(x => x.id === r.id)
        const head = `${r.id} ${r.name}: Wizard ${pct(r.wizardOdds)}, Fighter ${pct(r.confidence)} (gap ${gap > 0 ? '+' : ''}${gap})${ball ? `, Ball ${pct(ball.chance)}` : ''}${r.enchantments.length ? ` ✦ ${r.enchantments.join(', ')}` : ''}`
        if (r.verdict === 'ready') return `${head} → ready`
        if (r.verdict === 'needs-buff') return `${head} → needs a buff: ${r.missing.join(', ')}. Grant it at the muster (campaign_update party) if a slot is free, or forge one (dungeons:forge-buff), then check this room again.`
        return `${head} → re-plan: ${r.note || 'the confidence is too low'}. Send it back to the Wizard to split or re-rate (plan_rooms), then check again.`
      }),
      ...(checked.some(r => r.verdict === 'replan' && !r.note.startsWith('Needs '))
        ? [
            enchantments.length < MAX_ENCHANTMENTS
              ? 'Before a re-plan, ask the player whether they know something that settles the low-confidence rooms. If they do, put it on the blade with enchant, and the Fighter answers again.'
              : '',
          ]
        : []),
    ].filter(Boolean)
    return { result: lines.join('\n') }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The crystal ball: a blind estimate from outside the party ----------

  on('tool.run', { tool: 'mcp__dungeons__gaze' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) return { result: 'There is no quest on the table. Start one in the tavern first.' }
    if (c.rooms.length === 0) return { result: 'No rooms are planned. The Wizard records them with plan_rooms, then the ball reads them.' }
    const planned = new Set(c.rooms.map(r => r.id))
    const objs = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    let readings: Reading[]
    const given = objs(a.readings)
    if (given.length > 0) {
      const seer = str(a.seer, 30) || 'Sonnet'
      readings = given
        .map(x => ({ id: str(x.id, 20), chance: clampInt(x.chance, 0, 100, 50) / 100, seer, why: str(x.why, 160) }))
        .filter(r => planned.has(r.id))
    } else {
      const rooms = objs(a.rooms)
        .map(x => ({ id: str(x.id, 20), spec: str(x.spec, 4000) }))
        .filter(r => planned.has(r.id))
      if (rooms.length === 0) return { result: `Pass each planned room with its spec as rooms (${[...planned].join(', ')}), or the fallback seer's readings.` }
      const got = await askJev($, c, rooms)
      if (typeof got === 'string') {
        await log($, 'Crystal ball', 'turn', `stays dark: ${got}`)
        return {
          result: [
            `The ball stays dark: ${got}`,
            `Fall back: dispatch ${BALL_FALLBACK} with the quest, the win condition and each room's spec, and none of the Wizard's odds or the Fighter's confidence. It reads every room and calls gaze with its readings.`,
            c.questKind === 'plan' ? 'This is a plan quest: tell it each room is a planning step (drafting, reviewing or filing part of the plan), to be judged as that and not as building the tickets.' : '',
          ]
            .filter(Boolean)
            .join('\n'),
        }
      }
      readings = got
    }
    if (readings.length === 0) return { result: `None of those rooms are in the plan (${[...planned].join(', ')}).` }
    const merged = [...c.readings.filter(r => !readings.some(n => n.id === r.id)), ...readings]
    await update($, campaign, cur => (cur ? { ...cur, readings: merged } : cur))
    openPane($)
    const prog = await read($, progress)
    const clarity = clarityOf(prog.calibration ?? [])
    const seer = readings[0]?.seer ?? 'The ball'
    const nameOf = (id: string) => c.rooms.find(r => r.id === id)?.name ?? id
    await log($, 'Crystal ball', 'turn', `${seer} reads ${readings.map(r => `${nameOf(r.id)} ${pct(r.chance)}`).join(', ')}`)
    return {
      result: [
        `The crystal ball (${seer}; ${clarity.label}, ${clarity.read} rooms scored so far) reads:`,
        ...readings.map(r => {
          const room = c.rooms.find(x => x.id === r.id)
          const gap = room ? Math.round((room.odds - r.chance) * 100) : 0
          return `${r.id} ${nameOf(r.id)}: ball ${pct(r.chance)}, Wizard ${room ? pct(room.odds) : '–'}${Math.abs(gap) >= 25 ? ' · a wide gap: worth a Hermit question or a scout before the crawl' : ''}${r.why ? ` · ${r.why}` : ''}`
        }),
        clarity.label === 'Clear'
          ? `The ball is clear: proven on ${clarity.read} rooms and better calibrated than the party. A room it reads below ${pct(CLEAR_VETO)} goes back for a re-plan at the ready check.`
          : 'The ball is advisory until its track record proves it. Show the player the gaps, and score every played room with campaign_update roomResults.',
      ].join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- Keys and mini bosses: what the party carries forward, and what's still standing --

  on('tool.run', { tool: 'mcp__dungeons__keyring' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const map = await read($, campaignMap)
    const prog = await read($, progress)
    const keys = prog.keys ?? []
    const msName = (id: string) => map?.arcs.flatMap(x => x.milestones).find(m => m.id === id)?.name ?? id
    const ring = () => {
      const held = (prog.keys ?? keys).filter(k => k.status === 'held' && inThisCampaign(k))
      return held.length ? held.map(k => `${k.id} 🗝 ${k.name} (+${k.bonus}): opens ${k.opens.map(msName).join(', ')}`).join('\n') : 'The keyring is empty.'
    }
    const drop = str(a.drop, 20)
    if (drop) {
      const k = keys.find(x => x.id === drop)
      if (!k) return { result: `No key ${drop}.\n${ring()}` }
      await update($, progress, p => ({ ...p, keys: (p.keys ?? []).filter(x => x.id !== drop) }))
      await log($, 'Party', 'map', `dropped the key **${k.name}**${str(a.reason, 200) ? `: ${str(a.reason, 200)}` : ''}`)
      return { result: `Dropped ${k.name}. The odds behind its doors no longer count it.` }
    }
    const name = str(a.name, 80)
    if (!name) return { result: ring() }
    if (!map) return { result: 'There is no campaign map yet: a key opens a milestone on it. Draw the map at the war table first.' }
    const all = new Map(map.arcs.flatMap(x => x.milestones).map(m => [m.id, m] as const))
    const asked = Array.isArray(a.opens) ? a.opens.map(x => str(x, 20)).filter(Boolean) : []
    const opens = asked.filter(id => all.has(id) && all.get(id)?.status !== 'reached')
    if (opens.length === 0) return { result: `A key has to open a milestone that's still ahead. The milestones ahead are: ${[...all.values()].filter(m => m.status !== 'reached').map(m => `${m.id} ${m.name}`).join(', ')}.` }
    const evidence = str(a.evidence, 200)
    if (!evidence) return { result: 'A key needs evidence: the commit, module, file or finding that makes it real. Nothing was forged.' }
    const c = await read($, campaign)
    let n = 1
    while (keys.some(k => k.id === `k${n}`)) n += 1
    const key: Key = { id: `k${n}`, name, finding: str(a.finding, 240), opens, bonus: clampInt(a.bonus, 1, 3, 1), evidence, quest: c?.quest ?? '', status: 'held', ...tagged() }
    await update($, progress, p => ({ ...p, keys: [...(p.keys ?? []), key] }))
    openPane($)
    await log($, 'Party', 'map', `forged the key **${name}** (+${key.bonus}): opens ${opens.map(msName).join(', ')}`)
    const skipped = asked.filter(id => !opens.includes(id))
    return {
      result: [
        `🗝 ${key.id} ${name} is on the keyring: +${key.bonus} on every road to ${opens.map(msName).join(', ')}, and on the rooms of a quest that moves one.`,
        skipped.length ? `Not doors ahead, so left off: ${skipped.join(', ')}.` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__mini_boss' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const map = await read($, campaignMap)
    const prog = await read($, progress)
    const bosses = prog.bosses ?? []
    const id = str(a.id, 20)
    const status: MiniBoss['status'] = a.status === 'defeated' ? 'defeated' : 'alive'
    const note = str(a.note, 200)
    const c = await read($, campaign)
    if (id) {
      const b = bosses.find(x => x.id === id)
      if (!b) return { result: `No mini boss ${id}. Standing: ${bosses.filter(x => x.status === 'alive').map(x => `${x.id} ${x.name}`).join(', ') || 'none'}.` }
      await update($, progress, p => ({ ...p, bosses: (p.bosses ?? []).map(x => (x.id === id ? { ...x, status, note: note || x.note, quest: status === 'defeated' ? c?.quest || x.quest : x.quest } : x)) }))
      openPane($)
      await log($, 'Party', 'map', status === 'defeated' ? `defeated the mini boss **${b.name}**${note ? `: ${note}` : ''}` : `found the mini boss **${b.name}** standing again${note ? `: ${note}` : ''}`)
      return { result: status === 'defeated' ? `☠ ${b.name} is beaten. The map marks it defeated.` : `☠ ${b.name} is standing again.` }
    }
    const msId = str(a.milestone, 20)
    const ms = map?.arcs.flatMap(x => x.milestones).find(m => m.id === msId)
    if (!ms) return { result: `There's no milestone ${msId || '(none given)'} on the map.` }
    const name = str(a.name, 80)
    if (!name) return { result: 'Name the mini boss: what the quest revealed, in a few words.' }
    let n = 1
    while (bosses.some(b => b.id === `b${n}`)) n += 1
    const bossLore = str(a.lore, 80)
    const boss: MiniBoss = { id: `b${n}`, milestone: ms.id, name, ...(bossLore ? { lore: bossLore } : {}), status, quest: c?.quest ?? '', note, ...tagged() }
    await update($, progress, p => ({ ...p, bosses: [...(p.bosses ?? []), boss] }))
    openPane($)
    await log($, 'Party', 'map', `${status === 'alive' ? 'revealed' : 'revealed and beat'} the mini boss **${name}** at ${ms.name}${note ? `: ${note}` : ''}`)
    return { result: `☠ ${boss.id} ${name} stands at ${ms.name}${status === 'defeated' ? ', already beaten' : ' until a quest beats it'}.` }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The short rest: a regroup between rooms ---------------------------------

  // --- Backups of the party's record --------------------------------------------

  on('tool.run', { tool: 'mcp__dungeons__backups' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const stored = (await $.store.get(backupKey())) as Backup[] | undefined
    const list: Backup[] = Array.isArray(stored) ? [...stored].reverse() : []
    const when = (t: number) => new Date(t).toISOString().replace('T', ' ').slice(0, 16)
    const line = (b: Backup, i: number) => `${i + 1}. ${when(b.at)} UTC: level ${levelOf(b.xp).level}, ${b.xp} XP, ${b.skills} skill record${b.skills === 1 ? '' : 's'}, ${b.creed} creed oath${b.creed === 1 ? '' : 's'}`
    const n = typeof a.restore === 'number' ? Math.floor(a.restore) : 0
    if (!n) {
      return { result: list.length ? ["The party's backups, newest first:", ...list.map(line), 'To put one back, ask the player, then pass restore with its number and their reason.'].join('\n') : 'No backups yet: one is taken the next time a session loads the party.' }
    }
    const snap = list[n - 1]
    if (!snap) return { result: `There's no backup ${n}. There are ${list.length}.` }
    const reason = str(a.reason, 300)
    if (!reason) return { result: "Only the player restores a backup: pass their reason." }
    if (!loaded) return { result: "The party's record couldn't be read at the start of this session. Start a new session, then restore." }
    const key = storeKey('progress')
    const now = await read($, progress)
    const value: Progress = Object.assign(blankProgress(), snap.value as Progress, { calibration: now.calibration ?? [] })
    // Keep what's there now as a backup too, so a restore can itself be undone.
    await backupParty($, (await $.store.get(key)) ?? now)
    for (let attempt = 0; attempt < 5; attempt++) {
      const held = (await $.store.get(key, { isVersioned: true })) as { value: unknown; version: number }
      const res = await $.store.set(key, value, { ifVersion: held.version })
      if (res.isSet) break
    }
    base.set(key, value)
    await update($, progress, () => value)
    await log($, 'DM', 'campaign', `restored the party from the backup of ${when(snap.at)} UTC (level ${levelOf(snap.xp).level}, ${snap.xp} XP), on the player's word: ${reason}`)
    openPane($)
    return { result: `The party is restored to ${line(snap, n - 1).slice(3)}. Other sessions take it up on their next save. The record it replaced is kept as a backup.` }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- Quests in parallel: a slot per quest, one session each -----------------

  on('tool.run', { tool: 'mcp__dungeons__quests' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const label = (s: string) => s || 'q1'
    const want = str(a.take, 10).toLowerCase()
    const describe = async () => {
      const mine = await read($, campaign)
      const others = await underwayOf($)
      await update($, playing, p => ({ ...p, underway: others }))
      return [
        `This session plays ${label(slot)} in "${active}": ${mine && mine.quest && !mine.completed ? `${mine.quest} (${mine.stage})` : 'no quest yet'}.`,
        others.length ? 'Also in this campaign:' : 'No other quest is underway in this campaign.',
        ...others.map(q => `- ${label(q.slot)}: ${q.quest} (${q.stage}${q.milestone ? `, toward ${q.milestone}` : ''}), ${q.live ? 'another session is playing it' : 'parked: its session ended or went quiet'}`),
      ].join('\n')
    }
    if (!want) return { result: await describe() }
    const target = want === 'q1' ? '' : want
    if (!/^(q\d{1,3})?$/.test(target)) return { result: `"${want}" isn't a quest slot. Slots are q1, q2...` }
    if (target === slot) return { result: `This session already plays ${label(slot)}.` }
    if (!loaded) return { result: "The party's record couldn't be read at the start of this session, so switching quests would risk it. Start a new session." }
    const stored = (await $.store.get(tableKey('campaign', undefined, active, target))) as Partial<Campaign> | null | undefined
    const force = str(a.force, 200)
    if (heldElsewhere(stored) && !force) {
      return { result: `${label(target)} (${stored?.quest}) is being played in another session, saved in the last half hour. Two sessions on one quest would fight over its rooms. Take it only if the player says that session is gone: pass force with their reason.` }
    }
    const from = slot
    await persist($)
    await loadSlot($, target)
    await log($, 'DM', 'campaign', `takes up quest ${label(target)}${stored?.quest ? ` "${stored.quest}"` : ''} in this session (from ${label(from)})${force ? `, on the player's word: ${force}` : ''}`)
    await persist($)
    await writeLedgerFile($)
    openPane($)
    return { result: `${await describe()}\nIts ledger is ${questFile('ledger.md')}.` }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The creed: standing rules, every quest, no slot -----------------------

  on('tool.run', { tool: 'mcp__dungeons__creed' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const action = str(a.action, 10)
    const prog = await read($, progress)
    const own = prog.creed ?? []
    const show = (list: Oath[]) => list.map(o => `- ${o.name} (${whoLine(o)})${o.everywhere ? ': from your plugin options, for every party you lead' : o.why ? `: ${o.why}` : ''}`)
    if (!action) {
      const all = creedOf(own, creedEverywhere)
      return {
        result: all.length
          ? ["The party's creed. Each binds the classes named, on every quest, with no buff slot:", ...show(all)].join('\n')
          : "The party has sworn no creed. When the player names a standing rule (how the party writes, say) that should hold on every quest, swear it here instead of granting it as a buff.",
      }
    }
    const name = str(a.name, CREED.name)
    if (!name) return { result: 'Name the skill, by the name it loads with.' }
    if (action === 'swear') {
      const why = str(a.why, CREED.why)
      if (!why) return { result: "Only the player swears an oath. Pass their reason, in their words." }
      const rec = prog.skills.find(x => x.name === name)
      if (rec && !isEquippable(rec)) return { result: `${name} is ${rec.status ?? 'unidentified'} found loot and can't be sworn. Have the Paladin identify it first (dungeons:identify).` }
      if (own.length >= CREED.max && !own.some(o => o.name === name)) return { result: `A creed holds ${CREED.max} oaths. Past that it's a rulebook: forsake one first, or fold two skills into one.` }
      const classes = (Array.isArray(a.classes) ? a.classes : []).map(c => classKey(str(c, 40))).filter(Boolean)
      const oath: Oath = { name, classes: [...new Set(classes)], why, at: Date.now() }
      await update($, progress, p => ({ ...p, creed: [...(p.creed ?? []).filter(o => o.name !== name), oath] }))
      // A buff the creed now covers gives its slot back.
      await update($, campaign, c => (c ? { ...c, party: c.party.map(m => (binds(oath, m.cls) ? { ...m, buffs: m.buffs.filter(b => b !== name) } : m)) } : c))
      await log($, 'Player', 'campaign', `swore ${name} into the party's creed, binding ${whoLine(oath)}: ${why}`)
      await persist($)
      openPane($)
      return {
        result: [
          `${name} is sworn into the creed, binding ${whoLine(oath)} on every quest, with no buff slot.`,
          'Every agent it binds is told to load it before it starts. You keep it too, in whatever you write for the player or the repository.',
          creedEverywhere.some(o => o.name === name) ? 'It was already in the plugin\'s creed option, which binds every party; this party now swears it too.' : '',
        ]
          .filter(Boolean)
          .join('\n'),
      }
    }
    if (action === 'forsake') {
      const reason = str(a.reason, CREED.why)
      if (!own.some(o => o.name === name)) {
        return {
          result: creedEverywhere.some(o => o.name === name)
            ? `${name} is sworn in the plugin's creed option, for every party the player leads. Only the player can change it there, in the plugin's settings.`
            : `${name} isn't in the party's creed.`,
        }
      }
      if (!reason) return { result: "Only the player forsakes an oath. Pass their reason." }
      await update($, progress, p => ({ ...p, creed: (p.creed ?? []).filter(o => o.name !== name) }))
      await log($, 'Player', 'campaign', `forsook ${name} from the party's creed: ${reason}`)
      await persist($)
      return { result: `${name} is no longer in the party's creed. It can still be granted as a buff for one dungeon.` }
    }
    return { result: `Unknown action "${action}". Use swear or forsake, or no fields to read the creed.` }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- Campaigns: several in one repository, one party ------------------------

  on('tool.run', { tool: 'mcp__dungeons__campaigns' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const describe = async (name: string) => {
      const [c, m] = (await Promise.all([$.store.get(tableKey('campaign', undefined, name)), $.store.get(tableKey('map', undefined, name))])) as [Partial<Campaign> | null | undefined, Partial<CampaignMap> | null | undefined]
      const quest = c && c.quest && !c.completed ? `${c.quest} (${c.stage ?? 'tavern'})` : 'no quest underway'
      return `${name === active ? '▶ ' : '  '}${name}${m?.campaign ? `: ${m.campaign}` : ''} · ${quest}`
    }
    const wanted = str(a.name, 40).toLowerCase()
    if (!wanted) {
      const names = await campaignNames($)
      if (!names.includes(active)) names.push(active)
      const lines = await Promise.all(names.map(describe))
      return { result: [`This session plays "${active}". Campaigns in this repository:`, ...lines, 'Every campaign shares the party.'].join('\n') }
    }
    if (!CAMPAIGN_NAME.test(wanted)) return { result: `"${wanted}" can't name a campaign: use lowercase letters, digits and dashes, up to 31, such as "billing".` }
    if (wanted === active) return { result: `This session already plays "${active}".` }
    if (!loaded) return { result: 'The party\'s record couldn\'t be read at the start of this session, so switching campaigns would risk it. Start a new session.' }
    const from = active
    // Save the campaign being left, then take up the other one from the store.
    await persist($)
    const known = (await campaignNames($)).includes(wanted)
    const fromSlot = slot
    active = wanted
    slot = ''
    let stored: unknown[]
    try {
      stored = await Promise.all([
        $.store.get(tableKey('campaign')),
        $.store.get(tableKey('rolls')),
        $.store.get(tableKey('ledger')),
        $.store.get(tableKey('map')),
      ])
    } catch {
      active = from
      slot = fromSlot
      return { result: `The campaign "${wanted}" couldn't be read, so this session stays on "${from}".` }
    }
    const [c, r, l, mp] = scrub(stored)
    base.set(tableKey('campaign'), c ?? null)
    base.set(tableKey('rolls'), r ?? [])
    base.set(tableKey('ledger'), l ?? [])
    base.set(tableKey('map'), mp ?? null)
    await update($, campaign, () => (c && typeof c === 'object' ? { ...blankCampaign(), ...(c as Partial<Campaign>) } : null))
    await update($, rolls, () => (Array.isArray(r) ? (r as Roll[]) : []))
    const entries = Array.isArray(l) ? (l as LedgerEntry[]) : []
    await update($, ledger, () => entries)
    await update($, round, () => entries.reduce((n, x) => Math.max(n, x.round), 0))
    await update($, campaignMap, () => (mp && typeof mp === 'object' ? (mp as CampaignMap) : null))
    await update($, paths, () => [])
    await update($, mapFocus, () => null)
    const names = await campaignNames($)
    await update($, playing, p => ({ ...p, name: active, others: [...new Set([...names, from])].filter(n => n !== active), slot, session: me }))
    // Its first quest is being played in another session: this one takes a slot of its own.
    if (heldElsewhere(c as Partial<Campaign> | null)) await loadSlot($, await freeSlot($))
    else await update($, playing, p => ({ ...p, slot }))
    await log($, 'DM', 'campaign', known ? `takes up the campaign "${active}" (from "${from}")` : `starts the campaign "${active}" (from "${from}")`)
    await persist($)
    await writeLedgerFile($)
    openPane($)
    const lvl = levelOf((await read($, progress)).xp)
    return {
      result: [
        known ? `This session now plays "${active}": ${await describe(active)}.` : `This session now plays the new campaign "${active}". Its table is empty: draw its map at the war table, or start a quest in the tavern.`,
        `The party is the same: level ${lvl.level} (${lvl.title}). "${from}" is saved and waits where it was.`,
        `Its files are in ${campaignDir()}/.`,
      ].join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The Arcanum: how this is built elsewhere, and where it breaks, with sources --

  on('tool.run', { tool: 'mcp__dungeons__codex' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) return { result: 'There is no quest on the table. Start one in the tavern first.' }
    if (a.topic === undefined && a.blueprint === undefined) {
      return { result: c.codex ? codexBrief(c.codex) : 'There is no codex for this quest yet. Dispatch dungeons:arcanum to research one.' }
    }
    const codex = codexOf(a, Date.now())
    if (typeof codex === 'string') return { result: codex }
    await update($, campaign, x => (x ? { ...x, codex } : x))
    openPane($)
    const tiers = (['canon', 'field', 'hint'] as const).map(t => `${codex.sources.filter(s => s.tier === t).length} ${t}`).join(', ')
    await log($, 'Keeper', 'campaign', `📜 opens the Arcanum on ${codex.topic}: ${codex.pitfalls.length} pitfall${codex.pitfalls.length === 1 ? '' : 's'} from ${codex.sources.length} source${codex.sources.length === 1 ? '' : 's'} (${tiers})${codex.gaps ? `; not found: ${cut(codex.gaps, 120)}` : ''}`)
    try {
      await $.fs.write(inProject(questFile('codex.md')), `# The codex: ${codex.topic}\n\n${codexBrief(codex).split('\n').slice(2).join('\n')}\n`)
    } catch {
      // The codex lives on the table and in every brief; the file is a convenience.
    }
    return {
      result: [
        `The codex is recorded and written to ${questFile('codex.md')}. Every Wizard and the Archmage get it in their brief.`,
        `Show the player the blueprint and the pitfalls in a few lines, with the sources by tier${codex.sources.every(s => s.tier === 'hint') ? ', and say plainly that every source is a hint: nothing canon or field-tested backs this yet' : ''}.`,
        c.circle && !c.circle.ruling && !c.circle.skipped ? '' : `Then convene the Circle (circle, action "convene")${c.questDc >= CIRCLE.minDc ? '' : ' if the quest is risky, or have the Wizard scry the paths from the codex'}.`,
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The Circle of Wizards: blind plans, the failure trial, the Archmage's ruling --

  on('tool.run', { tool: 'mcp__dungeons__circle' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) return { result: 'There is no quest on the table. Start one in the tavern first.' }
    const action = str(a.action, 10)
    const ci = c.circle ?? null
    const save = async (circle: Circle, fog?: FogTile[]) => {
      await update($, campaign, x => (x ? { ...x, circle, ...(fog ? { fog } : {}) } : x))
      openPane($)
    }

    if (action === '') {
      if (!ci) return { result: `No Circle has sat for this quest.${c.questDc >= CIRCLE.minDc ? ` At DC ${c.questDc} it needs one before rooms are planned: convene it, or skip it with the player's reason.` : ''}` }
      if (ci.skipped) return { result: `The player chose to plan without the Circle: ${ci.skipped}` }
      return {
        result: [
          `The Circle: ${ci.size} seats (${ci.reason}), ${ci.seated} Wizard${ci.seated === 1 ? '' : 's'} sent in, ${ci.plans.length} plan${ci.plans.length === 1 ? '' : 's'} recorded.`,
          ci.ruling
            ? `The Archmage ruled (${ci.ruling.verdict}): ${ci.ruling.approach}${ci.ruling.open.length ? `\nOpen: ${ci.ruling.open.join(', ')}` : ''}`
            : ci.plans.length >= 2
              ? 'Waiting for the Archmage: dispatch dungeons:archmage.'
              : `Waiting for ${ci.size - ci.plans.length} more plan${ci.size - ci.plans.length === 1 ? '' : 's'}.`,
        ].join('\n'),
      }
    }

    if (action === 'convene') {
      if (!c.codex) {
        await log($, 'DM', 'campaign', 'went to convene the Circle, but the Arcanum hasn\'t been opened')
        return { result: 'The Circle plans from the codex, and there isn\'t one yet. Dispatch dungeons:arcanum: the Keeper researches how this is built elsewhere and where it breaks, and records the codex. Then convene.' }
      }
      const risky = a.risky === true
      const asked = typeof a.size === 'number'
      const size = asked ? clampInt(a.size, 2, CIRCLE.max, CIRCLE.base) : circleSize(c.questDc, risky)
      const reason = asked ? `${size} asked for` : `DC ${c.questDc || '?'}${risky ? ', marked risky' : ''}`
      await save({ size, reason, seated: 0, plans: [], ruling: null })
      await log($, 'DM', 'campaign', `🜂 convenes the Circle of Wizards: ${size} seats (${reason})`)
      return {
        result: [
          `The Circle sits with ${size} seats.`,
          `Dispatch dungeons:wizard ${size} times, in parallel, each with the same brief: the quest, the win condition, the fog tiles and the constraints. Give none of them another's plan. The plugin runs each on Sonnet and tells it its seat.`,
          'Each Wizard reads the code, plans, puts the plan through the failure trial and records it with circle (action "plan").',
          'When the plans are in, dispatch dungeons:archmage to rule on them. The plugin hands it every recorded plan.',
        ].join('\n'),
      }
    }

    if (action === 'plan') {
      if (!ci || ci.skipped) return { result: 'No Circle is sitting. The DM convenes it first (circle, action "convene").' }
      if (ci.ruling) return { result: 'The Archmage has already ruled. To plan again, the DM convenes a new Circle.' }
      const seat = clampInt(a.seat, 1, ci.size, Math.min(ci.plans.length + 1, ci.size))
      const approach = str(a.approach, CIRCLE.approach)
      const trial = trialOf(a.trial)
      if (!approach) return { result: 'The plan needs its approach: what it builds, in what order, and the key decision, in a few lines.' }
      if (trial.length < CIRCLE.trialMin) {
        return {
          result: `The failure trial needs at least ${CIRCLE.trialMin} ways the plan breaks at the end, each with what stops it (or an empty stop where nothing does). Walk the plan to its end and try a crash halfway, the same thing happening twice, two actors at once, a dependency failing, old data or a half-applied change, and the edges.`,
        }
      }
      const unsourced = citeProblem(trial, c.codex)
      if (unsourced) return { result: unsourced }
      const plans = [...ci.plans.filter(p => p.seat !== seat), { seat, approach, trial, at: Date.now() }].sort((x, y) => x.seat - y.seat)
      await save({ ...ci, plans })
      const open = gaps(trial).length
      await log($, 'Wizard', 'campaign', `🜂 seat ${seat} of ${ci.size} lays a plan: ${cut(approach.replace(/\s+/g, ' '), 140)} (trial: ${trial.length} ways it breaks${open ? `, ${open} with nothing stopping it` : ', each one stopped'})`)
      return { result: `Seat ${seat}'s plan is recorded for the Archmage. Report it to the DM in full. You won't see the other seats' plans, and they won't see yours.` }
    }

    if (action === 'ruling') {
      if (!ci || ci.skipped) return { result: 'No Circle is sitting, so there is nothing to rule on.' }
      if (ci.plans.length < 2) return { result: `The Archmage rules on at least two plans; ${ci.plans.length} of ${ci.size} are in. Wait for the other Wizards.` }
      const verdict = a.verdict === 'split' ? 'split' : 'agree'
      const approach = str(a.approach, CIRCLE.approach)
      const why = str(a.why, CIRCLE.why)
      const trial = trialOf(a.trial)
      if (!approach || !why) return { result: 'The ruling needs the approach it rules for and why, naming what decided it.' }
      if (trial.length < CIRCLE.trialMin) return { result: `The ruling needs the ruled plan's failure trial: at least ${CIRCLE.trialMin} ways it breaks and what stops each. The boss tests it after the crawl.` }
      const unsourced = citeProblem(trial, c.codex)
      if (unsourced) return { result: unsourced }
      const hinted = onHints(trial, c.codex)
      const asked = (Array.isArray(a.open) ? a.open : []).map(x => str(x, 200)).filter(Boolean)
      const unstopped = gaps(trial).map(t => `Nothing in the plan stops this yet: ${t.failure}`)
      const questions = [...asked, ...unstopped].slice(0, CIRCLE.open)
      if (verdict === 'split' && questions.length === 0) return { result: 'A split needs at least one open question: what the plans disagree on that the code can\'t settle. If the code settles it, the Circle agrees.' }
      const taken = new Set(c.fog.map(t => t.id))
      let n = 1
      const tiles: FogTile[] = questions.map(text => {
        while (taken.has(`c${n}`)) n++
        const id = `c${n}`
        taken.add(id)
        return { id, text, status: 'hidden' }
      })
      const ruling = { verdict, approach, why, trial: trial.filter(t => t.stop), open: tiles.map(t => t.id), at: Date.now() } as const
      await save({ ...ci, ruling: { ...ruling, trial: [...ruling.trial], open: [...ruling.open] } }, [...c.fog, ...tiles])
      const agreed = verdict === 'agree' && tiles.length === 0 && hinted.length === 0
      await log(
        $,
        'Archmage',
        'campaign',
        `🜂 rules for: ${cut(approach.replace(/\s+/g, ' '), 140)}. ${verdict === 'agree' ? `The Circle agrees (${ci.plans.length} of ${ci.size})` : 'The Circle splits'}${tiles.length ? `; open, as fog: ${tiles.map(t => `${t.id} ${cut(t.text, 80)}`).join('; ')}` : ''}`,
      )
      return {
        result: [
          `The ruling is recorded: ${verdict === 'agree' ? 'the Circle agrees' : 'the Circle splits'}. Read the player the approach, why, and anything open.`,
          agreed
            ? `With every plan in agreement and every trial line stopped by something better than a hint, the Wizard may rate the ruled path with the modifier "the Circle agreed" +${CIRCLE.agreeBonus}.`
            : verdict === 'agree' && tiles.length === 0
              ? `The Circle agrees, but ${hinted.length} stop${hinted.length === 1 ? ' rests' : 's rest'} only on a hint (${hinted.map(t => t.cite).join(', ')}): no agreement bonus until a scout backs ${hinted.length === 1 ? 'it' : 'them'} with code or a better source.`
              : '',
          tiles.length
            ? `Open questions are hidden fog tiles now (${tiles.map(t => t.id).join(', ')}). Before the paths are scried, send the scouts after them: the Rogue to spike our own code, the Ranger for docs and how outside systems behave, the Herald when only a person knows. A path resting on a tile still hidden rolls with disadvantage.`
            : '',
          'Then dispatch dungeons:wizard to lay out the paths with scry_paths: the ruled approach first, and any seat\'s approach the Archmage didn\'t rule out beside it. The ruled trial goes into the spec, and to the boss on its own.',
        ]
          .filter(Boolean)
          .join('\n'),
      }
    }

    if (action === 'skip') {
      const reason = str(a.reason, 300)
      if (!reason) return { result: 'Only the player skips the Circle, with their reason. Ask them, and pass it in their words.' }
      await save({ ...(ci ?? { size: 0, reason: '', seated: 0, plans: [], ruling: null }), skipped: reason })
      await log($, 'DM', 'campaign', `plans without the Circle, on the player's word: ${reason}`)
      return { result: 'The party plans without the Circle. The Wizard lays out the paths alone.' }
    }

    return { result: `Unknown action "${action}". Use convene, plan, ruling or skip, or no fields to see the Circle.` }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__short_rest' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (!c || c.rooms.length === 0) return { result: 'No rooms are planned, so there is nothing to rest from.' }
    const id = str(a.room, 20)
    const room = c.rooms.find(r => r.id === id)
    const cr = c.crawl ?? { started: [], finished: [], rested: [], handoffs: [] }
    if (!room) return { result: `No room ${id || '(none given)'}. Rooms: ${c.rooms.map(r => r.id).join(', ')}.` }
    if (!cr.started.some(x => x.id === id)) return { result: `No Fighter has been into ${id} yet: there is nothing to rest from.` }
    const handoff = str(a.handoff, 600)
    if (!handoff) return { result: 'The rest needs the Bard\'s handoff: what was built, the commit, what surprised, what the next room needs.' }
    await update($, campaign, x => (x ? { ...x, crawl: { ...cr, rested: [...new Set([...cr.rested, id])], handoffs: [...cr.handoffs.filter(h => h.room !== id), { room: id, text: handoff }].slice(-12) } } : x))
    openPane($)
    const n = c.rooms.indexOf(room) + 1
    await log($, 'Bard', 'campaign', `🔥 short rest after room ${n}, ${room.name}: ${handoff}`)
    const next = c.rooms.find(r => !c.resolved.includes(r.id) && r.id !== id)
    return {
      result: [
        `The party rests after ${id}. The next Fighter gets this handoff in its brief.`,
        `Show the player where things stand in a line: rooms cleared of ${c.rooms.length}, the last roll, anything surprising, and ask before going on if something looks off.`,
        next ? `Then send a fresh Fighter into ${next.id} ("${next.name}"), its brief starting with "Room: ${next.id}".` : 'Every room has been entered: when they are all cleared, go to the saving throws (dungeons:saves).',
      ].join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The Herald: questions for people, when the answer is in someone's head --

  on('tool.run', { tool: 'mcp__dungeons__court' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c0 = await read($, campaign)
    if (!c0 || !c0.quest) return { result: 'There is no quest on the table. The Court sits on the PR a quest opened.' }
    const c: Campaign = { ...c0 }
    const warnings: string[] = []
    const said: { actor: string; text: string }[] = []
    const prArg = str(a.pr, 300)
    if (prArg) {
      const pr = prOf(prArg, c.pr?.repo || (await repoSlug($)))
      if (!pr) warnings.push(`${prArg} isn't a PR: pass its URL or its number.`)
      else if (c.pr?.number !== pr.number || c.pr?.repo !== pr.repo) {
        c.pr = pr
        c.court = null
        said.push({ actor: 'DM', text: `named the quest's PR: #${pr.number}` })
      }
    }
    let court: Court = c.court ?? blankCourt()
    const known = (id: string) => court.comments.some(x => x.id === id)
    if (Array.isArray(a.rulings)) {
      const made: string[] = []
      for (const x of a.rulings) {
        if (typeof x !== 'object' || x === null) continue
        const r = x as Record<string, unknown>
        const id = str(r.id, 10)
        const verdict = VERDICTS.find(v => v === r.verdict)
        const why = str(r.why, 300)
        const cite = str(r.cite, 200)
        if (!known(id)) warnings.push(`There's no comment ${id || '(blank)'} at the Court.`)
        else if (!verdict) warnings.push(`${id}: rule fix, answer, pushback or player.`)
        else if (!why) warnings.push(`${id}: a ruling needs its reason.`)
        else if (verdict === 'pushback' && !cite) warnings.push(`${id}: a push back needs what shows the comment is wrong (cite): a path and line, the spec, a test.`)
        else {
          const prior = court.rulings.find(y => y.id === id)
          const ruling: CourtRuling = { id, verdict, why, cite, ...(prior?.decision ? { decision: prior.decision, words: prior.words ?? '' } : {}) }
          court = { ...court, rulings: [...court.rulings.filter(y => y.id !== id), ruling] }
          made.push(`${id} ${verdict === 'pushback' ? 'push back' : verdict === 'player' ? "the player's call" : verdict}`)
        }
      }
      if (made.length) said.push({ actor: 'Wizard', text: `ruled at the Court: ${made.join(', ')}` })
    }
    if (a.decide && typeof a.decide === 'object') {
      const d = a.decide as Record<string, unknown>
      const id = str(d.id, 10)
      const decision = DECISIONS.find(v => v === d.decision)
      const words = str(d.words, 300)
      if (!known(id)) warnings.push(`There's no comment ${id || '(blank)'} at the Court.`)
      else if (!decision) warnings.push(`${id}: the player's call is fix, answer, pushback or drop.`)
      else {
        const prior = court.rulings.find(y => y.id === id)
        const ruling: CourtRuling = { ...(prior ?? { id, verdict: 'player' as Verdict, why: 'The player called it before the Wizard ruled.', cite: '' }), decision: decision as Decision, words }
        court = { ...court, rulings: [...court.rulings.filter(y => y.id !== id), ruling] }
        said.push({ actor: 'DM', text: `⚖ the player called ${id}: ${decision}${words ? `, “${words}”` : ''}` })
      }
    }
    if (a.fixed && typeof a.fixed === 'object') {
      const f = a.fixed as Record<string, unknown>
      const commit = str(f.commit, 80)
      const ids = (Array.isArray(f.ids) ? f.ids : []).map(x => str(x, 10)).filter(Boolean)
      const ok = ids.filter(id => known(id) && finalOf(court, id) === 'fix')
      for (const id of ids.filter(id => !ok.includes(id))) warnings.push(`${id} isn't ruled fix, so it wasn't recorded as fixed.`)
      if (!commit) warnings.push('A fix needs its commit.')
      else if (ok.length) {
        court = { ...court, fixed: [...court.fixed.filter(x => !ok.includes(x.id)), ...ok.map(id => ({ id, commit }))] }
        said.push({ actor: 'Fighter', text: `fixed ${ok.join(', ')} in ${commit}` })
      }
    }
    if (Array.isArray(a.answered)) {
      const ids = a.answered.map(x => str(x, 10)).filter(id => known(id) && !court.answered.includes(id))
      if (ids.length) {
        court = { ...court, answered: [...court.answered, ...ids] }
        said.push({ actor: 'Bard', text: `answered ${ids.join(', ')} at the Court` })
      }
    }
    c.court = court
    await update($, campaign, () => c)
    for (const s of said) await log($, s.actor, 'campaign', s.text)
    if (said.length) openPane($)
    // A read, or a PR just named: look at GitHub now.
    const wrote = a.rulings !== undefined || a.decide !== undefined || a.fixed !== undefined || a.answered !== undefined
    const news = !wrote ? await checkPr($, true) : ''
    const now = (await read($, campaign)) ?? c
    const lines = [
      ...(now.pr ? [] : ['No PR is known for this quest yet. It is picked up when gh pr create runs, or name it here with pr.']),
      ...(wrote ? [] : courtLines(now.court ?? blankCourt(), now.pr)),
      ...(news ? [news] : []),
      ...(now.pr?.state === 'open' || !now.pr ? [`Next: ${courtNext(now.court ?? blankCourt())}`] : []),
      ...warnings.map(w => `Warning: ${w}`),
    ]
    if (wrote && said.length) lines.unshift(`Recorded. ${said.map(s => s.text).join('; ')}.`)
    return { result: lines.join('\n') }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__herald' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const prog = await read($, progress)
    const all = prog.heralds ?? []
    const c = await read($, campaign)
    const L = HERALD_LIMITS
    const open = (x: Dispatch) => x.status === 'drafted' || x.status === 'sent'
    const same = (x: Dispatch, to: string) => x.to.replace(/^@/, '').toLowerCase() === to.replace(/^@/, '').toLowerCase()
    const line = (x: Dispatch) => `${x.id} → ${x.to}: ${x.question} (${x.status === 'sent' ? 'awaiting word' : x.status}; needed by ${x.neededBy})`
    const saveAll = (list: Dispatch[]) => update($, progress, p => ({ ...p, heralds: list.slice(-60) }))
    const action = typeof a.action === 'string' ? a.action : ''

    if (action === 'draft') {
      const to = str(a.to, 60)
      const question = str(a.question, L.question + 1)
      const why = str(a.why, L.why + 1)
      const neededBy = str(a.neededBy, L.neededBy + 1)
      const searched = str(a.searched, L.searched)
      const missing = [!to && 'to (someone the player named)', !question && 'question', !why && 'why', !neededBy && 'neededBy', !searched && 'searched (where you looked first)'].filter(Boolean)
      if (missing.length) return { result: `The letter needs ${missing.join(', ')}. Nothing was drafted.` }
      if (question.length > L.question) return { result: `Keep the question under ${L.question} characters. Put the background in why and known.` }
      if (why.length > L.why) return { result: `Why it matters is one sentence, under ${L.why} characters.` }
      if (neededBy.length > L.neededBy) return { result: `Keep neededBy under ${L.neededBy} characters.` }
      const problem = letterProblem(question)
      if (problem) return { result: `${problem} Nothing was drafted.` }
      const rawLinks = Array.isArray(a.links) ? (a.links as Record<string, unknown>[]) : []
      const links: HeraldLink[] = rawLinks
        .map(l => ({ title: str(l?.title, L.linkTitle).replace(/[|<>]/g, ''), url: str(l?.url, 500) }))
        .filter(l => l.title && /^https:\/\/[^\s<>|]+$/.test(l.url))
        .slice(0, L.links)
      const dropped = rawLinks.length - links.length
      const pending = all.filter(x => open(x) && same(x, to))
      if (pending.length >= L.perPerson)
        return { result: `${to} already has ${pending.length} questions out (${pending.map(x => x.id).join(', ')}). More than ${L.perPerson} at once is a meeting, not a message: suggest the player books time with them, or wait for answers.` }
      let n = 1
      while (all.some(x => x.id === `h${n}`)) n += 1
      const fogIds = Array.isArray(a.fog) ? a.fog.map(x => str(x, 20)).filter(Boolean) : []
      const d: Dispatch = {
        id: `h${n}`,
        to,
        where: str(a.where, 60) || 'DM',
        question,
        why,
        known: str(a.known, L.known),
        links,
        options: (Array.isArray(a.options) ? a.options : []).map(x => str(x, L.option)).filter(Boolean).slice(0, L.options),
        guess: str(a.guess, L.guess),
        neededBy,
        searched,
        fog: c ? fogIds.filter(id => c.fog.some(t => t.id === id)) : [],
        quest: c?.quest ?? '',
        status: 'drafted',
        answer: '',
        recorded: '',
        at: Date.now(),
      }
      await saveAll([...all, d])
      openPane($)
      await log($, 'Herald', 'campaign', `drafted a question for ${to}: ${question}`)
      const batch = [...all.filter(x => x.status === 'drafted' && same(x, to)), d]
      const letter = composeLetter(batch)
      return {
        result: [
          batch.length > 1 ? `${d.id} joins ${batch.length - 1} other draft${batch.length > 2 ? 's' : ''} for ${to}: one letter, ${batch.map(x => x.id).join(', ')}.` : `${d.id} is drafted for ${to} (${d.where}).`,
          dropped > 0 ? `${dropped} link${dropped > 1 ? 's' : ''} left off: only https links with a title.` : '',
          letter.length > L.letter ? `The letter is ${letter.length} characters. Trim it: it should cost ${to} a minute.` : '',
          d.fog.length < fogIds.length ? `Not fog tiles on this quest, so not linked: ${fogIds.filter(id => !d.fog.includes(id)).join(', ')}.` : '',
          '',
          'The letter:',
          '---',
          letter,
          '---',
          `Show the player the letter word for word and ask whether to send it as is. Send it only on their yes: through their Slack connector if one is connected (from their own account, to ${to} by ${d.where}), or they paste it themselves. Then call herald with action sent and ids [${batch.map(x => `"${x.id}"`).join(', ')}].`,
          'Until the answer comes, rooms that hang on it wait or roll with disadvantage; work the other rooms.',
        ]
          .filter(x => x !== '')
          .join('\n'),
      }
    }

    if (action === 'sent') {
      const ids = (Array.isArray(a.ids) ? a.ids : [a.id]).map(x => str(x, 20)).filter(Boolean)
      const hit = all.filter(x => ids.includes(x.id) && x.status === 'drafted')
      if (!hit.length) return { result: `No drafted question among ${ids.join(', ') || '(none given)'}. Drafted: ${all.filter(x => x.status === 'drafted').map(x => x.id).join(', ') || 'none'}.` }
      const where = str(a.where, 200)
      const who = hit[0]?.to ?? 'them'
      await saveAll(all.map(x => (hit.includes(x) ? { ...x, status: 'sent' as const, where: where || x.where, at: Date.now() } : x)))
      openPane($)
      await log($, 'Herald', 'campaign', `rode out to ${who} with ${hit.length === 1 ? 'a question' : `${hit.length} questions`}: ${hit.map(x => x.question).join(' / ')}`)
      return { result: `✉ ${hit.map(x => x.id).join(', ')} sent to ${who}. The table shows them awaiting word. When ${who} replies, call herald with action answered, the id and their words.` }
    }

    if (action === 'answered') {
      const id = str(a.id, 20)
      const d = all.find(x => x.id === id)
      if (!d) return { result: `No question ${id || '(none given)'}. Awaiting word: ${all.filter(x => x.status === 'sent').map(x => x.id).join(', ') || 'none'}.` }
      const recorded = str(a.recorded, 200)
      // Already answered: this call only notes where the answer was written back.
      if (d.status === 'answered') {
        if (!recorded) return { result: `${id} is already answered (${d.outcome ?? 'clear'}): ${d.answer}` }
        await saveAll(all.map(x => (x.id === id ? { ...x, recorded } : x)))
        await log($, 'Herald', 'campaign', `wrote ${d.to}'s answer back to ${recorded}`)
        return { result: `Recorded at ${recorded}. Nobody has to ask again.` }
      }
      const answer = str(a.answer, L.answer)
      if (!answer) return { result: 'Record the reply in their own words.' }
      const outcome = a.outcome === 'clear' || a.outcome === 'partial' || a.outcome === 'unknown' ? a.outcome : ''
      if (!outcome)
        return {
          result:
            `Nothing recorded yet. Show the player ${d.to}'s reply and ask them to judge it: does it settle the question (clear), only part of it or ambiguously (partial), or did ${d.to} not know (unknown)? ` +
            'Then call answered again with their outcome. A vague reply read as a yes is how fog creeps back.',
        }
      if (outcome === 'clear' && a.fogStatus !== 'confirmed' && a.fogStatus !== 'wrong')
        return { result: 'A clear answer needs fogStatus: does it confirm the assumption, or prove it wrong? Ask the player if it isn\'t plain.' }
      const redirect = outcome === 'unknown' ? str(a.redirect, 60) : ''
      await saveAll(all.map(x => (x.id === id ? { ...x, status: 'answered' as const, outcome, answer, recorded: recorded || x.recorded, at: Date.now() } : x)))

      // Clear: the tiles flip. Partial: they stay fogged, thinner, with what was learned. Unknown: they stay put.
      const touched: string[] = []
      if (c && d.fog.length && outcome !== 'unknown') {
        const status: FogTile['status'] = outcome === 'clear' ? (a.fogStatus === 'wrong' ? 'wrong' : 'confirmed') : 'hidden'
        const fog = c.fog.map(t => {
          if (!d.fog.includes(t.id) || t.status !== 'hidden') return t
          touched.push(outcome === 'clear' ? `${t.id} ${status}` : t.id)
          return { ...t, status, text: cut(`${t.text} (${d.to}${outcome === 'partial' ? ', in part' : ''}: ${answer})`, 300) }
        })
        if (touched.length) await update($, campaign, x => (x ? { ...x, fog } : x))
      }

      // Unknown, with a name: the question rides on to whoever they pointed to, as a draft for the player to approve.
      let rerouted: Dispatch | null = null
      if (redirect) {
        let n = 1
        const now = (await read($, progress)).heralds ?? []
        while (now.some(x => x.id === `h${n}`)) n += 1
        rerouted = { ...d, id: `h${n}`, to: redirect, where: 'DM', status: 'drafted', outcome: undefined, answer: '', recorded: '', known: cut(`${d.known ? `${d.known} ` : ''}${firstName(d.to) || d.to} pointed us to you.`, L.known), at: Date.now() }
        await saveAll([...now, rerouted])
      }

      openPane($)
      const verdict = outcome === 'clear' ? 'a clear answer' : outcome === 'partial' ? 'part of an answer' : 'no answer'
      await log($, 'Herald', 'campaign', `brought ${verdict} from ${d.to}: ${answer}${touched.length ? ` (fog ${touched.join(', ')})` : ''}${rerouted ? `; rides on to ${redirect}` : ''}`)
      const lines: string[] = [`Word from ${d.to} on ${d.id} (${outcome}): ${answer}`]
      if (outcome === 'clear') {
        lines.push(touched.length ? `Fog tiles flipped: ${touched.join(', ')}.` : d.fog.length ? 'Its fog tiles were already settled or belong to another quest.' : '')
        lines.push(
          recorded
            ? `Recorded at ${recorded}.`
            : 'So nobody has to ask again, offer to write the answer back where the question came from (a comment on the Linear issue, a line in the Notion page), with the player\'s yes. Then call answered with the id and recorded.',
        )
        lines.push('If the answer makes a later milestone easier, it may be a key (keyring).')
      } else if (outcome === 'partial') {
        lines.push(touched.length ? `The fog thins but holds: ${touched.join(', ')} stay hidden, with what was learned.` : '')
        lines.push(`Offer the player one sharper follow-up for ${d.to}, narrowed by what they said (draft it with herald), or a quick call if it needs a conversation. Rooms that hang on it still wait or roll with disadvantage.`)
      } else if (rerouted) {
        lines.push(`The fog holds. ${rerouted.id} is drafted for ${redirect}, the person ${d.to} pointed to, with the same question:`)
        lines.push('---', composeLetter([rerouted]), '---')
        lines.push(`Show the player the letter and send it only on their yes, then call herald with action sent and ids ["${rerouted.id}"].`)
      } else {
        lines.push(`The fog holds. Ask the player who would know, and draft the question for that person with herald. If nobody knows, it may be a decision for the player to make, not a fact to find.`)
      }
      return { result: lines.filter(Boolean).join('\n') }
    }

    if (action === 'withdraw') {
      const id = str(a.id, 20)
      const d = all.find(x => x.id === id && open(x))
      if (!d) return { result: `No open question ${id || '(none given)'}.` }
      const reason = str(a.reason, 200)
      await saveAll(all.map(x => (x.id === id ? { ...x, status: 'withdrawn' as const, at: Date.now() } : x)))
      openPane($)
      await log($, 'Herald', 'campaign', `withdrew the question for ${d.to}${reason ? `: ${reason}` : ''}`)
      return { result: `${id} withdrawn.${d.status === 'sent' ? ` It was already sent: let ${d.to} know they can ignore it.` : ''}` }
    }

    const outstanding = all.filter(open)
    return { result: outstanding.length ? outstanding.map(line).join('\n') : 'The Herald has no questions out.' }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- Enchantments: the player's own knowledge on the Fighter's blade ------

  on('tool.run', { tool: 'mcp__dungeons__enchant' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    if (c === null || !c.quest) return { result: 'There is no quest on the table. Enchantments belong to a quest: start one in the tavern first.' }
    const list = c.enchantments ?? []
    // Before the crawl, a changed blade means the Fighter answers the ready check again.
    const recheck = c.readiness !== null && c.readiness.override === '' && c.stage !== 'crawl' && c.rooms.length > 0
    const lift = str(a.lift, 20)
    if (lift) {
      const gone = list.find(x => x.id === lift)
      if (!gone) return { result: `No enchantment ${lift}. On the blade: ${list.map(x => x.id).join(', ') || 'none'}.` }
      const reason = str(a.reason, 200)
      await update($, campaign, cur => (cur ? { ...cur, enchantments: list.filter(x => x.id !== lift), readiness: recheck ? null : cur.readiness } : cur))
      openPane($)
      await log($, 'Player', 'campaign', `lifted the enchantment “${gone.text}”${reason ? `: ${reason}` : ''}`)
      return {
        result: [
          `Lifted ${gone.id}: “${gone.text}”.`,
          recheck ? 'The last ready check is cleared: have the Fighter take it again without it.' : '',
        ]
          .filter(Boolean)
          .join('\n'),
      }
    }
    const text = str(a.text, 200)
    if (!text) return { result: 'Pass the player\'s words as text, or lift with an id.' }
    if (list.length >= MAX_ENCHANTMENTS) {
      return {
        result: `The blade already holds ${MAX_ENCHANTMENTS} enchantments (${list.map(x => `${x.id} “${x.text}”`).join('; ')}). More than that is a spec, not an enchantment: take it back to the tavern and write it into the win condition or the fog tiles, or ask the player which one to lift.`,
      }
    }
    const known = new Set(c.rooms.map(r => r.id))
    const asked = Array.isArray(a.rooms) ? a.rooms.map(r => str(r, 20)).filter(Boolean) : []
    const unknown = c.rooms.length > 0 ? asked.filter(r => !known.has(r)) : []
    const rooms = asked.filter(r => !unknown.includes(r))
    if (asked.length > 0 && rooms.length === 0) {
      return { result: `None of those rooms are in the plan (${unknown.join(', ')}). The rooms are: ${c.rooms.map(r => r.id).join(', ')}.` }
    }
    let n = 1
    while (list.some(x => x.id === `e${n}`)) n += 1
    const ench: Enchantment = { id: `e${n}`, text, rooms }
    await update($, campaign, cur => (cur ? { ...cur, enchantments: [...list, ench], readiness: recheck ? null : cur.readiness } : cur))
    openPane($)
    const where = rooms.length ? `on ${rooms.map(r => c.rooms.find(x => x.id === r)?.name ?? r).join(', ')}` : 'on every room'
    await log($, 'Player', 'campaign', `enchanted the Fighter's blade ${where}: “${text}”`)
    return {
      result: [
        `${ench.id} is on the blade ${where}: “${text}”. It takes no buff slot. ${MAX_ENCHANTMENTS - list.length - 1} of ${MAX_ENCHANTMENTS} left.`,
        unknown.length ? `Not in the plan, so left off: ${unknown.join(', ')}.` : '',
        'The Fighter, Cleric and Paladin get it in their brief when dispatched.',
        recheck ? 'The last ready check is cleared: have the Fighter take it again with the enchantment.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The war table: the campaign map and milestones ----------------------

  on('tool.run', { tool: 'mcp__dungeons__map_update' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const before = await read($, campaignMap)
    const load = await loadoutOf($)
    const reachedBefore = new Set(before?.arcs.flatMap(arc => arc.milestones.filter(m => m.status === 'reached').map(m => m.id)) ?? [])
    const warnings: string[] = []
    let sawCurrent = false
    let sawNext = false
    const arcs: Arc[] = (Array.isArray(a.arcs) ? a.arcs : [])
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .slice(0, 12)
      .map((x, i) => {
        let status: Arc['status'] = x.status === 'current' || x.status === 'next' || x.status === 'done' ? x.status : 'fog'
        const name = str(x.name, 80) || `Arc ${i + 1}`
        if (status === 'current' && sawCurrent) {
          warnings.push(`Only one arc can be current. ${name} became next.`)
          status = 'next'
        }
        if (status === 'next' && sawNext) {
          warnings.push(`Only one arc gets foresight. ${name} went under fog.`)
          status = 'fog'
        }
        if (status === 'current') sawCurrent = true
        if (status === 'next') sawNext = true
        const rawMilestones = Array.isArray(x.milestones) ? x.milestones : []
        const milestones: Milestone[] =
          status === 'fog'
            ? []
            : rawMilestones
                .filter((m): m is Record<string, unknown> => typeof m === 'object' && m !== null)
                .slice(0, 8)
                .map((m, j) => {
                  const id = str(m.id, 20) || `${str(x.id, 20) || `a${i + 1}`}m${j + 1}`
                  const routes: Route[] = (Array.isArray(m.routes) ? m.routes : [])
                    .filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null)
                    .slice(0, 4)
                    .map(r => {
                      const route: Route = { name: str(r.name, 80) || 'A route', note: str(r.note, 160), chosen: r.chosen === true }
                      if (status === 'current' && typeof r.dc === 'number') {
                        const modifiers = modsOf(r.modifiers)
                        const mod = sumMods(modifiers, load)
                        const dc = clampInt(r.dc, 1, 30, 15)
                        route.dc = dc
                        route.mod = mod
                        route.modifiers = modifiers
                        route.edge = edgeOf(r.edge)
                        route.odds = oddsOf(dc, mod, route.edge)
                      }
                      return route
                    })
                  const oldMs = before?.arcs.flatMap(arc => arc.milestones).find(o => o.id === id)
                  const msLore = str(m.lore, 80) || oldMs?.lore || ''
                  return {
                    id,
                    name: str(m.name, 120) || id,
                    ...(msLore ? { lore: msLore } : {}),
                    check: str(m.check, 240),
                    linear: str(m.linear, 160),
                    status: reachedBefore.has(id) ? 'reached' : 'open',
                    // A route a quest rated stays through a redraw.
                    routes: [...(oldMs?.routes ?? []).filter(r => typeof r.odds === 'number' && !routes.some(n => n.name === r.name)), ...routes].slice(0, 4),
                  }
                })
        if (status === 'fog' && rawMilestones.length > 0) warnings.push(`${name} is under fog, so its milestones were left off the map.`)
        if (status === 'next' && rawMilestones.some(m => typeof m === 'object' && m !== null && Array.isArray((m as Record<string, unknown>).routes) && ((m as Record<string, unknown>).routes as unknown[]).some(r => typeof r === 'object' && r !== null && typeof (r as Record<string, unknown>).dc === 'number'))) {
          warnings.push(`${name} is in foresight: its routes are sketched, not rated. Rate them when it becomes the current arc.`)
        }
        const arcId = str(x.id, 20) || `a${i + 1}`
        const oldArc = before?.arcs.find(o => o.id === arcId)
        const arcLore = str(x.lore, 80) || oldArc?.lore || ''
        const villainLore = str(x.villainLore, 80) || oldArc?.villainLore || ''
        return {
          id: arcId,
          name,
          ...(arcLore ? { lore: arcLore } : {}),
          villain: str(x.villain, 120),
          ...(villainLore ? { villainLore } : {}),
          status,
          linear: str(x.linear, 160),
          milestones,
        }
      })
    if (!sawCurrent && arcs.some(arc => arc.status !== 'done')) warnings.push('No arc is current. Choose the one the party is in now.')
    const bossName = str(a.boss, 120)
    const map: CampaignMap = {
      campaign: str(a.campaign, 160),
      outcome: str(a.outcome, 300),
      source: str(a.source, 200),
      arcs,
      ...(bossName
        ? { boss: { name: bossName, note: str(a.bossNote, 240), ...((str(a.bossLore, 80) || before?.boss?.lore) ? { lore: str(a.bossLore, 80) || before?.boss?.lore } : {}) } }
        : before?.boss
          ? { boss: before.boss }
          : {}),
    }
    await update($, campaignMap, () => map)
    openPane($)
    const current = arcs.find(arc => arc.status === 'current')
    await log(
      $,
      (e as { agentId?: string }).agentId ? 'Cartographer' : 'DM',
      'map',
      `${before ? 'redrew' : 'drew'} the campaign map for **${map.campaign}**: ${arcs.length} arcs${current ? `, now in ${current.name}` : ''}${map.source ? ` (from ${map.source})` : ''}`,
    )
    const lines = [
      `The map is drawn: ${map.campaign}.`,
      ...arcs.map(arc => {
        const label = arc.status === 'current' ? 'current' : arc.status === 'next' ? 'foresight' : arc.status
        const ms = arc.milestones.map(m => `${m.id} ${m.name}${m.status === 'reached' ? ' (reached)' : ''}`).join('; ')
        return `${arc.name} [${label}]${arc.villain ? `, villain: ${arc.villain}` : ''}${ms ? `: ${ms}` : ''}`
      }),
      ...warnings.map(w => `Warning: ${w}`),
      'At the tavern door, link each quest to the milestone it moves with campaign_update milestone, or call it a side quest. Its DC rates it as the route there.',
    ]
    await pushShare($)
    return { result: lines.join('\n') }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__milestone_reached' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const id = str(a.id, 20)
    const evidence = str(a.evidence, 300)
    const map = await read($, campaignMap)
    const arc = map?.arcs.find(x => x.milestones.some(m => m.id === id))
    const ms = arc?.milestones.find(m => m.id === id)
    if (!map || !arc || !ms) return { result: `There's no milestone ${id} on the map. Draw the map at the war table first.` }
    if (ms.status === 'reached') return { result: `${ms.name} was already reached.` }
    const prog = await read($, progress)
    const from = levelOf(prog.xp)
    const next = nextLevelOf(prog.xp)
    await update($, campaignMap, m =>
      m
        ? {
            ...m,
            arcs: m.arcs.map(x => ({ ...x, milestones: x.milestones.map(y => (y.id === id ? { ...y, status: 'reached' as const } : y)) })),
          }
        : m,
    )
    if (next) await update($, progress, p => ({ ...p, xp: Math.max(p.xp, next.xp), levelUp: next.level }))
    // A key whose every door is now open has done its work.
    const reachedNow = new Set([...map.arcs.flatMap(x => x.milestones.filter(m => m.status === 'reached').map(m => m.id)), id])
    const turned = ((await read($, progress)).keys ?? []).filter(k => k.status === 'held' && inThisCampaign(k) && k.opens.every(o => reachedNow.has(o)))
    if (turned.length) {
      await update($, progress, p => ({ ...p, keys: (p.keys ?? []).map(k => (turned.some(t => t.id === k.id) ? { ...k, status: 'used' as const } : k)) }))
    }
    openPane($)
    await log($, 'Party', 'map', `reached the milestone **${ms.name}**${evidence ? `: ${evidence}` : ''}`)
    for (const k of turned) await log($, 'Party', 'map', `turned the key **${k.name}**: every door it opened is open`)
    if (next) {
      await log($, 'Party', 'xp', `reached **level ${next.level}, ${next.title}** at a milestone. Unlocked: ${next.note}`)
      $.ui.toast(`Milestone reached: ${ms.name}. The party is level ${next.level}, ${next.title}.`)
    } else {
      $.ui.toast(`Milestone reached: ${ms.name}.`)
    }
    await update($, campaign, c => (c && c.ask === id ? { ...c, ask: '' } : c))
    const arcDone = arc.milestones.every(m => m.id === id || m.status === 'reached')
    // The map keeps itself: the next arc is drawn, and a shared map is pushed.
    const redrawn = arcDone ? await redrawMap($, (await read($, campaignMap)) ?? map, arc) : ''
    await pushShare($)
    return {
      result: [
        `Milestone reached: ${ms.name}.`,
        next
          ? `LEVEL UP from a milestone: level ${from.level} → ${next.level} (${next.title}). Unlocked: ${next.note}. Tell the player.`
          : 'The party is already at the highest level.',
        arcDone ? `${redrawn} Hold a Round Table over the whole arc.` : 'Hold a Round Table over the route that got you here.',
      ].join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The automatic ledger -----------------------------------------------

  // A class agent entering the dungeon. The Oracle answers only while the
  // quest has visits left.
  // House rules follow a skill wherever it loads: the main session, a subagent,
  // a plugin's skill or the player's own.
  on('tool.call', { tool: 'Skill' }, async ($, e, next) => {
    const r = await next(e)
    if (r.deny !== undefined || !e.skill) return r
    const rules = rulesFor(e.skill, await houseRules($))
    if (!rules) return r
    return { ...r, context: [...(r.context ?? []), houseNote(e.skill, rules, housePath())] }
  })

  // A class agent's dispatch, in two steps. Auto mode reviews the Agent call as
  // the DM wrote it, and reviews again any input a hook rewrites, so a brief
  // appended here has to fit through a second review, and a long one doesn't.
  // The gate before the review only refuses, and sets the small effort field
  // (the one thing agent.spawn can't set). The briefs, the model and every
  // counter and ledger line wait for agent.spawn, which runs once the call is
  // approved and the agent starts: what it adds is not reviewed again, and
  // nothing is counted for a dispatch that never started.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const type = e.subagent_type ?? ''
    if (!type.startsWith(`${PLUGIN}:`)) return next(e)
    const cls = classKey(type)
    const no = await refusal($, cls, e.prompt)
    if (no) return { deny: no }
    const effort = e.effort ?? (await effortFor($, cls, e.prompt))
    if (e.tool_use_id && effort) {
      // Calls the review turned down never start: keep the map small.
      if (effortSet.size > 50) effortSet.delete(effortSet.keys().next().value ?? '')
      effortSet.set(e.tool_use_id, effort)
    }
    return effort && e.effort !== effort ? next({ ...e, effort }) : next(e)
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    // The plugin's own spawns can arrive with the Agent tool's spelling.
    const type = e.subagentType ?? (e as { subagent_type?: string }).subagent_type ?? ''
    if (!type.startsWith(`${PLUGIN}:`) || e.resume || e.fork) return next(e)
    const cls = classKey(type)
    const no = await refusal($, cls, e.prompt)
    if (no) return { deny: no }
    const effort = effortSet.get(e.tool_use_id) ?? (await effortFor($, cls, e.prompt))
    effortSet.delete(e.tool_use_id)
    const tierOf = (model?: string) => (model || effort ? ` (${[model, effort && `${effort} effort`].filter(Boolean).join(', ')})` : '')
    const cur = await read($, campaign)
    const go = (sections: string[], model?: string) => {
      // How to report comes last, after everything the agent works from.
      const fresh = freshSections(e.prompt, [...sections, WHOLE_REPORTS.has(cls) ? '' : REPORT_BRIEF])
      return next({ ...e, ...(model ? { model } : {}), ...(fresh.length ? { prompt: `${e.prompt}\n\n${fresh.join('\n\n')}` } : {}) })
    }
    const charm = () => {
      const lead = ENCHANTMENT_BRIEF[cls]
      if (!cur || lead === undefined || (cur.enchantments ?? []).length === 0) return ''
      return enchantmentBrief(cur, lead)
    }
    const charmed = async () => {
      if (cur && ENCHANTMENT_BRIEF[cls] !== undefined && (cur.enchantments ?? []).length > 0)
        await log($, titleCase(cls), 'campaign', `carries ${cur.enchantments.length} enchantment${cur.enchantments.length === 1 ? '' : 's'} from the player`)
    }
    const common = async () => [questFilesBrief(), creedBrief(cls, await creedNow($)), await houseRulesBrief($, cls)]

    // A Fighter in the crawl: its room, its handoff, its model by the room's DC.
    if (cls === 'fighter' && crawling(cur)) {
      const room = cur.rooms.find(r => r.id === roomNamed(e.prompt))
      if (room) {
        const cr = crawlOf(cur)
        const n = cur.rooms.indexOf(room) + 1
        const tries = cr.started.filter(x => x.id === room.id).length
        const gear = fighterGear(room.dc)
        const model = e.model ?? gear.model
        const used = effort ?? gear.effort
        await update($, campaign, c => (c ? { ...c, crawl: { ...crawlOf(c), started: [...crawlOf(c).started, { id: room.id, at: Date.now(), model, effort: used }], finished: crawlOf(c).finished.filter(x => x !== room.id) } } : c))
        const notes = cr.handoffs.slice(-2).map(h => `After ${h.room}: ${h.text}`)
        const brief = [
          `Your room, and only this room: ${room.id} (${n} of ${cur.rooms.length}), "${room.name}", DC ${room.dc}, the Wizard's odds ${pct(room.odds)}.${tries > 0 ? ` Attempt ${tries + 1}: the last one needed a retreat.` : ''}`,
          notes.length ? `The Bard's handoff from the last short rest:\n${notes.join('\n')}` : 'This is the first room: no handoff yet.',
          `Clear this one room, commit, and stop. Begin your report with "Room: ${room.id}" and what you built, the commit, anything that surprised you, and what the next room should know. Don't start another room: a fresh Fighter takes the next one after the party rests.`,
        ].join('\n\n')
        await log($, 'Fighter', 'turn', `a fresh Fighter (${model}, ${used} effort) enters room ${n} of ${cur.rooms.length}: ${room.name}${tries > 0 ? ` (attempt ${tries + 1})` : ''}`)
        await update($, progress, p => bump(p, 'fighter', { turns: 1 }))
        await charmed()
        return go([...(await common()), brief, charm()], model)
      }
    }

    await update($, progress, p => bump(p, sheetKeyOf(cls), { turns: 1 }))
    if (cls === 'oracle') {
      const c = (await read($, campaign)) ?? blankCampaign()
      await update($, campaign, () => ({ ...c, oracleVisits: c.oracleVisits - 1 }))
      pendingQuestions.push(e.description)
      openPane($)
      await log($, 'Oracle', 'turn', `is visited (${c.oracleVisits - 1} left): ${e.description}`)
      return go(await common())
    }
    if (cls === 'hermit') {
      openPane($)
      await log($, 'Hermit', 'turn', `is visited: ${e.description}`)
      return go(await common())
    }

    // What the plugin hands over on its own: the player's enchantments to those
    // they bind, the party's loadout to the Wizard who rates the odds, the codex
    // to those who plan from it.
    const extra = [...(await common()), charm()]
    let model: string | undefined
    // The Cleric's tier follows the room it's mending, like the Fighter's. A
    // model the DM names for the dispatch wins.
    if (cur && cls === 'cleric') model = e.model ?? fighterGear(mendingDc(cur)).model
    const ci = cur?.circle ?? null
    // At the Court each class gets its part of the review: the Wizard the comments
    // to rule on, the Fighter the ones ruled fix, the Bard the ones to answer.
    const court = cur?.stage === 'court' ? (cur.court ?? null) : null
    if (court) extra.push(cls === 'wizard' ? wizardCourtBrief(court) : cls === 'fighter' ? fighterCourtBrief(court) : cls === 'bard' ? bardCourtBrief(court) : '')
    if (cur && cls === 'wizard') {
      // A Wizard sent in while the Circle sits takes the next seat, on Sonnet, blind.
      if (e.prompt.includes('## The Circle of Wizards: seat')) model = 'sonnet'
      else if (!court && ci && !ci.ruling && !ci.skipped && ci.seated < ci.size) {
        const seat = ci.seated + 1
        await update($, campaign, x => (x && x.circle ? { ...x, circle: { ...x.circle, seated: seat } } : x))
        extra.push(seatBrief(cur, seat, ci.size))
        model = 'sonnet'
        await log($, 'Wizard', 'turn', `takes seat ${seat} of ${ci.size} in the Circle`)
      }
      if (cur.codex) extra.push(codexBrief(cur.codex))
      extra.push(loadoutBrief(cur, (await read($, progress)).skills))
    }
    if (cls === 'arcanum' && cur?.codex) {
      extra.push(`## The codex so far\nThere is already a codex for this quest; add to it or correct it, and record the whole codex again.\n\n${codexBrief(cur.codex)}`)
    }
    if (cls === 'artificer' && !e.prompt.includes('## Your commission')) {
      const open = ((await read($, progress)).commissions ?? []).filter(x => x.status === 'open')
      const mine = commissionsNamed(e.prompt, open)
      const ids = new Set(mine.map(x => x.id))
      await update($, progress, p => ({ ...p, commissions: (p.commissions ?? []).map(x => (ids.has(x.id) ? { ...x, rounds: x.rounds + 1 } : x)) }))
      extra.push(commissionBrief(mine.map(x => ({ ...x, rounds: x.rounds + 1 })), housePath()))
    }
    if (cls === 'archmage' && ci) {
      if (cur?.codex) extra.push(codexBrief(cur.codex))
      extra.push(archmageBrief(ci))
    }
    if (cls === 'boss' && ci?.ruling) extra.push(trialBrief(ci) ?? '')
    await charmed()
    await log($, titleCase(cls), 'turn', `enters${tierOf(model)}: ${e.description}`)
    return go(extra, model)
  }).catch(($, e, next) => next(e))

  // A class agent reporting back. A prophecy is kept word for word.
  on('agent.report', async ($, e, next) => {
    if (e.subagentType === `${PLUGIN}:oracle`) {
      const answer = cut(e.text.trim(), 400)
      const question = pendingQuestions.shift() ?? 'a question'
      await update($, campaign, c =>
        c ? { ...c, prophecies: [...c.prophecies, { question, answer }].slice(-ORACLE_VISITS * 3) } : c,
      )
      await log($, 'Oracle', 'turn', `speaks: “${answer}”`)
    } else if (e.subagentType === `${PLUGIN}:hermit`) {
      const questions = hermitQuestionsOf(e.text)
      await update($, campaign, c => (c ? { ...c, hermitQuestions: questions } : c))
      await log($, 'Hermit', 'turn', `asks: ${questions.map(q => `“${q}”`).join(' ')}`)
    } else if (e.subagentType.startsWith(`${PLUGIN}:`)) {
      if (classKey(e.subagentType) === 'fighter') {
        const back = /room:?\s*([A-Za-z0-9_-]+)/i.exec(e.text.slice(0, 200))?.[1] ?? ''
        const c0 = await read($, campaign)
        if (c0 && c0.crawl && back && c0.crawl.started.some(x => x.id === back) && !c0.crawl.finished.includes(back)) {
          await update($, campaign, c => (c && c.crawl ? { ...c, crawl: { ...c.crawl, finished: [...c.crawl.finished, back] } } : c))
        }
      }
      const first = cut(e.text.replace(/\s+/g, ' ').trim(), 220)
      const verb = e.status === 'completed' ? 'reports' : e.status === 'failed' ? 'falls' : 'is stopped'
      const cls = classKey(e.subagentType)
      await log($, titleCase(cls), 'turn', `${verb}: ${first}${e.text.length > 220 ? '…' : ''}`)
      // A long report is filed whole; the DM gets its Report block and where to find the rest.
      if (!WHOLE_REPORTS.has(cls) && !e.parentAgentId && e.text.length > REPORT_SHORT && cwd) {
        const stamp = new Date(await $.clock.now()).toISOString().replace(/[:T]/g, '-').slice(0, 19)
        const rel = `.dungeons/reports/${stamp}-${cls}.md`
        try {
          await $.fs.write(inProject(rel), e.text)
          const block = reportBlock(e.text)
          const shown = block || `${cut(e.text.trim(), 1200)}`
          return next({ ...e, text: `${shown}\n\n(Full report: ${rel}. Open it only if something here doesn't add up.)` })
        } catch {
          // Unfiled, the report goes through whole.
        }
      }
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // A commit is a save point.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    // Plain words outside the table: while a campaign is underway, text published
    // to the repository (a PR, a reply, a commit, a ticket) can't carry the game's words.
    if (publishes(e.command) && !e.command.includes(PLAIN_OK) && !gameRepo && (await read($, campaign)) !== null) {
      let text = scannable(e.command)
      for (const f of bodyFiles(e.command)) {
        try {
          const body = await $.fs.read(f, { length: 65536 })
          if (typeof body === 'string') text += `\n${body}`
        } catch {
          // A file that can't be read is checked when it's written, by the rule.
        }
      }
      const found = leaks(text)
      if (found.length > 0) {
        await log($, 'Paladin', 'campaign', `stopped game words from leaving the table: ${found.map(f => `"${f.word}"`).join(', ')}`)
        return { deny: leakNote(found) }
      }
    }
    const ran = await next(e)
    const okRun = ran.deny === undefined && ran.isError !== true
    const c1 = await read($, campaign)
    if (c1 !== null && okRun) {
      const out = JSON.stringify(ran.result ?? '')
      // The quest's PR, as it opens: the Court watches it from here.
      if (/\bgh\s+pr\s+create\b/.test(e.command)) {
        const pr = prOf(out)
        if (pr && c1.pr?.url !== pr.url) {
          await update($, campaign, c => (c ? { ...c, pr, court: null } : c))
          await log($, 'Party', 'campaign', `opened PR #${pr.number}: the Court sits when people review it`)
        }
      }
      // A reply posted in a line comment's thread answers that comment.
      const reply = /pulls\/\d+\/comments\/(\d+)\/replies/.exec(e.command)
      if (reply && c1.court) {
        const hit = c1.court.comments.find(x => x.source === 'inline' && x.gh === reply[1])
        if (hit && !c1.court.answered.includes(hit.id)) {
          await update($, campaign, c => (c && c.court ? { ...c, court: { ...c.court, answered: [...c.court.answered, hit.id] } } : c))
          await log($, 'Bard', 'campaign', `answered ${hit.id} at the Court`)
        }
      }
      if (/\bgh\s+pr\s+merge\b/.test(e.command)) await checkPr($, true)
    }
    if (c1 !== null && /\bgit\s+commit\b/.test(e.command) && okRun) {
      const msg = /-m\s+(?:"([^"]+)"|'([^']+)')/.exec(e.command)
      const subject = cut((msg?.[1] ?? msg?.[2] ?? 'a commit').split('\n')[0] ?? 'a commit', 100)
      await update($, campaign, c => (c ? { ...c, savePoint: subject } : c))
      await log($, 'Party', 'save', `cleared a room and left a save point: ${subject}`)
    }
    return ran
  }).catch(($, e, next) => next(e))

  // In the crawl and at the Court the Fighter writes the code, not the DM.
  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const no = await editRefusal($, e.agentId, e.file_path)
    return no ? { deny: no } : next(e)
  }).catch(($, e, next) => next(e))
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const no = await editRefusal($, e.agentId, e.file_path)
    return no ? { deny: no } : next(e)
  }).catch(($, e, next) => next(e))
  on('tool.call', { tool: 'NotebookEdit' }, async ($, e, next) => {
    const no = await editRefusal($, e.agentId, e.notebook_path)
    return no ? { deny: no } : next(e)
  }).catch(($, e, next) => next(e))

  // --- The roll on its tool row -------------------------------------------

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    if (e.props.tool !== TOOL('roll_check') || e.props.isRunning || e.props.isExpanded) return row
    const out = (await read($, rolls)).find(r => r.id === e.props.tool_use_id)
    if (!out) return row
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {row}
        <Text color={outcomeColor(out.outcome)}>
          d20 {out.natural} {signed(out.mod)} = {out.total} vs DC {out.dc} · {OUTCOME_TEXT[out.outcome].title}
        </Text>
      </Box>
    )
  })

  // --- The dungeon table pane ---------------------------------------------

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Progress } = $.ui.resolve(e)
    const current = await read($, view)
    const c = await read($, campaign)
    const rollList = await read($, rolls)
    const play = await read($, playing)
    const creed = creedOf((await read($, progress)).creed, creedEverywhere)
    const pathList = await read($, paths)
    const spinning = await read($, tumble)
    const entries = await read($, ledger)
    const fileError = await read($, ledgerFileError)
    const roundNow = await read($, round)
    const prog = await read($, progress)
    const askedOf = c?.ask ? milestoneOf(await read($, campaignMap), c.ask) : undefined
    const lvl = levelOf(prog.xp)
    const nextLvl = nextLevelOf(prog.xp)
    const cols = e.props.bodyColumns
    const rows = e.viewport?.rows ?? 30

    const tabs = (
      <Box gap={1} flexWrap="wrap">
        <Button key="tab-table" label="Table" variant={current === 'table' ? 'primary' : 'secondary'} onPress={() => update($, view, (): View => 'table')} />
        <Button key="tab-map" label="Map" variant={current === 'map' ? 'primary' : 'secondary'} onPress={() => update($, view, (): View => 'map')} />
        <Button key="tab-party" label="Party" variant={current === 'party' ? 'primary' : 'secondary'} onPress={() => update($, view, (): View => 'party')} />
        <Button key="tab-vault" label="Vault" variant={current === 'vault' ? 'primary' : 'secondary'} onPress={() => update($, view, (): View => 'vault')} />
        <Button key="tab-ledger" label={`Ledger (${entries.length})`} variant={current === 'ledger' ? 'primary' : 'secondary'} onPress={() => update($, view, (): View => 'ledger')} />
        <Text dimColor>Round {roundNow}</Text>
      </Box>
    )

    const levelBar = (
      <Box flexDirection="column">
        <Text>
          <Text bold color="claude">Level {lvl.level}</Text> <Text bold>{lvl.title}</Text>
          <Text dimColor> · quests up to DC {lvl.maxDc}</Text>
        </Text>
        <Progress
          label={nextLvl ? `XP to level ${nextLvl.level}` : 'XP'}
          value={nextLvl ? prog.xp - lvl.xp : 1}
          max={nextLvl ? nextLvl.xp - lvl.xp : 1}
          valueText={nextLvl ? `${prog.xp} / ${nextLvl.xp} XP` : `${prog.xp} XP · max level`}
        />
      </Box>
    )

    const banner =
      prog.levelUp !== null ? (
        <Box borderStyle="round" borderColor="claude" paddingX={1} flexDirection="column">
          <Text bold color="claude">
            LEVEL UP! Level {prog.levelUp} · {LEVELS.find(l => l.level === prog.levelUp)?.title}
          </Text>
          <Text wrap="wrap">Unlocked: {LEVELS.find(l => l.level === prog.levelUp)?.note}</Text>
          <Button
            key="dismiss-level-up"
            label="Onward"
            variant="primary"
            onPress={async () => {
              await update($, progress, p => ({ ...p, levelUp: null }))
              await persist($)
            }}
          />
        </Box>
      ) : null

    if (current === 'map') {
      const map = await read($, campaignMap)
      if (map === null) {
        return (
          <Box flexDirection="column" gap={1}>
            {tabs}
            {banner}
            <Text dimColor wrap="wrap">
              No campaign map yet. Draw one at the war table (/dungeons:war-table) from a Linear initiative: its projects become arcs, its project milestones become milestones.
            </Text>
          </Box>
        )
      }
      const narrow = cols < 56
      const focusId = await read($, mapFocus)
      const arcs = map.arcs
      const currentArc = arcs.find(a => a.status === 'current') ?? arcs.find(a => a.status !== 'done') ?? arcs[0]
      const idx = Math.max(0, arcs.findIndex(a => a.id === (focusId ?? currentArc?.id)))
      const arc = arcs[idx]
      const chapterOf = (i: number) => `Chapter ${i + 1}`
      const short = (name: string, n: number) => (name.length > n ? `${cut(name, n - 1)}…` : name)
      const foesAt = (id: string) => {
        const list = (prog.bosses ?? []).filter(b => inThisCampaign(b) && b.milestone === id)
        const alive = list.filter(b => b.status === 'alive').length
        return { alive, beaten: list.length - alive }
      }
      const keysAt = (id: string) => (prog.keys ?? []).filter(k => k.status === 'held' && inThisCampaign(k) && k.opens.includes(id)).reduce((t, k) => t + k.bonus, 0)

      // The road: every arc on one line, done behind, fog ahead collapsed.
      const fogCount = arcs.filter(a => a.status === 'fog').length
      const road = arcs
        .filter(a => a.status !== 'fog')
        .map(a => ({ a, i: arcs.indexOf(a) }))
      const nameLen = narrow ? 9 : 18
      const roadLine = (
        <Text wrap="wrap">
          {road.map(({ a, i }, k) => (
            <Text>
              {k > 0 && <Text dimColor>{a.status === 'next' ? ' ┄ ' : ' ━ '}</Text>}
              <Text
                bold={i === idx}
                color={a.status === 'done' ? 'success' : a.status === 'current' ? 'claude' : undefined}
                dimColor={a.status === 'next' && i !== idx}
                underline={i === idx}
              >
                {a.status === 'done' ? '⚑' : a.status === 'current' ? '◉' : '◌'} {short(a.lore || a.name, nameLen)}
              </Text>
            </Text>
          ))}
          {fogCount > 0 && <Text dimColor>{narrow ? ` ┄ ░${fogCount}` : ` ┄ ░░ ${fogCount} in fog`}</Text>}
          {map.boss && <Text color="error">{` ┄ ☠ ${short(map.boss.lore || map.boss.name, nameLen)}`}</Text>}
        </Text>
      )

      // One chapter at a time.
      let chapter = <Text dimColor>No arcs on the map yet.</Text>
      if (arc) {
        const isFog = arc.status === 'fog'
        const frontier = arc.milestones.find(m => m.status !== 'reached')
        const reached = arc.milestones.filter(m => m.status === 'reached').length
        const tone = arc.status === 'current' ? 'claude' : arc.status === 'done' ? 'success' : undefined
        const ribbon = arc.status === 'current' ? 'the party is here' : arc.status === 'done' ? 'conquered' : arc.status === 'next' ? 'foresight · not rated' : 'here be dragons'
        chapter = (
          <Box borderStyle="round" borderColor={tone ?? 'inactive'} paddingX={1} flexDirection="column" gap={1}>
            <Box flexDirection="column">
              <Text wrap="truncate-end">
                <Text dimColor>{chapterOf(idx)} · </Text>
                <Text bold color={tone} dimColor={isFog}>{arc.lore || arc.name}</Text>
              </Text>
              <Text dimColor wrap="truncate-end">
                {arc.lore ? `${arc.name} · ` : ''}
                {ribbon}
                {arc.milestones.length > 0 && !isFog ? ` · ${reached}/${arc.milestones.length} milestones` : ''}
              </Text>
              {arc.villain !== '' && (
                <Text wrap="wrap">
                  <Text color="error" dimColor={isFog}>☠ {arc.villainLore || arc.villain}</Text>
                  {arc.villainLore && <Text dimColor> · {arc.villain}</Text>}
                  {isFog && <Text dimColor> (rumored)</Text>}
                </Text>
              )}
            </Box>

            {isFog ? (
              <Text dimColor>░░░░░░ Nothing is charted past the next arc. ░░░░░░</Text>
            ) : (
              <Box flexDirection="column">
                {arc.milestones.map((ms, k) => {
                  const isFrontier = frontier !== undefined && ms.id === frontier.id && arc.status === 'current'
                  const done = ms.status === 'reached'
                  const quests = prog.history.filter(q => inThisCampaign(q) && q.milestone === ms.id)
                  const wins = quests.filter(q => q.outcome === 'victory').length
                  const here = c !== null && c.milestone === ms.id && !c.completed && c.quest !== ''
                  const last = k === arc.milestones.length - 1
                  const rail = last ? '  ' : '│ '
                  // The best road's odds, and whether even the easiest road is above the party's level.
                  const rated = ms.routes.filter(r => typeof r.odds === 'number')
                  const best = rated.length ? Math.max(...rated.map(r => r.odds as number)) : null
                  const dcs = ms.routes.map(r => r.dc).filter((d): d is number => typeof d === 'number')
                  const easiest = dcs.length ? Math.min(...dcs) : null
                  const needs = easiest !== null && easiest > lvl.maxDc ? (LEVELS.find(l => l.maxDc >= easiest)?.level ?? null) : null
                  return (
                    <Box flexDirection="column">
                      <Text wrap="truncate-end">
                        <Text color={done ? 'success' : isFrontier ? 'claude' : undefined} dimColor={!done && !isFrontier} bold={isFrontier}>
                          {done ? '✓' : isFrontier ? '◉' : '◇'} {ms.lore || ms.name}
                        </Text>
                        {ms.lore && !narrow && <Text dimColor>{` · ${ms.name}`}</Text>}
                        {!done && best !== null && (
                          <Text color={best >= 0.65 ? 'success' : best >= 0.4 ? 'warning' : 'error'}>{`  ${pct(best)}`}</Text>
                        )}
                        {!done && needs !== null && <Text color="error">{` ⚠ L${needs}`}</Text>}
                        {foesAt(ms.id).alive > 0 && <Text color="error">{` ☠${foesAt(ms.id).alive > 1 ? foesAt(ms.id).alive : ''}`}</Text>}
                        {foesAt(ms.id).alive === 0 && foesAt(ms.id).beaten > 0 && <Text color="success">{' ☠✓'}</Text>}
                        {!done && keysAt(ms.id) > 0 && <Text color="warning">{` 🗝+${keysAt(ms.id)}`}</Text>}
                        {quests.length > 0 && <Text dimColor>{`  · ${wins}/${quests.length} won`}</Text>}
                      </Text>
                      {here && (
                        <Text wrap="truncate-end">
                          <Text dimColor>{rail}</Text>
                          <Text color="claude">⚔ </Text>
                          {c.quest}
                          {c.questDc > 0 && <Text dimColor> · DC {c.questDc}</Text>}
                        </Text>
                      )}
                      {isFrontier && ms.check !== '' && !narrow && (
                        <Text dimColor wrap="truncate-end">
                          {rail}won when: {ms.check}
                        </Text>
                      )}
                      {(isFrontier || here) &&
                        (prog.bosses ?? [])
                          .filter(b => inThisCampaign(b) && b.milestone === ms.id && b.status === 'alive')
                          .map(b => (
                            <Text wrap="truncate-end">
                              <Text dimColor>{rail}</Text>
                              <Text color="error">☠ {b.lore || b.name}</Text>
                              {b.lore && <Text dimColor> · {b.name}</Text>}
                              <Text dimColor> · still standing</Text>
                            </Text>
                          ))}
                      {isFrontier && ms.routes.length > 0 && <Text dimColor>{rail}roads:</Text>}
                      {isFrontier &&
                        ms.routes.map(r => (
                          <Text wrap="truncate-end">
                            <Text dimColor>{rail}  </Text>
                            <Text bold={r.chosen} dimColor={!r.chosen}>
                              {r.chosen ? '▸ ' : '· '}
                              {r.name}
                            </Text>
                            {typeof r.odds === 'number' && (
                              <Text color={r.odds >= 0.65 ? 'success' : r.odds >= 0.4 ? 'warning' : 'error'}>
                                {' '}
                                {pct(r.odds)}
                                {narrow ? '' : ` ${'▰'.repeat(Math.round(r.odds * 5))}${'▱'.repeat(5 - Math.round(r.odds * 5))}`}
                              </Text>
                            )}
                            {!narrow &&
                              (r.modifiers ?? [])
                                .filter(md => md.skill && !(c?.party ?? []).some(p => p.buffs.includes(md.skill as string)))
                                .map(md => <Text dimColor>{` · ${signed(md.value)} with ${md.skill}`}</Text>)}
                          </Text>
                        ))}
                      {!isFrontier && !done && ms.routes.length > 0 && arc.status !== 'next' && (
                        <Text dimColor>
                          {rail}
                          {ms.routes.length} route{ms.routes.length === 1 ? '' : 's'}
                        </Text>
                      )}
                      {!last && <Text dimColor>│</Text>}
                    </Box>
                  )
                })}
                {arc.milestones.length === 0 && <Text dimColor>No milestones charted.</Text>}
              </Box>
            )}
          </Box>
        )
      }

      const prev = arcs[idx - 1]
      const next = arcs[idx + 1]
      return (
        <Box flexDirection="column" gap={1}>
          {tabs}
          {banner}
          <Box flexDirection="column">
            <Text wrap="wrap">
              <Text bold color="claude">⚜ {map.campaign}</Text>
            </Text>
            {map.outcome !== '' && !narrow && <Text dimColor wrap="wrap">{map.outcome}</Text>}
          </Box>
          {roadLine}
          {chapter}
          <Box gap={1} flexWrap="wrap">
            {prev && <Button key="map-prev" label={`◀ ${short(prev.name, narrow ? 8 : 14)}`} variant="secondary" onPress={() => update($, mapFocus, () => prev.id)} />}
            {arc && currentArc && arc.id !== currentArc.id && (
              <Button key="map-here" label="◉ Where we are" variant="secondary" onPress={() => update($, mapFocus, () => null)} />
            )}
            {next && <Button key="map-next" label={`${short(next.name, narrow ? 8 : 14)} ▶`} variant="secondary" onPress={() => update($, mapFocus, () => next.id)} />}
          </Box>
          {!narrow && <Text dimColor>⚑ conquered · ◉ here · ◌ foresight · ░ fog · ⚔ quest underway · % best road · ⚠ L3 needs level 3 · ☠ mini boss standing · ☠✓ beaten · 🗝 key</Text>}
          {!narrow && <Text dimColor>The illustrated map: /dungeon-map</Text>}
        </Box>
      )
    }

    if (current === 'party') {
      const pickedKey = await read($, sheet)
      const picked = SHEETS.find(x => x.key === pickedKey) ?? (SHEETS[0] as (typeof SHEETS)[number])
      const rec = prog.classes[picked.key] ?? blankRecord()
      const unlockAt = unlockLevelOf(picked.key)
      const locked = !ALWAYS.includes(picked.key) && !isUnlocked(picked.key, lvl.level)
      const member = c?.party.find(m => sheetKeyOf(m.cls) === picked.key)
      const slots = picked.kind === 'class' ? slotsFor(picked.key, lvl.level) : 0
      const status = locked
        ? `Locked until level ${unlockAt} (${LEVELS.find(l => l.level === unlockAt)?.xp ?? 0} XP)`
        : picked.key === 'oracle'
          ? `${c?.oracleVisits ?? ORACLE_VISITS} of ${ORACLE_VISITS} visits left this quest`
          : member
            ? 'In the party for this quest'
            : ALWAYS.includes(picked.key)
              ? 'Always at the table'
              : 'Ready to be mustered'
      const winRate = rec.rolls > 0 ? `${Math.round((rec.wins / rec.rolls) * 100)}%` : '–'
      return (
        <Box flexDirection="column" gap={1}>
          {tabs}
          <Box gap={1} flexWrap="wrap">
            {SHEETS.map(x => {
              const isLocked = !ALWAYS.includes(x.key) && !isUnlocked(x.key, lvl.level)
              return (
                <Button
                  key={`sheet-${x.key}`}
                  plain
                  variant={x.key === picked.key ? 'primary' : 'secondary'}
                  onPress={() => update($, sheet, () => x.key)}
                >
                  {x.key === picked.key ? `[${x.name}]` : x.name}
                  {isLocked ? <Text dimColor> L{unlockLevelOf(x.key)}</Text> : ''}
                </Button>
              )
            })}
          </Box>

          <Box borderStyle="round" borderColor={picked.kind === 'foe' ? 'error' : picked.kind === 'npc' ? 'suggestion' : 'claude'} paddingX={1} flexDirection="column" gap={1}>
            <Box flexDirection="column">
              <Text>
                <Text bold color={picked.kind === 'foe' ? 'error' : picked.kind === 'npc' ? 'suggestion' : 'claude'}>{picked.name}</Text>
                <Text dimColor> · {picked.role}</Text>
              </Text>
              <Text color={locked ? 'error' : member ? 'success' : undefined} dimColor={!locked && !member}>{status}</Text>
            </Box>

            <Box flexDirection="column">
              {picked.stats.map((score, i) => {
                const ab = ABILITY_NAMES[i] ?? { short: '???', long: '' }
                const mod = modifierOf(score)
                return (
                  <Text>
                    <Text bold>{ab.short}</Text> {String(score).padStart(2, ' ')} <Text dimColor>{signed(mod).padEnd(3, ' ')}</Text>{' '}
                    <Text color={score >= 16 ? 'claude' : undefined} dimColor={score < 12}>{'▰'.repeat(Math.round(score / 2))}</Text>
                    <Text dimColor>{'▱'.repeat(10 - Math.round(score / 2))} {ab.long}</Text>
                  </Text>
                )
              })}
            </Box>

            <Box flexDirection="column">
              <Text bold>Abilities</Text>
              {picked.abilities.map(ab => (
                <Text wrap="wrap">
                  <Text color="claude">{ab.name}</Text>
                  <Text dimColor> {ab.text}</Text>
                </Text>
              ))}
              <Text wrap="wrap">
                <Text color="success">Signature</Text> <Text dimColor>{picked.signature}</Text>
              </Text>
              <Text wrap="wrap">
                <Text color="error">Weakness</Text> <Text dimColor>{picked.weakness}</Text>
              </Text>
            </Box>

            <Box flexDirection="column">
              <Text bold>Gear</Text>
              <Text wrap="wrap">
                <Text dimColor>Base sheet </Text>
                {picked.base.length > 0 ? picked.base.join(', ') : 'none'}
              </Text>
              {picked.kind === 'class' && (
                <Text wrap="wrap">
                  <Text dimColor>Buff slots </Text>
                  <Text color="suggestion">
                    {'◆'.repeat(member?.buffs.length ?? 0)}
                    {'◇'.repeat(Math.max(0, slots - (member?.buffs.length ?? 0)))}
                  </Text>
                  <Text dimColor> {slots} at level {lvl.level}</Text>
                  {member && member.buffs.length > 0 ? <Text> · {member.buffs.join(', ')}</Text> : ''}
                </Text>
              )}
              {picked.key === 'fighter' && (
                <Text wrap="wrap">
                  <Text dimColor>Enchantments </Text>
                  <Text color="claude">{'✦'.repeat((c?.enchantments ?? []).length)}</Text>
                  <Text dimColor>{'✧'.repeat(Math.max(0, MAX_ENCHANTMENTS - (c?.enchantments ?? []).length))}</Text>
                  {(c?.enchantments ?? []).length > 0 ? (
                    <Text> · {(c?.enchantments ?? []).map(x => x.text).join('; ')}</Text>
                  ) : (
                    <Text dimColor> from the player, no slot</Text>
                  )}
                </Text>
              )}
            </Box>

            <Box flexDirection="column">
              <Text bold>Record</Text>
              <Text wrap="wrap">
                {`Turns ${rec.turns} · Rolls ${rec.rolls} (${winRate} landed) · Quests ${rec.quests} · Victories ${rec.victories}`}
              </Text>
            </Box>
          </Box>
        </Box>
      )
    }

    if (current === 'vault') {
      const ranked = [...prog.skills].sort((x, y) => {
        const order = { attuned: 0, proving: 1, flagged: 2 } as const
        return order[skillState(x)] - order[skillState(y)] || y.wins - x.wins
      })
      const recent = prog.history.slice(-5).reverse()
      return (
        <Box flexDirection="column" gap={1}>
          {tabs}
          {banner}
          {levelBar}

          <Box flexDirection="column">
            <Text bold>The crystal ball</Text>
            {(() => {
              const cl = clarityOf(prog.calibration ?? [])
              return (
                <Box flexDirection="column">
                  <Text wrap="wrap">
                    <Text color={cl.label === 'Clear' ? 'success' : cl.label === 'Hazy' ? 'warning' : undefined} dimColor={cl.label === 'Cloudy'}>
                      {cl.label}
                    </Text>
                    <Text dimColor>
                      {' '}· {cl.read} rooms read and played · {jevReady() ? 'Jev' : 'fallback seer'}
                    </Text>
                  </Text>
                  <Text dimColor wrap="wrap">
                    Brier (lower is better, 0.25 is a coin flip): Ball {brierText(cl.ball)} · Wizard {brierText(cl.wizard)} · Fighter {brierText(cl.fighter)}
                  </Text>
                </Box>
              )
            })()}
          </Box>

          <Box flexDirection="column">
            <Text bold>The ladder</Text>
            {LEVELS.map(l => {
              const reached = l.level <= lvl.level
              return (
                <Text wrap="wrap">
                  <Text color={l.level === lvl.level ? 'claude' : reached ? 'success' : undefined} dimColor={!reached}>
                    {l.level === lvl.level ? '▸' : reached ? '✓' : '·'} {l.level} {l.title.padEnd(9, ' ')}
                  </Text>
                  <Text dimColor>
                    {' '}
                    {String(l.xp).padStart(4, ' ')} XP · DC {l.maxDc} · {l.note}
                  </Text>
                </Text>
              )
            })}
          </Box>

          <Box flexDirection="column">
            <Text bold>Skills</Text>
            {ranked.length === 0 && (
              <Text dimColor wrap="wrap">No skills proven yet. Every buff equipped on a quest earns its record here: three wins attunes it.</Text>
            )}
            {ranked.map(sk => {
              const state = skillState(sk)
              const loot = sk.source !== undefined && sk.source !== 'own'
              const icon =
                sk.status === 'cursed' ? '☠ ' : loot && sk.status !== 'identified' ? '? ' : state === 'attuned' ? '★ ' : state === 'flagged' ? '⚠ ' : '◆ '
              const color =
                sk.status === 'cursed' || state === 'flagged' ? 'error' : loot && sk.status !== 'identified' ? 'warning' : state === 'attuned' ? 'success' : 'suggestion'
              const rank = rankLabel(sk)
              return (
                <Text wrap="truncate-end">
                  <Text color={color}>{icon}</Text>
                  {sk.name}
                  {rank !== 'Common' && <Text bold color="claude"> {rank}</Text>}
                  <Text dimColor>
                    {' '}
                    {sk.wins}W {sk.fails}L · {loot && sk.status !== 'identified' ? (sk.status ?? 'unidentified') : state}
                    {sk.tempering ? ' · tempering' : ''}
                    {sk.source === 'merchant' ? ' · found' : sk.source === 'guild' ? ' · guild' : ''}
                  </Text>
                </Text>
              )
            })}
          </Box>

          {prog.roundTables.length > 0 && (
            <Box flexDirection="column">
              <Text bold>Last Round Table</Text>
              {(prog.roundTables.at(-1)?.opening ?? '').split('\n').filter(Boolean).map(l => (
                <Text italic color="warning" wrap="wrap">  🍺 {l}</Text>
              ))}
              {(prog.roundTables.at(-1)?.seats ?? []).map(st => (
                <Text wrap="wrap">
                  <Text color="claude">{st.seat}</Text>
                  {st.worked ? <Text color="success"> ✓ </Text> : null}
                  {st.worked ? <Text italic>“{st.worked}”</Text> : null}
                  {st.says ? <Text color="error"> ✕ </Text> : null}
                  {st.says ? <Text italic>“{st.says}”</Text> : null}
                </Text>
              ))}
              {(prog.roundTables.at(-1)?.proposals ?? []).map(pr => (
                <Text wrap="wrap">
                  <Text color={pr.status === 'forged' ? 'success' : pr.status === 'declined' ? 'error' : pr.status === 'approved' ? 'claude' : 'warning'}>
                    {pr.status === 'forged' ? '⚒ forged' : pr.status}
                  </Text>
                  <Text> {pr.commission ? `${pr.commission} ` : ''}{pr.skill}</Text>
                  <Text dimColor> {pr.change}</Text>
                </Text>
              ))}
              {(prog.commissions ?? []).filter(x => x.status === 'open').length > 0 && (
                <Text wrap="truncate-end" dimColor>
                  ⚒ at the Artificer's bench: {(prog.commissions ?? []).filter(x => x.status === 'open').map(x => `${x.id} ${x.skill}`).join(', ')}
                </Text>
              )}
            </Box>
          )}

          {c !== null && c.failedLoadouts.length > 0 && (
            <Box flexDirection="column">
              <Text bold color="error">Loadouts that failed this quest</Text>
              {c.failedLoadouts.map(l => (
                <Text dimColor wrap="wrap">  ✕ {l.join(', ') || 'no buffs'}</Text>
              ))}
            </Box>
          )}

          {recent.length > 0 && (
            <Box flexDirection="column">
              <Text bold>Recent quests</Text>
              {recent.map(q => (
                <Text wrap="truncate-end">
                  <Text color={q.outcome === 'victory' ? 'success' : 'error'}>{q.outcome === 'victory' ? 'Victory' : 'Defeat '}</Text>
                  <Text dimColor> +{q.xp} XP · DC {q.dc} </Text>
                  {q.quest}
                </Text>
              ))}
            </Box>
          )}
        </Box>
      )
    }

    if (current === 'ledger') {
      const room = Math.max(4, rows - 6)
      const shown = entries.slice(-room)
      let lastRound = -1
      return (
        <Box flexDirection="column" gap={1}>
          {tabs}
          {shown.length === 0 && (
            <Text dimColor>
              Nothing recorded yet. Every turn, roll, stage change and commit lands here, and in {questFile('ledger.md')}.
            </Text>
          )}
          <Box flexDirection="column">
            {shown.map(entry => {
              const header = entry.round !== lastRound
              lastRound = entry.round
              return (
                <Box flexDirection="column">
                  {header && <Text bold color="claude">Round {entry.round}</Text>}
                  <Text wrap="wrap">
                    <Text dimColor>{entry.time} </Text>
                    <Text bold>{entry.actor}</Text> {entry.text.replace(/\*\*/g, '')}
                  </Text>
                </Box>
              )
            })}
          </Box>
          {fileError ? (
            <Text color="warning" wrap="wrap">
              ⚠ {questFile('ledger.md')} stopped updating ({fileError}). The ledger here is current.
            </Text>
          ) : (
            <Text dimColor>Also written to {questFile('ledger.md')}</Text>
          )}
        </Box>
      )
    }

    const last = rollList.at(-1) ?? null
    const stageIndex = c ? STAGES.findIndex(s => s.id === c.stage) : -1
    const hidden = c ? c.fog.filter(t => t.status === 'hidden') : []
    const wrong = c ? c.fog.filter(t => t.status === 'wrong').length : 0
    const confirmed = c ? c.fog.filter(t => t.status === 'confirmed').length : 0
    const heraldsOut = (prog.heralds ?? []).filter(d => d.status === 'drafted' || d.status === 'sent')

    const die = (face: number | string, color: string | undefined) => (
      <Box borderStyle="round" borderColor={color} paddingX={1} width={7} justifyContent="center">
        <Text bold color={color}>{String(face).padStart(2, ' ')}</Text>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        {tabs}
        {banner}
        {levelBar}

        {/* Which campaign, when the repository has more than one */}
        {(play.name !== MAIN || play.others.length > 0) && (
          <Text wrap="truncate-end">
            <Text bold>⚑ {play.name}</Text>
            {play.others.length > 0 && <Text dimColor> · also in this repo: {play.others.join(', ')}</Text>}
          </Text>
        )}

        {/* Quests in parallel */}
        {(play.underway ?? []).length > 0 && (
          <Text wrap="truncate-end">
            <Text bold>⚔ {play.slot || 'q1'}</Text>
            <Text dimColor>
              {' '}· also underway: {(play.underway ?? []).map(q => `${q.slot || 'q1'} ${q.quest} (${q.stage}${q.live ? '' : ', parked'})`).join(' · ')}
            </Text>
          </Text>
        )}

        {/* The creed */}
        {creed.length > 0 && (
          <Text wrap="truncate-end">
            <Text bold>Creed </Text>
            {creed.map(o => (o.classes.length === 0 ? o.name : `${o.name} (${o.classes.map(titleCase).join(', ')})`)).join(' · ')}
          </Text>
        )}

        {/* Quest */}
        {c === null ? (
          <Text dimColor>
            No campaign yet. Start one with /dungeons:tavern, or ask for a quest. The dice show up here as the party rolls.
          </Text>
        ) : (
          <Box flexDirection="column">
            <Text wrap="wrap">
              <Text bold>{c.quest || 'Untitled quest'}</Text>
              {c.questDc > 0 && <Text dimColor> · DC {c.questDc}</Text>}
              {c.questDc > lvl.maxDc && <Text color="error"> · too big for level {lvl.level}</Text>}
              {c.completed && <Text color="success"> · complete</Text>}
              {c.milestone === 'side' && <Text dimColor> · side quest</Text>}
              {c.milestone !== '' && c.milestone !== 'side' && <Text color="claude"> · moves {c.milestone}</Text>}
            </Text>
            {c.winCondition !== '' && <Text dimColor wrap="wrap">Win when: {c.winCondition}</Text>}
            <Text wrap="wrap">
              {STAGES.map((s, i) => (
                <Text>
                  {i > 0 ? ' › ' : ''}
                  <Text bold={i === stageIndex} color={i === stageIndex ? 'claude' : undefined} dimColor={i > stageIndex}>
                    {i === stageIndex ? `[${s.name}]` : s.name}
                  </Text>
                </Text>
              ))}
            </Text>
          </Box>
        )}

        {/* The Arcanum */}
        {c !== null && c.codex && (
          <Text wrap="truncate-end">
            <Text bold>Arcanum </Text>
            {c.codex.topic}
            <Text dimColor>
              {' '}· {c.codex.pitfalls.length} pitfall{c.codex.pitfalls.length === 1 ? '' : 's'} · {c.codex.sources.filter(x => x.tier !== 'hint').length} of {c.codex.sources.length} sources canon or field
            </Text>
          </Text>
        )}

        {/* The Circle of Wizards */}
        {c !== null && c.circle && !c.circle.skipped && (
          <Text wrap="truncate-end">
            <Text bold>Circle </Text>
            {c.circle.ruling ? (
              <Text color={c.circle.ruling.verdict === 'agree' ? 'success' : 'warning'}>
                {c.circle.ruling.verdict === 'agree' ? 'agrees' : 'splits'}
              </Text>
            ) : (
              <Text color="warning">{c.circle.plans.length} of {c.circle.size} plans in</Text>
            )}
            {c.circle.ruling && c.circle.ruling.open.length > 0 && (
              <Text dimColor>
                {' '}· open {c.circle.ruling.open.map(id => `${id}${c.fog.find(t => t.id === id)?.status === 'hidden' ? '' : ' ✓'}`).join(', ')}
              </Text>
            )}
            {c.circle.ruling && <Text dimColor> · trial of {c.circle.ruling.trial.length}</Text>}
          </Text>
        )}

        {/* The Court on the quest's PR, and a milestone waiting on the player */}
        {c !== null && c.pr && (
          <Text wrap="truncate-end">
            <Text bold>PR #{c.pr.number} </Text>
            <Text color={c.pr.state === 'merged' ? 'success' : c.pr.state === 'closed' ? 'warning' : undefined}>{c.pr.state}</Text>
            {c.court && c.court.comments.length > 0 && (
              <Text dimColor>
                {' '}· {c.court.comments.length} comments · {unruled(c.court).length} to rule · {toFix(c.court).length} to fix · {c.court.answered.length} answered
              </Text>
            )}
          </Text>
        )}
        {c !== null && c.ask && (
          <Text color="warning" wrap="truncate-end">
            Waiting on your word: is {askedOf?.name ?? c.ask} reached?
          </Text>
        )}

        {/* The ready check */}
        {c !== null && c.rooms.length > 0 && (
          <Box flexDirection="column">
            <Text>
              <Text bold>Ready check </Text>
              {c.readiness === null ? (
                <Text color="warning">waiting for the Fighter</Text>
              ) : c.readiness.override !== '' ? (
                <Text color="warning">waved through by the player</Text>
              ) : c.readiness.ready ? (
                <Text color="success">ready</Text>
              ) : (
                <Text color="error">not ready</Text>
              )}
            </Text>
            {(c.readings ?? []).length > 0 && (
              <Text dimColor>
                {'  '}🔮 {c.readings[0]?.seer} · {clarityOf(prog.calibration ?? []).label}, {clarityOf(prog.calibration ?? []).read} rooms scored
              </Text>
            )}
            {c.stage === 'crawl' && c.crawl && c.crawl.started.length > 0 && (
              <Text wrap="truncate-end">
                <Text color="claude">  ⚔ </Text>
                {(() => {
                  const last = c.crawl.started.at(-1)
                  const at = c.rooms.findIndex(r => r.id === last?.id)
                  return `Room ${at + 1} of ${c.rooms.length} · fresh Fighter ${c.crawl.started.length}`
                })()}
                <Text dimColor> · 🔥 {c.crawl.rested.length} short rest{c.crawl.rested.length === 1 ? '' : 's'}</Text>
              </Text>
            )}
            {c.rooms.map(room => {
              const rr = c.readiness?.rooms.find(x => x.id === room.id)
              const icon = !rr ? '·' : rr.verdict === 'ready' ? '✓' : rr.verdict === 'needs-buff' ? '◇' : '↺'
              const color = !rr ? undefined : rr.verdict === 'ready' ? 'success' : rr.verdict === 'needs-buff' ? 'warning' : 'error'
              return (
                <Text wrap="truncate-end">
                  <Text color={color}>  {icon} </Text>
                  {room.name}
                  <Text dimColor>
                    {' '}W {pct(room.odds)}
                    {rr ? ` · F ${pct(rr.confidence)}` : ''}
                    {(c.readings ?? []).some(x => x.id === room.id) ? ` · B ${pct((c.readings ?? []).find(x => x.id === room.id)?.chance ?? 0)}` : ''}
                    {enchantmentsOn(c.enchantments ?? [], room.id).length > 0 ? ` · ✦${enchantmentsOn(c.enchantments ?? [], room.id).length}` : ''}
                    {rr && rr.verdict === 'needs-buff' ? ` · needs ${rr.missing.join(', ')}` : ''}
                    {rr && rr.verdict === 'replan' ? ' · re-plan' : ''}
                  </Text>
                </Text>
              )
            })}
          </Box>
        )}

        {/* The die */}
        {spinning !== null ? (
          <Box gap={2} alignItems="center">
            {die(spinning.face, 'warning')}
            <Box flexDirection="column">
              <Text bold>{spinning.roller} rolls…</Text>
              <Text dimColor>{spinning.action}</Text>
            </Box>
          </Box>
        ) : last !== null ? (
          <Box flexDirection="column" gap={1}>
            <Box gap={2} alignItems="center">
              {die(last.natural, outcomeColor(last.outcome))}
              <Box flexDirection="column" flexGrow={1}>
                <Text bold color={outcomeColor(last.outcome)}>{OUTCOME_TEXT[last.outcome].title}</Text>
                <Text wrap="wrap">
                  {last.roller}: {last.action}
                </Text>
                <Text dimColor>
                  {last.dice.length === 2 ? `${last.dice[0]} & ${last.dice[1]} (${last.edge}) → ` : ''}
                  {last.natural} {signed(last.mod)} = {last.total} vs DC {last.dc}
                </Text>
              </Box>
            </Box>
            <Progress label={`Odds before the roll`} value={last.odds} valueText={pct(last.odds)} />
            {last.modifiers.length > 0 && (
              <Text dimColor wrap="wrap">
                {last.modifiers.map(m => `${m.label} ${signed(m.value)}`).join(' · ')}
              </Text>
            )}
          </Box>
        ) : (
          <Box gap={2} alignItems="center">
            {die('–', undefined)}
            <Text dimColor>No rolls yet.</Text>
          </Box>
        )}

        {/* Paths ahead */}
        {pathList.length > 0 && (
          <Box flexDirection="column">
            <Text bold>Paths ahead</Text>
            {pathList.map(p => (
              <Box flexDirection="column">
                <Text wrap="wrap">
                  <Text bold color="claude">{p.key}</Text> {p.name}{' '}
                  <Text color={p.odds >= 0.65 ? 'success' : p.odds >= 0.4 ? 'warning' : 'error'}>{pct(p.odds)}</Text>
                  <Text dimColor>
                    {' '}DC {p.dc} {signed(p.mod)}
                    {p.edge !== 'none' ? ` ${p.edge}` : ''}
                  </Text>
                </Text>
                {p.note !== '' && <Text dimColor wrap="wrap">   {p.note}</Text>}
              </Box>
            ))}
            <Text dimColor>Or describe your own path. It gets rated the same way.</Text>
          </Box>
        )}

        {/* Party */}
        {c !== null && c.party.length > 0 && (
          <Box flexDirection="column">
            <Text bold>Party</Text>
            {c.party.map(m => {
              const slots = slotsFor(m.cls, lvl.level)
              const pips = '◆'.repeat(m.buffs.length) + '◇'.repeat(Math.max(0, slots - m.buffs.length))
              return (
                <Box flexDirection="column">
                  <Text wrap="wrap">
                    {m.cls.padEnd(8, ' ')} <Text color="suggestion">{pips}</Text>{' '}
                    <Text dimColor>{m.buffs.join(', ')}</Text>
                  </Text>
                  {m.cls.toLowerCase() === 'fighter' &&
                    (c.enchantments ?? []).map(x => (
                      <Text wrap="wrap">
                        <Text color="claude">{'         ✦ '}</Text>
                        {x.text}
                        <Text dimColor>{x.rooms.length ? ` (${x.rooms.join(', ')})` : ''}</Text>
                      </Text>
                    ))}
                </Box>
              )
            })}
          </Box>
        )}

        {/* The Oracle */}
        {c !== null && (
          <Box flexDirection="column">
            <Text>
              <Text bold>Oracle </Text>
              <Text color="claude">{'●'.repeat(c.oracleVisits)}</Text>
              <Text dimColor>{'○'.repeat(Math.max(0, ORACLE_VISITS - c.oracleVisits))}</Text>
              <Text dimColor> {c.oracleVisits} of {ORACLE_VISITS} visits left</Text>
            </Text>
            {c.prophecies.slice(-1).map(p => (
              <Text italic wrap="wrap">“{p.answer}”</Text>
            ))}
          </Box>
        )}

        {/* The Hermit */}
        {c !== null && c.hermitQuestions.length > 0 && (
          <Box flexDirection="column">
            <Text bold>The Hermit asks</Text>
            {c.hermitQuestions.map(q => (
              <Text italic wrap="wrap">  {q}</Text>
            ))}
          </Box>
        )}

        {/* Fog and save point */}
        {c !== null && (
          <Box flexDirection="column">
            <Text>
              <Text bold>Fog </Text>
              <Text color="warning">{hidden.length} hidden</Text> · <Text color="success">{confirmed} confirmed</Text> ·{' '}
              <Text color="error">{wrong} wrong</Text>
            </Text>
            {hidden.slice(0, cols > 50 ? 4 : 2).map(t => {
              const waiting = heraldsOut.find(d => d.status === 'sent' && d.fog.includes(t.id))
              return (
                <Text dimColor wrap="truncate-end">
                  {'  ? '}{t.text}
                  {waiting && <Text color="warning"> ✉ awaiting {waiting.to}</Text>}
                </Text>
              )
            })}
            {heraldsOut.length > 0 && (
              <Text wrap="truncate-end">
                <Text bold>Herald </Text>
                <Text color="warning">{heraldsOut.filter(d => d.status === 'sent').length} awaiting word</Text>
                {heraldsOut.some(d => d.status === 'drafted') && <Text dimColor> · {heraldsOut.filter(d => d.status === 'drafted').length} drafted, not sent</Text>}
              </Text>
            )}
            {heraldsOut.slice(0, cols > 50 ? 3 : 1).map(d => (
              <Text dimColor wrap="truncate-end">  ✉ {d.to}: {d.question}{d.status === 'drafted' ? ' (draft)' : ` · by ${d.neededBy}`}</Text>
            ))}
            <Text dimColor wrap="truncate-end">
              Save point: {c.savePoint || 'none yet'} · Retreats: {c.retreats}
            </Text>
          </Box>
        )}

        {/* Recent rolls */}
        {rollList.length > 1 && (
          <Box flexDirection="column">
            <Text bold>Recent rolls</Text>
            {rollList
              .slice(-6, -1)
              .reverse()
              .map(r => (
                <Text wrap="truncate-end">
                  <Text color={outcomeColor(r.outcome)}>{String(r.total).padStart(2, ' ')}</Text>
                  <Text dimColor> vs {r.dc} </Text>
                  {r.roller}: {r.action}
                </Text>
              ))}
          </Box>
        )}
      </Box>
    )
  })
}

const outcomeColor = (o: Outcome): string =>
  o === 'critical' ? 'claude' : o === 'success' ? 'success' : o === 'cost' ? 'warning' : 'error'
