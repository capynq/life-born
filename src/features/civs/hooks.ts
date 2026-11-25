import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { galaxyMerged, homeWorldLost, queueFound } from '../../systems/civ/hooks'
import type { CivWorld } from '../../systems/civ/types'
import { MINDS_RUNG } from '../../systems/life'
import { SYSTEM_COMPONENT, type HostMoved, type SystemRecord } from '../planetSystems/types'
import type { LifeStep } from '../life/types'
import { closeLight, hostGone, presentPlanets, richOf } from './refresh'
import { addLight, indexOfSys } from './state'
import type { CivState } from './types'

/* What the step told the civs (design 3.1), held until the pass at the end of the same step: life's minds arrivals and home falls, hosts that moved, galaxy mergers. Every one of them fires inside a step, so the queue is empty between steps and never saved. */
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
    if (e.from < MINDS_RUNG && e.to >= MINDS_RUNG) {
      queue.push({ kind: 'minds', step: e })
    }
  })
  region.events.on('lifeFell', (e) => {
    if (e.from >= MINDS_RUNG) {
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

function civOfHome(w: CivWorld, light: number, slot: number): number {
  for (let i = w.live.length - 1; i >= 0; i--) {
    const civ = w.civs[w.live[i]]
    if (civ.home === light && civ.slot === slot) {
      return civ.id
    }
  }
  return -1
}

function moved(state: CivState, w: CivWorld, j: number, e: HostMoved, year: number): void {
  if (e.kind === Kind.WhiteDwarf) {
    state.host[j] = e.to
    if (w.graph.open[j] === 1) {
      closeLight(state, w, j, true, year)
    }
  } else if (e.kind === Kind.Star) {
    state.host[j] = e.to
  } else {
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
        const id = light < 0 ? -1 : civOfHome(w, light, h.step.index)
        if (id >= 0) {
          homeWorldLost(w, id, year)
        }
        break
      }
      case 'moved': {
        const j = indexOfSys(region, state, h.moved.sysId)
        if (j >= 0 && state.host[j] >= 0) {
          moved(state, w, j, h.moved, year)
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
