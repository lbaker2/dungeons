import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {
  Campaign,
  Edge,
  FogTile,
  LedgerEntry,
  Member,
  Modifier,
  Outcome,
  Path,
  Progress,
  Proposal,
  Roll,
  RoundTable,
  Seat,
  SkillRecord,
  Stage,
  View,
} from '../types'
import { ABILITY_NAMES, SHEETS, modifierOf, sheetKeyOf } from './classes'
import {
  ALWAYS,
  LEVELS,
  RETRO_MIN,
  blankProgress,
  blankRecord,
  bump,
  defeatXp,
  isEquippable,
  isUnlocked,
  rankLabel,
  levelOf,
  nextLevelOf,
  recordSkills,
  skillState,
  slotsFor,
  unlockLevelOf,
  victoryXp,
} from './levels'

// ---------------------------------------------------------------------------
// State. Change a shape tag when that value's fields change: it declines what
// an earlier version stored, which outlives a reload.
// ---------------------------------------------------------------------------

const campaign = atom({ plugin: 'dungeons', key: 'campaign' } as const, null, { shape: 'campaign-4' })
const rolls = atom({ plugin: 'dungeons', key: 'rolls' } as const, [], { shape: 'rolls-1' })
const paths = atom({ plugin: 'dungeons', key: 'paths' } as const, [], { shape: 'paths-1' })
const ledger = atom({ plugin: 'dungeons', key: 'ledger' } as const, [], { shape: 'ledger-1' })
const tumble = atom({ plugin: 'dungeons', key: 'tumble' } as const, null)
const view = atom({ plugin: 'dungeons', key: 'view' } as const, 'table')
const round = atom({ plugin: 'dungeons', key: 'round' } as const, 0)
const progress = atom({ plugin: 'dungeons', key: 'progress' } as const, blankProgress(), { shape: 'progress-3' })
const sheet = atom({ plugin: 'dungeons', key: 'sheet' } as const, 'fighter')

const PANE = 'dungeons-table'
const PLUGIN = 'dungeons'
const TOOL = (name: string) => `mcp__${PLUGIN}__${name}`
const LEDGER_FILE = '.dungeons/ledger.md'
const ORACLE_VISITS = 3

const STAGES: { id: Stage; name: string }[] = [
  { id: 'tavern', name: 'Tavern' },
  { id: 'muster', name: 'Muster' },
  { id: 'scout', name: 'Scout' },
  { id: 'crawl', name: 'Crawl' },
  { id: 'saves', name: 'Saves' },
  { id: 'boss', name: 'Boss' },
  { id: 'town', name: 'Town' },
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
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const modsOf = (v: unknown): Modifier[] =>
  Array.isArray(v)
    ? v
        .filter((m): m is { label: unknown; value: unknown } => typeof m === 'object' && m !== null)
        .map(m => ({ label: str(m.label, 80) || 'modifier', value: clampInt(m.value, -10, 10, 0) }))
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
  return asked.length > 0 ? asked : [text.trim().slice(0, 300)]
}
const classKey = (cls: string) => cls.toLowerCase().replace(/^dungeons:/, '').trim()
const titleCase = (s: string) => (s.toLowerCase() === 'dm' ? 'DM' : s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// ---------------------------------------------------------------------------
// Tool specs the model reads
// ---------------------------------------------------------------------------

const MOD_SCHEMA = {
  type: 'array',
  description: 'Evidence that moves the odds, each with a short label and a value from -10 to +10.',
  items: {
    type: 'object',
    properties: { label: { type: 'string' }, value: { type: 'integer', minimum: -10, maximum: 10 } },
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
// Questions taken up the mountain, in order, waiting for the Oracle's answer.
const pendingQuestions: string[] = []

function storeKey(name: string): string {
  return `${name}:${cwd}`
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
    oracleVisits: ORACLE_VISITS,
    prophecies: [],
    hermitQuestions: [],
    questDc: 0,
    failedLoadouts: [],
    completed: false,
  }
}

function lockMessage(cls: string, level: number, xp: number): string {
  const at = unlockLevelOf(cls) ?? 1
  const need = LEVELS.find(l => l.level === at)
  return `${titleCase(cls)} unlocks at level ${at}${need ? ` (${need.xp} XP)` : ''}. The party is level ${level} with ${xp} XP.`
}

async function persist($: EngineInterface): Promise<void> {
  if (!cwd) return
  await $.store.set(storeKey('campaign'), await read($, campaign))
  await $.store.set(storeKey('rolls'), (await read($, rolls)).slice(-50))
  await $.store.set(storeKey('ledger'), (await read($, ledger)).slice(-500))
  await $.store.set(storeKey('progress'), await read($, progress))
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
  try {
    await $.fs.write(LEDGER_FILE, `${lines.join('\n')}\n`)
  } catch {
    // The ledger still lives in the pane and the store.
  }
}

async function log($: EngineInterface, actor: string, kind: LedgerEntry['kind'], text: string): Promise<void> {
  const time = `${new Date(await $.clock.now()).toISOString().slice(11, 16)} UTC`
  const entry: LedgerEntry = { round: await read($, round), time, actor, kind, text: text.slice(0, 400) }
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

export const register: Register = on => {
  // --- Session ------------------------------------------------------------

  on('session.start', async ($, e, next) => {
    cwd = e.cwd
    const [c, r, l, pr] = await Promise.all([
      $.store.get(storeKey('campaign')),
      $.store.get(storeKey('rolls')),
      $.store.get(storeKey('ledger')),
      $.store.get(storeKey('progress')),
    ])
    if (pr && typeof pr === 'object') await update($, progress, () => ({ ...blankProgress(), ...(pr as Partial<Progress>) }))
    if (c && typeof c === 'object') await update($, campaign, () => ({ ...blankCampaign(), ...(c as Partial<Campaign>) }))
    if (Array.isArray(r)) await update($, rolls, () => r as Roll[])
    if (Array.isArray(l)) {
      const entries = l as LedgerEntry[]
      await update($, ledger, () => entries)
      await update($, round, () => entries.reduce((m, x) => Math.max(m, x.round), 0))
    }

    await $.command.register({
      name: 'dungeon-table',
      description: 'Open the Dungeons & Deployments table: quest, party, dice and ledger',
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
        'Record that a skill was reforged: its SKILL.md was edited with a change the Round Table approved. ' +
        'Edit the file first, then call this. The skill is tempering and earns its next rank (+1, +2…) on its next won quest. A flagged skill\'s failures are cleared to start fresh. ' +
        'Reforging found loot makes it your own fork: its fingerprint is updated to the new file.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          change: { type: 'string', description: 'What changed in the skill, in one or two lines.' },
          path: { type: 'string', description: 'The SKILL.md that was edited, for found loot.' },
        },
        required: ['name', 'change'],
      },
    })

    await $.tool.register({
      name: 'round_table',
      title: 'Round Table',
      isDeferred: false,
      description:
        'Record the Round Table held after a quest or a failed attempt: one line from each seat (Fighter, Cleric, Paladin, Boss, Hermit, Bard, or whoever took part) and the skill changes it proposes, with the player\'s decision on each. ' +
        'Each line lands in the ledger and on the table. Forge the approved changes afterwards with the forge tool.',
      inputSchema: {
        type: 'object',
        properties: {
          seats: {
            type: 'array',
            items: {
              type: 'object',
              properties: { seat: { type: 'string' }, says: { type: 'string' } },
              required: ['seat', 'says'],
            },
          },
          proposals: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                skill: { type: 'string' },
                change: { type: 'string' },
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
          winCondition: { type: 'string', description: '"You\'ll know you\'ve won when…"' },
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
    if (e.origin.kind === 'composer' && (await read($, campaign)) !== null) {
      await update($, round, n => n + 1)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // --- Commands -----------------------------------------------------------

  on('command.run', { command: 'dungeon-table' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Dungeon table', focus: true })
    return { text: 'The dungeon table is open.' }
  })

  // --- roll_check ---------------------------------------------------------

  on('tool.run', { tool: 'mcp__dungeons__roll_check' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const action = str(a.action, 120) || 'a check'
    const roller = titleCase(classKey(str(a.roller, 40) || 'DM'))
    const dc = clampInt(a.dc, 1, 30, 15)
    const modifiers = modsOf(a.modifiers)
    const mod = modifiers.reduce((s, m) => s + m.value, 0)
    const edge = edgeOf(a.edge)
    const odds = oddsOf(dc, mod, edge)

    openPane($)

    // Tumble the die on the table before it settles.
    for (let i = 0; i < 10; i++) {
      await update($, tumble, () => ({ face: d20(), action, roller }))
      await $.clock.sleep(55 + i * 14)
    }

    const dice = edge === 'none' ? [d20()] : [d20(), d20()]
    const natural = edge === 'advantage' ? Math.max(...dice) : edge === 'disadvantage' ? Math.min(...dice) : (dice[0] ?? 1)
    const total = natural + mod
    const outcome = outcomeOf(natural, total, dc)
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
    }

    await update($, rolls, list => [...list, roll].slice(-50))
    await update($, tumble, () => null)
    const landed = outcome === 'critical' || outcome === 'success' || outcome === 'cost'
    await update($, progress, p => bump(p, sheetKeyOf(roller), { rolls: 1, wins: landed ? 1 : 0 }))

    if (outcome === 'critical') $.ui.toast(`Natural 20 on ${action}. Critical success.`)
    if (outcome === 'fumble') $.ui.toast(`Natural 1 on ${action}. A fog tile flips.`)
    if (outcome === 'retreat') {
      await update($, campaign, c => (c ? { ...c, retreats: c.retreats + 1 } : c))
    }

    const { title, guide } = OUTCOME_TEXT[outcome]
    const diceText = dice.length === 2 ? `rolled ${dice[0]} and ${dice[1]}, kept ${natural}` : `rolled ${natural}`
    await log($, roller, 'roll', `rolled for **${action}**: ${diceText} ${signed(mod)} = ${total} vs DC ${dc} (${pct(odds)} odds) → ${title}`)

    const text = [
      `${title} ${roller} ${diceText} ${signed(mod)} = ${total} vs DC ${dc}. The odds were ${pct(odds)}${edge !== 'none' ? ` with ${edge}` : ''}.`,
      `Next: ${guide}`,
    ].join('\n')

    return { result: text }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- scry_paths ---------------------------------------------------------

  on('tool.run', { tool: 'mcp__dungeons__scry_paths' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const raw = Array.isArray(a.paths) ? a.paths.slice(0, 4) : []
    const list: Path[] = raw
      .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
      .map((p, i) => {
        const modifiers = modsOf(p.modifiers)
        const mod = modifiers.reduce((s, m) => s + m.value, 0)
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
    const win = str(a.winCondition, 240)
    if (win && win !== c.winCondition) {
      c.winCondition = win
      notes.push(`set the win condition: ${win}`)
    }
    const stage = STAGES.find(s => s.id === a.stage)
    if (stage && stage.id !== c.stage) {
      c.stage = stage.id
      notes.push(`moved the party to **${stage.name}**`)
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
        const asked = Array.isArray(rec.buffs) ? rec.buffs.map(b => str(b, 60)).filter(Boolean) : []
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
      c.retreats += 1
      notes.push(`retreated to ${c.savePoint || 'the last save point'}: ${retreat}`)
    }
    const note = str(a.note, 400)
    if (note) notes.push(note)

    await update($, campaign, () => c)
    openPane($)
    for (const n of notes) await log($, actor, 'campaign', n)
    if (notes.length === 0) await persist($)

    const hidden = c.fog.filter(t => t.status === 'hidden').length
    const text = [
      `Quest: ${c.quest || '(none yet)'} · Stage: ${STAGES.find(s => s.id === c.stage)?.name}`,
      c.winCondition ? `Win when: ${c.winCondition}` : 'No win condition yet: set one in the tavern.',
      `Party: ${c.party.map(p => `${p.cls}${p.buffs.length ? ` [${p.buffs.join(', ')}]` : ''}`).join(', ') || '(none)'}`,
      `Fog: ${hidden} hidden, ${c.fog.filter(t => t.status === 'confirmed').length} confirmed, ${c.fog.filter(t => t.status === 'wrong').length} wrong`,
      `Save point: ${c.savePoint || '(none)'} · Retreats: ${c.retreats}`,
      `Oracle: ${c.oracleVisits} of ${ORACLE_VISITS} visits left`,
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
    const loadout = c.party.flatMap(m => m.buffs)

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
      history: [...p.history, { quest: c.quest, dc, outcome: won ? 'victory' : 'defeat', xp, loadout, retro } as const].slice(-30),
      levelUp: leveled ? toLevel.level : p.levelUp,
    }))
    await update($, campaign, cur =>
      cur
        ? {
            ...cur,
            completed: won,
            stage: (won ? 'town' : 'scout') as Stage,
            party: cur.party.map(m => ({ ...m, buffs: [] })),
            failedLoadouts: won ? cur.failedLoadouts : [...cur.failedLoadouts, loadout],
          }
        : cur,
    )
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
        ? 'Buffs have expired. The quest is complete.'
        : retro.length >= RETRO_MIN
          ? `The party is back at the crossroads. Re-equip with a different loadout than [${loadout.join(', ') || 'no buffs'}], re-scout and try again, or split the quest.`
          : `No XP without a retro of at least ${RETRO_MIN} characters. Write what was learned and what to equip differently, then the party goes back to the crossroads.`,
      'Next: hold the Round Table (dungeons:round-table).',
    ]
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
    const name = str(a.name, 80)
    const change = str(a.change, 300)
    if (!name || !change) return { result: 'Name the skill and the change.' }
    const prog = await read($, progress)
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
        proposals: t.proposals.map(pr => (pr.skill === name && pr.status === 'approved' ? { ...pr, status: 'forged' as const } : pr)),
      })),
    }))
    openPane($)
    await log($, 'Forge', 'forge', `reforged **${name}**: ${change}`)
    return {
      result: `${name} is reforged and tempering. It earns its next rank on its next won quest${isLoot ? ', and is now your own fork of the found item' : ''}.`,
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  on('tool.run', { tool: 'mcp__dungeons__round_table' }, async ($, e) => {
    const a = e as unknown as Record<string, unknown>
    const c = await read($, campaign)
    const seats: Seat[] = (Array.isArray(a.seats) ? a.seats : [])
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .map(x => ({ seat: titleCase(classKey(str(x.seat, 40) || 'Seat')), says: str(x.says, 300) }))
      .filter(x => x.says)
      .slice(0, 12)
    const proposals: Proposal[] = (Array.isArray(a.proposals) ? a.proposals : [])
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .map(x => ({
        skill: str(x.skill, 80),
        change: str(x.change, 300),
        status: (x.status === 'approved' ? 'approved' : x.status === 'declined' ? 'declined' : 'proposed') as Proposal['status'],
      }))
      .filter(x => x.skill && x.change)
      .slice(0, 12)
    const prog = await read($, progress)
    const last = prog.history.at(-1)
    const table: RoundTable = {
      quest: c?.quest ?? last?.quest ?? '',
      outcome: last?.outcome ?? 'in progress',
      seats,
      proposals,
    }
    await update($, progress, p => ({ ...p, roundTables: [...p.roundTables, table].slice(-10) }))
    openPane($)
    await log($, 'Round Table', 'table', `convened after **${table.quest || 'the quest'}** (${table.outcome})`)
    for (const s of seats) await log($, s.seat, 'table', `at the Round Table: “${s.says}”`)
    for (const pr of proposals) await log($, 'Round Table', 'table', `${pr.status}: ${pr.skill}, ${pr.change}`)
    const approved = proposals.filter(p => p.status === 'approved')
    const open = proposals.filter(p => p.status === 'proposed')
    return {
      result: [
        `The Round Table is recorded: ${seats.length} seats spoke, ${proposals.length} changes proposed.`,
        open.length ? `Put these to the player for a yes or no: ${open.map(p => `${p.skill} (${p.change})`).join('; ')}.` : '',
        approved.length
          ? `Approved: edit each skill's SKILL.md, then call forge for it: ${approved.map(p => p.skill).join(', ')}.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'dungeons: the dice table hit an error. Try the call again.' }))

  // --- The automatic ledger -----------------------------------------------

  // A class agent entering the dungeon. The Oracle answers only while the
  // quest has visits left.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const type = e.subagent_type ?? ''
    if (type.startsWith(`${PLUGIN}:`)) {
      const cls = classKey(type)
      const prog = await read($, progress)
      const lvl = levelOf(prog.xp)
      if (!ALWAYS.includes(cls) && !isUnlocked(cls, lvl.level)) {
        await log($, titleCase(cls), 'turn', `is still locked: ${lockMessage(cls, lvl.level, prog.xp)}`)
        return { deny: `${lockMessage(cls, lvl.level, prog.xp)} Use an unlocked class for this.` }
      }
      await update($, progress, p => bump(p, sheetKeyOf(cls), { turns: 1 }))
    }
    if (type === `${PLUGIN}:oracle`) {
      const c = (await read($, campaign)) ?? blankCampaign()
      if (c.oracleVisits <= 0) {
        await log($, 'Oracle', 'turn', `turned away a visitor: no visits left this quest`)
        return {
          deny: `The Oracle has spoken ${ORACLE_VISITS} times this quest and will not speak again until the next one. Decide with the player, or let the dice decide.`,
        }
      }
      await update($, campaign, () => ({ ...c, oracleVisits: c.oracleVisits - 1 }))
      pendingQuestions.push(e.description)
      openPane($)
      await log($, 'Oracle', 'turn', `is visited (${c.oracleVisits - 1} left): ${e.description}`)
      return next(e)
    }
    if (type === `${PLUGIN}:hermit`) {
      openPane($)
      await log($, 'Hermit', 'turn', `is visited: ${e.description}`)
      return next(e)
    }
    if (type.startsWith(`${PLUGIN}:`)) {
      await log($, titleCase(classKey(type)), 'turn', `enters: ${e.description}`)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // A class agent reporting back. A prophecy is kept word for word.
  on('agent.report', async ($, e, next) => {
    if (e.subagentType === `${PLUGIN}:oracle`) {
      const answer = e.text.trim().slice(0, 400)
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
      const first = e.text.replace(/\s+/g, ' ').trim().slice(0, 220)
      const verb = e.status === 'completed' ? 'reports' : e.status === 'failed' ? 'falls' : 'is stopped'
      await log($, titleCase(classKey(e.subagentType)), 'turn', `${verb}: ${first}${e.text.length > 220 ? '…' : ''}`)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // A commit is a save point.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    if ((await read($, campaign)) !== null && /\bgit\s+commit\b/.test(e.command) && ran.deny === undefined && ran.isError !== true) {
      const msg = /-m\s+(?:"([^"]+)"|'([^']+)')/.exec(e.command)
      const subject = (msg?.[1] ?? msg?.[2] ?? 'a commit').split('\n')[0]?.slice(0, 100) ?? 'a commit'
      await update($, campaign, c => (c ? { ...c, savePoint: subject } : c))
      await log($, 'Party', 'save', `cleared a room and left a save point: ${subject}`)
    }
    return ran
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
    const pathList = await read($, paths)
    const spinning = await read($, tumble)
    const entries = await read($, ledger)
    const roundNow = await read($, round)
    const prog = await read($, progress)
    const lvl = levelOf(prog.xp)
    const nextLvl = nextLevelOf(prog.xp)
    const cols = e.props.bodyColumns
    const rows = e.viewport?.rows ?? 30

    const tabs = (
      <Box gap={1} flexWrap="wrap">
        <Button key="tab-table" label="Table" variant={current === 'table' ? 'primary' : 'secondary'} onPress={() => update($, view, (): View => 'table')} />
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
              {(prog.roundTables.at(-1)?.seats ?? []).map(st => (
                <Text wrap="wrap">
                  <Text color="claude">{st.seat}</Text> <Text italic>“{st.says}”</Text>
                </Text>
              ))}
              {(prog.roundTables.at(-1)?.proposals ?? []).map(pr => (
                <Text wrap="wrap">
                  <Text color={pr.status === 'forged' ? 'success' : pr.status === 'declined' ? 'error' : pr.status === 'approved' ? 'claude' : 'warning'}>
                    {pr.status === 'forged' ? '⚒ forged' : pr.status}
                  </Text>
                  <Text> {pr.skill}</Text>
                  <Text dimColor> {pr.change}</Text>
                </Text>
              ))}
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
              Nothing recorded yet. Every turn, roll, stage change and commit lands here, and in {LEDGER_FILE}.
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
          <Text dimColor>Also written to {LEDGER_FILE}</Text>
        </Box>
      )
    }

    const last = rollList.at(-1) ?? null
    const stageIndex = c ? STAGES.findIndex(s => s.id === c.stage) : -1
    const hidden = c ? c.fog.filter(t => t.status === 'hidden') : []
    const wrong = c ? c.fog.filter(t => t.status === 'wrong').length : 0
    const confirmed = c ? c.fog.filter(t => t.status === 'confirmed').length : 0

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
                <Text wrap="wrap">
                  {m.cls.padEnd(8, ' ')} <Text color="suggestion">{pips}</Text>{' '}
                  <Text dimColor>{m.buffs.join(', ')}</Text>
                </Text>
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
            {hidden.slice(0, cols > 50 ? 4 : 2).map(t => (
              <Text dimColor wrap="truncate-end">  ? {t.text}</Text>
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
