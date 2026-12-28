import type { Act, Cue } from '../../../hints/cue'
import type { Spot } from '../../plans/plan'
import type { StationScene } from '../../stationScene'
import { CUE } from '../../view/view.constants'
import { rimSide } from '../../walk/shaft'
import { RUNGS } from '../../walk/walk.constants'
import { HIDE } from '../keeper.constants'
import { BREAKER } from './ways.constants'

/* Its key stands there as long as he does, however often he did it; the picture beside it is the thing itself. */
const own = (scene: StationScene, act: Act, x: number, y: number): Cue => {
  const at = scene.onPicture(x, y)
  return { act, x: at.x, y: at.y, film: undefined, still: true, stays: true }
}

const to = ({ walker }: StationScene, x: number, there: boolean): Partial<Cue> => {
  const by = x - walker.middle.x
  return { far: !there, off: Math.abs(by), way: 'hullNear', toward: by < 0 ? 'a' : 'd' }
}

/* The shaft he stands at the rim of: the key that takes him down it. */
export function shaftWay(scene: StationScene): Cue | null {
  const { plan: { shaft }, walker: { on, body } } = scene
  return shaft === undefined || rimSide(on, body, RUNGS.step) === 0 ? null : { ...own(scene, 'out', (shaft.x0 + shaft.x1) / 2, shaft.y0 - CUE.over), first: { key: 's', sign: 'down' } }
}

/* What he could get behind, while the old one is about; when it looks for him, that alone. It is no thing to take: it has a picture of its own. */
export function cover(scene: StationScene): Cue | null {
  const { keeper, errands } = scene
  const at = keeper?.comes === true ? keeper.nears(HIDE.cue) : null
  const there = errands.reach === 'hide'
  /* What he would take first there has its own key. */
  if (keeper === null || at === null || (!there && keeper.near !== null)) {
    return null
  }
  return { ...own(scene, 'out', at.x, keeper.home.floor - HIDE.high - CUE.over), ...to(scene, at.x, there), first: { key: 'e', sign: 'cover' }, need: there || (keeper.sought && errands.reach === null) ? 'now' : undefined }
}

/* The one key while he is behind a thing: his legs are drawn in, the bottle is thrown, else the way out of there. */
export function behind(scene: StationScene, m: Spot): Cue | null {
  const { hiding } = scene.keeper ?? {}
  if (hiding == null || hiding.at === null) {
    return null
  }
  if (hiding.shows) {
    return { ...own(scene, 'take', m.x, m.y - CUE.him), need: 'now' }
  }
  return throws(scene, m) ?? { ...own(scene, 'out', m.x, m.y - CUE.him), first: { key: 'ad', sign: 'man' } }
}

/* The bottle in his hand is thrown. */
export function throws(scene: StationScene, { x, y }: Spot): Cue | null {
  return scene.keeper?.ways?.bottle.his === true ? own(scene, 'fling', x, y - CUE.him) : null
}

/* What lies or hangs about for it: a bottle, and the breaker. */
export function helps(scene: StationScene, m: Spot): Cue | null {
  const { keeper, errands } = scene
  const ways = keeper?.ways ?? null
  if (keeper === null || ways === null) {
    return null
  }
  const { bottle } = ways
  if (bottle.near(m, BREAKER.cue)) {
    return { ...own(scene, 'take', bottle.x, bottle.y - CUE.over), ...to(scene, bottle.x, errands.reach === 'bottle') }
  }
  const { breaker, floor } = keeper.home
  return ways.lever(m, BREAKER.cue) ? { ...own(scene, 'take', breaker, floor - BREAKER.high - CUE.over), ...to(scene, breaker, errands.reach === 'breaker') } : null
}
