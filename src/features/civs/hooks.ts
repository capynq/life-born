import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { galaxyMerged, homeWorldLost, queueFound } from '../../systems/civ/hooks'
import { heldSeat, seatOf } from '../../systems/civ/seat'
import type { CivWorld } from '../../systems/civ/types'
import { LIFE_CAUSE, MINDS_RUNG } from '../../systems/life'
import { isPlanetLifeSlot } from '../../systems/moons'
import { SYSTEM_COMPONENT, type HostMoved, type SystemRecord } from '../planetSystems/types'
import type { LifeStep } from '../life/types'
import { closeLight, hostGone, presentPlanets, richOf } from './refresh'
import { seatForLoss } from './seat'
import { addLight, indexOfSys } from './state'
import type { CivState } from './types'

/* What the step told the civs (design 3.1), held until the pass at the end of the same step: life's minds arrivals and planet falls (a seat world's fall is heard from any rung, a birth world's from minds), hosts that moved, galaxy mergers. Every one of them fires inside a step, so the queue is empty between steps and never saved. */
export type Heard = { kind: 'minds'; step: LifeStep } | { kind: 'fell'; step: LifeStep } | { kind: 'moved'; moved: HostMoved } | { kind: 'merged'; keep: number; lost: number }

const heard = new WeakMap<Region, Heard[]>()

export function heardOf(region: Region): Heard[] {
  let queue = heard.get(region)
  if (queue === undefined) {
    queue = []
    heard.set(region, queue)
  }
  return queue
}

export function listen(region: Region): void {
  const queue = heardOf(region)
  region.events.on('lifeRose', (e) => {
    if (e.from < MINDS_RUNG && e.to >= MINDS_RUNG && isPlanetLifeSlot(e.index)) {
      queue.push({ kind: 'minds', step: e })
    }
  })
  region.events.on('lifeFell', (e) => {
    if (isPlanetLifeSlot(e.index) && e.cause !== LIFE_CAUSE.peopleEnded) {
      queue.push({ kind: 'fell', step: e })
    }
  })
  region.events.on('hostMoved', (e) => {
    queue.push({ kind: 'moved', moved: e })
  })
  region.events.on('halosMerged', (e) => {
    queue.push({ kind: 'merged', keep: e.keepUid, lost: e.lostUid })
  })
}

function homeLight(region: Region, state: CivState, w: CivWorld, step: LifeStep): number {
  const known = indexOfSys(region, state, step.sysId)
  if (known >= 0) {
    return known
  }
  const { bodies } = region
  const index = bodies.indexOf(step.hostId)
  const record = index < 0 ? undefined : region.component<SystemRecord>(SYSTEM_COMPONENT).get(step.hostId)
  const rich = record === undefined ? 1 : richOf(region, record, presentPlanets(region, record), bodies.mass[index])
  return addLight(region, state, w, step.sysId, index < 0 ? -1 : step.hostId, index < 0 ? step.x : bodies.x[index], index < 0 ? step.y : bodies.y[index], rich)
}

/* The live civ seated on (light, slot) that hears a fall from rung `from` there: a held seat from any rung, an unmoved birth world from minds. */
export function civOfSeat(w: CivWorld, light: number, slot: number, from: number): number {
  for (let i = w.live.length - 1; i >= 0; i--) {
    const civ = w.civs[w.live[i]]
    const seat = seatOf(civ)
    if (seat.light === light && seat.slot === slot && (heldSeat(civ) || from >= MINDS_RUNG)) {
      return civ.id
    }
  }
  return -1
}

/* A host that left the universe with its record took its worlds (LB-121): each live civ seated there loses its seat now, as through a fall, before the light closes; an unmoved birth world counts while it still carried minds. The world is gone, so nothing waits for a return. */
function seatsGone(region: Region, state: CivState, w: CivWorld, j: number, minds: number, year: number): void {
  for (const id of [...w.live]) {
    const civ = w.civs[id]
    const seat = seatOf(civ)
    if (seat.light === j && seat.slot >= 0 && (heldSeat(civ) || ((minds >>> seat.slot) & 1) !== 0)) {
      homeWorldLost(w, id, year, seatForLoss(region, state, w, civ), true)
    }
  }
}

function moved(region: Region, state: CivState, w: CivWorld, j: number, e: HostMoved, year: number): void {
  if (e.kind === Kind.WhiteDwarf) {
    state.host[j] = e.to
    if (w.graph.open[j] === 1) {
      closeLight(state, w, j, true, year)
    }
  } else if (e.kind === Kind.Star) {
    state.host[j] = e.to
  } else {
    seatsGone(region, state, w, j, e.minds, year)
    hostGone(state, w, j, year)
  }
}

/* Feeds the step's happenings to the model at the step's landing year, in the order they fired. A minds arrival founds at the next year (the replay's rule). */
export function applyHeard(region: Region, state: CivState, w: CivWorld, year: number): void {
  const queue = heardOf(region)
  for (const h of queue) {
    switch (h.kind) {
      case 'minds': {
        const light = homeLight(region, state, w, h.step)
        const key = `${h.step.sysId}:${h.step.index}`
        const run = (state.runs[key] ?? 0) + 1
        state.runs[key] = run
        queueFound(w, { light, slot: h.step.index, run, ice: h.step.mode === 2 }, year + 1)
        break
      }
      case 'fell': {
        const light = indexOfSys(region, state, h.step.sysId)
        const id = light < 0 ? -1 : civOfSeat(w, light, h.step.index, h.step.from)
        if (id >= 0) {
          homeWorldLost(w, id, year, seatForLoss(region, state, w, w.civs[id]))
        }
        break
      }
      case 'moved': {
        const j = indexOfSys(region, state, h.moved.sysId)
        if (j >= 0 && state.host[j] >= 0) {
          moved(region, state, w, j, h.moved, year)
        }
        break
      }
      case 'merged':
        galaxyMerged(w, h.lost, h.keep, year)
        break
    }
  }
  queue.length = 0
}
