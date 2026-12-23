import { hash32 } from '../sim/rng'
import { BOIL_S, GROW_STEPS, SALT, TWINKLE } from './star.constants'

/* The clock of the stars' own light. It runs by the wall, so a fast clock does not speed it up, and only while the world's time moves, so a pause holds it. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296

let still = false
let held = 0
let lastTime = Number.NaN
let lastAt = Number.NaN

/* Once a tick ahead of the card (ViewPhase), and again by the scene, where it adds nothing: a wall second in which the world's time stood still is one the stars do not see. A wall clock that starts again starts them again. */
export function stepStarTime(worldTime: number | undefined, realTime: number): void {
  if (worldTime === undefined || realTime < lastAt) {
    held = 0
  } else if (worldTime === lastTime) {
    held += realTime - lastAt
  }
  lastTime = worldTime ?? Number.NaN
  lastAt = realTime
}

/* The wall clock of the frame being drawn, for what is handed only the world's. */
export function frameTime(): number {
  return Number.isNaN(lastAt) ? 0 : lastAt
}

/* The wall time at which the stars' clock reads nought: what a still picture is drawn at. */
export function stillMoment(): number {
  return still ? 0 : held
}

export function setTwinkleStill(on: boolean): void {
  still = on
}

export function motionStill(): boolean {
  return still
}

/* The wall clock less the seconds the world stood still: what eases or turns by itself runs on it, so a pause holds it and it goes on from there. */
export function livedTime(realTime: number): number {
  return realTime - held
}

export function starTime(realTime: number): number {
  return still ? 0 : livedTime(realTime)
}

const unitHash = (id: number, salt: number): number => hash32(id, salt) * UNIT

export function twinkleAngle(id: number, realTime: number): number {
  const period = TWINKLE.period * (1 + TWINKLE.spread * (2 * unitHash(id, SALT.twinkle) - 1))
  return (TAU * starTime(realTime)) / period + TAU * unitHash(id, SALT.twinkle + 1)
}

export function twinkleWave(id: number, realTime: number): number {
  return Math.sin(twinkleAngle(id, realTime))
}

/* The step a star's rays or flares have grown to: none but at the crest of its wave. */
export function growStep(wave: number): number {
  return Math.round(Math.max(0, (wave - TWINKLE.from) / (1 - TWINKLE.from)) * GROW_STEPS)
}

/* Where a giant's cells are in their turn, 0 to 1. */
export function boilOf(id: number, realTime: number): number {
  return (starTime(realTime) / BOIL_S + unitHash(id, SALT.boil)) % 1
}
