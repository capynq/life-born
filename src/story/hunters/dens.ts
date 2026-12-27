import type { Beasts } from '../beasts/beasts'
import { stands } from '../beasts/herd/footing'
import type { Kept } from '../beasts/tools/kept'
import type { Evening } from '../evening/evening'
import type { Cell, Here } from '../land/here'
import { ringSearch } from '../village/lay/lie'
import { FED, KEPT, RIM } from './hunters.constants'
import type { Kin } from './kin'
import { denOn } from './ways/den'
import type { Field } from './ways/field'
import { rests } from './ways/home'
import { Pack } from './ways/pack'

/* Which hunters live where: those of the ground he is on, those of others he was on as he left them, and how often he fed each. */
export class Dens {
  kin: Kin | null = null
  pack: Pack | null = null
  /* Those of the ground before this one, while one may still see them, and how far that lies from here. */
  parting: { readonly pack: Pack; readonly by: Cell; s: number } | null = null
  private readonly afar = new Map<number, Pack | null>()
  /* What the packs of worlds he has left have on their mind, by world and spot. */
  private readonly minds = new Map<string, Pick<Pack, 'night' | 'rests' | 'ate'>>()
  private world = 0
  private spot = 0

  constructor(private readonly beasts: Beasts, private readonly here: Here, private readonly kept: Kept, private readonly lies: () => readonly Cell[]) {}

  arrive(world: number, spot: number, ship: Cell, kin: Kin | null): void {
    this.world = world
    this.kin = kin
    this.comes(spot, ship)
  }

  leave(): void {
    this.pack = null
    this.parting = null
    this.afar.forEach((k, spot) => k !== null && this.minds.set(`${this.world}:${spot}`, { night: k.night, rests: k.rests, ate: k.ate }))
    this.afar.clear()
    this.beasts.strays = []
  }

  private comes(spot: number, ship: Cell): void {
    const { beasts, here: { ground: g }, kin } = this
    this.spot = spot
    const known = this.afar.get(spot)
    if (known !== undefined) {
      this.pack = known
    } else {
      const den = kin === null || g === null || g.bears !== true || g.airless || g.molten ? null : denOn(beasts.land, g, this.world + spot * 13, { ship, herds: beasts.herds, lies: this.lies() })
      this.pack = den === null || kin === null ? null : new Pack(kin, den, spot * 5 + 3, spot)
      this.pack?.beasts.forEach((k) => (k.high = this.here.height(k.col, k.row)))
      if (this.pack !== null) {
        this.pack.knows(this.recalls(spot))
        Object.assign(this.pack, this.minds.get(`${this.world}:${spot}`))
      }
      this.afar.set(spot, this.pack)
    }
    this.shows()
  }

  /* All there are to see. */
  private shows(): void {
    this.beasts.strays = [...(this.pack?.beasts ?? []), ...(this.parting?.pack.beasts ?? [])]
  }

  private idOf(spot: number, n: number): number {
    return KEPT.fed + spot * KEPT.spot + n
  }

  private recalls(spot: number): number {
    return Array.from({ length: FED.needs }, (_, n) => n).filter((n) => this.kept.is(this.idOf(spot, n))).length
  }

  /* He has fed them so often now, and the world remembers it. */
  notes(pack: Pack, fed: number): void {
    pack.knows(fed)
    for (let n = 0; n < FED.needs; n++) {
      this.kept.notes(this.idOf(pack.spot, n), n < pack.fed)
    }
  }

  /* He struck the one that went with him: it is wild again, though not as at first. */
  forgets(pack: Pack): void {
    if (pack.friend !== null) {
      pack.friend.fed = 0
    }
    this.notes(pack, FED.needs - 2)
  }

  /* Home, on their feet or `atOnce`; the one that goes with him stays with him. */
  sends(pack: Pack, atOnce = false): void {
    pack.mood = atOnce ? 'den' : 'home'
    pack.beasts.forEach((who, n) => {
      if (atOnce && who !== pack.friend) {
        Object.assign(who, pack.slot(n))
        who.high = this.here.height(who.col, who.row)
        who.led = null
        who.down = false
      }
      who.crouch = 0
      who.sets(null)
    })
  }

  /* Whoever is far behind stays there, and whoever lives here is as he left them. */
  crossed(spot: number, by: Cell, ship: Cell): void {
    const { pack, parting } = this
    if (parting !== null) {
      this.stays(parting.pack.spot !== spot)
    }
    if (pack !== null) {
      this.sends(pack)
      pack.carry(by)
      this.parting = { pack, by, s: 0 }
    }
    this.comes(spot, { col: ship.col, row: ship.row })
  }

  /* Those he left are on their own ground again, by their den unless he is back there already. */
  private stays(home: boolean): void {
    const { parting } = this
    if (parting !== null) {
      const { pack, by: { col, row } } = parting
      this.parting = null
      pack.carry({ col: -col, row: -row })
      if (home) {
        this.sends(pack, true)
      }
    }
  }

  /* Those of the ground before go home while one still sees them. */
  parts(dt: number, field: Field, evening: Evening): void {
    const { parting, here } = this
    if (parting === null) {
      return
    }
    parting.s += dt
    parting.pack.beasts.forEach((who, n) => {
      if (who.led !== null) {
        who.goesLed(dt, field.land)
      } else if (here.at(who.col, who.row) >= 0) {
        rests(dt, who, n, parting.pack, field, evening)
      }
    })
    if (parting.s > RIM.most || !parting.pack.beasts.some((k) => here.shows(k))) {
      this.stays(true)
      this.shows()
    }
  }

  /* The same ground made anew. */
  rebuilt(ship: Cell): void {
    const { pack, beasts } = this
    if (pack === null || this.here.ground?.bears !== true) {
      this.afar.delete(this.spot)
      this.comes(this.spot, ship)
      return
    }
    for (const who of pack.beasts) {
      if (!stands(beasts.land, who)) {
        Object.assign(who, ringSearch(who, 4, 200, (at) => stands(beasts.land, at)) ?? pack.den)
      }
    }
    this.sends(pack, true)
  }
}
