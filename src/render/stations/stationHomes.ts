import { hash32 } from '../../sim/rng'
import type { CloseGlobe } from '../closeGlobe'
import { sitesLaid } from '../colonies/colonySites'
import type { End } from '../craftWay'
import type { Framebuffer } from '../framebuffer'
import { lockedRotation, TAU } from '../globeLight'
import type { MorphSurface } from '../morphSlot'
import { familyOf } from '../ships/family'
import type { TagDisc } from '../systemTag'
import { townSitesOf } from '../towns/townSites'
import { WorldGlobeLayer } from '../worldGlobe'
import { clearStationMarks, drawStations } from './drawStations'
import type { Ground } from './ferries'
import { joinedAt, type Vec } from './stationOrbit'
import type { StationLook } from './stationRule'
import { nameReach, shownOver } from './stationSize'
import { SLOTS } from './stations.constants'

/* From what the page knows of a people's seat and what the scene has drawn of its world to a home with its stations (LB-143). */

/* The seat of a people, or of one that has ended, with stations over it. */
export interface StationSeat {
  civ: number
  hue: number
  slot: number
  /* The home ring over it, 0 to 1. */
  ring: number
  /* It settled this world and was not born on it. */
  settled: boolean
  looks: readonly StationLook[]
}

/* The world as its globe shows it: its map, its towns and its turning. */
export interface GroundRig {
  slot: Pick<MorphSurface, 'current' | 'climateMap' | 'day' | 'locked'>
  globe: Pick<CloseGlobe, 'home'>
}

export interface SeatView {
  /* The universe's seed. */
  seed: number
  sysId: number
  at: End
  disc: number
  light: number
  zoom: number
  alpha: number
  /* The radius a home ring is drawn at, in world radii. */
  ringReach: number
  clock: number
  time: number
  /* Real seconds, which run on while the others stand. */
  wall: number
  /* How far the globe is turned beyond its own turning, in radians. */
  turned: number
  /* Null while its world has no globe. */
  rig: GroundRig | null
}

const NO_TOWNS: readonly Vec[] = []

function townsOf({ slot, globe }: GroundRig, settled: boolean): readonly Vec[] | null {
  const { current: surface, climateMap: climate, locked } = slot
  if (surface === null) {
    return null
  }
  const held = globe.home !== null && WorldGlobeLayer.fits(surface, globe.home) ? globe.home : null
  const towns = townSitesOf(climate ?? undefined, held, surface.cols, surface.rows, surface.seed)?.sites
  if (towns !== undefined && towns.length > 0) {
    return towns
  }
  return settled ? (sitesLaid(surface, climate ?? undefined, locked)?.map((s) => s.place) ?? null) : NO_TOWNS
}

/* The ground ferries come down to: its towns, or the places of a colony; null until its globe is made. */
export function groundOf(rig: GroundRig | null, settled: boolean, light: number, time: number, turned = 0): Ground | null {
  const towns = rig === null ? null : townsOf(rig, settled)
  if (rig === null || towns === null) {
    return null
  }
  const { day, locked } = rig.slot
  const more = turned / TAU
  return locked ? { towns, turns: lockedRotation({ x: Math.cos(light), y: Math.sin(light) }) / TAU + more, day: 0 } : { towns, turns: time / day + more, day }
}

/* How far off its world a name must stand to clear a seat's stations, in world radii. */
export const seatReach = (seat: StationSeat, ringReach: number): ReturnType<typeof nameReach> => nameReach(seat.looks, ringReach, joinedAt(seat.ring))

const discs: TagDisc[] = []

/* The room each seat drawn last takes with its stations, for the names beside it. */
export const seatDiscs = (): readonly TagDisc[] => discs

export function clearSeats(): void {
  discs.length = 0
  clearStationMarks()
}

/* Draws a seat's stations and ferries. Returns the pixels written. */
export function drawSeat(fb: Framebuffer, seat: StationSeat, v: SeatView): number {
  const { x, y, r } = v.at
  if (shownOver(r) > 0) {
    const { up, side } = seatReach(seat, v.ringReach)
    discs.push({ x, y, r: r * (1 + (up - 1) * shownOver(r)), side: r * (1 + (side - 1) * shownOver(r)) })
  }
  const place = v.sysId * SLOTS + seat.slot
  return drawStations(fb, {
    key: place,
    civ: seat.civ,
    seed: hash32(hash32(v.seed, seat.civ), place),
    family: familyOf(v.seed, seat.civ, seat.hue),
    stations: seat.looks,
    at: v.at,
    disc: v.disc,
    light: v.light,
    zoom: v.zoom,
    alpha: v.alpha,
    ring: v.ringReach,
    joined: joinedAt(seat.ring),
    clock: v.clock,
    time: v.time,
    wall: v.wall,
    ground: groundOf(v.rig, seat.settled, v.light, v.time, v.turned),
  })
}
