import type { Fall, News } from '../../src/story/land/ports'
import { landing, type SlowWorker } from './storyGround'

/* He sits aboard on a ground, and she stands: what `landing` gives, with keys that are held and let go. */
export function aboard(worker: () => SlowWorker, news?: News, fall?: Fall) {
  const made = landing(worker, news, fall)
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
