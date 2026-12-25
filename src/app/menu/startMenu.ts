import type { ShowMenu } from '../../save/boot'
import type { StartFn } from '../../save/startup'
import { FRAME_WAIT_MS } from './menuFilm.constants'
import { OpenMenu } from './openMenu'

/* The page's start menu: it asks once, turns the chosen picture into the opening and gives way to the game. */
export class StartMenu {
  private open: OpenMenu | null = null

  constructor(private readonly root: () => HTMLElement) {}

  readonly show: ShowMenu = (offer) =>
    new Promise((resolve) => {
      this.open = new OpenMenu(this.root(), offer, resolve)
    })

  /* The game starts under the menu's last picture, which then fades. */
  handsOver(start: StartFn): StartFn {
    return (plan, env) => {
      let open = this.open
      let waiting: ReturnType<typeof setTimeout> | undefined
      this.open = null
      /* The game may keep `leave` for good: once used, the menu does not hang on it. */
      const leave = (): void => {
        clearTimeout(waiting)
        open?.leave()
        open = null
      }
      try {
        start(plan, { ...env, onFirstFrame: leave })
      } catch (error) {
        leave()
        throw error
      }
      /* Before a new universe there is no frame: the waiting Singularity stands at once, or as soon as Story has come. */
      if (plan.kind === 'fresh' && env.mode === 'explore') {
        leave()
      } else {
        waiting = setTimeout(leave, FRAME_WAIT_MS)
      }
    }
  }
}
