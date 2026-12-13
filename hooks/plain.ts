// Plain words outside the table. The game is the player's own flow: anything
// that leaves the table (a PR, a review reply, a commit message, a ticket, a
// release note) is read by people who don't play it, so it speaks the
// project's language. These are the game's words that have leaked before; a
// word that is also the project's own language (a sports app's "player") isn't
// on the list, and the player can wave a command through when one is.
// Plain functions, no `$`: the gate and the tests both call them.

const TERMS: { pattern: RegExp; plain: string }[] = [
  { pattern: /\b(Fighter|Wizard|Rogue|Paladin|Cleric|Bard|Archmage|Hermit|Oracle|Cartographer)s?\b/, plain: 'say what was done, or "Claude" if who matters' },
  { pattern: /\bthe (Ranger|Herald|Keeper|boss)\b/, plain: 'say what was done, or "Claude" if who matters' },
  { pattern: /\bDungeon Master\b/, plain: '"Claude"' },
  { pattern: /\b(player'?s?|owner'?s?) (rulings?|call|yes|go-ahead)\b/i, plain: '"the owner\'s decision", or the person\'s name' },
  { pattern: /\brulings?\s*#?\d+\b/i, plain: '"decision 1", or say what was decided' },
  { pattern: /\bfog tiles?\b/i, plain: '"assumption" or "open question"' },
  { pattern: /\bsave points?\b/i, plain: '"commit" or "checkpoint"' },
  { pattern: /\bside quests?\b/i, plain: '"follow-up"' },
  { pattern: /\bquests?\b/i, plain: '"change", "task" or "PR"' },
  { pattern: /\b(dungeon|tavern|muster|armory)s?\b/i, plain: 'describe the step itself: planning, building, review' },
  { pattern: /\b(saving throws?|boss fight|loot table|short rest|round table|crystal ball|keyring)\b/i, plain: '"review", "findings", "handoff" or "retro"' },
  { pattern: /\b(natural (1|20)|d20|nat ?(1|20))\b/i, plain: 'leave the dice out' },
  { pattern: /\bDC\s?\d{1,2}\b/, plain: 'leave the difficulty rating out, or say "risky"' },
  { pattern: /\b(Bardic|Lens of (Law|Warding|Clarity)|Circle of Wizards|the Arcanum)\b/, plain: 'name the review or the step plainly' },
]

// Commands that publish text people outside the game read, as a command runs:
// at the start of a line or after &&, || or ;, after any VAR=value prefixes
// and wrappers that run the command as given (rtk, env, command, time, nice,
// nohup). The same words inside a script, a string or another command's
// heredoc publish nothing.
const LEAD = String.raw`^\s*(?:\w+=\S*\s+)*(?:(?:rtk|env|command|time|nice|nohup)\s+(?:\w+=\S*\s+)*)*`
const PUBLISHES = [
  new RegExp(`${LEAD}gh\\s+pr\\s+(create|edit|comment|review|merge)\\b`),
  new RegExp(`${LEAD}gh\\s+issue\\s+(create|edit|comment)\\b`),
  new RegExp(`${LEAD}gh\\s+release\\s+(create|edit)\\b`),
  new RegExp(`${LEAD}gh\\s+api\\b.*\\b(comments|replies|reviews|issues|pulls|releases)\\b`),
  new RegExp(`${LEAD}git\\s+commit\\b`),
  new RegExp(`${LEAD}git\\s+tag\\b.*\\s-(m|a)\\b`),
]

// The player says the word is the project's own: the command carries it through.
export const PLAIN_OK = 'DUNGEONS_PLAIN_OK=1'

// The text a command publishes: each publishing command in it, with its own
// heredoc (a commit message fed on stdin). A branch name in the git push after
// a commit, or a script that only mentions these commands, publishes nothing.
export function publishingText(command: string): string {
  const lines = command.split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    for (const part of (lines[i] ?? '').split(/&&|\|\||;/)) {
      if (!PUBLISHES.some(p => p.test(part))) continue
      out.push(part)
      const doc = /<<-?\s*['"]?(\w+)['"]?/.exec(part)?.[1]
      if (doc) {
        let j = i + 1
        while (j < lines.length && (lines[j] ?? '').trim() !== doc) out.push(lines[j++] ?? '')
        i = j
        break
      }
    }
  }
  return out.join('\n')
}

export function publishes(command: string): boolean {
  return publishingText(command) !== ''
}

// Files a command takes its text from: --body-file, -F/--file, body=@file.
export function bodyFiles(command: string): string[] {
  const out: string[] = []
  const add = (m: RegExpExecArray | null) => {
    const f = m?.[1] ?? m?.[2] ?? m?.[3]
    if (f && f !== '-') out.push(f)
  }
  for (const re of [/--body-file[=\s]+(?:"([^"]+)"|'([^']+)'|(\S+))/g, /(?:^|\s)(?:-F|--file)[=\s]+(?:"([^"]+)"|'([^']+)'|([^\s=]+))(?=\s|$)/g, /body=@(?:"([^"]+)"|'([^']+)'|(\S+))/g]) {
    for (let m = re.exec(command); m; m = re.exec(command)) add(m)
  }
  return [...new Set(out)]
}

// The words a command publishes, without paths and links (a .dungeons/ path
// or this repository's URL isn't prose).
export function scannable(command: string): string {
  return publishingText(command).replace(/\S*(\/|https?:)\S*/g, ' ')
}

export type Leak = { word: string; plain: string; context: string }

export function leaks(text: string): Leak[] {
  const found: Leak[] = []
  for (const { pattern, plain } of TERMS) {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (found.some(f => f.word.toLowerCase() === m![0].toLowerCase())) continue
      const from = Math.max(0, m.index - 40)
      const context = text.slice(from, m.index + m[0].length + 40).replace(/\s+/g, ' ').trim()
      found.push({ word: m[0], plain, context: `${from > 0 ? '…' : ''}${context}…` })
      if (found.length >= 8) return found
    }
  }
  return found
}

export function leakNote(found: Leak[]): string {
  return [
    'This would publish the game\'s words to people who don\'t play it. PRs, review replies, commits, tickets and release notes use the project\'s plain language:',
    ...found.map(f => `- "${f.word}" in "${f.context}": ${f.plain}`),
    'No class names, no game terms, no signatures. Rewrite it and run the command again.',
    `If a word is this project's own language and not the game's (a sports app's "Ranger", say), ask the player; on their yes, start the command with ${PLAIN_OK}.`,
  ].join('\n')
}
