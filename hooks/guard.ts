// Guards on a save. A save merges this session's changes since its base onto
// what's stored (merge.ts). If the record a session holds went blank while its
// base stayed full (a reload that failed half way, state the engine reset), the
// merge reads every missing skill as deleted and the lost XP as a negative
// delta, and writes that. These checks catch a session whose record can't be
// real before anything is written: in the game's rules XP never falls, a
// skill's record is never removed, the history and the Round Tables only grow,
// and the ledger and rolls only grow until they reach their caps.
// Plain functions, no `$`: the save and the tests both call them.

import type { Progress } from '../types'

type Rec = Partial<Progress> & Record<string, unknown>

const len = (v: unknown) => (Array.isArray(v) ? v.length : 0)
const names = (v: unknown) => new Set((Array.isArray(v) ? v : []).map(x => (x && typeof x === 'object' ? String((x as { name?: unknown }).name ?? '') : '')).filter(Boolean))

// Why the party record this session holds can't be a real continuation of its
// base, or '' when it can. Each reason names what went missing.
export function partyLoss(base: unknown, mine: unknown): string {
  if (!base || typeof base !== 'object' || !mine || typeof mine !== 'object') return ''
  const b = base as Rec
  const m = mine as Rec
  const out: string[] = []
  if (typeof b.xp === 'number' && typeof m.xp === 'number' && m.xp < b.xp) out.push(`XP fell from ${b.xp} to ${m.xp}`)
  const kept = names(m.skills)
  const gone = [...names(b.skills)].filter(n => !kept.has(n))
  if (gone.length > 0) out.push(`${gone.length} skill record${gone.length === 1 ? '' : 's'} vanished`)
  if (len(m.history) < len(b.history)) out.push(`the quest history shrank from ${len(b.history)} to ${len(m.history)}`)
  if (len(m.roundTables) < len(b.roundTables)) out.push(`the Round Tables shrank from ${len(b.roundTables)} to ${len(m.roundTables)}`)
  // An oath is forsaken one at a time, and each is saved before the next.
  if (len(b.creed) - len(m.creed) > 1) out.push(`${len(b.creed) - len(m.creed)} creed oaths vanished at once`)
  return out.join('; ')
}

// What a merged party record must never be, whatever the merge did.
export function partyBroken(theirs: unknown, merged: unknown): string {
  if (!merged || typeof merged !== 'object') return ''
  const m = merged as Rec
  const t = (theirs && typeof theirs === 'object' ? theirs : {}) as Rec
  if (typeof m.xp === 'number' && m.xp < 0) return `XP of ${m.xp}`
  if (typeof t.xp === 'number' && typeof m.xp === 'number' && m.xp < t.xp) return `XP falling from ${t.xp} to ${m.xp}`
  if (len(t.skills) > 0 && len(m.skills) === 0) return 'every skill record emptied'
  return ''
}

// How many of the base's lines a list this session holds has lost, beyond what
// its cap trims from the oldest end. A ledger or roll list only grows until its cap.
export function linesLost(base: unknown, mine: unknown, cap: number): number {
  if (!Array.isArray(base) || !Array.isArray(mine)) return 0
  if (mine.length >= cap) return 0
  const have = new Map<string, number>()
  for (const x of mine) {
    const k = JSON.stringify(x)
    have.set(k, (have.get(k) ?? 0) + 1)
  }
  let lost = 0
  for (const x of base) {
    const k = JSON.stringify(x)
    const n = have.get(k) ?? 0
    if (n > 0) have.set(k, n - 1)
    else lost++
  }
  return lost
}

// The lines this session added since its base: what to keep when its copy is replaced by the stored one.
export function linesAdded(base: unknown[], mine: unknown[]): unknown[] {
  const seen = new Map<string, number>()
  for (const x of base) {
    const k = JSON.stringify(x)
    seen.set(k, (seen.get(k) ?? 0) + 1)
  }
  return mine.filter(x => {
    const k = JSON.stringify(x)
    const n = seen.get(k) ?? 0
    if (n > 0) {
      seen.set(k, n - 1)
      return false
    }
    return true
  })
}

// The ledger entry lines a file holds that a new rendering of it would drop.
export function droppedEntries(existing: string, next: string): string[] {
  const entry = (l: string) => l.startsWith('- `')
  const keep = new Map<string, number>()
  for (const l of next.split('\n').filter(entry)) keep.set(l, (keep.get(l) ?? 0) + 1)
  const out: string[] = []
  for (const l of existing.split('\n').filter(entry)) {
    const n = keep.get(l) ?? 0
    if (n > 0) keep.set(l, n - 1)
    else out.push(l)
  }
  return out
}
