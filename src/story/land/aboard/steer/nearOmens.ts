import type { Danger } from '../../../danger/danger'
import type { Hamlet, People } from '../../../village/village'
import type { Cell } from '../../here'
import type { News } from '../../ports'
import { HERE, type Omen } from './night'

/* Those who live on the ground he lies on, and what is left of others. */
export interface Homes {
  hamlets: readonly Hamlet[]
  ruins: readonly Hamlet[]
}

const NOBODY: Homes = { hamlets: [], ruins: [] }

/* The fire of those next to her. */
function nextTo(ship: Cell, all: readonly Hamlet[]): Cell | undefined {
  const far = ({ hearth }: Hamlet): number => Math.hypot(hearth.col - ship.col, hearth.row - ship.row)
  return all.length === 0 ? undefined : all.reduce((best, h) => (far(h) < far(best) ? h : best)).hearth
}

/* What of the ground he lies on may wake him: a house that burns, a war that has come to a village he sees; and where on it people live or lived. */
export class NearOmens {
  /* So many fires there were, each of them a thing of its own. */
  private fires = 0
  private burns = false

  /* What the page tells of the world, and with it what is so on this ground. */
  heard(news: News, danger: Pick<Danger, 'fire'>, homes: Homes | null, ship: Cell): News {
    const { night } = news
    const { hamlets, ruins } = homes ?? NOBODY
    const near = [...this.blaze(danger), ...this.wars(hamlets, news.people)]
    return { ...news, night: { ...night, omens: [...near, ...night.omens], home: nextTo(ship, hamlets), lost: nextTo(ship, [...hamlets, ...ruins]) } }
  }

  private blaze({ fire }: Pick<Danger, 'fire'>): Omen[] {
    const on = fire.blazes.find((k) => k.out === null)
    this.fires += on !== undefined && !this.burns ? 1 : 0
    this.burns = on !== undefined
    return on === undefined ? [] : [{ what: 'fire', key: `fire:${this.fires}`, slot: HERE, grave: true, at: on.hut }]
  }

  private wars(hamlets: readonly Hamlet[], people: People | null): Omen[] {
    const { strife } = people ?? {}
    return strife === undefined || strife.size === 0 ? [] : hamlets.filter(({ id }) => strife.has(id)).map(({ id, hearth }) => ({ what: 'war', key: `war:${id}:${people?.villages.find((v) => v.id === id)?.era}`, slot: HERE, grave: true, at: hearth }))
  }
}
