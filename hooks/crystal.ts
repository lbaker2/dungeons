// The crystal ball's calibration: plain functions, no `$`, so tests and the pane share them.

import type { CalRecord } from '../types'

// The ball reads cloudy until it has looked into this many rooms that were then
// played, and clear once it has this many and beats the party's own estimates.
export const HAZY_AT = 10
export const CLEAR_AT = 30
// A clear ball can send a room back to the Wizard when it reads below this.
export const CLEAR_VETO = 0.5

export type Clarity = {
  label: 'Cloudy' | 'Hazy' | 'Clear'
  read: number
  // Brier scores over the rooms the ball read: lower is better, 0.25 is a coin flip.
  ball: number | null
  wizard: number | null
  fighter: number | null
}

const brier = (pairs: [number, boolean][]): number | null =>
  pairs.length === 0 ? null : pairs.reduce((s, [p, y]) => s + (p - (y ? 1 : 0)) ** 2, 0) / pairs.length

export const clarityOf = (records: CalRecord[]): Clarity => {
  const read = records.filter(r => typeof r.ball === 'number')
  const ball = brier(read.map(r => [r.ball as number, r.cleared]))
  const wizard = brier(read.map(r => [r.wizard, r.cleared]))
  const fighter = brier(read.filter(r => typeof r.fighter === 'number').map(r => [r.fighter as number, r.cleared]))
  let label: Clarity['label'] = 'Cloudy'
  if (read.length >= HAZY_AT) label = 'Hazy'
  if (read.length >= CLEAR_AT && ball !== null && wizard !== null && ball <= wizard && (fighter === null || ball <= fighter)) label = 'Clear'
  return { label, read: read.length, ball, wizard, fighter }
}

export const brierText = (b: number | null): string => (b === null ? '–' : b.toFixed(2))
