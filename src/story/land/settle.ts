import { planetSeed } from '../../surface/seed'
import { pullOf } from '../leap/gravity'
import type { Projected } from '../../render/worldMarks'
import type { Hamlet } from '../village/village'
import { realCell } from './edge/spots'
import { even, nearestEven, nearestShore } from './footing'
import type { Ground } from './ground/ground'
import { FORE, MIDDLE } from './ground/ground.constants'
import type { Cell } from './here'
import { LIMB, LOW, SHIP } from './land.constants'
import type { LandScene } from './landScene'
import type { Fall } from './ports'
import { hangOf, placeOf } from './spot'
import { footSpots } from './view/ship/lander'

/* Nothing of the ground she leaves comes with her. */
export function leave({ works, villages, puffs, tracks, danger, rivers, shores, beasts, dealings, currents, hunters }: LandScene): void {
  hunters.leave()
  currents.leave()
  dealings.leave()
  beasts.leave()
  rivers.leave()
  shores.leave()
  works.leave()
  villages.leave()
  danger.leave()
  puffs.clear()
  tracks.clear()
}

/* On a ground she has just come to she is put beside its village; where she stands already, nothing moves her. */
export function take(scene: LandScene, ground: Ground, fresh: boolean): void {
  const { fall, ship, villages, works, danger, currents } = scene
  if (fall === null) {
    return
  }
  villages.arrive(ground)
  if (!fresh) {
    works.line.frees()
    works.rebuilt(ground.hamlets)
    danger.rebuilt()
    scene.beasts.rebuilt(ship)
    scene.hunters.rebuilt(ship)
    scene.dealings.settles()
  } else {
    arrive(scene, ground, fall)
    works.line.souls.arrive(villages.folk.all)
    danger.arrive()
    currents.arrive()
    const { col, row } = beside(scene, ground.hamlets[0] ?? ground.ruins[0]) ?? middle(scene)
    scene.camera.put({ col, row })
    ship.col = col
    ship.row = row
    settleBeasts(scene, ground, fall)
    scene.dealings.settles()
  }
  if (works.bench.yard.key !== null) {
    scene.rivers.arrive(ground, works.bench.yard.key, fresh)
  }
}

/* The beasts are those of the world, wherever on it she comes down. */
function settleBeasts({ beasts, hunters, ship, news, ports: { finds: { lore } } }: LandScene, { spot }: Ground, fall: Fall): void {
  const { starSeed, seedIndex } = news.prep ?? fall.prep
  const world = planetSeed(starSeed, seedIndex)
  beasts.arrive(world, spot, ship)
  hunters.arrive(world, spot, ship, { time: fall.time, first: lore.times('land') === 0 })
}

/* She has flown on to the ground that lies `by` from the one before, with all that is about her: only what lies there and lives there is another. `at` is the middle of the picture on the one before. */
export function crossed(scene: LandScene, ground: Ground, by: Cell, at: Cell): void {
  const { fall, ship, villages, works, danger, puffs, tracks, camera, here, rivers, currents } = scene
  if (fall === null) {
    return
  }
  danger.parts(by)
  ship.carry(by)
  camera.carry(at, by)
  puffs.carry(by)
  tracks.carry(by)
  here.view.cx -= by.col
  here.view.cy -= by.row
  const from = works.bench.yard.key?.spot
  rivers.leave()
  works.pass()
  villages.carry(by)
  works.line.souls.carry(by)
  villages.arrive(ground)
  arrive(scene, ground, fall, from)
  works.line.souls.arrive(villages.folk.all, (c) => isUnseen(scene, c))
  danger.carry(by)
  scene.beasts.crossed(ground.spot, by)
  scene.dealings.crossed()
  scene.hunters.crossed(ground.spot, by, ship)
  currents.crossed(by)
  if (works.bench.yard.key !== null) {
    rivers.arrive(ground, works.bench.yard.key, true)
  }
}

/* So far out of the picture that not even his head stands in it. */
function isUnseen({ near, here }: LandScene, { col, row }: Cell): boolean {
  const { picture: { w, h } } = near
  const [x, y, wide] = [near.across(here.x(col)), near.down(here.flat(row)), LOW.unseen * near.z]
  return x < -wide || y < -wide || x > w + wide || y > h + wide
}

/* She comes down where she is, or where he pointed, or on the nearest shore. Over the open sea there is none: she dips and stays in the air. */
export function setDown({ ship, here, works }: LandScene, at: Cell = ship): void {
  ship.goal = nearestShore(here, at, footSpots(ship.heading, SHIP.len), works.full)
  if (ship.goal === null) {
    ship.z.v = -LOW.dips
  }
}

/* The middle of the ground, or the nearest place where all her feet stand dry. */
function middle({ ship, here, works }: LandScene): Cell {
  const feet = footSpots(ship.heading, SHIP.len)
  const isWet = [{ x: 0, y: 0 }, ...feet].some((f) => here.wet(MIDDLE.col + f.x, MIDDLE.row + f.y * FORE) > 0)
  return isWet ? nearestEven(here, MIDDLE, feet, works.full) : MIDDLE
}

export function beside({ ship, villages, here, works }: Pick<LandScene, 'ship' | 'villages' | 'here' | 'works'>, hamlet: Hamlet | undefined): Cell | null {
  const feet = footSpots(ship.heading, SHIP.len)
  const roomy = villages.beside(hamlet, (c) => even(here, c, feet, works.full))
  return roomy ?? (hamlet === undefined ? null : nearestEven(here, hamlet.hearth, feet, works.full))
}

/* The place of the world's disc a ground lies under: one on the far side lies behind the rim that is nearest to it. */
function discAt({ x, y, front }: Projected): { u: number; v: number } {
  const far = Math.hypot(x, y)
  const share = front ? 1 : far > 0 ? LIMB / far : 0
  return { u: x * share, v: y * share }
}

function arrive(scene: LandScene, ground: Ground, fall: Fall, from?: number): void {
  const { puffs, spread, way, works, glass, news, afoot } = scene
  puffs.dust = ground.dust
  afoot.springs.leap.pull = pullOf(fall.prep)
  spread.stand(ground.spot)
  const place = placeOf(hangOf(fall.prep, fall.light, fall.time, fall.turn), realCell(ground.spot))
  way.aim(discAt(place))
  if (scene.phase !== 'low') {
    spread.settle(news)
  }
  const prep = news.prep ?? fall.prep
  works.arrive(ground, prep, { sysId: fall.sysId, slot: fall.slot, moon: fall.moon, spot: ground.spot }, from)
  glass.scan.arrive(ground, prep)
}
