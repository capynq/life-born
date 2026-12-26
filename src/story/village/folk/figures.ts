import type { Screen } from '../../base/screen'
import type { Here, Standing } from '../../land/here'
import { paintPerson } from './paintPerson'
import type { Person } from './person'

/* Each of them as something that stands among the rows: made once, and only told where he is by now. */
export class Figures {
  private readonly made = new WeakMap<Person, Standing>()
  private p: Screen | null = null
  private t = 0

  constructor(private readonly here: Here) {}

  begin(p: Screen, t: number): void {
    this.p = p
    this.t = t
  }

  of(who: Person): Standing {
    const had = this.made.get(who)
    if (had !== undefined) {
      had.row = who.row
      return had
    }
    const figure: Standing = { row: who.row, paint: () => {
      if (this.p !== null) {
        paintPerson(this.p, who, this.here, this.t)
      }
    } }
    this.made.set(who, figure)
    return figure
  }
}
