// The Herald's letter: a question for a person, shaped so it costs them a
// minute. One question, why it matters, what is already known with links to
// dig into, easy answers, a best guess to confirm, and when it's needed.
// Plain function, no `$`: the tool and the tests both call it.

import type { Dispatch } from '../types'

export const HERALD_LIMITS = {
  question: 220,
  why: 200,
  known: 300,
  links: 4,
  linkTitle: 60,
  options: 4,
  option: 80,
  guess: 120,
  neededBy: 120,
  searched: 240,
  answer: 600,
  // Questions to one person at once: past this it's a meeting, not a message.
  perPerson: 3,
  // A letter longer than this is a wall of text; trim it.
  letter: 1400,
}

// "@dana.k", "Dana Kim" or "dana" all greet Dana.
export function firstName(to: string): string {
  const word = to.replace(/^@/, '').trim().split(/[\s._-]+/)[0] ?? ''
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : ''
}

const LETTERS = 'ABCD'
const COUNT = ['', 'a quick question', 'two quick questions', 'three quick questions']

function linkLine(d: Dispatch): string {
  return d.links.map(l => `<${l.url}|${l.title}>`).join(' · ')
}

function block(d: Dispatch, numbered: string): string[] {
  const lines = [`${numbered}*${d.question}*`, '']
  lines.push(`*Why it matters:* ${d.why}`)
  const known = [d.known, linkLine(d)].filter(Boolean).join(' ')
  if (known) lines.push(`*What we know:* ${known}`)
  if (d.options.length) lines.push(`*Easiest answer:* ${d.options.map((o, i) => `${LETTERS[i]}) ${o}`).join(' · ')} · or neither, and why`)
  if (d.guess) lines.push(`*Our best guess:* ${d.guess}, so a 👍 works if that's right.`)
  return lines
}

// One letter for every question going to the same person, oldest first.
export function composeLetter(ds: Dispatch[]): string {
  const first = ds[0]
  if (!first) return ''
  const name = firstName(first.to)
  const greeting = `Hi${name ? ` ${name}` : ''}, ${COUNT[Math.min(ds.length, 3)]} when you have a minute.`
  const out = [greeting, '']
  if (ds.length === 1) {
    out.push(...block(first, ''))
    out.push(`*Needed by:* ${first.neededBy}`)
  } else {
    ds.forEach((d, i) => {
      out.push(...block(d, `${i + 1}. `))
      out.push(`*Needed by:* ${d.neededBy}`)
      if (i < ds.length - 1) out.push('')
    })
  }
  return out.join('\n')
}

// What's wrong with a question before it's drafted, or '' when it's fit to send.
export function letterProblem(question: string): string {
  const marks = (question.match(/\?/g) ?? []).length
  if (marks > 1) return 'That is more than one question. Send each as its own question (they still go in one letter to the same person), or ask for a call.'
  if (/\b(and also|additionally|also,)\b/i.test(question)) return 'That reads as two questions joined together. Ask one.'
  return ''
}
