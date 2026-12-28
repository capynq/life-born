import type { RigPrep } from '../../render/closeBodyRig'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import { paintGlove } from '../glove/paintGlove'
import { paintOldKnob } from '../knob/oldKnob'
import type { Ground } from '../land/ground/ground'
import { nearestOf } from '../land/footing'
import { WET } from '../land/ground/ground.constants'
import type { Standing } from '../land/here'
import { paintRod } from '../rod/paint/paintRod'
import { ROD } from '../rod/rod.constants'
import { ownsRod } from '../rod/storm/site'
import { RARE } from '../scan/scan.constants'
import { paintGems } from '../yonder/paint/paintGems'
import { paintBeyond } from '../flight/point/paintBeyond'
import { rareOf } from '../yonder/yonderSights'
import { GroundLine } from '../land/line/groundLine'
import { drifting, paintGroundLine, paintHip } from '../land/line/paintGround'
import { inHomes, overHomes, overHouse } from '../village/homes'
import type { Hamlet } from '../village/village'
import type { Bench } from './bench'
import type { GroundKey } from './finds'
import { Hands } from './hands'
import { NO_ID, type Thing } from './things/load'
import { isStrewn } from './things/strewn'
import { pass, quit } from './things/parting'
import { lying, paintBorne, paintOver } from './paintHands'
import type { Reach } from './weld/seam'
import { Hulk } from './yard/hulk'
import { furnish, gloveOf, lineOf, inWreck, noYard } from './yard/yard'
import { KEYS } from '../flight/keys.constants'

/* She sets down this far from the old ship and from what lies about, beyond her own feet; and so far one looks for a free place. */
const CLEAR = { wreck: 36, thing: 32, seek: 170 } as const

/* Where the old ship stands among the rows. */
const FRONT = 12

/* All there is to do on a ground with one's hands, and what lies on it. */
export class Works {
  readonly hands: Hands
  readonly line: GroundLine
  readonly hulk = new Hulk()
  /* The villages on this ground. */
  homes: readonly Hamlet[] = []

  constructor(readonly bench: Bench) {
    this.hands = new Hands(bench)
    this.line = new GroundLine(this.hands)
  }

  /* The same ground with houses that were not there: what would lie in one of them is found before its walls. */
  rebuilt(homes: readonly Hamlet[]): void {
    this.homes = homes
    const { here, yard: { things, wreck } } = this.bench
    this.clears(things.filter((q) => overHouse(homes, q)))
    if (here.ground !== null && !things.some((k) => k.kind === 'glove')) {
      things.push(...gloveOf(here.ground, wreck, things, this.bench.gear))
    }
    if (here.ground !== null && !things.some((k) => k.kind === 'line')) {
      things.push(...lineOf(here.ground, wreck, things, this.bench.gear))
    }
  }

  /* What cannot lie where it does comes to the nearest place that is free, for good. */
  private clears(things: readonly Thing[]): void {
    const { bench: { here, finds, yard: { wreck, key } }, homes } = this
    for (const k of things) {
      Object.assign(k, nearestOf(k, CLEAR.seek, (at) => here.at(at.col, at.row) >= 0 && here.wet(at.col, at.row) === 0 && !overHouse(homes, at) && !inWreck(wreck, at.col, at.row)))
      if (key !== null && k.air === null && isStrewn(k.id)) {
        finds.strewn.put(key, k)
      }
    }
  }

  leave(): void {
    this.line.clear()
    this.line.drifts.forget()
    quit(this.hands)
    this.empty()
  }

  /* She flies on over the edge of this ground. */
  pass(): void {
    this.line.clear()
    pass(this.hands)
    this.empty()
  }

  private empty(): void {
    this.bench.yard = noYard()
    this.homes = []
  }

  /* `from`: the spot of the ground she flies on from. */
  arrive(g: Ground, prep: RigPrep, key: GroundKey, from?: number): void {
    const { here } = this.bench
    this.bench.yard = furnish(g, prep, key, this.bench.finds, this.bench.needs.grown, this.bench.gear, from)
    this.homes = g.hamlets
    const { wreck, things } = this.bench.yard
    /* Years may have gone by since it was laid there. */
    this.clears(things.filter((k) => isStrewn(k.id) && (overHouse(g.hamlets, k) || here.wet(k.col, k.row) >= WET.deep)))
    for (const k of this.hands.left.on(g.spot).filter((q) => q.kind !== ROD || !ownsRod(this.bench.gear))) {
      const found = things.findIndex((q) => q.id === k.id && k.id !== NO_ID)
      things.splice(found < 0 ? things.length : found, 1, k)
    }
    this.line.drifts.look()
    if (wreck !== null) {
      this.hulk.prepare(wreck, g)
    }
  }

  /* One does not walk through the old ship, nor through a house. */
  readonly blocked = (col: number, row: number): boolean => inWreck(this.bench.yard.wreck, col, row) || inHomes(this.homes, { col, row })

  /* Nor does the new one come down on her, on anything that lies there, or where people live. */
  readonly full = (col: number, row: number, share = 1): boolean => {
    const { wreck, things } = this.bench.yard
    return inWreck(wreck, col, row, CLEAR.wreck) || things.some((k) => Math.hypot(k.col - col, k.row - row) < CLEAR.thing * share) || overHomes(this.homes, { col, row }, share)
  }

  reach(input: Input, wx: number, wy: number): Reach {
    const { view } = this.bench.here
    return { x: input.mx - view.sx + view.cx, y: input.my - view.sy + view.cy, held: input.held || input.grips, lost: input.lost, walks: input.mouse, hovers: input.mouse || input.leads, leads: input.leads, key: input.down(KEYS.tool[0]) === 1, tooled: input.took(KEYS.tool[0]), pressed: input.took(KEYS.hand[0]), hand: input.down(KEYS.hand[0]) === 1, wx, wy, pick: KEYS.choose.findIndex((k) => input.took(k)) }
  }

  /* Where his reach ends on the way to what the pointer is on, if that is too far for the tool F is now; else null. */
  get beyond(): { x: number; y: number } | null {
    const { line, hands } = this
    const { afar } = hands
    const arm = hands.grip.end(hands)
    if (arm !== null) {
      return arm
    }
    return line.free ? (line.aim.beyond ? line.aim.toward(line.hand) : null) : afar.end
  }

  standing(p: Screen, g: Ground): Standing[] {
    const { bench, hulk } = this
    const { wreck } = bench.yard
    const old = wreck === null ? [] : [{ row: wreck.row + FRONT, paint: () => hulk.paint(p, wreck, g, bench.here.x(wreck.col), bench.here.y(wreck.row, wreck.col)) }, { row: wreck.row + FRONT, paint: () => paintOldKnob(p, this) }]
    const word = rareOf(g.spot)
    const gems = (g.isles ?? []).filter((k) => k.gem).map((k) => ({ row: k.row, paint: () => paintGems(p, Math.round(bench.here.x(k.col)), Math.round(bench.here.y(k.row, k.col)), RARE[word], this.hands.t) }))
    return [...old, ...gems, ...drifting(p, this.line, bench.here), ...lying(p, this.hands, bench, g)]
  }

  borne(p: Screen): void {
    paintBorne(p, this.hands, this.bench)
    paintGlove(p, this.hands.palm, this.bench)
    paintHip(p, this.line)
    paintRod(p, this.hands.rod, this.bench, this.hands.t)
  }

  over(p: Screen, afoot: boolean, calm = false): void {
    paintOver(p, this.hands, this.bench, afoot, calm)
    if (afoot) {
      const { line, beyond, bench: { here } } = this
      paintGroundLine(p, line, here, this.hands.t)
      if (beyond !== null) {
        paintBeyond(p, { x: here.x(line.hand.x), y: here.flat(line.hand.y) }, { x: here.x(beyond.x), y: here.flat(beyond.y) })
      }
    }
  }
}
