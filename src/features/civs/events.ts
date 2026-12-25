import type { Region } from '../../engine/region'
import type { CivEventKind, CivSink } from '../../systems/civ/types'
import { CIV } from '../../systems/civ/config'
import { noteTaken } from './foes'
import { lifeAfterEnd } from './people'
import { civStateOf } from './state'

const stamps = new WeakMap<Region, number>()

/* Bumped on every model event a frame table shows and every light refresh, so the frame tables know their rows are out of date without a scan. A contact (a relation) and a guard (the end rule turning an ending into a dark age, which emits its own pattern event) change no table. */
export const civStampOf = (region: Region): number => stamps.get(region) ?? 0

export function touchCivs(region: Region): void {
  stamps.set(region, civStampOf(region) + 1)
}

const UNSHOWN = new Set<CivEventKind>(['contact', 'guard'])

const PATTERN_PHASE: Partial<Record<CivEventKind, 'start' | 'phase' | 'end'>> = { patternStart: 'start', patternPhase: 'phase', patternEnd: 'end' }

/* The model's events out (design 3.1): founding, stage, pattern, turning point, ask, contact, split and ending go on the bus for the dev log and CivWatch, never the feed; a swarm reaching a half on any light (W5) goes out as civSwarmHalf, the page's first megastructure. Settling, trade, relabels and probes only move the stamp. */
export function civSinkFor(region: Region): CivSink {
  return (kind, civ, year, a, b) => {
    if (!UNSHOWN.has(kind)) {
      touchCivs(region)
    }
    const w = civStateOf(region).world
    if (w === null) {
      return
    }
    const ev = region.events
    switch (kind) {
      case 'found': {
        const c = w.civs[civ]
        ev.emit('civFounded', { civ, year, parent: a === 1 ? b : -1, sysId: w.graph.sys[c.home] ?? -1, slot: c.slot })
        return
      }
      case 'stage':
        ev.emit('civStage', { civ, year, stage: a })
        return
      case 'patternStart':
      case 'patternPhase':
      case 'patternEnd':
        ev.emit('civPattern', { civ, year, pattern: a, phase: PATTERN_PHASE[kind] ?? 'start' })
        return
      case 'tpOpen':
        ev.emit('civTurn', { civ, year, tp: a, option: -1 })
        if (w.asks.some((ask) => ask.civ === civ && ask.tp === a)) {
          ev.emit('civAsk', { civ, year, tp: a, deadline: w.civs[civ].tpOpen[a] + CIV.deadline })
        }
        return
      case 'tpDecide':
        ev.emit('civTurn', { civ, year, tp: a, option: b })
        return
      case 'contact':
        ev.emit('civContact', { civ, year, other: a })
        return
      case 'split':
        ev.emit('civSplit', { civ, year, child: a })
        return
      case 'flip':
        noteTaken(w, civ, b, year)
        return
      case 'swarmHalf':
        ev.emit('civSwarmHalf', { civ, year, sysId: w.graph.sys[a], host: civStateOf(region).host[a] ?? -1 })
        return
      case 'ended':
        lifeAfterEnd(region, w.civs[civ], a)
        ev.emit('civEnded', { civ, year, cause: a })
        return
      default:
        return
    }
  }
}
