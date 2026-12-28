import type { PlanetClass } from '../../../systems/types'
import type { GlobeClient } from '../../globes/globeClient'
import { rigPrepsOf } from '../../globes/rigPreps'
import { PLACED } from '../../glint/glint.constants'
import { hangNow } from '../../glint/onWorld'
import { PLACE } from '../../grow/grow.constants'
import { mapWay } from '../../grow/places'
import type { Finds } from '../../hands/finds'
import type { Lack, Stood } from '../../hands/yard/trodden'
import { realCell } from '../../land/edge/spots'
import { canLand, kindOf } from '../../land/ground/groundWorld'
import { comesTo, MAP, placeOf } from '../../land/spot'
import { lakesOf, waterOf } from '../../rounds/facts'
import { TELL, type Tell } from '../../scan/space/space.constants'
import { COLD, tellOf, WET } from '../../scan/space/tells'
import type { FlightScene } from '../../play/flightScene'
import type { StorySystem, World } from '../../system/storySystem'
import { Found, isFound, STAYS } from './goal'

export interface SearchPorts {
  scene: Pick<FlightScene, 'flight'>
  globes: Pick<GlobeClient, 'placesOn' | 'turnOf'>
  finds: Finds
  since: number
}

/* Where to go for it; `known`: by what he read or saw there, else it is a world he only guesses at. */
export interface Sought {
  to: World | Found | null
  known: boolean
}

/* What her light would tell of a world, whether it has a ground, and what that is like now. */
interface Facts {
  firm: boolean
  kind: string
  tell: Tell
}

const NOWHERE: Sought = { to: null, known: false }
/* One sees from afar that nobody would go there. */
const HARSH: ReadonlySet<PlanetClass> = new Set(['lava', 'greenhouse'])

/* Where iron or water is to be had, as far as he can tell: by what her light told, what her eye shows and what he saw himself, else by how a world looks from afar. A ground that had none is passed over. There is always somewhere to go while a world here has a ground. */
export class Search {
  /* For as long as these facts of theirs hold. */
  private worlds: { facts: StorySystem['facts']; of: ReadonlyMap<number, Facts> } | null = null
  private readonly last: Record<Lack, Sought> = { iron: NOWHERE, water: NOWHERE }
  /* The nearest world he has not stood on, as it was looked for last. */
  unstood: World | null = null

  constructor(private readonly ports: SearchPorts) {}

  at(lack: Lack): Sought {
    return this.last[lack]
  }

  /* It is looked for anew. */
  look(lack: Lack): Sought {
    const now = this.last[lack]
    const all = this.system.worlds.filter((w) => this.of(w).firm)
    const known = this.nearest(all.filter((w) => this.knows(lack, w)), now.to)
    const w = known ?? this.guess(lack, all, now.to)
    const to = known === null ? w : this.placed(lack, known, now.to)
    if (to !== now.to || (known !== null) !== now.known) {
      this.last[lack] = { to, known: known !== null }
    }
    return this.last[lack]
  }

  /* The nearest of those worlds, by the place on it that has it. */
  on(lack: Lack, all: readonly World[], now: World | Found | 'other'): World | Found | null {
    const to = now === 'other' ? null : now
    const w = this.nearest(all, to)
    return w === null ? null : this.placed(lack, w, to)
  }

  /* Where he may find what he has no word of yet. */
  roam(): void {
    const all = this.system.worlds.filter((w) => this.of(w).firm && !this.stood(w))
    this.unstood = this.nearest(all.filter((w) => !HARSH.has(w.cls)), this.unstood) ?? this.nearest(all, this.unstood)
  }

  private get system(): StorySystem {
    return this.ports.scene.flight.system
  }

  private of(w: World): Facts {
    const { system } = this
    if (this.worlds?.facts !== system.facts) {
      const all = rigPrepsOf(system).map(({ id, prep }) => [id, { firm: canLand(prep), kind: kindOf(prep), tell: tellOf(system.worlds[id], prep) }] as const)
      this.worlds = { facts: system.facts, of: new Map(all) }
    }
    return this.worlds.of.get(w.id)!
  }

  private slotOf(w: World): number {
    return this.system.facts.planets[w.planet].slot
  }

  private scanned(w: World): boolean {
    return this.ports.finds.scanned(this.slotOf(w), w.moon)
  }

  private grounds(w: World): readonly Stood[] {
    return this.ports.finds.trodden.on(this.slotOf(w), w.moon, this.of(w).kind)
  }

  private stood(w: World): boolean {
    return this.grounds(w).length > 0
  }

  private nearest(all: readonly World[], to: World | Found | null): World | null {
    const { ship } = this.ports.scene.flight
    const now = to !== null && isFound(to) ? to.world : to
    const off = (w: World): number => Math.max(0, Math.hypot(w.x - ship.x, w.y - ship.y) - w.r) * (w === now ? STAYS : 1)
    return all.reduce<World | null>((k, w) => (k === null || off(w) < off(k) ? w : k), null)
  }

  /* Water as her light would tell it, of a world she has not looked at only what one sees from afar. */
  private water(w: World): boolean | null {
    return waterOf(w, this.scanned(w) ? lakesOf(this.ports.globes, w.id) : null)
  }

  private told(lack: Lack, w: World): boolean {
    return this.scanned(w) && (lack === 'water' ? this.water(w) === true : this.of(w).tell === TELL.iron)
  }

  /* The places of a world he knows to have it: those her light or her eye tells of, and the seas one sees from afar, less the bare ones, and where he saw some himself; only such as turn to where she can come down on them. */
  private cells(lack: Lack, w: World): number[] {
    const { globes, scene: { flight: { needs } } } = this.ports
    const grounds = this.grounds(w)
    const cellsOf = (list: 'has' | 'bare'): number[] => grounds.filter((k) => k[list]?.includes(lack) === true).map((k) => realCell(k.spot))
    const bare = cellsOf('bare')
    const blue = lack === 'water' && this.water(w) === true
    const read = blue || this.told(lack, w) || (needs.grown.has('eye') && this.scanned(w))
    const places = read ? globes.placesOn(w.id).filter((k) => k.kind === lack && bare.every((q) => mapWay(k.cell, q, MAP.cols) > PLACE.near)).map((k) => k.cell) : []
    const open = places.filter((cell) => comesTo(cell) < PLACED.rim)
    return open.length > 0 ? open : cellsOf('has').filter((cell) => comesTo(cell) < PLACED.rim)
  }

  private knows(lack: Lack, w: World): boolean {
    return this.cells(lack, w).length > 0 || (this.told(lack, w) && !this.stood(w))
  }

  /* Nobody told him. Water is sought where it looks blue from afar, then where it looks white; iron on a planet before its moons. Then on the nearest world he has not stood on, and once there is none, on the one he left longest ago. */
  private guess(lack: Lack, all: readonly World[], now: World | Found | null): World | null {
    const fresh = all.filter((w) => !this.stood(w))
    const mild = fresh.filter((w) => !HARSH.has(w.cls))
    const looks = (cls: ReadonlySet<PlanetClass>) => (w: World): boolean => w.moon < 0 && cls.has(w.cls)
    const rock = (w: World): boolean => (lack === 'water' ? this.water(w) === false : this.scanned(w) && this.of(w).tell === TELL.rock)
    const first = lack === 'water' ? [mild.filter(looks(WET)), mild.filter((w) => !rock(w) && looks(COLD)(w))] : [mild.filter((w) => !rock(w) && (w.parent === null || !fresh.includes(w.parent)))]
    for (const some of [...first, mild.filter((w) => !rock(w)), fresh]) {
      if (some.length > 0) {
        return this.nearest(some, now)
      }
    }
    const { trodden } = this.ports.finds
    const since = (w: World): number => trodden.since(this.slotOf(w), w.moon)
    return all.reduce<World | null>((k, w) => (k === null || since(w) < since(k) ? w : k), null)
  }

  /* The place on that world: the one he was on his way to while it is seen from here or none is, else one that is, and lies in the light. */
  private placed(lack: Lack, w: World, to: World | Found | null): World | Found {
    const { scene: { flight }, globes, since } = this.ports
    const cells = this.cells(lack, w)
    if (cells.length === 0) {
      return w
    }
    const hang = hangNow({ flight, globes, since }, w)
    const worth = (cell: number): number => {
      const { x, y, front, lit } = placeOf(hang, cell)
      const far = Math.hypot(x, y)
      return (front && far < PLACED.rim ? 2 : 0) + lit - far * 0.5
    }
    const best = cells.reduce((k, cell) => (worth(cell) > worth(k) ? cell : k))
    if (to !== null && isFound(to) && to.world === w && cells.includes(to.cell)) {
      const { x, y, front } = placeOf(hang, to.cell)
      const seen = placeOf(hang, best)
      if ((front && Math.hypot(x, y) < PLACED.rim) || !seen.front || Math.hypot(seen.x, seen.y) >= PLACED.rim) {
        return to
      }
    }
    return new Found(w, best)
  }
}
