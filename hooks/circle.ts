// The Circle of Wizards: several Wizards plan the same quest blind, each
// putting its plan through the failure trial, and the Archmage rules on them.
// Agreement is evidence; a split is fog. Before the Circle sits, the Keeper of
// the Arcanum researches how this is built elsewhere and where it breaks, and
// hands every Wizard the same codex: evidence from outside the models, so blind
// agreement isn't one model's training repeated. Every stop in a trial cites a
// codex source, a URL or our code. Plain functions, no `$`: the tool and the
// tests both call them.

import type { Campaign, Circle, CirclePlan, Codex, CodexPitfall, CodexSource, SourceTier, TrialLine } from '../types'

export const CIRCLE = {
  // A build or plan quest this hard needs the Circle's ruling before rooms are planned.
  minDc: 13,
  // Wizards in the Circle: two, one more for a hard quest, one more for a very hard or risky one.
  base: 2,
  max: 5,
  // A plan walks at least this many ways it breaks at the end.
  trialMin: 3,
  trialMax: 8,
  approach: 700,
  failure: 160,
  stop: 200,
  cite: 200,
  why: 400,
  open: 6,
  // The Circle's agreement, as a modifier the Wizard may rate the ruled path with.
  agreeBonus: 2,
}

export const CODEX = {
  topic: 160,
  blueprint: 900,
  pitfalls: 10,
  pitfall: 240,
  sources: 10,
  title: 100,
  ref: 300,
  note: 160,
  gaps: 300,
}

export const TIER_WORDS: Record<SourceTier, string> = {
  canon: 'official docs, specs, the maintainers, our own code',
  field: 'well-known engineering write-ups, books, talks, named postmortems',
  hint: 'a blog post or forum answer: a lead, not a reason',
}

// The kinds of end a plan can meet, whatever the terrain. Each Wizard walks its
// plan to the end and plays the ones that apply.
export const TRIAL_PROMPTS = [
  'a crash or kill halfway through (what state is left, and who cleans it up?)',
  'the same thing happening twice: a retry, a duplicate message, a double click, a replayed request',
  'two actors at once: a race, a stale read, a slow worker that wakes up after someone else took over',
  'a dependency that is slow, down or answers wrong: timeouts and partial failure',
  'old data, old clients or a half-applied change: migrations, deploy order, rollback',
  'the edges: empty, huge, malformed, unauthorized, another tenant',
]

export function circleSize(questDc: number, risky: boolean): number {
  let n = CIRCLE.base
  if (questDc >= 15) n++
  if (questDc >= 20 || risky) n++
  return Math.min(n, CIRCLE.max)
}

export function circleNeeded(c: Campaign): boolean {
  return c.questDc >= CIRCLE.minDc && !c.circle?.ruling && !c.circle?.skipped
}

export function gaps(trial: TrialLine[]): TrialLine[] {
  return trial.filter(t => !t.stop)
}

const clip = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const isUrl = (s: string) => /^https:\/\/\S+$/.test(s)
// A path in the repository, with an optional line: app/jobs/lease.rb or src/outbox.ts:42.
const isPath = (s: string) => !/^[a-z]+:/i.test(s) && /^[\w@.-]+(\/[\w@.-]+)+(:\d+(-\d+)?)?$/.test(s)

// The codex the Keeper records, cleaned: sources numbered s1.., each pitfall
// citing at least one of them. Returns the codex or what's wrong with it.
export function codexOf(a: Record<string, unknown>, at: number): Codex | string {
  const topic = clip(a.topic, CODEX.topic)
  const blueprint = clip(a.blueprint, CODEX.blueprint)
  if (!topic || !blueprint) return 'The codex needs its topic and the blueprint: how this is usually built, in a few lines.'
  const rawSources = (Array.isArray(a.sources) ? a.sources : []).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null).slice(0, CODEX.sources)
  const sources: CodexSource[] = []
  const renamed = new Map<string, string>()
  for (const [i, x] of rawSources.entries()) {
    const ref = clip(x.ref, CODEX.ref)
    const title = clip(x.title, CODEX.title)
    if (!title || !(isUrl(ref) || isPath(ref))) return `Source ${i + 1} needs a title and a ref that is an https link or a path in our code.`
    const tier: SourceTier = x.tier === 'canon' || x.tier === 'field' ? x.tier : 'hint'
    const id = `s${sources.length + 1}`
    const given = clip(x.id, 10)
    if (given) renamed.set(given, id)
    sources.push({ id, title, ref, tier, note: clip(x.note, CODEX.note) })
  }
  if (sources.length === 0) return 'The codex needs at least one source. If nothing outside applies, cite the code that is the reference.'
  const known = new Set(sources.map(s => s.id))
  const pitfalls: CodexPitfall[] = []
  for (const [i, x] of (Array.isArray(a.pitfalls) ? a.pitfalls : []).slice(0, CODEX.pitfalls).entries()) {
    if (typeof x !== 'object' || x === null) continue
    const p = x as Record<string, unknown>
    const text = clip(p.text, CODEX.pitfall)
    if (!text) continue
    const cited = (Array.isArray(p.sources) ? p.sources : []).map(s => clip(s, 10)).map(s => renamed.get(s) ?? s).filter(s => known.has(s))
    if (cited.length === 0) return `Pitfall ${i + 1} ("${text.slice(0, 60)}") cites no source in the codex. Every pitfall names where it's written down.`
    pitfalls.push({ text, sources: [...new Set(cited)] })
  }
  return { topic, blueprint, pitfalls, sources, gaps: clip(a.gaps, CODEX.gaps), at }
}

// What's wrong with a trial's citations, or '' when every stop cites something real.
export function citeProblem(trial: TrialLine[], codex: Codex | null | undefined): string {
  const bad = trial.filter(t => t.stop && !citeOk(t.cite, codex))
  if (bad.length === 0) return ''
  return [
    `Every stop cites what says it works: a codex source (${codex?.sources.length ? codex.sources.map(s => s.id).join(', ') : 'none yet'}), an https link you found, or a path in our code (src/outbox.ts:42). These stops cite nothing that checks out:`,
    ...bad.map(t => `- ${t.failure} → ${t.stop}${t.cite ? ` [${t.cite}]` : ''}`),
    'Cite one, or leave the stop empty: an honest gap becomes fog for the scouts.',
  ].join('\n')
}

export function citeOk(cite: string, codex: Codex | null | undefined): boolean {
  if (/^s\d+$/.test(cite)) return (codex?.sources ?? []).some(s => s.id === cite)
  return isUrl(cite) || isPath(cite)
}

// A stop resting only on a hint, which can't carry the Circle's agreement bonus.
export function onHints(trial: TrialLine[], codex: Codex | null | undefined): TrialLine[] {
  return trial.filter(t => t.stop && /^s\d+$/.test(t.cite) && codex?.sources.find(s => s.id === t.cite)?.tier === 'hint')
}

export function codexBrief(codex: Codex): string {
  return [
    `## The codex: ${codex.topic}`,
    'The Keeper of the Arcanum researched how this is built elsewhere and where it breaks. Plan from it, not from memory. Cite its sources by id in your trial.',
    `Blueprint: ${codex.blueprint}`,
    codex.pitfalls.length ? 'Known pitfalls:' : '',
    ...codex.pitfalls.map(p => `- ${p.text} [${p.sources.join(', ')}]`),
    'Sources:',
    ...codex.sources.map(s => `- ${s.id} (${s.tier}) ${s.title}: ${s.ref}${s.note ? `. ${s.note}` : ''}`),
    codex.gaps ? `Not found: ${codex.gaps}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

const line = (t: TrialLine) => `- ${t.failure} → ${t.stop || '(nothing stops it)'}${t.stop ? ` [${t.cite}]` : ''}`

// What one blind Wizard is told on its way into the Circle.
export function seatBrief(c: Campaign, seat: number, size: number): string {
  const hidden = c.fog.filter(t => t.status === 'hidden').map(t => `- ${t.id}: ${t.text}`)
  return [
    `## The Circle of Wizards: seat ${seat} of ${size}`,
    `You plan this quest alone. ${size - 1} other Wizard${size === 2 ? '' : 's'} plan${size === 2 ? 's' : ''} it too, and none of you sees the others' plans: where you agree is evidence, where you split is fog. Don't call scry_paths or plan_rooms; the Archmage rules first.`,
    'Read the code the quest touches and the codex before you propose anything: plan against how the code really works and how this is known to break.',
    `Then put your plan through the failure trial. Walk it to the end and play at least ${CIRCLE.trialMin} ways it breaks, from these where they apply:`,
    ...TRIAL_PROMPTS.map(p => `- ${p}`),
    'For each, say what in your plan stops it and cite what says the stop works: a codex source by id, an https link you found yourself, or a path in our code. If nothing stops it, leave the stop empty: an honest gap is worth more than a confident wrong answer.',
    `Record it with circle (action "plan", seat ${seat}): your approach in a few lines and the trial. Then report the plan in full.`,
    hidden.length ? `Fog still hidden:\n${hidden.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

// What the Archmage gets: every plan as the Wizards recorded it.
export function archmageBrief(circle: Circle): string {
  const plan = (p: CirclePlan) => [`### Seat ${p.seat}`, p.approach, 'Failure trial:', ...p.trial.map(line)].join('\n')
  return [
    `## The Circle's plans (${circle.plans.length} of ${circle.size})`,
    'Each Wizard planned blind from the same codex. Rule on them: where they agree, where they split and which side is right, and which trial lines nobody can answer yet. Weigh each stop by what it cites: our code and canon over field write-ups, field over hints. A split you can\'t settle is an open question, not a coin toss.',
    ...circle.plans.map(plan),
  ].join('\n\n')
}

// What the boss is handed: the failures the ruled plan promised to stop.
export function trialBrief(circle: Circle): string {
  const r = circle.ruling
  if (!r || r.trial.length === 0) return ''
  return [
    '## The Circle\'s failure trial',
    'Before the crawl the Circle named the ways this plan breaks at the end, what stops each, and the source that says the stop works. Test that the build really stops them: a promised stop that isn\'t in the code is a blocker.',
    ...r.trial.map(line),
  ].join('\n')
}

export function trialOf(v: unknown): TrialLine[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    .map(x => ({ failure: clip(x.failure, CIRCLE.failure), stop: clip(x.stop, CIRCLE.stop), cite: clip(x.cite, CIRCLE.cite) }))
    .filter(t => t.failure !== '')
    .slice(0, CIRCLE.trialMax)
}
