import type { ShowMenu } from '../../save/boot'
import type { StartFn } from '../../save/startup'
import type { Touch } from '../touch/touch'
import { FRAME_WAIT_MS } from './menuFilm.constants'
import { OpenMenu } from './openMenu'

/* The page's start menu: it asks once, turns the chosen picture into the opening and gives way to the game. */
export class StartMenu {
  private open: OpenMenu | null = null

  /* The scene a new Story begins with, which the menu's picture has become: there for the start to take, and only then. */
  touch: Touch | null = null

  /* `warm`: loads what Story will need, while the menu stands. */
  constructor(private readonly root: () => HTMLElement, private readonly warm: () => void = () => undefined) {}

  readonly show: ShowMenu = (offer) =>
    new Promise((resolve) => {
      this.open = new OpenMenu(this.root(), offer, resolve, this.warm)
    })

  /* The game starts under the menu's last picture, which then fades. */
  handsOver(start: StartFn): StartFn {
    return (plan, env) => {
      let open = this.open
      let waiting: ReturnType<typeof setTimeout> | undefined
      this.open = null
      if (open !== null && open.touch !== null) {
        this.touch = open.touch
        try {
          start(plan, env)
        } finally {
          this.touch = null
        }
        return
      }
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
      /* Before a new universe there is no frame: the waiting Singularity stands at once. */
      if (plan.kind === 'fresh' && env.mode === 'explore') {
        leave()
      } else {
        waiting = setTimeout(leave, FRAME_WAIT_MS)
      }
    }
  }
}
