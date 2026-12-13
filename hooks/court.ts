import type { Court, CourtComment, CourtRuling, Decision, QuestPr, Verdict } from '../types'

// The Court: people review the PR the quest opened. The Wizard rules on each
// comment, the Fighter fixes what's ruled fix, the Bard drafts every reply, and
// the player approves each reply and makes the calls that are theirs.

export const VERDICTS: readonly Verdict[] = ['fix', 'answer', 'pushback', 'player']
export const DECISIONS: readonly Decision[] = ['fix', 'answer', 'pushback', 'drop']
const MAX_COMMENTS = 60
const BODY = 500

export const blankCourt = (): Court => ({ comments: [], rulings: [], fixed: [], answered: [], checked: 0 })

// A PR named by its URL, or by number in the repository the quest's PR lives in.
export function prOf(text: string, repo = ''): QuestPr | null {
  const url = /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/.exec(text)
  if (url) return { number: Number(url[2]), repo: url[1] ?? '', url: `https://github.com/${url[1]}/pull/${url[2]}`, state: 'open' }
  const n = /^\s*#?(\d+)\s*$/.exec(text)
  if (n && repo) return { number: Number(n[1]), repo, url: `https://github.com/${repo}/pull/${n[1]}`, state: 'open' }
  return null
}

const rec = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {})
const text = (x: unknown, n = BODY): string => {
  const s = typeof x === 'string' ? x.trim() : ''
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}
const login = (x: unknown): string => text(rec(x).login, 60)
const isBot = (who: string) => /\[bot\]$/i.test(who) || /^github-actions$/i.test(who)
const isCopilot = (who: string) => /copilot/i.test(who)

export type Found = Omit<CourtComment, 'id'>

// What the PR says now, from `gh pr view --json state,author,url,comments,reviews`
// and the line comments from `gh api .../pulls/N/comments`: its state, and the
// comments the Court answers, oldest first. A reply inside a thread belongs to
// that thread, not a new comment. The PR's author is the party; bots' chatter is
// left out, and so is Copilot's summary of its own line comments.
export function readPr(view: unknown, inline: unknown): { state: QuestPr['state']; found: Found[] } {
  const v = rec(view)
  const state = v.state === 'MERGED' ? 'merged' : v.state === 'CLOSED' ? 'closed' : 'open'
  const author = login(v.author)
  const prUrl = text(v.url, 200)
  const found: Found[] = []
  for (const x of Array.isArray(inline) ? inline : []) {
    const c = rec(x)
    const who = login(c.user)
    if (c.in_reply_to_id !== undefined && c.in_reply_to_id !== null) continue
    if (!who || who === author || isBot(who) || !text(c.body)) continue
    const line = typeof c.line === 'number' ? c.line : typeof c.original_line === 'number' ? c.original_line : null
    found.push({ source: 'inline', gh: String(c.id ?? ''), who, where: `${text(c.path, 160)}${line ? `:${line}` : ''}`, body: text(c.body), url: text(c.html_url, 300) || prUrl })
  }
  for (const x of Array.isArray(v.reviews) ? v.reviews : []) {
    const c = rec(x)
    const who = login(c.author)
    if (!who || who === author || isBot(who) || isCopilot(who) || !text(c.body)) continue
    found.push({ source: 'review', gh: String(c.id ?? ''), who, where: c.state === 'CHANGES_REQUESTED' ? 'review, changes requested' : 'review', body: text(c.body), url: prUrl })
  }
  for (const x of Array.isArray(v.comments) ? v.comments : []) {
    const c = rec(x)
    const who = login(c.author)
    if (!who || who === author || isBot(who) || !text(c.body)) continue
    found.push({ source: 'conversation', gh: String(c.id ?? ''), who, where: 'conversation', body: text(c.body), url: text(c.url, 300) || prUrl })
  }
  return { state, found: found.filter(f => f.gh) }
}

// Adds the comments the Court hasn't seen, each with the next short id.
export function addComments(court: Court, found: readonly Found[]): { court: Court; added: CourtComment[] } {
  const seen = new Set(court.comments.map(c => `${c.source}:${c.gh}`))
  let n = court.comments.reduce((m, c) => Math.max(m, Number(c.id.slice(1)) || 0), 0)
  const added: CourtComment[] = []
  for (const f of found) {
    if (seen.has(`${f.source}:${f.gh}`)) continue
    seen.add(`${f.source}:${f.gh}`)
    added.push({ ...f, id: `c${++n}` })
  }
  return { court: { ...court, comments: [...court.comments, ...added].slice(-MAX_COMMENTS) }, added }
}

export const rulingOf = (court: Court, id: string): CourtRuling | undefined => court.rulings.find(r => r.id === id)
// What will be done about a comment: the player's call, else the Wizard's
// ruling, unless the Wizard put it to the player and they haven't answered.
export function finalOf(court: Court, id: string): Decision | undefined {
  const r = rulingOf(court, id)
  if (!r) return undefined
  return r.decision ?? (r.verdict === 'player' ? undefined : r.verdict)
}
export const unruled = (court: Court) => court.comments.filter(c => !rulingOf(court, c.id))
export const awaitingPlayer = (court: Court) => court.comments.filter(c => rulingOf(court, c.id)?.verdict === 'player' && !rulingOf(court, c.id)?.decision)
export const toFix = (court: Court) => court.comments.filter(c => finalOf(court, c.id) === 'fix' && !court.fixed.some(f => f.id === c.id))
// Comments ready for a reply: settled, fixed if they were to be fixed, not yet answered.
export const toAnswer = (court: Court) =>
  court.comments.filter(c => {
    const f = finalOf(court, c.id)
    if (!f || f === 'drop' || court.answered.includes(c.id)) return false
    return f !== 'fix' || court.fixed.some(x => x.id === c.id)
  })

const VERDICT_WORDS: Record<Verdict | Decision, string> = { fix: 'fix', answer: 'answer only', pushback: 'push back', player: "the player's call", drop: 'drop' }

// The Court in a few lines: each comment, what's ruled, and where it stands.
export function courtLines(court: Court, pr: QuestPr | null | undefined): string[] {
  const head = pr ? `The Court on PR #${pr.number} (${pr.state}): ${court.comments.length} comment${court.comments.length === 1 ? '' : 's'}.` : `The Court: ${court.comments.length} comments.`
  const rows = court.comments.map(c => {
    const r = rulingOf(court, c.id)
    const f = finalOf(court, c.id)
    const fixed = court.fixed.find(x => x.id === c.id)
    const state = !r
      ? 'not ruled'
      : [
          r.decision ? `${VERDICT_WORDS[r.decision]} (the player${r.words ? `: ${r.words}` : ''})` : VERDICT_WORDS[r.verdict],
          fixed ? `fixed in ${fixed.commit}` : f === 'fix' ? 'not fixed yet' : '',
          court.answered.includes(c.id) ? 'answered' : f === 'drop' ? '' : 'not answered',
        ]
          .filter(Boolean)
          .join(' · ')
    return `${c.id} ${c.who} · ${c.where}: ${text(c.body.replace(/\s+/g, ' '), 90)} → ${state}`
  })
  return [head, ...rows]
}

// The one thing to do next, in order: rulings, the player's calls, fixes, replies.
export function courtNext(court: Court): string {
  const ids = (xs: CourtComment[]) => xs.map(c => c.id).join(', ')
  const open = unruled(court)
  if (open.length) return `Send the Wizard (dungeons:wizard) to rule on ${ids(open)}: the comments are in its brief.`
  const theirs = awaitingPlayer(court)
  if (theirs.length) return `Put ${ids(theirs)} to the player with the Wizard's reason (${theirs.map(c => `${c.id}: ${rulingOf(court, c.id)?.why ?? ''}`).join('; ')}), and record their call with court decide.`
  const fix = toFix(court)
  if (fix.length) return `Send the Fighter (dungeons:fighter) to fix ${ids(fix)}: one commit per comment, in its brief.`
  const answer = toAnswer(court)
  if (answer.length) return `Send the Bard (dungeons:bard) to draft the replies to ${ids(answer)}, then show them to the player. Post only the ones they approve.`
  if (court.comments.length === 0) return 'No review comments yet. The plugin checks the PR whenever the player writes.'
  return 'Every comment is answered. Push the fixes with the player\'s go-ahead. The plugin sees the merge on its own.'
}

const quote = (c: CourtComment) => `${c.id} · ${c.who} · ${c.where}\n${c.body}\n${c.url}`

export function wizardCourtBrief(court: Court): string {
  const open = unruled(court)
  if (!open.length) return ''
  return [
    '## The Court: comments to rule on',
    'People reviewed the PR. Read each comment against the code, then rule on every one with the court tool (rulings):',
    '- fix: the comment is right and the change belongs in this PR.',
    '- answer: a question or a misunderstanding; a reply settles it, no code.',
    '- pushback: the comment is wrong for this code. Say why in a line, and cite what shows it (a path and line, the spec, a test).',
    '- player: it changes the quest\'s scope or needs a judgment that is the player\'s.',
    'A reviewer can be wrong, and so can a plan. Don\'t edit code and don\'t write replies: the Fighter fixes, the Bard answers.',
    '',
    open.map(quote).join('\n\n'),
  ].join('\n')
}

export function fighterCourtBrief(court: Court): string {
  const fix = toFix(court)
  if (!fix.length) return ''
  return [
    '## The Court: comments to fix',
    'Fix only these. One commit per comment, its message in the project\'s plain words like its other commits (no comment ids or game terms). After each commit, record it with the court tool: fixed, with the comment ids and the commit. Don\'t write replies and don\'t post anything: the Bard answers.',
    '',
    fix.map(c => `${quote(c)}\nThe Wizard: ${rulingOf(court, c.id)?.why ?? ''}${rulingOf(court, c.id)?.words ? `\nThe player: ${rulingOf(court, c.id)?.words}` : ''}`).join('\n\n'),
  ].join('\n')
}

export function bardCourtBrief(court: Court): string {
  const answer = toAnswer(court)
  if (!answer.length) return ''
  return [
    '## The Court: replies to draft',
    'Draft one short reply per comment, in the project\'s plain words: no class names, no game terms, no signature, no thanks-for-the-feedback padding, no apologies. Changed: what changed and the commit. Pushed back: why, in a sentence, from the reason below. Answered: the answer, or a question back. Don\'t post anything: the player approves each reply first.',
    '',
    answer
      .map(c => {
        const r = rulingOf(court, c.id)
        const fixed = court.fixed.find(x => x.id === c.id)
        return `${quote(c)}\nDecided: ${VERDICT_WORDS[finalOf(court, c.id) ?? 'answer']}${fixed ? `, in ${fixed.commit}` : ''}\nWhy: ${r?.why ?? ''}${r?.cite ? ` (${r.cite})` : ''}${r?.words ? `\nThe player: ${r.words}` : ''}`
      })
      .join('\n\n'),
  ].join('\n')
}
