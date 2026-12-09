// House rules: a project's own rules for a skill, kept in the project and not
// in the skill's file. A plugin's skills live in a versioned cache that each
// update replaces, so a calibration rule or a forged change written there is
// lost; written here, it follows the skill wherever it loads, update after
// update. One file per repository, a section per skill:
//
//   ## dungeons:dice
//   - Rooms rated below 85%: lower the DC by 2.
//
// Plain functions, no `$`: the hooks and the tests both call them.

export const HOUSE_FILE = '.dungeons/house-rules.md'
export const HOUSE_MAX = 4000

const norm = (name: string) => name.trim().toLowerCase().replace(/^\/+/, '')

// Each "## <skill>" heading and the rules under it, keyed by skill name.
export function houseSections(text: string): Map<string, string> {
  const out = new Map<string, string>()
  let key = ''
  let lines: string[] = []
  const flush = () => {
    const body = lines.join('\n').trim()
    if (key && body) out.set(key, (out.has(key) ? `${out.get(key)}\n${body}` : body).slice(0, HOUSE_MAX))
  }
  for (const line of text.split('\n')) {
    const h = /^##\s+(\S+)\s*$/.exec(line)
    if (h?.[1]) {
      flush()
      key = norm(h[1])
      lines = []
    } else if (/^#\s/.test(line)) {
      flush()
      key = ''
      lines = []
    } else if (key) lines.push(line)
  }
  flush()
  return out
}

// A skill's house rules, whether the file names it with its plugin ("dungeons:dice") or without ("dice").
export function rulesFor(skill: string, sections: Map<string, string>): string {
  const s = norm(skill)
  const bare = s.includes(':') ? s.slice(s.indexOf(':') + 1) : s
  return sections.get(s) ?? sections.get(bare) ?? [...sections.entries()].find(([k]) => k.endsWith(`:${bare}`) && !s.includes(':'))?.[1] ?? ''
}

// What the model reads after a skill loads.
export function houseNote(skill: string, rules: string, path: string): string {
  return [`## House rules for ${skill}`, `This project's own rules for this skill, kept in ${path} so they outlast plugin updates. Follow them with the skill; where the two disagree, the house rules win.`, rules].join('\n')
}

// What an agent is handed for the skills it preloads.
export function houseBrief(skills: string[], sections: Map<string, string>, path: string): string {
  const parts = skills.map(s => [s, rulesFor(s, sections)] as const).filter(([, r]) => r)
  if (parts.length === 0) return ''
  return [
    '## House rules',
    `This project's own rules for skills you carry, kept in ${path}. Where one disagrees with the skill, the house rule wins.`,
    ...parts.map(([s, r]) => `### ${s}\n${r}`),
  ].join('\n\n')
}
