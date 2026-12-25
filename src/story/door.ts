import type { StartFn } from '../save/startup'

/* `?mode=story` goes straight in, for tests and tools; a player comes by the card. */
const byAddress = (): boolean => new URLSearchParams(location.search).get('mode') === 'story'

/* Which game the start opens: a kept universe the one it was saved in. Story is loaded only when it is the one, and the menu's last picture stands until its first. */
export function byMode(explore: StartFn, failed: (error: unknown) => void): StartFn {
  return (plan, env) => {
    if (env.mode !== 'story' && !(plan.kind === 'fresh' && byAddress())) {
      explore(plan, env)
      return
    }
    void import('./startStory').then(({ startStory }) => startStory(plan, env)).catch(failed)
  }
}
