import { LAUNCH_LOG } from './config'
import type { CivWorld } from './types'

/* The recent-launch log (LB-133): one row per real settle launch or probe departure, in system ids, kept for LAUNCH_LOG.windowYears of civ years after the ship leaves. It is a non-enumerable property of the world, so a snapshot, a save and every digest skip it, and a world restored from a save starts with an empty one. */
export interface Launch {
  civ: number
  from: number
  to: number
  launch: number
  arrive: number
  kind: number
}

export const LAUNCH_KIND = { colony: 0, replicator: 1, voyager: 2 } as const

export function launchesOf(w: CivWorld): Launch[] {
  const held = (w as { launches?: Launch[] }).launches
  if (held !== undefined) {
    return held
  }
  const fresh: Launch[] = []
  Object.defineProperty(w, 'launches', { value: fresh, writable: true, configurable: true, enumerable: false })
  return fresh
}

/* Adds a launch (graph light indexes in, system ids kept). Past LAUNCH_LOG.keep the expired launches go first, then the oldest. */
export function logLaunch(w: CivWorld, civ: number, from: number, to: number, launch: number, arrive: number, kind: number): void {
  const log = launchesOf(w)
  log.push({ civ, from: w.graph.sys[from], to: w.graph.sys[to], launch, arrive, kind })
  if (log.length > LAUNCH_LOG.keep) {
    const keep = log.filter((l) => w.civYear - l.launch <= LAUNCH_LOG.windowYears)
    keep.sort((a, b) => a.launch - b.launch)
    log.length = 0
    for (const l of keep.slice(Math.max(0, keep.length - LAUNCH_LOG.keep))) {
      log.push(l)
    }
  }
}

/* The launches to show at `now`: left already, landed already (what is still flying the heap's rows carry), within the window, the newest `max` first. */
export function recentLaunches(w: CivWorld, now: number, max: number): Launch[] {
  const log = launchesOf(w)
  const shown: Launch[] = []
  for (const l of log) {
    if (l.launch <= now && l.arrive < now && now - l.launch <= LAUNCH_LOG.windowYears) {
      shown.push(l)
    }
  }
  if (shown.length > max) {
    shown.sort((a, b) => b.launch - a.launch)
    shown.length = max
  }
  return shown
}
