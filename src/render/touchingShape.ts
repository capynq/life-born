import { contactDepth } from '../systems/contact'
import type { PairDisplay } from '../systems/pairDisplay'
import { AXIS_TILT } from './closeStar.constants'
import { BODY_IN, JOINED_AS_ONE, NECK } from './touching.constants'

/* The body of two stars that touch, on the screen: x right, y down, z to the eye, all in art pixels. Two stars apart are seen from above their orbit; a pair that joins leans over until it is seen as every star is, its poles up, so that it shows its side and its ends in turn. */
export interface TouchBody {
  ax: number
  ay: number
  az: number
  bx: number
  by: number
  bz: number
  ra: number
  rb: number
  /* The way from A to B and the distance. */
  ux: number
  uy: number
  uz: number
  d: number
  /* The width over which the two skins run into one. */
  neck: number
  /* The way to B round the poles, by which both skins turn. */
  lon: number
}

const LEVEL = Math.sin(AXIS_TILT)

const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/* Two living stars that share one skin: the sim's own reader says which, as only its contact rule brings two that near. */
export function areTouching(pair: PairDisplay): boolean {
  return contactDepth(pair) !== null
}

/* How far along the way to one body, eased at both ends; `way` runs evenly from 0 to 1. */
export const joinedAt = (way: number): number => smooth(0, 1, way)

/* How flat the orbit is seen: 1 from above, less as the two join. */
export const levelOf = (joined: number): number => 1 - (1 - LEVEL) * joined

/* The share of the one body over the two stars. */
export const bodyShare = (joined: number): number => smooth(BODY_IN[0], BODY_IN[1], joined)

export const areOne = (joined: number): boolean => joined >= JOINED_AS_ONE

function neckOf(ra: number, rb: number, depth: number, joined: number): number {
  return joined * Math.min(ra, rb) * Math.min(NECK.most, NECK.least + NECK.perDepth * Math.max(0, depth))
}

export function emptyTouchBody(): TouchBody {
  return { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, ra: 1, rb: 1, ux: 1, uy: 0, uz: 0, d: 0, neck: 0, lon: 0 }
}

export interface TouchPose {
  /* The middles of the two on screen, and their radii there. */
  ax: number
  ay: number
  bx: number
  by: number
  ra: number
  rb: number
  /* A's part of the distance between them. */
  shareA: number
  depth: number
  joined: number
  /* How far the eye has gone round them. */
  viewLon: number
}

export function touchBodyInto(out: TouchBody, p: TouchPose): TouchBody {
  const level = levelOf(p.joined)
  const cx = p.ax + (p.bx - p.ax) * p.shareA
  const cy = p.ay + (p.by - p.ay) * p.shareA
  const [right, away] = [p.bx - p.ax, (p.by - p.ay) / level]
  const way = Math.atan2(away, right) - p.viewLon
  const up = Math.sin(way)
  out.ux = Math.cos(way)
  out.uy = up * level
  out.uz = -up * Math.sqrt(1 - level * level)
  out.d = Math.hypot(right, away)
  out.ra = p.ra
  out.rb = p.rb
  const [a, b] = [-out.d * p.shareA, out.d * (1 - p.shareA)]
  out.ax = cx + out.ux * a
  out.ay = cy + out.uy * a
  out.az = out.uz * a
  out.bx = cx + out.ux * b
  out.by = cy + out.uy * b
  out.bz = out.uz * b
  out.neck = neckOf(p.ra, p.rb, p.depth, p.joined)
  out.lon = way + Math.PI / 2
  return out
}
