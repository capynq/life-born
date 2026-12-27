import { expect } from 'bun:test'
import type { Gear } from '../../src/story/gear/gear'
import type { LandScene } from '../../src/story/land/landScene'
import type { Fall, News } from '../../src/story/land/ports'
import { landing, type SlowWorker } from './storyGround'

/* He sits aboard on a ground, and she stands: what `landing` gives, with keys that are held and let go. */
export function aboard(worker: () => SlowWorker, news?: News, fall?: Fall, gear?: Gear) {
  const made = landing(worker, news, fall, gear)
  const { scene, input, go } = made
  Object.assign(input, { told: [], stale: new Set(), place: '' })
  const { keys, fresh } = input as unknown as { keys: Set<string>; fresh: Set<string> }
  go(60, () => scene.phase === 'foot')
  scene.lands.board(scene.ship)
  scene.phase = 'aboard'
  scene.board.enter()
  go(1.5)
  const press = (code: string): void => {
    keys.add(code)
    fresh.add(code)
  }
  const free = (): void => {
    keys.clear()
    fresh.clear()
  }
  return { ...made, press, free }
}

/* A way she flies, and the way back. */
export const WAYS = [['KeyD', 'KeyA'], ['KeyA', 'KeyD'], ['KeyW', 'KeyS'], ['KeyS', 'KeyW']] as const

export const inWorld = ({ here }: LandScene, { col, row }: { col: number; row: number }) => ({ col: col + here.ground!.at.col, row: row + here.ground!.at.row })

/* She flies until `spots` other grounds were under her; `each` is asked in every frame, with whether she has just crossed. */
export function flies({ scene, go, press, free }: ReturnType<typeof aboard>, code: string, spots: number, each: (crossed: boolean) => void = () => undefined): void {
  free()
  press(code)
  let on = scene.here.ground!.spot
  let n = 0
  go(60, () => {
    const now = scene.here.ground!.spot
    n += now === on ? 0 : 1
    each(now !== on)
    on = now
    return n >= spots
  })
  expect(n).toBe(spots)
}
