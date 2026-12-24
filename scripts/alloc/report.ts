import { SourceMap } from 'node:module'

export interface SampleNode {
  callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number }
  selfSize: number
  children: SampleNode[]
}

export interface Site {
  place: string
  bytes: number
}

/* The dev server hands out transformed modules with an inline map; positions go back through it. */
export function sourceLines(): (url: string, line: number, column: number) => Promise<string> {
  const maps = new Map<string, Promise<SourceMap | null>>()
  const load = async (url: string): Promise<SourceMap | null> => {
    const text = await (await fetch(url)).text()
    const found = /sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)\s*$/.exec(text)
    return found === null ? null : new SourceMap(JSON.parse(Buffer.from(found[1], 'base64').toString()))
  }
  return async (url, line, column) => {
    const file = url.replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '')
    if (!maps.has(url)) {
      maps.set(url, load(url).catch(() => null))
    }
    const at = (await maps.get(url))?.findEntry(line, column) as { originalLine?: number } | undefined
    return `${file}:${at?.originalLine === undefined ? '?' : at.originalLine + 1}`
  }
}

/* Self bytes by the nearest function of the tree; a built-in is named under the one that called it. */
export async function heapSites(head: SampleNode, where: ReturnType<typeof sourceLines>): Promise<Site[]> {
  const total = new Map<string, { node: SampleNode | null; inner: string; bytes: number }>()
  const walk = (node: SampleNode, owner: SampleNode | null): void => {
    const own = node.callFrame.url !== '' ? node : owner
    if (node.selfSize > 0) {
      const inner = node === own ? '' : node.callFrame.functionName
      const key = `${own?.callFrame.url}:${own?.callFrame.lineNumber}:${own?.callFrame.columnNumber}:${inner}`
      const entry = total.get(key) ?? { node: own, inner, bytes: 0 }
      entry.bytes += node.selfSize
      total.set(key, entry)
    }
    for (const child of node.children) {
      walk(child, own)
    }
  }
  walk(head, null)
  const sites: Site[] = []
  for (const { node, inner, bytes } of total.values()) {
    const name = node === null ? '(no script)' : `${await where(node.callFrame.url, node.callFrame.lineNumber, node.callFrame.columnNumber)} ${node.callFrame.functionName || '(anonymous)'}`
    sites.push({ place: inner === '' ? name : `${name} > ${inner}`, bytes })
  }
  return sites.sort((a, b) => b.bytes - a.bytes)
}

export async function storeSites(found: [string, number][], where: ReturnType<typeof sourceLines>): Promise<Site[]> {
  const sites: Site[] = []
  for (const [stack, bytes] of found) {
    const names: string[] = []
    for (const line of stack.split('|')) {
      const at = /at (?:(.*?) \()?(https?:\/\/.*?):(\d+):(\d+)\)?$/.exec(line.trim())
      if (at !== null) {
        names.push(`${await where(at[2], Number(at[3]) - 1, Number(at[4]) - 1)} ${at[1] ?? '(anonymous)'}`)
      }
    }
    sites.push({ place: names.join(' < ') || '(no script)', bytes })
  }
  return sites.sort((a, b) => b.bytes - a.bytes)
}

export interface Pauses {
  count: number
  minor: number
  major: number
  longestMs: number
  totalMs: number
}

interface TraceEvent {
  name: string
  ph: string
  pid: number
  tid: number
  ts: number
  dur?: number
  args?: { name?: string }
}

/* The collector's pauses on the page's main thread. */
export function pausesOf(trace: Buffer): Pauses {
  const events = (JSON.parse(trace.toString()) as { traceEvents: TraceEvent[] }).traceEvents
  const main = new Set(events.filter((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map((e) => `${e.pid}:${e.tid}`))
  const open = new Map<string, number>()
  const out: Pauses = { count: 0, minor: 0, major: 0, longestMs: 0, totalMs: 0 }
  for (const e of events) {
    if ((e.name !== 'MinorGC' && e.name !== 'MajorGC') || !main.has(`${e.pid}:${e.tid}`)) {
      continue
    }
    const key = `${e.name}:${e.tid}`
    if (e.ph === 'B') {
      open.set(key, e.ts)
      continue
    }
    const from = open.get(key)
    const micros = e.ph === 'X' ? (e.dur ?? 0) : e.ph === 'E' && from !== undefined ? e.ts - from : null
    if (micros === null) {
      continue
    }
    out.count++
    out[e.name === 'MinorGC' ? 'minor' : 'major']++
    out.longestMs = Math.max(out.longestMs, micros / 1000)
    out.totalMs += micros / 1000
  }
  return out
}

export const quantile = (values: number[], q: number): number => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}
