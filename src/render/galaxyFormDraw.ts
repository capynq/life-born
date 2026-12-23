import type { HaloRow } from '../galaxies/haloRows'
import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from './camera'
import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { GalaxyBaker } from './galaxyBake'
import { drawCore } from './galaxyCore'
import { EXTENT, HAZE, HAZE_CORE, HAZE_OLD, HAZE_YOUNG, NO_TINT, PAINT_PX, POINTS_OUT_PX, STAMP_ROOM, STARS_PX, TIDE } from './galaxyForm.constants'
import { type FormTrack, markRadius } from './galaxyFormTrack'
import { GalaxyPainter, TidePainter } from './galaxyPainter'
import type { GalaxyModel } from './galaxyPicture'
import type { PaintArea } from './memberYield'
import { drawPoints, pointsShareAt } from './galaxyPoints'
import { galaxyBodies, trackedReading, type GalaxyBody, type GalaxyReading } from './galaxyReading'
import { mix, smooth } from './galaxyShape'
import { layStamp } from './galaxyStamp'
import { FormTracks } from './galaxyTracks'
import { shiftedTint } from './opening'

const logShare = (range: readonly [number, number], px: number): number => smooth(0, 1, Math.log(Math.max(1, px) / range[0]) / Math.log(range[1] / range[0]))

/* Share of the paint left at a galaxy's diameter on screen, and the share of its members' own dots that still stand back for it. */
export const paintShareAt = (diameterPx: number): number => 1 - logShare(PAINT_PX, diameterPx)
export const starsYieldAt = (diameterPx: number): number => 1 - logShare(STARS_PX, diameterPx)

interface Shown {
  t: FormTrack
  R: number
  cx: number
  cy: number
}

interface Paints {
  galaxy: GalaxyPainter
  tide: TidePainter
}

/* The galaxies of the map as painted things of their own (LB-134): each kept as a track that follows its halo, painted from a sprite made in slices, breaking into points and then into its real stars as it opens. */
export class GalaxyForms {
  private readonly tracks = new FormTracks()
  private readonly paints = new Map<number, Paints>()
  /* Each member star's share that stands back for its galaxy's paint in the last draw (MemberYield reads it). */
  readonly shares = new Map<number, number>()
  /* Where the paint of the last draw lies, for the lost worlds seen against it. */
  readonly areas: PaintArea[] = []
  private sharesOf: (number | ReadonlySet<number>)[] = []
  readonly baker = new GalaxyBaker()
  private bodies: readonly GalaxyBody[] | null = null
  private halos: readonly HaloRow[] = []
  private period = 0
  private turnDt = 0
  private worldSeed = 0
  private gameTime = 0
  private lastRealTime = Number.NaN
  drawnPixels = 0

  /* What the page knows this frame (a page that follows its galaxies paints each once its stars have been read): the halos the galaxies follow, the box, and how long the discs turn (none while time stands still). Returns the bodies to be read. */
  follow(galaxies: readonly Galaxy[], halos: readonly HaloRow[], period: number, gameTime: number, turnDt: number, worldSeed = 0): readonly GalaxyBody[] {
    this.halos = halos
    this.period = period
    this.gameTime = gameTime
    this.turnDt = turnDt
    this.worldSeed = worldSeed
    this.bodies = galaxyBodies(galaxies, halos, period)
    this.tracks.assign(this.bodies)
    return this.bodies
  }

  /* A reading of a body's stars; the first makes its picture, the later ones ease it. */
  read(body: GalaxyBody, reading: GalaxyReading): void {
    const t = this.tracks.of(body)
    if (t === undefined) {
      this.add(body, reading)
    } else {
      t.read(reading, this.gameTime)
    }
  }

  private add(body: GalaxyBody, reading: GalaxyReading): void {
    const t = this.tracks.add(body, reading, this.worldSeed, this.gameTime, Number.isNaN(this.lastRealTime) ? 1 : 0)
    this.paints.set(t.id, { galaxy: new GalaxyPainter(), tide: new TidePainter() })
  }

  /* The painted form of a tracked galaxy: its main body's. */
  formOf(uid: number): FormTrack | undefined {
    for (const t of this.tracks.all.values()) {
      if (t.body.uid === uid && t.body.main && !t.gone) {
        return t
      }
    }
    return undefined
  }

  /* What a picture of a tracked galaxy is painted from, or null before the map knows it. */
  modelOf(uid: number): GalaxyModel | null {
    const form = this.formOf(uid)
    return form === undefined ? null : { form, baker: this.baker }
  }

  get count(): number {
    return this.tracks.all.size
  }

  update(galaxies: readonly Galaxy[] | undefined, realTime: number): void {
    if (this.bodies === null) {
      const bodies = galaxyBodies(galaxies ?? [], this.halos, this.period)
      this.tracks.assign(bodies)
      for (const body of bodies) {
        if (this.tracks.of(body) === undefined) {
          this.add(body, trackedReading(body.galaxy))
        }
      }
    }
    this.bodies = null
    const dt = Number.isNaN(this.lastRealTime) ? 0 : realTime - this.lastRealTime
    this.lastRealTime = realTime
    for (const id of this.tracks.step(dt, this.turnDt, this.period)) {
      this.paints.delete(id)
    }
    this.turnDt = 0
  }

  /* Paints every form at its share for its size on screen (times `paint`), and lays its soft light at `haze`, of which a share stays once the paint has gone. */
  draw(fb: Framebuffer, camera: Camera, paint: number, haze: number, clouds: CloudLayer | null, redshift?: number): void {
    this.drawnPixels = 0
    const shown = this.visible(fb, camera)
    this.yieldStars(shown, paint)
    if (paint > 0) {
      this.paintStamps(shown, paint)
      for (const s of shown) {
        this.drawTide(fb, s)
      }
    }
    for (const s of shown) {
      if (paint > 0) {
        this.drawGalaxy(fb, s, paint)
      }
      if (clouds !== null && haze > 0) {
        const tint = redshift === undefined ? NO_TINT : shiftedTint(NO_TINT, Math.hypot(s.t.x - camera.x, s.t.y - camera.y), redshift)
        layHaze(clouds, s, haze * s.t.presence * mix(HAZE.keep, 1, starsYieldAt(2 * s.R)), tint)
      }
    }
    for (const t of this.tracks.all.values()) {
      t.awaited = false
    }
    for (const { t, R } of shown) {
      t.awaited = t.from !== null && paint > 0 && 2 * R < POINTS_OUT_PX[1] && !this.baker.ready(t.spec, R)
    }
    this.baker.pump()
  }

  /* The forms on screen, the lightest first so that the heaviest lies on top. */
  private visible(fb: Framebuffer, camera: Camera): Shown[] {
    const out: Shown[] = []
    for (const t of this.tracks.all.values()) {
      const R = markRadius(t.radius * camera.zoom, t.mass, t.crowd > 0 ? camera.zoom / t.crowd : Number.POSITIVE_INFINITY)
      const cx = camera.worldToScreenX(t.x)
      const cy = camera.worldToScreenY(t.y)
      const reach = R * (t.merge > TIDE.shown ? TIDE.reach : EXTENT) + 2
      if (t.presence > 0 && cx + reach >= 0 && cy + reach >= 0 && cx - reach <= fb.width && cy - reach <= fb.height) {
        out.push({ t, R, cx, cy })
      }
    }
    return out.sort((a, b) => a.t.mass - b.t.mass || a.t.id - b.t.id)
  }

  private yieldStars(shown: readonly Shown[], paint: number): void {
    const now: (number | ReadonlySet<number>)[] = []
    this.areas.length = 0
    for (const { t, R, cx, cy } of shown) {
      const share = Math.round(200 * paint * t.presence * starsYieldAt(2 * R)) / 200
      if (t.body.main) {
        now.push(t.body.galaxy.members, share)
      }
      if (share > 0) {
        this.areas.push({ x: cx, y: cy, r: R, ...t.lieOf(t.spec), share })
      }
    }
    if (now.length === this.sharesOf.length && now.every((v, k) => v === this.sharesOf[k])) {
      return
    }
    this.sharesOf = now
    this.shares.clear()
    for (let k = 0; k < now.length; k += 2) {
      const share = now[k + 1] as number
      if (share > 0) {
        for (const id of now[k] as ReadonlySet<number>) {
          this.shares.set(id, share)
        }
      }
    }
  }

  /* Brings the stamps up to date within STAMP_ROOM, the ones that have waited longest first. */
  private paintStamps(shown: readonly Shown[], paint: number): void {
    const due: { waited: number; paint: (room: number) => number }[] = []
    for (const { t, R } of shown) {
      const p = this.paints.get(t.id)
      const alpha = paint * t.presence * paintShareAt(2 * R)
      if (p === undefined) {
        continue
      }
      if (alpha > 0 || pointsShareAt(2 * R) > 0) {
        due.push({ waited: p.galaxy.waited, paint: (room) => p.galaxy.paint(this.baker, t, R, alpha, room) })
      }
      p.tide.shown = false
      if (t.merge > TIDE.shown && alpha * t.merge > 0.02) {
        due.push({ waited: p.tide.waited, paint: (room) => p.tide.paint(this.baker, t, R, alpha * t.merge, room) })
      }
    }
    let room = STAMP_ROOM
    for (const d of due.sort((a, b) => b.waited - a.waited)) {
      room -= d.paint(room)
    }
  }

  private drawTide(fb: Framebuffer, s: Shown): void {
    const tide = this.paints.get(s.t.id)?.tide
    if (tide?.shown === true) {
      this.drawnPixels += layStamp(fb, tide.stamp, s.cx, s.cy)
    }
  }

  private drawGalaxy(fb: Framebuffer, s: Shown, paint: number): void {
    const { t, R, cx, cy } = s
    const painter = this.paints.get(t.id)?.galaxy
    const alpha = paint * t.presence * paintShareAt(2 * R)
    const points = paint * t.presence * pointsShareAt(2 * R)
    if (painter === undefined || (alpha <= 0 && points <= 0)) {
      return
    }
    if (alpha > 0) {
      this.drawnPixels += layStamp(fb, painter.stamp, cx, cy)
    }
    if (points > 0) {
      for (const layer of painter.layers) {
        this.drawnPixels += drawPoints(fb, { ...layer, sprite: this.baker.pointed(layer.spec, layer.sprite) }, { R, turn: t.turn, alpha: points * layer.weight }, cx, cy)
      }
    }
    drawCore(fb, cx, cy, R, t.feed, t.jet, t.axis, alpha)
  }
}

function layHaze(clouds: CloudLayer, s: Shown, level: number, tint: readonly number[]): void {
  const { t, R } = s
  const blueOf = (spec: FormTrack['spec']): number => spec.disc * spec.life * 0.7 + spec.clump * 0.8
  const blue = t.from === null ? blueOf(t.spec) : mix(blueOf(t.from), blueOf(t.spec), t.fade)
  const x = s.cx / CLOUD_FACTOR
  const y = s.cy / CLOUD_FACTOR
  clouds.depositBlob(x, y, (HAZE.core * R + HAZE.corePad) / CLOUD_FACTOR, HAZE_CORE[0] * tint[0], HAZE_CORE[1] * tint[1], HAZE_CORE[2] * tint[2], HAZE.coreGain * level)
  const wide = (k: number): number => mix(HAZE_OLD[k], HAZE_YOUNG[k], blue) * tint[k]
  clouds.depositBlob(x, y, (HAZE.wide * R + HAZE.widePad) / CLOUD_FACTOR, wide(0), wide(1), wide(2), HAZE.wideGain * level)
}
