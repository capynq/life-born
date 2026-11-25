/* The civ map mock's input (LB-9 C2m, removed in C4): the C2 light recording (one JSON per seed) and its civ event file (one JSONL per seed). The loader reads the raw C2 files or the trimmed copies in public/civmock, which have the same shape. */

export const WINDOW = { from: 1980, to: 3600 }
const TAIL = 60

export interface LightRow {
  sys: number
  first: number
  last: number
  keyFirst: number
  keyLast: number
  xFirst: number
  yFirst: number
  xLast: number
  yLast: number
  at: Record<string, [number, number, number]>
}

export interface Snap {
  t: number
  size: number
  lowX: number
  lowY: number
  galaxies: Record<string, [number, number, number, number, number]>
}

export interface Merge {
  t: number
  from: number
  to: number
}

export interface Recording {
  seed: number
  start: number
  end: number
  every: number
  refs: number[]
  lights: LightRow[]
  snaps: Snap[]
  merges: Merge[]
}

export interface CivEvent {
  t: number
  year: number
  kind: string
  civ: number
  hue: number
  [field: string]: string | number
}

export interface MockData {
  seed: number
  recording: Recording
  events: CivEvent[]
  hues: number
}

export const KEPT_KINDS = new Set(['owner', 'found', 'ended', 'patternStart', 'patternPhase', 'patternEnd', 'contact', 'split', 'probeLaunch', 'probeMark', 'probeFade'])

function round(value: number, places: number): number {
  const scale = 10 ** places
  return Math.round(value * scale) / scale
}

export function trimRecording(rec: Recording, from = WINDOW.from, to = WINDOW.to): Recording {
  const lights = rec.lights
    .filter((l) => l.last >= from - 20 && l.first <= to)
    .map((l): LightRow => {
      const at: Record<string, [number, number, number]> = {}
      for (const [ref, [x, y, key]] of Object.entries(l.at)) {
        at[ref] = [round(x, 1), round(y, 1), key]
      }
      return {
        sys: l.sys,
        first: round(l.first, 2),
        last: round(l.last, 2),
        keyFirst: l.keyFirst,
        keyLast: l.keyLast,
        xFirst: round(l.xFirst, 1),
        yFirst: round(l.yFirst, 1),
        xLast: round(l.xLast, 1),
        yLast: round(l.yLast, 1),
        at,
      }
    })
  const snaps = rec.snaps
    .filter((s) => s.t <= to + 30)
    .map((s): Snap => {
      const galaxies: Snap['galaxies'] = {}
      for (const [key, [x, y, open, stars, big]] of Object.entries(s.galaxies)) {
        galaxies[key] = [round(x, 1), round(y, 1), open, stars, big]
      }
      return { t: round(s.t, 2), size: round(s.size, 1), lowX: round(s.lowX, 1), lowY: round(s.lowY, 1), galaxies }
    })
  return { seed: rec.seed, start: rec.start, end: Math.min(rec.end, to + 30), every: rec.every, refs: rec.refs, lights, snaps, merges: rec.merges }
}

export function parseEvents(text: string): { events: CivEvent[]; hues: number } {
  const events: CivEvent[] = []
  let hues = 8
  for (const line of text.split('\n')) {
    if (line.length === 0) {
      continue
    }
    const row = JSON.parse(line) as CivEvent
    if (row.kind === 'meta') {
      hues = typeof row.hues === 'number' ? row.hues : hues
    } else if (KEPT_KINDS.has(row.kind) && row.t <= WINDOW.to + TAIL) {
      events.push(row)
    }
  }
  const order = events.map((_, i) => i)
  order.sort((a, b) => events[a].t - events[b].t || a - b)
  return { events: order.map((i) => events[i]), hues }
}

export function trimEventText(text: string): string {
  const out: string[] = []
  for (const line of text.split('\n')) {
    if (line.length === 0) {
      continue
    }
    const row = JSON.parse(line) as CivEvent
    if (row.kind === 'meta') {
      out.push(JSON.stringify({ kind: 'meta', seed: row.seed, hues: row.hues, ref: row.ref }))
    } else if (KEPT_KINDS.has(row.kind) && row.t <= WINDOW.to + TAIL) {
      out.push(JSON.stringify({ ...row, t: round(row.t, 2) }))
    }
  }
  return out.join('\n') + '\n'
}

async function fetchText(url: string, what: string): Promise<string> {
  const response = await fetch(url)
  const text = await response.text()
  if (!response.ok || text.trimStart().startsWith('<')) {
    throw new Error(`${what} not found at ${url}. Copy the C2 files civ-seed<N>.json and civ-events-seed<N>.jsonl into public/civmock/ (or pass ?data=<folder>).`)
  }
  return text
}

export async function loadMock(seed: number, folder: string): Promise<MockData> {
  const [recText, eventText] = await Promise.all([
    fetchText(`${folder}/civ-seed${seed}.json`, `light recording for seed ${seed}`),
    fetchText(`${folder}/civ-events-seed${seed}.jsonl`, `civ events for seed ${seed}`),
  ])
  const recording = trimRecording(JSON.parse(recText) as Recording)
  const { events, hues } = parseEvents(eventText)
  return { seed, recording, events, hues }
}
