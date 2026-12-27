import type { Load } from '../../src/story/hands/things/load'
import type { Act, Cue } from '../../src/story/hints/cue'
import { GroundCues } from '../../src/story/hints/groundCues'
import type { Cell } from '../../src/story/land/here'
import type { Fall } from '../../src/story/land/ports'
import { landing, withWorker } from './storyGround'

const CODES = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD' } as const
const STEP = 1 / 30
const STEPS = 3

/* He stands before his ship, his hands empty, and nothing lies about; the hints are those of one landing, as in the game. */
export const landed = (fall?: Fall) => withWorker((worker) => {
  const { scene, says, go, input } = landing(worker, undefined, fall)
  go(40, () => scene.phase === 'foot')
  const { afoot, works, here } = scene
  const { pilot, floor } = afoot
  const { bench, hands } = works
  pilot.goal = null
  bench.water = () => null
  bench.yard.things.length = 0
  Object.assign(input, { mx: -999, my: -999 })
  /* The ground is looked at while he stands on it. */
  go(2)
  const cues = new GroundCues(scene, input, () => undefined)
  const find = (act: Act): Cue | undefined => cues.cues().find((k) => k.act === act)
  /* What is told of an act once a way there was looked for. */
  const cue = (act: Act): Cue | undefined => {
    for (let k = 0; k < 30; k++) {
      cues.step(STEP)
      cues.cues()
    }
    return find(act)
  }
  const bears = (kind: Load): void => void Object.assign(hands.held, { item: { kind, shape: 0, id: -1 } })
  /* Set down there, and what was told before is long over. */
  const stand = ({ col, row }: Cell): void => {
    Object.assign(pilot, { col, row, vx: 0, vy: 0, goal: null })
    for (let k = 0; k < 30; k++) {
      cues.step(STEP)
    }
  }
  const lay = ({ col, row }: Cell): void => {
    bench.yard.things.splice(0, 9, { kind: 'iron', col, row, air: null } as never)
    hands.nearby.clear()
  }
  /* Even, dry ground all over, but for the water and the rock one draws; known at once. */
  const draw = (wet: (at: Cell) => number = () => 0, rock: (at: Cell) => boolean = () => false): void => {
    const g = here.ground
    if (g === null) {
      throw new Error('no ground')
    }
    g.floor.fill(0)
    g.top.fill(0)
    g.wet.forEach((_, o) => (g.wet[o] = wet({ col: o % g.w, row: Math.floor(o / g.w) })))
    Object.assign(works, { blocked: (col: number, row: number) => rock({ col, row }) })
    floor.forget()
    go(2)
  }
  /* He presses the key that was lit `late` frames ago and no other, until the hint no longer leads him: each key that was lit, in turn. The page takes many steps for one look at the hints. */
  const follow = (act: Act, seconds: number, late = 0, each: () => void = () => undefined): string => {
    const keys = Reflect.get(input, 'keys') as Set<string>
    const seen: (string | null)[] = []
    let lit = ''
    go(seconds, () => {
      keys.clear()
      for (let k = 0; k < STEPS; k++) {
        cues.step(STEP / STEPS)
      }
      const { far, toward } = find(act) ?? {}
      const now = far === true && toward !== undefined ? toward : null
      lit += now === null || lit.endsWith(now) ? '' : now
      seen.push(now && CODES[now])
      const key = seen.at(-1 - late) ?? null
      if (key !== null) {
        keys.add(key)
      }
      each()
      return far === false || scene.phase !== 'foot'
    })
    keys.clear()
    return lit
  }
  return { scene, says, go, input, pilot, hands, bench, floor, cues, cue, bears, stand, lay, draw, follow }
})
