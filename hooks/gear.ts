// The Fighter's model and effort follow the room: easy rooms on Sonnet at
// medium, harder ones on Sonnet at high, the hardest on Opus. Every scored room
// records who built it, so the ledger shows whether the cheaper tiers hold up.
// Plain functions, no `$`: the gate and the tests both call them.

export const FIGHTER_GEAR: { below: number; model: 'sonnet' | 'opus'; effort: 'medium' | 'high' }[] = [
  { below: 12, model: 'sonnet', effort: 'medium' },
  { below: 15, model: 'sonnet', effort: 'high' },
  { below: Infinity, model: 'opus', effort: 'high' },
]

export function fighterGear(dc: number): { model: 'sonnet' | 'opus'; effort: 'medium' | 'high' } {
  const g = FIGHTER_GEAR.find(x => dc < x.below) ?? { model: 'opus' as const, effort: 'high' as const }
  return { model: g.model, effort: g.effort }
}
