import type { HaloRow } from '../galaxies/haloRows'
import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from './camera'
import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { GalaxyBaker } from './galaxyBake'
import { LIT_LEAST } from './galaxyBordersCore'
import { drawCore } from './galaxyCore'
import { BODY_ASK_PX, BODY_EASE_S, BODY_IN_PX, BODY_SPRITE_PX, CROWD, CROWD_EASE_S, MARK, MOTE_FROM_PX, WISP_ROWS } from './galaxyBody.constants'
import { blueOf, bodyEdgeOf, easeEdge, edgeReach, layBody, type BodyEdge, type BodyLayer } from './galaxyBody'
import { bodyTableOf, NO_TABLE, stepWisps, tableMade } from './galaxyBodyTable'
import { EXTENT, HAZE, HAZE_CORE, HAZE_OLD, HAZE_YOUNG, NO_TINT, PAINT_PX, POINTS_OUT_PX, STAMP_ROOM, STARS_PX, TIDE } from './galaxyForm.constants'
import { easeCrowd, type Crowd } from './galaxyCrowd'
import { LitMark, RAISED_DEEP, RAISED_PALE } from './galaxyMark'
import { nearImage } from './period'
import { type FormTrack, markRadius } from './galaxyFormTrack'
import { GalaxyPainter, TidePainter } from './galaxyPainter'
import type { GalaxyModel } from './galaxyPicture'
import type { PaintArea } from './memberYield'
import { drawMotes, type MoteLook } from './galaxyMotes'
import { drawPoints, pointsShareAt } from './galaxyPoints'
import { galaxyBodies, trackedReading, type GalaxyBody, type GalaxyReading } from './galaxyReading'
import { mix, smooth } from './galaxyShape'
import { layStamp, tiltAt, type Raise } from './galaxyStamp'
import { FormTracks } from './galaxyTracks'
import { shiftedTint } from './opening'

const logShare = (range: readonly [number, number], px: number): number => smooth(0, 1, Math.log(Math.max(1, px) / range[0]) / Math.log(range[1] / range[0]))

/* Share of the paint left at a galaxy's diameter on screen, and the share of its members' own dots that still stand back for it. */
export const paintShareAt = (diameterPx: number): number => 1 - logShare(PAINT_PX, diameterPx)
export const starsYieldAt = (diameterPx: number): number => 1 - logShare(STARS_PX, diameterPx)
/* Shares of the body that stays behind the real stars: its gas, and its faint points. */
export const bodyShareAt = (diameterPx: number): number => logShare(BODY_IN_PX, diameterPx)
export const motesShareAt = (diameterPx: number): number => logShare(MOTE_FROM_PX, diameterPx)

/* How far a galaxy is lit by being pointed at or chosen, and the middle and the reach of its real stars by direction, in world units (GalaxyBorders). */
export interface GalaxyEdge {
  focus: number
  cx: number
  cy: number
  reach: ArrayLike<number>
}

interface Shown {
  t: FormTrack
  R: number
  cx: number
  cy: number
  /* Whether its paint may touch the screen; its body and the stars that yield to it reach further. */
  painted: boolean
  raise: Raise | null
}

interface Paints {
  galaxy: GalaxyPainter
  tide: TidePainter
  /* How far the body has come in since its table was made. */
  body: number
  /* How its real stars lie, as last read and as it is drawn. */
  goal: Crowd | null
  crowd: Crowd | null
  edge: BodyEdge | null
  lit: number
  /* The draw it was last seen in: what stood still while it was away does not ease on its return. */
  seen: number
}

/* The galaxies of the map as painted things of their own (LB-134): each kept as a track that follows its halo, painted from a sprite made in slices, breaking into points and then into its real stars as it opens. */
export class GalaxyForms {
  private readonly tracks = new FormTracks()
  private readonly paints = new Map<number, Paints>()
  /* Each member star's share that stands back for its galaxy's paint in the last draw (MemberYield reads it). */
  readonly shares = new Map<number, number>()
  /* Where the paint of the last draw lies, for the lost worlds seen against it. */
  readonly areas: PaintArea[] = []
  private readonly mark = new LitMark()
  private draws = 0
  private motes: { layer: BodyLayer; look: MoteLook }[] = []
  private sharesOf: (number | ReadonlySet<number>)[] = []
  readonly baker = new GalaxyBaker()
  private bodies: readonly GalaxyBody[] | null = null
  private followed: readonly GalaxyBody[] = []
  private halos: readonly HaloRow[] = []
  private period = 0
  private turnDt = 0
  private worldSeed = 0
  private gameTime = 0
  private lastRealTime = Number.NaN
  private dt = 0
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
    this.followed = this.bodies
    return this.bodies
  }

  /* A frame in which no galaxy is seen and none is followed: the bodies of the last one stand. */
  hold(): void {
    this.bodies = this.followed
  }

  /* A reading of a body's stars and of how they lie; the first makes its picture, the later ones ease it. */
  read(body: GalaxyBody, reading: GalaxyReading, crowd: Crowd | null = null): void {
    const t = this.tracks.of(body)
    if (t === undefined) {
      this.add(body, reading)
    } else {
      t.read(reading, this.gameTime)
    }
    const paints = this.paints.get(this.tracks.of(body)?.id ?? -1)
    if (crowd !== null && paints !== undefined) {
      paints.goal = crowd
      paints.crowd ??= { cells: crowd.cells.slice(), agree: crowd.agree }
    }
  }

  private add(body: GalaxyBody, reading: GalaxyReading): void {
    const t = this.tracks.add(body, reading, this.worldSeed, this.gameTime, Number.isNaN(this.lastRealTime) ? 1 : 0)
    this.paints.set(t.id, { galaxy: new GalaxyPainter(), tide: new TidePainter(), body: 0, goal: null, crowd: null, edge: null, lit: 0, seen: -1 })
  }

  /* Where a followed body is painted, which eases after the body itself. */
  placeOf(body: GalaxyBody): Readonly<Pick<FormTrack, 'x' | 'y' | 'radius'>> {
    return this.tracks.of(body) ?? { x: body.x, y: body.y, radius: body.r }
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
    this.dt = dt
    for (const id of this.tracks.step(dt, this.turnDt, this.period)) {
      this.paints.delete(id)
    }
    this.turnDt = 0
  }

  /* Paints every form at its share for its size on screen (times `paint`), and lays its soft light and the body that takes over from the paint at `haze`. */
  draw(fb: Framebuffer, camera: Camera, paint: number, haze: number, clouds: CloudLayer | null, redshift?: number, edgeOf?: (uid: number) => GalaxyEdge | undefined): void {
    this.drawnPixels = 0
    this.motes = []
    this.draws++
    if (clouds === null) {
      this.mark.begin(fb.width, fb.height)
    } else {
      this.mark.clear()
    }
    const shown = this.visible(fb, camera, clouds === null, edgeOf)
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
        layHaze(clouds, s, haze * s.t.presence * starsYieldAt(2 * s.R), tintOf(s, camera, redshift))
      }
      if (haze > 0) {
        this.drawBody(s, haze * s.t.presence, clouds, tintOf(s, camera, redshift), edgeOf?.(s.t.body.uid))
      }
    }
    for (const t of this.tracks.all.values()) {
      t.awaited = false
    }
    for (const { t, R, painted } of shown) {
      t.awaited = t.from !== null && ((paint > 0 && painted && 2 * R < POINTS_OUT_PX[1] && !this.baker.ready(t.spec, R)) || (haze > 0 && 2 * R > BODY_ASK_PX && !this.bodyMade(t.spec)))
    }
    this.baker.pump()
  }

  /* The forms on screen, the lightest first so that the heaviest lies on top. */
  private visible(fb: Framebuffer, camera: Camera, bare: boolean, edgeOf?: (uid: number) => GalaxyEdge | undefined): Shown[] {
    const out: Shown[] = []
    for (const t of this.tracks.all.values()) {
      const R = markRadius(t.radius * camera.zoom, t.mass, t.crowd > 0 ? camera.zoom / t.crowd : Number.POSITIVE_INFINITY)
      const cx = camera.worldToScreenX(t.x)
      const cy = camera.worldToScreenY(t.y)
      const within = (reach: number): boolean => cx + reach >= 0 && cy + reach >= 0 && cx - reach <= fb.width && cy - reach <= fb.height
      const edge = edgeOf?.(t.body.uid)
      const focus = edge?.focus ?? 0
      const paint = R * (t.merge > TIDE.shown ? TIDE.reach : EXTENT) + 2
      const bodied = 2 * R > BODY_ASK_PX
      const lit = (): boolean => (bodied || focus > LIT_LEAST) && within(this.lightReach(t, edge) * R + (bare ? MARK.pad : 0))
      if (t.presence > 0 && (within(Math.max(paint, bodied ? CROWD.span * R : 0)) || lit())) {
        out.push({ t, R, cx, cy, painted: within(paint), raise: bare && focus > LIT_LEAST ? { inks: t.spec.shape.old === 1 ? RAISED_DEEP : RAISED_PALE, share: focus } : null })
      }
    }
    return out.sort((a, b) => a.t.mass - b.t.mass || a.t.id - b.t.id)
  }

  /* The body a galaxy keeps behind its real stars (LB-140): asked for every frame it may be seen, and shown only from a sprite of full size. */
  private drawBody(s: Shown, strength: number, clouds: CloudLayer | null, tint: readonly number[], edge: GalaxyEdge | undefined): void {
    const { t, R, cx, cy } = s
    const paints = this.paints.get(t.id)
    if (paints === undefined) {
      return
    }
    const follow = paints.seen === this.draws - 1 ? 1 - Math.exp(-this.dt / CROWD_EASE_S) : 1
    paints.seen = this.draws
    if (paints.crowd !== null && paints.goal !== null) {
      easeCrowd(paints.crowd, paints.goal, follow)
    }
    const lit = edge?.focus ?? paints.lit * (1 - follow)
    paints.lit = lit
    const layers = 2 * R > BODY_ASK_PX ? this.bodyLayers(t, R) : []
    const full = bodyShareAt(2 * R)
    const step = this.dt / BODY_EASE_S
    paints.body = layers.length === 0 ? Math.max(0, paints.body - step) : full <= 0 ? 1 : Math.min(1, paints.body + step)
    const share = strength * paints.body
    const shape = this.edgeFor(s, paints, edge, follow)
    if (lit > LIT_LEAST || (clouds !== null && layers.length > 0)) {
      const lay = layers.length > 0 ? layers : [{ spec: t.spec, table: NO_TABLE, ...t.lieOf(t.spec), weight: 1 }]
      const look = { cx, cy, R, turn: t.turn, share: layers.length > 0 ? share * full : 0, lit, halo: strength, tint, crowd: paints.crowd }
      if (clouds !== null) {
        layBody(clouds, lay, look, shape)
      } else {
        this.mark.holdTo(t.id, cx, cy)
        layBody(this.mark, lay, { ...look, share: look.share * lit, halo: strength * lit * mix(MARK.smallGain, 1, smooth(MARK.small[0], MARK.small[1], R)), lit: 1 }, { ...shape, mean: shape.mean + MARK.pad / R })
      }
    }
    const look = { cx, cy, R, turn: t.turn, share: share * motesShareAt(2 * R), lit: clouds === null ? lit * MARK.motes : lit, crowd: paints.crowd }
    for (const layer of layers) {
      this.motes.push({ layer, look })
    }
  }

  /* The edge of the light round a galaxy, which follows its stars without a jump when they become another galaxy's. The stars' own reach is that of a whole record: a second form of it keeps a round edge. */
  private edgeGoal(t: FormTrack, edge: GalaxyEdge | undefined): BodyEdge {
    return bodyEdgeOf(edge === undefined || !t.body.main ? null : { x: nearImage(edge.cx, t.x, this.period) - t.x, y: nearImage(edge.cy, t.y, this.period) - t.y, reach: edge.reach, radius: t.radius })
  }

  /* How far the light round a form may go from its middle, in its radii, wherever its edge is on the way to the newest one. */
  private lightReach(t: FormTrack, edge: GalaxyEdge | undefined): number {
    const now = this.paints.get(t.id)?.edge ?? null
    return Math.max(edgeReach(this.edgeGoal(t, edge)), now === null ? 0 : edgeReach(now))
  }

  private edgeFor({ t }: Shown, paints: Paints, edge: GalaxyEdge | undefined, follow: number): BodyEdge {
    const goal = this.edgeGoal(t, edge)
    if (paints.edge === null) {
      paints.edge = goal
    } else {
      easeEdge(paints.edge, goal, follow)
    }
    return paints.edge
  }

  /* Lays the faint points of the bodies of the last draw and the mark of a lit one, once everything real is on the map: they keep clear of it. */
  drawMotes(fb: Framebuffer): void {
    for (const { layer, look } of this.motes) {
      this.drawnPixels += drawMotes(fb, layer, look)
    }
    this.motes = []
    this.drawnPixels += this.mark.draw(fb)
  }

  private bodyMade(spec: FormTrack['spec']): boolean {
    return this.baker.ready(spec, BODY_SPRITE_PX) && tableMade(this.baker.galaxy(spec, BODY_SPRITE_PX))
  }

  private bodyLayers(t: FormTrack, R: number): BodyLayer[] {
    const out: BodyLayer[] = []
    const add = (spec: FormTrack['spec'], weight: number): void => {
      const sprite = this.baker.galaxy(spec, BODY_SPRITE_PX)
      const table = this.baker.ready(spec, BODY_SPRITE_PX) ? bodyTableOf(sprite, spec) : null
      if (table !== null) {
        const { q, angle } = t.lieOf(spec)
        out.push({ spec, table, q: spec.disc > 0 ? tiltAt(q, R) : q, angle, weight })
      }
    }
    if (!stepWisps(WISP_ROWS)) {
      return out
    }
    add(t.spec, t.from === null ? 1 : t.fade)
    if (t.from !== null) {
      add(t.from, 1 - t.fade)
    }
    return out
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
    for (const { t, R, painted } of shown) {
      const p = this.paints.get(t.id)
      const alpha = paint * t.presence * paintShareAt(2 * R)
      if (p === undefined) {
        continue
      }
      if (!painted) {
        p.tide.shown = false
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
      this.drawnPixels += layStamp(fb, tide.stamp, s.cx, s.cy, s.raise)
    }
  }

  private drawGalaxy(fb: Framebuffer, s: Shown, paint: number): void {
    const { t, R, cx, cy, raise } = s
    const painter = this.paints.get(t.id)?.galaxy
    const alpha = paint * t.presence * paintShareAt(2 * R)
    const points = paint * t.presence * pointsShareAt(2 * R)
    if (painter === undefined || !s.painted || (alpha <= 0 && points <= 0)) {
      return
    }
    if (alpha > 0) {
      this.drawnPixels += layStamp(fb, painter.stamp, cx, cy, raise)
    }
    if (points > 0) {
      for (const layer of painter.layers) {
        this.drawnPixels += drawPoints(fb, { ...layer, sprite: this.baker.pointed(layer.spec, layer.sprite) }, { R, turn: t.turn, alpha: points * layer.weight }, cx, cy, raise)
      }
    }
    drawCore(fb, cx, cy, R, t.feed, t.jet, t.axis, alpha)
  }
}

const tintOf = (s: Shown, camera: Camera, redshift: number | undefined): readonly number[] => (redshift === undefined ? NO_TINT : shiftedTint(NO_TINT, Math.hypot(s.t.x - camera.x, s.t.y - camera.y), redshift))

function layHaze(clouds: CloudLayer, s: Shown, level: number, tint: readonly number[]): void {
  const { t, R } = s
  const blue = t.from === null ? blueOf(t.spec) : mix(blueOf(t.from), blueOf(t.spec), t.fade)
  const x = s.cx / CLOUD_FACTOR
  const y = s.cy / CLOUD_FACTOR
  clouds.depositBlob(x, y, (HAZE.core * R + HAZE.corePad) / CLOUD_FACTOR, HAZE_CORE[0] * tint[0], HAZE_CORE[1] * tint[1], HAZE_CORE[2] * tint[2], HAZE.coreGain * level)
  const wide = (k: number): number => mix(HAZE_OLD[k], HAZE_YOUNG[k], blue) * tint[k]
  clouds.depositBlob(x, y, (HAZE.wide * R + HAZE.widePad) / CLOUD_FACTOR, wide(0), wide(1), wide(2), HAZE.wideGain * level)
}
