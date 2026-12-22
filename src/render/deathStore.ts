import type { Galaxy } from '../galaxies/tracker'
import { smoothstep } from './bangFx'
import type { Camera } from './camera'
import type { CloudLayer } from './cloudLayer'
import { CROWD_SHARE, CROWD_SHELL_SHARE, CROWD_SHELLS, DEATH_INTRO_S, DEATH_S, FAST_FLASH, FLASH_S, VIEW_MARGIN } from './death.constants'
import { cloudsOfBodies } from './deathCensus'
import { drawDeathFlash, flashLook } from './deathFlash'
import { depositDeathHaze } from './deathHaze'
import { follow, homeOf, type AnchorOf, type Ride } from './deathHomes'
import { DeathPaintings } from './deathPaintings'
import { deathCool, deathLift, deathRadius, deathVeil, isBlast, outgrown, paintedRadiusPx, poseOf, type DeathPose, type DeathShape } from './deathShape'
import { DeathSheet, wornAt } from './deathSheet'
import type { Framebuffer } from './framebuffer'
import { ageStep, chooseStanding, heldRadius, leftAt, lingerOf, readShare, settledLook, settledShare, type Linger } from './linger'
import { COME_S, GO_S, LONE_RADIUS, REFRESH_S, SETTLED_COOL, SETTLED_FULL, SETTLED_GLOW, SETTLED_HAZE, STORE_CAP } from './linger.constants'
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
}

interface Standing extends Ride {
  death: DeathEffect
  pose: DeathPose
  linger: Linger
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
  /* Off, only the deaths added stand (the dev hook's stage). */
  census = true
  private standing: Standing[] = []
  private lastTime = Number.NaN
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
  }

  add(death: DeathEffect, presence = 1): void {
    this.standing = this.standing.filter((s) => death.bodyId < 0 || s.death.bodyId !== death.bodyId)
    const age = death.simAge ?? 0
    const lively = age < DEATH_S ? this.standing.filter((s) => s.chosen && s.age < DEATH_S) : []
    const burning = lively.filter((s) => isBlast(s.death.shape) && s.age < FLASH_S).length
    this.standing.push({
      death,
      pose: poseOf(death.seed),
      linger: lingerOf(death.seed),
      sheet: new DeathSheet(),
      x: death.x,
      y: death.y,
      bodyId: death.bodyId,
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
    this.choose()
    this.refreshedAt = Number.NEGATIVE_INFINITY
    if (this.standing.length > STORE_CAP) {
      const spare = this.standing.filter((s) => !s.chosen).sort((a, b) => a.presence - b.presence || livedShare(b) - livedShare(a))[0]
      this.standing.splice(this.standing.indexOf(spare), 1)
    }
  }

  /* `movingAge` is the age the sim's own movement gives; the explosion runs on in wall time until its shell stands. `sim` is the sim's clock, without which wall time stands in. */
  update(time: number, movingAge: (death: DeathEffect) => number, sim = time): void {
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
    this.standing = this.standing.filter((s) => {
      s.age = Math.max(movingAge(s.death), Math.min(time - s.death.born, DEATH_INTRO_S))
      s.lived += ageStep(simS, since, s.linger.lifeS)
      s.presence = s.chosen ? Math.min(1, s.presence + wall / COME_S) : Math.max(0, s.presence - wall / GO_S)
      return s.lived < s.linger.lifeS || s.age < DEATH_INTRO_S
    })
  }

  drawClouds(fb: Framebuffer, camera: Camera, time: number, scene: DeathScene): void {
    this.refresh(time, scene)
    if (this.standing.length === 0) {
      return
    }
    follow(this.standing, scene.view, camera, scene.anchorOf)
    for (const s of this.standing) {
      this.drawCloud(fb, camera, time, scene, s)
    }
  }

  private drawCloud(fb: Framebuffer, camera: Camera, time: number, scene: DeathScene, s: Standing): void {
    const { shape, seed, mass } = s.death
    const halfDiagonal = Math.hypot(fb.width, fb.height) / 2
    const real = deathRadius(shape, mass, Math.min(s.age, DEATH_S)) * camera.zoom
    const settled = scene.linger > 0 ? settledShare(s.age, outgrown(real, halfDiagonal)) : 0
    const stays = settled * scene.linger
    const shows = s.presence * (1 - settled + settled * scene.stars)
    if (shows <= 0 || (scene.linger <= 0 && s.age >= DEATH_S)) {
      return
    }
    const sx = Math.round(camera.worldToScreenX(s.x))
    const sy = Math.round(camera.worldToScreenY(s.y))
    const held = heldRadius(real, settled, s.linger.floorPx, (s.home?.radius ?? LONE_RADIUS) * camera.zoom, halfDiagonal)
    if (!inView(fb, sx, sy, held * VIEW_MARGIN)) {
      return
    }
    const left = leftAt(livedShare(s))
    if (scene.clouds !== null) {
      depositDeathHaze(scene.clouds, shape, sx, sy, settled < 1 ? real + (held - real) * settled : held, s.age, s.death.duration, shows * s.shellGain, stays * SETTLED_HAZE * left, seed)
    }
    const radius = paintedRadiusPx(shape, held, 1)
    const lively = deathLift(shape, s.age, time - s.waited) * s.shellGain * deathVeil(real, halfDiagonal) * s.presence
    const seen = shows * readShare(held) * left
    if (radius < 1 || (lively <= 0 && stays * seen <= 0)) {
      return
    }
    const painting = this.paintings.of(shape, s.pose.painting)
    if (painting === null) {
      s.waited = time
      return
    }
    const fine = radius >= painting[0].size / 2 ? this.paintings.fineOf(shape, s.pose.painting) : null
    s.sheet.fit(painting, fine, s.pose, radius)
    const look = settledLook(held)
    const body = 1 + (look.body - 1) * settled
    const late = Math.min(1, (time - s.waited) / COME_S)
    s.sheet.lay(fb, sx, sy, {
      tone: lively * (1 - settled) + look.tone * stays,
      body,
      worn: Math.min(wornAt(lively) * body, look.body - (look.body - look.worn) * seen * late * smoothstep(0, SETTLED_FULL, settled)),
      cool: deathCool(shape, s.age) * (1 - settled) + SETTLED_COOL * settled,
      glow: 1 - (1 - SETTLED_GLOW) * settled,
      under: settled,
    })
  }

  /* Now and then: the clouds the bodies tell of, the galaxy each cloud is in, and which of them stand. */
  private refresh(time: number, scene: DeathScene): void {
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
      s.home = homeOf(scene.galaxies, s)
    }
    this.choose()
  }

  private choose(): void {
    const chosen = chooseStanding(this.standing.map((s) => ({ lived: livedShare(s), home: s.home?.uid ?? -1, id: s.death.seed, standing: s.chosen })))
    this.standing.forEach((s, i) => {
      s.chosen = chosen.has(i)
    })
  }

  drawFlashes(fb: Framebuffer, camera: Camera): void {
    for (const s of this.standing) {
      const { shape, mass, seed } = s.death
      if (!isBlast(shape) || s.age >= FLASH_S) {
        continue
      }
      const look = flashLook(s.age, mass, camera.zoom, deathRadius(shape, mass, s.age) * camera.zoom, s.flashGain)
      const sx = Math.round(camera.worldToScreenX(s.x))
      const sy = Math.round(camera.worldToScreenY(s.y))
      if (inView(fb, sx, sy, look.glowRadius)) {
        drawDeathFlash(fb, sx, sy, look, seed, s.age, s.flashGain)
      }
    }
  }
}

function livedShare(s: Standing): number {
  return s.lived / s.linger.lifeS
}

function inView(fb: Framebuffer, sx: number, sy: number, reach: number): boolean {
  return sx + reach >= 0 && sy + reach >= 0 && sx - reach < fb.width && sy - reach < fb.height
}
