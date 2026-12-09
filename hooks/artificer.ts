// The Artificer's workshop. The party names what it needs at the Round Table
// and why; the Artificer, a fresh agent with no stake in the quest's story,
// crafts the skill: the smallest change that meets the need, or a new skill, and
// a trial that shows it works. A forge is only recorded against an open
// commission, with a trial that passed (or one the player chose to skip).
// Plain functions, no `$`: the tools and the tests both call them.

import type { Commission, Proposal } from '../types'

export const WORKSHOP = {
  // Artificer visits per commission before it goes back to the player.
  rounds: 3,
  why: 400,
  evidence: 400,
  doneWhen: 300,
}

// Approved proposals become commissions, numbered w1, w2... after the ones the party has.
export function commissionsFrom(proposals: Proposal[], existing: Commission[], quest: string, at: number): { proposals: Proposal[]; added: Commission[] } {
  const taken = new Set(existing.map(c => c.id))
  let n = 1
  const added: Commission[] = []
  const out = proposals.map(p => {
    if (p.status !== 'approved') return p
    while (taken.has(`w${n}`)) n++
    const id = `w${n}`
    taken.add(id)
    added.push({
      id,
      skill: p.skill,
      isNew: p.isNew === true,
      need: p.change,
      why: p.why ?? '',
      evidence: p.evidence ?? '',
      doneWhen: p.doneWhen ?? '',
      quest,
      status: 'open',
      rounds: 0,
      at,
    })
    return { ...p, commission: id }
  })
  return { proposals: out, added }
}

// Which open commissions a dispatch is for: the ids its prompt names, or the
// only open one.
export function commissionsNamed(prompt: string, open: Commission[]): Commission[] {
  const ids = new Set((prompt.match(/\bw\d+\b/g) ?? []).map(x => x.toLowerCase()))
  const named = open.filter(c => ids.has(c.id))
  if (named.length > 0) return named
  return open.length === 1 ? open : []
}

export function commissionBrief(cs: Commission[], house = ''): string {
  return [
    '## Your commission',
    'The party named what it needs and why at the Round Table, and the player approved it. You craft it. You decide how; the party decided what.',
    house ? `A skill from a plugin (a name like dungeons:dice) lives in a cache that every update replaces: change it in this repository's house rules instead, ${house}, under a "## <skill>" heading. The rules there load with the skill and win where the two disagree.` : '',
    ...cs.map(c =>
      [
        `### ${c.id}: ${c.isNew ? `a new skill, ${c.skill}` : c.skill}`,
        `Needed: ${c.need}`,
        c.why ? `Why: ${c.why}` : '',
        c.evidence ? `Evidence: ${c.evidence}` : '',
        c.doneWhen ? `Done when: ${c.doneWhen}` : '',
        c.quest ? `From the quest: ${c.quest}` : '',
        c.rounds > 1 ? `This is visit ${c.rounds} of ${WORKSHOP.rounds}: read the last trial's answer in your brief and fix what it showed.` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  ]
    .filter(Boolean)
    .join('\n\n')
}
