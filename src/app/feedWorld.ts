import type { Camera } from '../render/camera'
import { nearImage } from '../render/period'
import type { GalaxyTracker } from '../galaxies/tracker'
import type { NameBook } from '../names/book'
import { isPresent, systemOfStar } from '../systems'
import { lifeSlotKind, moonOfLifeSlot, rogueIdxOfLifeSlot } from '../systems/moons'
import { rogueTitleOf } from '../ui/describeStar'
import { findHostStar, type FeedWorld } from '../ui/feedPolicy'
import type { HabitabilityCache } from '../render/planetOverlay'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import { lookOfSubject } from './storyFacts'
import type { WorldLookup } from './worldLookup'

export interface FeedWorldDeps {
  seed: number
  client: Pick<SimClient, 'latest'>
  camera: Camera
  habitability: Pick<HabitabilityCache, 'get'>
  galaxies: Pick<GalaxyTracker, 'find' | 'byName' | 'haloName' | 'galaxyNameOfBody' | 'born'>
  names: Pick<NameBook, 'baseOfBody'>
  lookup: Pick<WorldLookup, 'systemAround' | 'slotOfStar'> & Partial<Pick<WorldLookup, 'slotAt' | 'worldStateOf'>>
}

/* The world as the feed and the calendar see it: where a body is, which star hosts a system, what a galaxy or planet is called. */
export function createFeedWorld(d: FeedWorldDeps): FeedWorld {
  const { seed, client, camera, habitability, galaxies, names, lookup } = d
  const world: FeedWorld = {
    now: () => (client.latest ? client.latest.time : 0),
    timeBase: () => (client.latest ? { time: client.latest.time, epochTime: client.latest.epochTime } : { time: 0, epochTime: 0 }),
    bodyAt: (id) => {
      const frame = client.latest
      const index = frame ? indexOfId(frame.id, frame.count, id) : -1
      return frame && index >= 0
        ? { x: nearImage(frame.x[index], camera.x, frame.period), y: nearImage(frame.y[index], camera.y, frame.period), kind: frame.kind[index], sysId: frame.sysId[index], mass: frame.mass[index] }
        : undefined
    },
    hostStarOf: (sysId) => (client.latest ? findHostStar(client.latest, sysId) : undefined),
    planetThere: (starId, index) => isPresent(lookup.slotOfStar(starId, index)),
    systemHabitable: (sysId) => {
      const host = world.hostStarOf(sysId)
      return host !== undefined && (habitability.get(host)?.habitable ?? 0) > 0
    },
    galaxyAt: (uid) => {
      const galaxy = galaxies.find(uid)
      return galaxy === undefined ? undefined : { x: galaxy.cx, y: galaxy.cy }
    },
    galaxyUid: (name) => galaxies.byName(name)?.uid,
    galaxyBornAt: (uid) => galaxies.born.get(uid)?.time,
    haloName: (uid) => galaxies.haloName(uid),
    galaxyNameOfBody: (id) => galaxies.galaxyNameOfBody(id),
    designation: (starId) => names.baseOfBody(starId) ?? systemOfStar(seed, starId).designation,
    planetName: (starId, index) => lookup.systemAround(starId).planets[index]?.name ?? '',
    worldName: (hostId, sysId, slot) => {
      const kind = lifeSlotKind(slot)
      if (kind === 'rogue') {
        return rogueTitleOf(world.designation(sysId), rogueIdxOfLifeSlot(slot))
      }
      if (kind === 'moon') {
        const at = moonOfLifeSlot(slot)
        return lookup.systemAround(hostId).planets.find((planet) => planet.index === at.slot)?.moons[at.moon]?.name ?? ''
      }
      return world.planetName(hostId, slot)
    },
    lookOf: (subject) => (client.latest ? lookOfSubject(client.latest, subject, seed, lookup) : undefined),
  }
  return world
}
