import { planetSeed } from '../../surface/seed'
import { pullOf } from '../leap/gravity'
import type { Hamlet } from '../village/village'
import { even, nearestEven } from './footing'
import type { Ground } from './ground/ground'
import { FORE, MIDDLE } from './ground/ground.constants'
import type { Cell } from './here'
import { SHIP } from './land.constants'
import type { LandScene } from './landScene'
import type { Fall } from './ports'
import { hangOf, placeOf } from './spot'
import { footSpots } from './view/ship/lander'

/* Nothing of the ground she leaves comes with her. */
export function leave({ works, villages, puffs, tracks, danger, rivers, shores, beasts, dealings }: LandScene): void {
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
  const { fall, ship, villages, works, danger } = scene
  if (fall === null) {
    return
  }
  villages.arrive(ground)
  if (!fresh) {
    works.line.frees()
    works.rebuilt(ground.hamlets)
    danger.rebuilt()
    scene.beasts.rebuilt(ship)
    scene.dealings.settles()
  } else {
    arrive(scene, ground, fall)
    works.line.souls.arrive(villages.folk.all)
    danger.arrive()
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
function settleBeasts({ beasts, ship, news }: LandScene, { spot }: Ground, fall: Fall): void {
  const { starSeed, seedIndex } = news.prep ?? fall.prep
  beasts.arrive(planetSeed(starSeed, seedIndex), spot, ship)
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

function arrive({ puffs, spread, way, works, glass, news, afoot }: LandScene, ground: Ground, fall: Fall): void {
  puffs.dust = ground.dust
  afoot.springs.leap.pull = pullOf(fall.prep)
  spread.stand(ground.spot)
  const place = placeOf(hangOf(fall.prep, fall.light, fall.time, fall.turn), ground.spot)
  if (place.front) {
    way.aim({ u: place.x, v: place.y })
  }
  spread.settle(news)
  const prep = news.prep ?? fall.prep
  works.arrive(ground, prep, { sysId: fall.sysId, slot: fall.slot, moon: fall.moon, spot: ground.spot })
  glass.scan.arrive(ground, prep)
}
