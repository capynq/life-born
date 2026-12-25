import type { Afar } from '../../village/afar'
import type { Village } from '../../village/village'
import type { Afoot } from '../afoot'
import type { Cell } from '../here'
import type { Will } from '../will'
import type { Shuttle } from './shuttle'

/* Where the smoke leads him that he has gone for: to a village of this ground on foot or in her, or over the cloud to one that stands beyond it. */
export class Voyage {
  /* The village beyond this ground he is bound for. */
  bound: Village | null = null

  /* `beside`: where she can stand by a village of this ground. */
  constructor(private readonly afar: Afar, private readonly ship: Shuttle, private readonly afoot: Afoot, private readonly beside: (whose: Afar['whose']) => Cell | null) {}

  /* He is in her: she goes over by herself, or, true, she must take him over the cloud. */
  follows(): boolean {
    const { whose } = this.afar
    this.bound = whose?.village ?? null
    if (whose?.hamlet) {
      this.ship.goal = this.beside(whose)
    }
    return this.bound !== null
  }

  /* He is on foot: he walks there, or to her if it is too far to walk. False if he did not mean the smoke. A key he holds in the air only steers him. */
  seeks({ click, keys }: Will): boolean {
    const { afar } = this
    if (click === null || !afar.hit(click.x, click.y) || afar.whose === null) {
      this.bound = click !== null || (keys && !this.afoot.springs.away) ? null : this.bound
      return false
    }
    this.bound = afar.whose.village
    this.afoot.send(this.bound === null ? afar.whose.at : null)
    return true
  }

  /* He sits in her and has chosen: what he goes for once he is out, null for nothing. */
  chose(what: 'away' | 'out' | null, click: Will['click'], under: (x: number, y: number) => Cell): Cell | null {
    const { afar } = this
    this.bound = what === 'away' ? (afar.whose?.village ?? null) : null
    return what !== 'out' || click === null ? null : afar.hit(click.x, click.y) && afar.whose !== null ? afar.whose.at : under(click.x, click.y)
  }
}
