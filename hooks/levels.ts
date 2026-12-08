// The leveling rules: plain functions, no `$`, so tests and the pane share them.

import type { ClassRecord, Modifier, Progress, SkillRecord } from '../types'

export type Level = {
  level: number
  title: string
  xp: number
  maxDc: number
  unlocks: string[]
  note: string
}

export const LEVELS: Level[] = [
  { level: 1, title: 'Novice', xp: 0, maxDc: 10, unlocks: ['fighter', 'cleric', 'bard', 'wizard'], note: 'Fighter, Cleric, Bard and Wizard' },
  { level: 2, title: 'Adept', xp: 100, maxDc: 12, unlocks: ['rogue', 'hermit'], note: 'Rogue and the Hermit' },
  { level: 3, title: 'Veteran', xp: 300, maxDc: 15, unlocks: ['ranger'], note: 'Ranger, and the Paladin’s extra lenses' },
  { level: 4, title: 'Champion', xp: 600, maxDc: 18, unlocks: ['oracle'], note: 'The Oracle, and parallel Fighters' },
  { level: 5, title: 'Legend', xp: 1000, maxDc: 30, unlocks: [], note: 'Legendary quests: live migrations and multi-service work' },
]

// Always at the table, whatever the level: the saves, the boss, the DM, the crystal ball, the cartographer and the herald.
export const ALWAYS = ['paladin', 'boss', 'dungeon-master', 'crystal-ball', 'cartographer', 'herald', 'archmage', 'arcanum', 'artificer']

// The most buff slots a class can ever hold. A party holds one slot per level
// up to this cap. The Paladin's extra lenses start at level 3.
const SLOT_CAP: Record<string, number> = {
  bard: 2,
  rogue: 3,
  fighter: 3,
  cleric: 3,
  wizard: 4,
  ranger: 4,
  paladin: 3,
}

export const blankProgress = (): Progress => ({ xp: 0, skills: [], history: [], levelUp: null, classes: {}, roundTables: [] })

export const blankRecord = (): ClassRecord => ({ turns: 0, rolls: 0, wins: 0, quests: 0, victories: 0 })

// Adds to one character's record.
export const bump = (p: Progress, key: string, add: Partial<ClassRecord>): Progress => {
  const cur = p.classes[key] ?? blankRecord()
  const next: ClassRecord = {
    turns: cur.turns + (add.turns ?? 0),
    rolls: cur.rolls + (add.rolls ?? 0),
    wins: cur.wins + (add.wins ?? 0),
    quests: cur.quests + (add.quests ?? 0),
    victories: cur.victories + (add.victories ?? 0),
  }
  return { ...p, classes: { ...p.classes, [key]: next } }
}

export const levelOf = (xp: number): Level => {
  let found = LEVELS[0] as Level
  for (const l of LEVELS) if (xp >= l.xp) found = l
  return found
}

export const nextLevelOf = (xp: number): Level | null => LEVELS.find(l => l.xp > xp) ?? null

export const unlockLevelOf = (cls: string): number | null => {
  const key = cls.toLowerCase()
  if (ALWAYS.includes(key)) return 1
  const found = LEVELS.find(l => l.unlocks.includes(key))
  return found ? found.level : null
}

export const isUnlocked = (cls: string, level: number): boolean => {
  const at = unlockLevelOf(cls)
  return at === null || at <= level
}

export const slotsFor = (cls: string, level: number): number => {
  const key = cls.toLowerCase()
  if (key === 'paladin') return Math.max(0, Math.min(SLOT_CAP.paladin ?? 3, level - 2))
  return Math.min(SLOT_CAP[key] ?? 2, level)
}

// XP. Nothing is paid for lucky rolls, or the DCs would drift down.
export const victoryXp = (dc: number, blockersCaught: number, merged: boolean): number =>
  dc * 5 + Math.min(5, Math.max(0, blockersCaught)) * 10 + (merged ? 25 : 0)

// A failed attempt pays only when its retro says what was learned.
export const RETRO_MIN = 40
export const defeatXp = (dc: number, retro: string): number => (retro.trim().length >= RETRO_MIN ? 25 + dc * 2 : 0)

export const isAttuned = (s: SkillRecord): boolean => s.wins >= 3 && s.wins >= s.fails * 2
// Flags count only what happened since the skill was last forged.
export const isFlagged = (s: SkillRecord): boolean => {
  const fails = s.fails - (s.forgedFails ?? 0)
  const wins = s.wins - (s.forgedWins ?? 0)
  return fails >= 2 && fails > wins
}

export const RANKS = ['Common', '+1', '+2', '+3']
export const rankLabel = (s: SkillRecord): string => {
  const r = s.rank ?? 0
  if (r >= 3 && isAttuned(s)) return 'Legendary'
  return RANKS[Math.min(r, RANKS.length - 1)] ?? 'Common'
}

// Found loot can't be equipped until it's identified, and never when cursed.
export const isEquippable = (s: SkillRecord | undefined): boolean =>
  !s || s.source === undefined || s.source === 'own' || s.status === 'identified'

export const skillState = (s: SkillRecord): 'attuned' | 'flagged' | 'proving' =>
  isAttuned(s) ? 'attuned' : isFlagged(s) ? 'flagged' : 'proving'

// Credits each equipped skill with the quest's outcome.
export const recordSkills = (skills: SkillRecord[], loadout: string[], won: boolean): SkillRecord[] => {
  const out = skills.map(s => ({ ...s }))
  for (const name of new Set(loadout)) {
    let s = out.find(x => x.name === name)
    if (!s) {
      s = { name, quests: 0, wins: 0, fails: 0 }
      out.push(s)
    }
    s.quests += 1
    if (won) {
      s.wins += 1
      if (s.tempering) {
        s.rank = (s.rank ?? 0) + 1
        s.tempering = false
      }
    } else s.fails += 1
  }
  return out
}

// What the party carries, for evidence that depends on a skill.
export type Loadout = { carried: Set<string>; records: SkillRecord[] }

// A modifier tied to a skill counts only while the skill is carried: one more
// when the skill is attuned, and -1 instead when it's flagged.
export const effectiveMod = (m: Modifier, load: Loadout): { value: number; active: boolean; record: 'attuned' | 'flagged' | 'proving' | null } => {
  if (!m.skill) return { value: m.value, active: true, record: null }
  if (!load.carried.has(m.skill)) return { value: 0, active: false, record: null }
  const rec = load.records.find(r => r.name === m.skill)
  if (rec && isFlagged(rec)) return { value: -1, active: true, record: 'flagged' }
  if (rec && isAttuned(rec)) return { value: m.value + 1, active: true, record: 'attuned' }
  return { value: m.value, active: true, record: 'proving' }
}

export const sumMods = (mods: Modifier[], load: Loadout): number => mods.reduce((s, m) => s + effectiveMod(m, load).value, 0)
