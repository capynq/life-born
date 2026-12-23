import type { CloudLayer } from '../cloudLayer'
import type { Framebuffer } from '../framebuffer'
import { RIPPLE } from './bang.constants'
import { BangField } from './bangField'
import type { BangView } from './bangView'
import { matterMap, withEcho, type MatterFrame, type MatterMap } from './bangMatter'
import { FieldKeys } from './fieldKeys'
import { paintPlasma } from './bangPaint'
import { rollOf, type BangRoll } from './bangRoll'
import { emitPlasma, softPlasma } from './bangSoft'
import { bangTiles } from './bangTiles'
import { momentAt, type BangMoment } from './bangTime'

/* One start's Big Bang from the burst to the last ripple, for one roll and one universe's matter. `under` paints the plasma over the far sky and before any body; `soft` comes after the clouds are finished and lays the soft light and the ripples, holding the real gas back where fog still stands. */
export class BangShow {
  readonly roll: BangRoll
  private readonly field = new BangField()
  private readonly keys: FieldKeys
  private map: MatterMap | null = null
  private moment: BangMoment | null = null

  constructor(key: number) {
    this.roll = rollOf(key)
    this.keys = new FieldKeys(this.roll)
  }

  get ready(): boolean {
    return this.map !== null
  }

  /* The universe's own bodies, once, from the first frame after the bang. */
  meet(frame: MatterFrame, aheadS?: number): void {
    this.map = withEcho(matterMap(frame, aheadS), this.roll)
  }

  /* Whether anything of it still shows at this age. */
  shows(age: number): boolean {
    return age * this.roll.tempo < RIPPLE.fadeTo
  }

  under(fb: Framebuffer, view: BangView, age: number, calm: boolean): void {
    this.moment = null
    if (this.map === null || !this.shows(age)) {
      return
    }
    const m = momentAt(age, this.roll, calm)
    this.moment = m
    if (m.over) {
      this.field.fillMatter(view, this.map)
      return
    }
    const tiles = bangTiles.get()
    this.keys.fill(this.field, view, age, calm, tiles, this.map)
    paintPlasma(fb, this.field, m, this.roll.pair, tiles)
    emitPlasma(fb, this.field, this.roll.pair)
  }

  soft(clouds: CloudLayer): void {
    if (this.moment !== null) {
      softPlasma(clouds, this.field, this.moment, this.roll.pair)
    }
  }
}
