import { MIN_MEMBERS } from '../galaxies/cluster'
import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from './camera'
import type { CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { formClassOf, formSeedOf, type FormClass } from './galaxyForm'
import {
  BRIGHT_MASS_REF,
  BRIGHT_MASS_TOP,
  BRIGHT_MIN,
  BUILD_BUDGET_PX,
  FALLBACK_SPREAD_SHARE,
  FIRST_BUILD_RES,
  MERGE_SHOWN,
  MIN_MEMBERS_READ,
  NO_TINT,
  FADE_FROM_PX,
  FADE_TO_PX,
  FORM_LOOK,
  FORM_REACH,
  HAZE_GAIN,
  HAZE_KEEP,
  MIN_RADIUS_PX,
  RES_KEEP,
  RES_MAX,
  SPREAD_PER_ROOT_STAR,
  TAIL_REACH,
} from './galaxyForm.constants'
import { blitForm, depositFormHaze, type FormPlace } from './galaxyFormBlit'
import { FormSprites, resFor, type FormSprite } from './galaxyFormSprite'
import { FormTrack, pairsOf, type FormInput, type PairItem } from './galaxyFormTrack'
import { shiftedTint } from './opening'
import { smooth } from './galaxyForm'

/* A galaxy's members as the outline tracker holds them this frame: positions near its centre and weights that ease in and out over a second. */
export interface FormMembers {
  uid: number
  n: number
  px: ArrayLike<number>
  py: ArrayLike<number>
  pw: ArrayLike<number>
}

/* The members' mean distance from their centre, capped by the galaxy's size for its star count: a loose dwarf's few far members would otherwise paint it as a wide faint sheet. */
function inputOf(g: Galaxy, cls: FormClass, members: FormMembers | undefined): FormInput {
  if (members !== undefined && members.n >= MIN_MEMBERS_READ) {
    let w = 0
    let sx = 0
    let sy = 0
    for (let k = 0; k < members.n; k++) {
      w += members.pw[k]
      sx += members.pw[k] * members.px[k]
      sy += members.pw[k] * members.py[k]
    }
    if (w > 0) {
      const cx = sx / w
      const cy = sy / w
      let xx = 0
      let yy = 0
      let xy = 0
      let spread = 0
      for (let k = 0; k < members.n; k++) {
        const dx = members.px[k] - cx
        const dy = members.py[k] - cy
        xx += members.pw[k] * dx * dx
        yy += members.pw[k] * dy * dy
        xy += members.pw[k] * dx * dy
        spread += members.pw[k] * Math.hypot(dx, dy)
      }
      return { cls, cx, cy, xx: xx / w, yy: yy / w, xy: xy / w, spread: Math.min(spread / w, SPREAD_PER_ROOT_STAR * Math.sqrt(g.count)), mass: g.stellarMass }
    }
  }
  const half = (g.radius * g.radius) / 4
  return { cls, cx: g.cx, cy: g.cy, xx: half, yy: half, xy: 0, spread: g.radius / FALLBACK_SPREAD_SHARE, mass: g.stellarMass }
}

/* Share of the painted pixels left at a disc diameter in art pixels: 1 up to FADE_FROM_PX, 0 from FADE_TO_PX. */
export function paintShareAt(diameterPx: number): number {
  return 1 - smooth(0, 1, Math.log(Math.max(1, diameterPx) / FADE_FROM_PX) / Math.log(FADE_TO_PX / FADE_FROM_PX))
}

export function brightOf(mass: number): number {
  return BRIGHT_MIN + (1 - BRIGHT_MIN) * Math.min(1, Math.log1p(mass / BRIGHT_MASS_REF) / Math.log1p(BRIGHT_MASS_TOP / BRIGHT_MASS_REF))
}

/* The galaxies of the map as painted forms (LB-133 level 1, design section 8): each eased on the page from its members, drawn from cached sprites in place of the old round glow, fading into the real stars as they arrive while a soft haze stays. */
export class GalaxyForms {
  private readonly tracks = new Map<number, FormTrack>()
  private readonly members = new Map<number, ReadonlySet<number>>()
  /* Each member star's paint share of its galaxy's form in the last draw (MemberYield reads it). */
  readonly shares = new Map<number, number>()
  private readonly resOf = new Map<string, number>()
  private readonly lastSprite = new Map<string, FormSprite>()
  readonly sprites = new FormSprites()
  private lastRealTime = Number.NaN
  private buildLeft = 0
  drawnPixels = 0

  formOf(uid: number): FormTrack | undefined {
    return this.tracks.get(uid)
  }

  get count(): number {
    return this.tracks.size
  }

  update(galaxies: readonly Galaxy[] | undefined, members: readonly FormMembers[], realTime: number): void {
    const dt = Number.isNaN(this.lastRealTime) ? 0 : realTime - this.lastRealTime
    this.lastRealTime = realTime
    for (const t of this.tracks.values()) {
      t.seen = false
    }
    if (galaxies !== undefined) {
      const byUid = new Map<number, FormMembers>()
      for (const m of members) {
        byUid.set(m.uid, m)
      }
      for (const g of galaxies) {
        if (g.count < MIN_MEMBERS || g.established === false) {
          continue
        }
        this.members.set(g.uid, g.members)
        const known = this.tracks.get(g.uid)
        const seed = known?.seed ?? formSeedOf(g.key ?? g.anchorId)
        const input = inputOf(g, formClassOf(g.morph, seed), byUid.get(g.uid))
        if (known === undefined) {
          this.tracks.set(g.uid, new FormTrack(g.uid, seed, input))
        } else {
          known.step(input, dt)
          known.seen = true
        }
      }
    }
    for (const [uid, t] of this.tracks) {
      if (!t.seen) {
        this.tracks.delete(uid)
        this.members.delete(uid)
        this.forget(uid)
      }
    }
    this.pairUp()
  }

  private forget(uid: number): void {
    for (const key of [...this.resOf.keys()]) {
      if (key.startsWith(`${uid}:`)) {
        this.resOf.delete(key)
        this.lastSprite.delete(key)
      }
    }
  }

  private pairUp(): void {
    const items: PairItem[] = []
    for (const t of this.tracks.values()) {
      items.push({ uid: t.uid, x: t.cx, y: t.cy, r: t.radius, partner: t.partner })
    }
    const pairs = pairsOf(items)
    for (const t of this.tracks.values()) {
      t.partner = pairs.get(t.uid) ?? null
      const other = t.partner === null ? undefined : this.tracks.get(t.partner)
      if (other !== undefined) {
        t.partnerAngle = Math.atan2(other.cy - t.cy, other.cx - t.cx)
      }
    }
  }

  /* Paints every form at its share for its size on screen (times `paint`), and lays its haze at `haze` times its light, kept at HAZE_KEEP once the paint has gone. */
  draw(fb: Framebuffer, camera: Camera, paint: number, haze: number, clouds: CloudLayer | null, redshift?: number): void {
    this.drawnPixels = 0
    this.shares.clear()
    this.buildLeft = BUILD_BUDGET_PX
    const hazeOn = clouds !== null && haze > 0
    if (paint <= 0 && !hazeOn) {
      return
    }
    const ids = [...this.tracks.keys()].sort((a, b) => a - b)
    for (const uid of ids) {
      const t = this.tracks.get(uid)
      if (t === undefined) {
        continue
      }
      const radiusPx = Math.max(MIN_RADIUS_PX, t.radius * camera.zoom)
      const cx = camera.worldToScreenX(t.cx)
      const cy = camera.worldToScreenY(t.cy)
      const reach = radiusPx * (t.merge > MERGE_SHOWN ? TAIL_REACH : FORM_REACH)
      if (cx + reach < 0 || cy + reach < 0 || cx - reach > fb.width || cy - reach > fb.height) {
        continue
      }
      const share = paintShareAt(2 * radiusPx)
      const shown = paint * share
      if (shown > 0) {
        for (const id of this.members.get(uid) ?? []) {
          this.shares.set(id, shown)
        }
      }
      const hazeShare = hazeOn ? haze * (share + (1 - share) * HAZE_KEEP) : 0
      if (shown <= 0 && hazeShare <= 0) {
        continue
      }
      const bright = brightOf(Math.exp(t.logMass))
      const place: FormPlace = { cx, cy, radiusPx, angle: t.angle, q: t.q, gain: Math.pow(bright, FORM_LOOK.gamma), alpha: shown, share: t.fade, keep: -1 }
      const tint = redshift === undefined ? NO_TINT : shiftedTint(NO_TINT, Math.hypot(t.cx - camera.x, t.cy - camera.y), redshift)
      const hazeLevel = hazeShare * HAZE_GAIN * bright
      if (t.merge > MERGE_SHOWN) {
        const tails = this.spriteFor(t, 'tails', 2 * TAIL_REACH * radiusPx)
        const tailPlace: FormPlace = { ...place, angle: t.partnerAngle, q: 1, alpha: shown * t.merge, keep: -1 }
        this.lay(fb, tails, tailPlace, clouds, hazeLevel * t.merge, tint)
      }
      if (t.from !== null) {
        this.lay(fb, this.spriteFor(t, t.from, 2 * FORM_REACH * radiusPx), { ...place, keep: 0 }, clouds, hazeLevel * (1 - t.fade), tint)
        place.keep = 1
      }
      this.lay(fb, this.spriteFor(t, t.cls, 2 * FORM_REACH * radiusPx), place, clouds, hazeLevel * (t.from !== null ? t.fade : 1), tint)
    }
  }

  private lay(fb: Framebuffer, sprite: FormSprite, place: FormPlace, clouds: CloudLayer | null, hazeLevel: number, tint: readonly number[]): void {
    if (place.alpha > 0) {
      this.drawnPixels += blitForm(fb, sprite, place)
    }
    if (clouds !== null && hazeLevel > 0) {
      depositFormHaze(clouds, sprite, place, hazeLevel, tint)
    }
  }

  /* The sprite for one layer of a form at the size it is drawn: a kept resolution is reused while it is big enough and not past RES_KEEP times the need; a new one is built within the frame's budget, else the last one stands in. */
  private spriteFor(t: FormTrack, layer: FormClass | 'tails', neededPx: number): FormSprite {
    const key = `${t.uid}:${layer}`
    const need = Math.min(RES_MAX, neededPx)
    const kept = this.resOf.get(key)
    const res = kept !== undefined && kept >= need && kept <= need * RES_KEEP ? kept : resFor(need)
    let sprite = this.sprites.peek(t.seed, layer, res)
    if (sprite === undefined) {
      const fallback = this.lastSprite.get(key)
      if (fallback !== undefined && res * res > this.buildLeft) {
        return fallback
      }
      const build = fallback === undefined && res * res > this.buildLeft ? Math.min(res, FIRST_BUILD_RES) : res
      sprite = this.sprites.peek(t.seed, layer, build) ?? this.sprites.build(t.seed, layer, build)
      this.buildLeft -= build * build
    }
    this.resOf.set(key, sprite.res)
    this.lastSprite.set(key, sprite)
    return sprite
  }
}
