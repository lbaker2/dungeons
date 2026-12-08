// The party's creed: standing rules the whole party keeps on every quest, such
// as how it writes. A buff is granted for one dungeon and takes a slot; an oath
// is sworn once and binds every class it names, every quest, with no slot. Each
// oath is a skill: every agent it binds is told to load it before it starts, and
// it counts as carried wherever a skill is checked. Only the player swears or
// forsakes an oath. A creed can come from the plugin's options (every party the
// player leads) or be sworn by one party (this repository).
// Plain functions, no `$`: the gate and the tests both call them.

import type { Oath } from '../types'

export const CREED = { max: 6, why: 200, name: 60 }

// The creed in the plugin's options: "plain-writing, commit-style:bard+fighter".
// A skill with no classes binds the whole party.
export function creedOption(text: string): Oath[] {
  return text
    .split(/[,\n]/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, CREED.max)
    .map(item => {
      const [name = '', who = ''] = item.split(':')
      return {
        name: name.trim().slice(0, CREED.name),
        classes: who.split('+').map(c => c.trim().toLowerCase()).filter(Boolean),
        why: 'Sworn in your plugin options: it binds every party you lead.',
        at: 0,
        everywhere: true,
      }
    })
    .filter(o => o.name)
}

// Both creeds, the party's own first; a skill sworn in both counts once, for
// the classes either names.
export function creedOf(party: Oath[] | undefined, everywhere: Oath[]): Oath[] {
  const out: Oath[] = []
  for (const o of [...(party ?? []), ...everywhere]) {
    const had = out.find(x => x.name === o.name)
    if (!had) out.push({ ...o, classes: [...o.classes] })
    else if (had.classes.length > 0) had.classes = o.classes.length === 0 ? [] : [...new Set([...had.classes, ...o.classes])]
  }
  return out
}

export function binds(o: Oath, cls: string): boolean {
  return o.classes.length === 0 || o.classes.includes(cls.toLowerCase())
}

export function creedFor(cls: string, creed: Oath[]): Oath[] {
  return creed.filter(o => binds(o, cls))
}

// What an agent the creed binds is told, before its own brief.
export function creedBrief(cls: string, creed: Oath[]): string {
  const mine = creedFor(cls, creed)
  if (mine.length === 0) return ''
  return [
    "## The party's creed",
    'Standing rules this party keeps on every quest. They take no buff slot. Load each with the Skill tool before you start, and keep it in everything you do and write:',
    ...mine.map(o => `- ${o.name}${o.why && !o.everywhere ? `: ${o.why}` : ''}`),
  ].join('\n')
}

export function whoLine(o: Oath): string {
  return o.classes.length === 0 ? 'the whole party' : o.classes.map(c => c.charAt(0).toUpperCase() + c.slice(1)).join(', ')
}
