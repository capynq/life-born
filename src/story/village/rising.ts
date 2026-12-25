import type { Aboard } from '../land/aboard/aboard'
import type { Lands } from '../land/lands'
import type { News } from '../land/ports'
import { PATIENCE } from './village.constants'

/* The years a sleeper lets go by end when a people has risen. He hears of it only when he has seen it: its village has come up on the ground he lies on, or, if it lives elsewhere, its smoke stands at the edge of his land. Where he lies is never changed. */
export class Rising {
  private left = 0
  private phase: 'idle' | 'waits' | 'comes' | 'afar' | 'over' = 'idle'

  /* `rest` lets the sim's clock go on at its own pace: at the end of a run it stands still. */
  constructor(private readonly lands: Lands, private readonly rest: () => void) {}

  /* What he is told of the world, he being aboard. */
  hear(dt: number, news: News, { sleep, dream }: Pick<Aboard, 'sleep' | 'dream'>): News {
    if (!sleep.asleep) {
      this.phase = 'idle'
      return news
    }
    if (this.phase === 'idle' && news.arrived && news.peopled) {
      this.phase = 'waits'
      this.left = PATIENCE.waking
      this.rest()
    }
    if (this.phase === 'idle') {
      return news
    }
    this.left -= dt
    if (this.phase === 'waits' && (this.left <= 0 || this.isKnown(news))) {
      const near = (this.lands.now?.hamlets.length ?? 0) > 0
      this.phase = near ? 'comes' : 'afar'
      this.left = near ? PATIENCE.raising : (news.people?.villages.length ?? 0) > 0 ? PATIENCE.afar : 0
    }
    if (this.left <= 0 || (this.phase === 'comes' && dream.settled)) {
      this.phase = 'over'
    }
    return { ...news, arrived: this.phase === 'over' }
  }

  /* The sim sends its towns a little after the people itself; then the ground is made anew if one of them stands on it. */
  private isKnown({ people }: News): boolean {
    const { now, busy, was } = this.lands
    return now === null || (!busy && was === null && people !== null && people === this.lands.people && people.villages.length > 0)
  }
}
