export type Stage = 'tavern' | 'muster' | 'scout' | 'crawl' | 'saves' | 'boss' | 'town'

export type Edge = 'advantage' | 'disadvantage' | 'none'

export type Outcome = 'critical' | 'success' | 'cost' | 'retreat' | 'fumble'

export type Modifier = { label: string; value: number }

export type Member = { cls: string; buffs: string[] }

export type FogTile = { id: string; text: string; status: 'hidden' | 'confirmed' | 'wrong' }

export type Campaign = {
  quest: string
  winCondition: string
  stage: Stage
  party: Member[]
  fog: FogTile[]
  savePoint: string
  retreats: number
  oracleVisits: number
  prophecies: Prophecy[]
  hermitQuestions: string[]
  questDc: number
  failedLoadouts: string[][]
  completed: boolean
}

export type Prophecy = { question: string; answer: string }

export type SkillSource = 'own' | 'merchant' | 'guild'

export type SkillRecord = {
  name: string
  quests: number
  wins: number
  fails: number
  // Ranks from the forge: 0 is common, then +1, +2...
  rank?: number
  // A reforged skill earns its next rank on its next won quest.
  tempering?: boolean
  // The record when it was last forged, so flags count only what came after.
  forgedWins?: number
  forgedFails?: number
  forges?: string[]
  // Found loot: where it came from, and whether it's been identified.
  source?: SkillSource
  origin?: string
  pin?: string
  path?: string
  fingerprint?: string
  status?: 'unidentified' | 'identified' | 'cursed'
  verdict?: string
}

export type Seat = { seat: string; says: string }

export type Proposal = { skill: string; change: string; status: 'proposed' | 'approved' | 'declined' | 'forged' }

export type RoundTable = { quest: string; outcome: string; seats: Seat[]; proposals: Proposal[] }

export type QuestRecord = {
  quest: string
  dc: number
  outcome: 'victory' | 'defeat'
  xp: number
  loadout: string[]
  retro: string
}

export type ClassRecord = { turns: number; rolls: number; wins: number; quests: number; victories: number }

export type Progress = {
  xp: number
  skills: SkillRecord[]
  history: QuestRecord[]
  levelUp: number | null
  classes: Record<string, ClassRecord>
  roundTables: RoundTable[]
}

export type Roll = {
  id: string
  action: string
  roller: string
  dc: number
  mod: number
  edge: Edge
  modifiers: Modifier[]
  dice: number[]
  natural: number
  total: number
  odds: number
  outcome: Outcome
}

export type Path = {
  key: string
  name: string
  dc: number
  mod: number
  edge: Edge
  odds: number
  note: string
}

export type Tumble = { face: number; action: string; roller: string } | null

export type View = 'table' | 'party' | 'vault' | 'ledger'

export type LedgerEntry = {
  round: number
  time: string
  actor: string
  kind: 'turn' | 'roll' | 'scry' | 'campaign' | 'save' | 'xp' | 'forge' | 'loot' | 'table'
  text: string
}

declare module 'claude-code' {
  interface PluginState {
    dungeons: {
      campaign: Shaped<Campaign | null>
      rolls: Shaped<Roll[]>
      paths: Shaped<Path[]>
      ledger: Shaped<LedgerEntry[]>
      tumble: Tumble
      view: View
      round: number
      progress: Shaped<Progress>
      sheet: string
    }
  }
}
