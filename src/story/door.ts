import type { Touch } from '../app/touch/touch'
import type { StartFn } from '../save/startup'

/* `?mode=story` goes straight in, for tests and tools; a player comes by the card. */
const byAddress = (): boolean => new URLSearchParams(location.search).get('mode') === 'story'

const load = (): Promise<typeof import('./startStory')> => import('./startStory')

/* Loads Story while the menu stands, so that nothing has to come once its card is chosen. */
export const warmStory = (): void => {
  load().catch(() => {
    /* The start loads it again and tells. */
  })
}

/* Which game the start opens: a kept universe the one it was saved in. Story is loaded only when it is the one. A new one begins with the scene of the touch, a kept one under the menu's last picture. */
export function byMode(explore: StartFn, touchOf: (seed: number) => Touch, failed: (error: unknown) => void): StartFn {
  return (plan, env) => {
    if (env.mode !== 'story' && !(plan.kind === 'fresh' && byAddress())) {
      explore(plan, env)
      return
    }
    const touch = plan.kind === 'fresh' ? touchOf(plan.seed) : null
    void load()
      .then(({ startStory }) => startStory(plan, env, touch))
      .catch((error: unknown) => {
        touch?.end()
        failed(error)
      })
  }
}
