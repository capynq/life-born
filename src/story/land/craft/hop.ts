import { mix, smooth } from '../../base/math'
import type { Village } from '../../village/village'
import { MIDDLE } from '../ground/ground.constants'
import { SHIP } from '../land.constants'
import type { LandScene } from '../landScene'
import type { Fall } from '../ports'
import { leave } from '../settle'
import { placeOnGround } from '../spread'
import type { Will } from '../will'
import type { Trim } from './shuttle'

/* Up over the cloud and down again where the smoke rose. */
export function hop(scene: LandScene, dt: number, will: Will): Trim {
  const { way, ship, voyage: { bound }, fall, here, spread } = scene
  if (will.rise || bound === null || fall === null) {
    scene.phase = 'up'
    return scene.up(dt)
  }
  if (way.q >= 1) {
    way.lift(here, ship)
  }
  const { q } = way
  const at = placeOnGround(spread.spot, bound.cell)
  const a = Math.atan2(at.row - MIDDLE.row, at.col - MIDDLE.col)
  ship.still(dt, 2)
  ship.turn(dt, a)
  if (way.cross(dt, { x: Math.cos(a), y: Math.sin(a) })) {
    alight(scene, bound, fall)
  }
  return { high: SHIP.hover, power: mix(0.4, 1, smooth(0.5, 0.95, q)), legs: smooth(0.86, 0.98, q), door: 0 }
}

/* From over the cloud she comes down at the village as from space. */
function alight(scene: LandScene, { cell }: Village, was: Fall): void {
  const { ship, news, voyage, board, lands } = scene
  const fall = { ...was, prep: news.prep ?? was.prep, fast: 0 }
  scene.fall = fall
  scene.phase = 'down'
  voyage.bound = null
  leave(scene)
  board.dream.drop()
  ship.col = MIDDLE.col
  ship.row = MIDDLE.row
  lands.open(fall, cell, { find: false }, news)
}
