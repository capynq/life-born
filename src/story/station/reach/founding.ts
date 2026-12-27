import type { Cradle } from '../../../features/acts/cradle'
import type { Into } from '../../dash/dash.constants'
import type { Finds } from '../../hands/finds'
import type { FlightScene } from '../../play/flightScene'
import type { Landings } from '../../play/landings'
import type { Link } from '../../start/link'
import type { World } from '../../system/storySystem'
import { CATCH } from '../berth.constants'
import type { Load } from '../loads/carry.constants'
import { roundOf, standsAt } from '../ofPeople'
import type { Spot } from '../plans/plan'
import { Post, type PostPorts } from '../post'
import { foresee, type Makers } from '../yard/yard'
import type { Screen } from '../../base/screen'

/* Her time at a star, as far as what stands there asks for it. */
export interface Site { readonly cradle: Cradle; readonly since: number; readonly scene: FlightScene; readonly landings: Landings; readonly finds: Finds }

export interface FoundingPorts extends Pick<PostPorts, 'globes' | 'input' | 'calm' | 'did' | 'gear' | 'renew'> {
  link: Link
  screen(): Screen
  makersOf(sysId: number): Makers | null
  gives(cradle: Cradle): (load: Load) => readonly Into[]
  around(cradle: Cradle): ReturnType<PostPorts['around']>
}

/* What stands at a star: what is kept of it, or the yard of a people that has reached the stars by now. It is made in steps of a frame each. */
export class Founding {
  private coming: Generator<void> | null = null
  private post: Post | null = null

  constructor(private readonly ports: FoundingPorts) {}

  at({ scene, landings, finds, cradle, since }: Site): void {
    const { globes, input, calm, did, gear, renew, link, screen, gives, around, makersOf } = this.ports
    const { system } = scene.flight
    const makers = makersOf(system.facts.sysId)
    finds.station = standsAt(finds.station, makers, system)
    const post = finds.station === undefined ? null : Post.at({
      scene, globes, input, since, calm, did, makers, gear, kept: finds.station, gives: gives(cradle), year: () => link.frame?.worldYear ?? 0, around: () => around(cradle), renew,
    })
    this.post = post
    landings.founds(post, screen())
  }

  /* The ship that lies there is drawn first. */
  *steps(site: Site): Generator<void> {
    const { link, makersOf } = this.ports
    const { finds, scene: { flight: { system } } } = site
    const makers = makersOf(system.facts.sysId)
    const yard = standsAt(finds.station, makers, system)?.yard
    if (yard !== undefined && makers !== null) {
      foresee(yard, makers, link.frame?.worldYear ?? 0)
      yield
    }
    if (!site.landings.founded) {
      this.at(site)
    }
    yield
  }

  /* She was left beside it: it is there with the first picture, and holds her as it did. */
  *wakes({ x, y }: Spot): Generator<void> {
    const { post } = this
    post?.berth.move()
    if (post !== null && post.berth.away(x, y) < CATCH.again) {
      yield* post.made.wakes()
      post.berth.there = 1
    }
  }

  /* From the next frame on; none for a star she leaves. */
  soon(site: Site | null): void {
    this.coming = site === null ? null : this.steps(site)
  }

  step(): void {
    if (this.coming?.next().done === true) {
      this.coming = null
    }
  }

  /* The world it goes round, before there is anything to see. */
  round({ scene: { flight: { system } }, finds }: Site): World | null {
    const makers = this.ports.makersOf(system.facts.sysId)
    const kept = standsAt(finds.station, makers, system)
    return kept === undefined ? null : roundOf(kept, makers, system)
  }
}
