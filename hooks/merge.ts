// Saves that merge. Two sessions can play in the same repository at once: the
// same party, and maybe the same campaign. Each keeps the value it last read or
// wrote (the base), so when it saves it can tell its own changes from the other
// session's and keep both, instead of the last save erasing the first.
//
// merge3(base, mine, theirs): what changed between base and mine is applied on
// top of theirs, the value stored now.
// - Values one side didn't touch take the other side's.
// - Numbers both sides changed are counters (XP, wins, visits): both deltas add.
// - Objects merge key by key.
// - Lists of records with unique ids merge record by record; lists without
//   them (ledger lines, rolls) keep theirs, drop what mine removed, and append
//   what mine added.
// - Anything else both sides changed: mine wins, as the most recent save.
// Plain functions, no `$`: the save and the tests both call them.

type Rec = Record<string, unknown>

const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b)

// What names a record in a list: its id, else its name (a skill's record),
// else its class (a party member).
const ID_FIELDS = ['id', 'name', 'class'] as const

function idField(lists: unknown[][]): (typeof ID_FIELDS)[number] | null {
  const all = lists.flat()
  if (all.length === 0) return null
  return ID_FIELDS.find(f => all.every(x => isObj(x) && (typeof x[f] === 'string' || typeof x[f] === 'number'))) ?? null
}

function idsOf(list: unknown[], field: string): string[] | null {
  const ids = list.map(x => String((x as Rec)[field]))
  return new Set(ids).size === ids.length ? ids : null
}

function mergeById(base: unknown[], mine: unknown[], theirs: unknown[], b: string[], m: string[], t: string[]): unknown[] {
  const at = (list: unknown[], ids: string[], id: string) => {
    const i = ids.indexOf(id)
    return i === -1 ? undefined : list[i]
  }
  const out: unknown[] = []
  for (const [i, id] of t.entries()) {
    const was = at(base, b, id)
    const now = at(mine, m, id)
    if (now === undefined) {
      // Mine removed it, unless theirs changed it since: then keep theirs.
      if (was !== undefined && same(was, theirs[i])) continue
      out.push(theirs[i])
    } else {
      out.push(was === undefined ? now : merge3(was, now, theirs[i]))
    }
  }
  for (const [i, id] of m.entries()) {
    if (t.includes(id)) continue
    // Theirs removed one mine kept unchanged: it stays removed.
    if (b.includes(id) && same(at(base, b, id), mine[i])) continue
    out.push(mine[i])
  }
  return out
}

function mergeLines(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] {
  const key = (x: unknown) => JSON.stringify(x)
  const count = (list: unknown[]) => {
    const n = new Map<string, number>()
    for (const x of list) n.set(key(x), (n.get(key(x)) ?? 0) + 1)
    return n
  }
  const inBase = count(base)
  const inMine = count(mine)
  // What mine dropped from the base (a trimmed log, a cleared list).
  const dropped = new Map<string, number>()
  for (const [k, n] of inBase) {
    const left = n - (inMine.get(k) ?? 0)
    if (left > 0) dropped.set(k, left)
  }
  const out: unknown[] = []
  for (const x of theirs) {
    const k = key(x)
    const d = dropped.get(k) ?? 0
    if (d > 0) {
      dropped.set(k, d - 1)
      continue
    }
    out.push(x)
  }
  // What mine added since the base.
  const seen = new Map(inBase)
  for (const x of mine) {
    const k = key(x)
    const n = seen.get(k) ?? 0
    if (n > 0) {
      seen.set(k, n - 1)
      continue
    }
    out.push(x)
  }
  return out
}

export function merge3(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (theirs === undefined) return mine
  if (same(mine, base)) return theirs
  if (same(theirs, base)) return mine
  if (typeof base === 'number' && typeof mine === 'number' && typeof theirs === 'number') return theirs + (mine - base)
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : []
    const f = idField([b, mine, theirs])
    const ib = f && idsOf(b, f)
    const im = f && idsOf(mine, f)
    const it = f && idsOf(theirs, f)
    if (ib && im && it) return mergeById(b, mine, theirs, ib, im, it)
    return mergeLines(b, mine, theirs)
  }
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}
    const out: Rec = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      if (!(k in mine)) {
        // Mine deleted the key: keep the deletion unless theirs changed it.
        if (k in b && same(b[k], theirs[k])) continue
        out[k] = theirs[k]
        continue
      }
      // Theirs deleted a key mine left as it was: it stays deleted.
      if (!(k in theirs) && k in b && same(b[k], mine[k])) continue
      const v = merge3(b[k], mine[k], theirs[k])
      if (v !== undefined) out[k] = v
    }
    return out
  }
  return mine
}
