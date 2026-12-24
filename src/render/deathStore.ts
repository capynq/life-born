import { ART_SCALE } from '../config'
import type { Galaxy } from '../galaxies/tracker'
import { smoothstep } from './bangFx'
import { systemViewAlpha, type Camera } from './camera'
import type { CloudLayer } from './cloudLayer'
import { cloudSize, grownShare } from './cloudSize'
import { CROWD_SHARE, CROWD_SHELL_SHARE, CROWD_SHELLS, DEATH_INTRO_S, DEATH_S, FAST_FLASH, FINE_ASK_PX, FLASH_S, LARGE_ASK_PX, LARGE_FROM_PX, VIEW_MARGIN } from './death.constants'
import { cloudsOfBodies } from './deathCensus'
import { CLEARING, CLEARING_SHARE, CLEARS, MIST_IN_PX, WIDE_FROM_PX } from './deathDetail.constants'
import { coloursOf, type DeathColours } from './deathColours'
import { drawDeathFlash, flashLook } from './deathFlash'
import { depositDeathHaze } from './deathHaze'
import { follow, homeOf, type AnchorOf, type Ride } from './deathHomes'
import { DeathPaintings } from './deathPaintings'
import { deathCool, deathLift, deathVeil, isBlast, outgrown, paintedRadiusPx, poseOf, type DeathPose, type DeathShape } from './deathShape'
import { DeathSheet, wornAt } from './deathSheet'
import type { Framebuffer } from './framebuffer'
import { ageStep, chooseStanding, leftAt, lifeOf, readShare, settledLook, settledShare } from './linger'
import { COME_S, GO_S, REFRESH_S, SETTLED_COOL, SETTLED_FULL, SETTLED_GLOW, SETTLED_HAZE, STORE_CAP } from './linger.constants'
import { PassingLights, type Fire } from './passingLights'
import type { BodyView } from './view'

/* A star's death as the page keeps it, from the event or from the remnant itself. `bodyId` is the body it left, which the cloud stays round; `simAge` the sim's seconds since, when it is not new. */
export interface DeathEffect {
  kind: 'death'
  x: number
  y: number
  born: number
  duration: number
  shape: DeathShape
  seed: number
  mass: number
  bodyId: number
  fast: boolean
  simAge?: number
  /* The body is the star that lives on beside it: the cloud keeps its distance from that one. */
  beside?: boolean
  /* The body the star was before, whose older clouds go with the new one. */
  was?: number
}

interface Standing extends Ride {
  death: DeathEffect
  pose: DeathPose
  colours: DeathColours
  /* How long it stands, in the sim's seconds since the death. */
  lifeS: number
  /* Its half span in world units once grown, the star's own for good. */
  size: number
  sheet: DeathSheet
  /* The death's own clock, which the explosion and the lively shell play on. */
  age: number
  /* The sim's seconds since the death, as shown. */
  lived: number
  /* The last time its painting was still being made. */
  waited: number
  flashGain: number
  shellGain: number
  chosen: boolean
  presence: number
  /* It goes, whatever room there is: a later blast there has swept it away. */
  going: boolean
}

/* What the clouds are drawn among: `stars` is how far the galaxies' own stars show at this zoom, and `linger` the strength settled clouds are drawn at, 0 to let them go. */
export interface DeathScene {
  clouds: CloudLayer | null
  view: BodyView | null
  galaxies: readonly Galaxy[]
  anchorOf: AnchorOf
  stars: number
  linger: number
}

export const BARE_SCENE: DeathScene = { clouds: null, view: null, galaxies: [], anchorOf: () => undefined, stars: 1, linger: 1 }

/* The deaths on the page: their clocks, which of them stand, and the two passes that draw them: the cloud under every body, the explosion over them. */
export class DeathStore {
  readonly paintings: DeathPaintings
  readonly passing = new PassingLights()
  /* Off, only the deaths added stand (the dev hook's stage). */
  census = true
  private standing: Standing[] = []
  private readonly fires: Fire[] = []
  private lastTime = Number.NaN
  /* Wall time since the last picture, without what the player held the sim for. */
  private movedS = 0
  private simAt = Number.NaN
  private simSeenAt = Number.NaN
  private refreshedAt = Number.NEGATIVE_INFINITY

  constructor(paintings = new DeathPaintings()) {
    this.paintings = paintings
  }

  get count(): number {
    return this.standing.length
  }

  /* The clouds chosen to stand, at most TOTAL_CAP. */
  get shown(): number {
    return this.standing.filter((s) => s.chosen).length
  }

  get list(): readonly Readonly<Standing>[] {
    return this.standing
  }

  clear(): void {
    this.standing = []
    this.passing.clear()
  }

  add(death: DeathEffect, presence = 1): void {
    this.makeRoom(death)
    const age = death.simAge ?? 0
    const lively = age < DEATH_S ? this.standing.filter((s) => s.chosen && s.age < DEATH_S) : []
    const burning = lively.filter((s) => isBlast(s.death.shape) && s.age < FLASH_S).length
    this.standing.push({
      death,
      pose: poseOf(death.seed),
      colours: coloursOf(death.shape, death.seed, death.mass),
      lifeS: lifeOf(death.seed),
      size: cloudSize(death.shape, death.seed, death.mass),
      sheet: new DeathSheet(),
      x: death.x,
      y: death.y,
      bodyId: death.bodyId,
      off: death.beside === true ? 'here' : null,
      going: false,
      index: -1,
      tiedTo: -1,
      atX: 0,
      atY: 0,
      age,
      lived: age,
      waited: Number.NEGATIVE_INFINITY,
      flashGain: (death.fast ? FAST_FLASH : 1) / (1 + CROWD_SHARE * burning),
      shellGain: 1 / (1 + CROWD_SHELL_SHARE * Math.max(0, lively.length - CROWD_SHELLS)),
      chosen: true,
      presence,
      home: null,
    })
    if (age < DEATH_S) {
      this.paintings.of(death.shape, poseOf(death.seed).painting, true)
    }
    this.choose()
    this.refreshedAt = Number.NEGATIVE_INFINITY
    if (this.standing.length > STORE_CAP) {
      const spare = this.standing.filter((s) => !s.chosen).sort((a, b) => a.presence - b.presence || livedShare(b) - livedShare(a))[0]
      this.standing.splice(this.standing.indexOf(spare), 1)
    }
  }

  /* A body has one cloud of its own. One that a star beside it threw off, or that this blast passes, stays where it is and goes. */
  private makeRoom({ bodyId, beside, was }: DeathEffect): void {
    if (bodyId < 0) {
      return
    }
    for (const s of this.standing) {
      if (was !== undefined && was !== bodyId && s.bodyId === was) {
        s.bodyId = bodyId
        s.index = -1
        s.off = 'here'
      }
    }
    if (beside !== true) {
      this.standing = this.standing.filter((s) => s.death.bodyId !== bodyId || s.off !== null)
      return
    }
    for (const s of this.standing) {
      if (s.death.bodyId === bodyId) {
        s.going = true
        s.chosen = false
        s.off = 'here'
      }
    }
  }

  /* `movingAge` is the age the sim's own movement gives; the explosion runs on in wall time until its shell stands. `sim` is the sim's clock, without which wall time stands in; at slow clocks it stands for hours between two steps, so only `paused` says that the player holds it. */
  update(time: number, movingAge: (death: DeathEffect) => number, sim = time, paused = false): void {
    const wall = Math.max(0, time - this.lastTime) || 0
    this.lastTime = time
    let simS = 0
    let since = 0
    if (sim !== this.simAt) {
      simS = Math.max(0, sim - this.simAt) || 0
      since = Math.max(0, time - this.simSeenAt) || 0
      this.simAt = sim
      this.simSeenAt = time
    }
    this.movedS += paused ? 0 : wall
    this.standing = this.standing.filter((s) => {
      s.age = Math.max(movingAge(s.death), Math.min(time - s.death.born, DEATH_INTRO_S))
      s.lived += ageStep(simS, since, s.lifeS)
      s.presence = s.chosen ? Math.min(1, s.presence + wall / COME_S) : Math.max(0, s.presence - wall / GO_S)
      return (s.lived < s.lifeS || s.age < DEATH_INTRO_S) && !(s.going && s.presence <= 0)
    })
  }

  drawClouds(fb: Framebuffer, camera: Camera, time: number, scene: DeathScene): void {
    this.refresh(time, scene, camera.period)
    this.pass(fb, camera, time)
    follow(this.standing, scene.view, camera, scene.anchorOf)
    for (const s of this.standing) {
      this.drawCloud(fb, camera, time, scene, s)
      s.sheet.tidy(time)
    }
    this.passing.draw(fb, camera, scene.linger > 0)
  }

  /* The blasts of this moment, by the wall clock: at fast clocks one is over within a frame of its own. */
  private pass(fb: Framebuffer, camera: Camera, time: number): void {
    this.fires.length = 0
    for (const { death, x, y, size } of this.standing) {
      if (isBlast(death.shape) && death.simAge === undefined && time - death.born < FLASH_S) {
        this.fires.push({ key: death, x, y, size, age: time - death.born, seed: death.seed })
      }
    }
    this.passing.step(this.movedS, this.fires, fb, camera)
    this.movedS = 0
  }

  /* The settled gas goes as the systems' planets come, whichever star it is from: nothing of it lies between the orbits. */
  private drawCloud(fb: Framebuffer, camera: Camera, time: number, scene: DeathScene, s: Standing): void {
    const { shape, seed } = s.death
    const halfDiagonal = Math.hypot(fb.width, fb.height) / 2
    const span = worldRadius(s) * camera.zoom
    const past = outgrown(span, halfDiagonal)
    const settled = scene.linger > 0 ? settledShare(s.age, past) : 0
    const gas = 1 - systemViewAlpha(camera.zoom * ART_SCALE)
    const stays = settled * scene.linger * gas
    const shows = s.presence * (1 - settled + settled * scene.stars)
    if (shows <= 0 || (scene.linger <= 0 && s.age >= DEATH_S)) {
      return
    }
    const sx = Math.round(camera.worldToScreenX(s.x))
    const sy = Math.round(camera.worldToScreenY(s.y))
    if (!inView(fb, sx, sy, span * VIEW_MARGIN)) {
      return
    }
    const left = leftAt(livedShare(s))
    if (scene.clouds !== null) {
      depositDeathHaze(scene.clouds, shape, sx, sy, span, s.age, s.death.duration, shows * s.shellGain, stays * SETTLED_HAZE * left, seed, s.colours.haze)
    }
    const radius = paintedRadiusPx(shape, span, 1)
    const lively = deathLift(shape, s.age, time - s.waited) * s.shellGain * deathVeil(span, halfDiagonal) * s.presence
    const seen = shows * readShare(span) * left * gas
    const young = s.age < DEATH_S
    const dark = lively <= 0 && stays * seen <= 0
    if (radius < 1 || (dark && !young)) {
      return
    }
    const painting = this.paintings.of(shape, s.pose.painting, young)
    if (dark) {
      return
    }
    if (painting === null) {
      s.waited = time
      return
    }
    const fine = radius >= FINE_ASK_PX ? this.paintings.fineOf(shape, s.pose.painting) : null
    const large = radius >= LARGE_ASK_PX && radius < WIDE_FROM_PX ? this.paintings.largeOf(shape, s.pose.painting) : null
    const look = settledLook(span, halfDiagonal)
    const body = 1 + (look.body - 1) * settled
    const late = Math.min(1, (time - s.waited) / COME_S)
    const worn = Math.min(wornAt(lively) * body, look.body - (look.body - look.worn) * seen * late * smoothstep(0, SETTLED_FULL, settled))
    s.sheet.fit(painting, radius >= LARGE_FROM_PX && large !== null ? large : fine, s.pose, radius, seed, {
      x0: -sx,
      y0: -sy,
      x1: fb.width - 1 - sx,
      y1: fb.height - 1 - sy,
      clearing: {
        share: smoothstep(CLEARS[0], CLEARS[1], span / halfDiagonal),
        from: Math.min(CLEARING[0], CLEARING_SHARE[0] * s.size) * camera.zoom,
        to: Math.min(CLEARING[1], CLEARING_SHARE[1] * s.size) * camera.zoom,
        mist: smoothstep(MIST_IN_PX[0], MIST_IN_PX[1], radius),
      },
      worn,
      body,
    })
    s.sheet.lay(fb, sx, sy, {
      tone: lively * (1 - settled) + look.tone * stays,
      body,
      worn,
      cool: deathCool(shape, s.age) * (1 - settled) + SETTLED_COOL * settled,
      glow: 1 - (1 - SETTLED_GLOW) * settled,
      under: settled,
      colours: s.colours,
    })
  }

  /* Now and then: the clouds the bodies tell of, the galaxy each cloud is in, and which of them stand. */
  private refresh(time: number, scene: DeathScene, period: number): void {
    if (time - this.refreshedAt < REFRESH_S && time >= this.refreshedAt) {
      return
    }
    this.refreshedAt = time
    if (this.census && scene.view !== null && scene.view.count > 0) {
      const known = new Set(this.standing.map((s) => s.death.bodyId))
      for (const death of cloudsOfBodies(scene.view, known, time)) {
        if (this.standing.length >= STORE_CAP) {
          break
        }
        this.add(death, 0)
      }
    }
    for (const s of this.standing) {
      s.home = homeOf(scene.galaxies, s, period)
    }
    this.choose()
  }

  private choose(): void {
    const staying = this.standing.filter((s) => !s.going)
    const chosen = chooseStanding(staying.map((s) => ({ lived: livedShare(s), home: s.home?.uid ?? -1, id: s.death.seed, standing: s.chosen })))
    staying.forEach((s, i) => {
      s.chosen = chosen.has(i)
    })
  }

  drawFlashes(fb: Framebuffer, camera: Camera): void {
    const halfDiagonal = Math.hypot(fb.width, fb.height) / 2
    for (const s of this.standing) {
      const { shape, mass, seed } = s.death
      if (!isBlast(shape) || s.age >= FLASH_S) {
        continue
      }
      const look = flashLook(s.age, mass, worldRadius(s) * camera.zoom, s.size * camera.zoom, halfDiagonal, s.flashGain)
      const sx = Math.round(camera.worldToScreenX(s.x))
      const sy = Math.round(camera.worldToScreenY(s.y))
      if (inView(fb, sx, sy, look.glowRadius)) {
        drawDeathFlash(fb, sx, sy, look, seed, s.age, s.flashGain)
      }
    }
  }
}

/* A cloud's half span in space at its age. Everything of it is drawn from this times the zoom. */
export function worldRadius(s: Pick<Standing, 'death' | 'size' | 'age'>): number {
  return s.size * grownShare(s.death.shape, s.age)
}

function livedShare(s: Standing): number {
  return s.lived / s.lifeS
}

function inView(fb: Framebuffer, sx: number, sy: number, reach: number): boolean {
  return sx + reach >= 0 && sy + reach >= 0 && sx - reach < fb.width && sy - reach < fb.height
}
