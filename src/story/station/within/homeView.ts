import { Dissolve } from '../../base/dissolve'
import { clamp, hash, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Sheet } from '../../globes/globeClient'
import { paintFace } from '../../land/view/face'
import type { Dyes } from '../look/yard/inks'
import { paintAir, paintDoors, paintLeft, paintWorks } from '../lock/paintLock'
import { LEADS, WAY_OUT } from '../lock/lock.constants'
import { paintSign } from '../lock/wayIn'
import { INNER, PANE, PORTHOLE } from '../plans/yardRooms.constants'
import type { Home } from './home'
import { layBridge } from './look/bridge'
import { layLiving } from './look/living'
import { layLock } from './look/lockRoom'
import { layWell } from './look/well'
import { paintAim, paintBall, paintCups, paintHoop } from '../ball/paintBall'
import { paintAlarm, paintDoor, paintFlung, paintHearts, paintJet, paintLid, paintRails, paintRock } from '../breach/paintAir'
import { paintBareTable, paintHole, paintPatch } from '../breach/paintHole'
import { HOLE } from '../breach/breach.constants'
import { Panel } from './panel'
import { GARDEN, VISTA } from './deeds/deeds.constants'
import { paintGarden, paintGlasses, paintLanterns, paintLeak, paintSwitches, paintTable, paintWheel, type Lit } from './deeds/paintDeeds'
import { roomAt } from './folk/dwellers'
import { FolkView, paintFruit } from './folk/paintFolk'
import { PLACES } from './places.constants'
import type { Spot } from '../plans/plan'
import { FRAMES, LIGHTS, type RoomName } from './rooms.constants'

const VOID: RGB = [7, 9, 22]
const STARS: readonly RGB[] = [[150, 164, 210], [214, 222, 250], [255, 226, 190]]

const panelOf = (name: RoomName): Panel => new Panel(FRAMES[name], LIGHTS[name].night, LIGHTS[name].lamps)

/* The rooms as one sees them with the wall open, over the house as it stands there closed. */
export class HomeView {
  private readonly panels = { lock: panelOf('lock'), living: panelOf('living'), well: panelOf('well'), bridge: panelOf('bridge') }
  /* The worlds one can look at from here, `k` counted from the one under it, `r` cells large. */
  beyond: (k: number, r: number) => Sheet | null = () => null

  private readonly folk: FolkView
  private readonly fade = new Dissolve()
  private readonly lit: Lit

  constructor(private readonly home: Home, private readonly dyes: Dyes, private readonly sign: readonly string[]) {
    this.folk = new FolkView(dyes)
    this.lit = { living: 1, bridge: 1, t: 0, dyes }
  }

  *make(): Generator<void> {
    const { panels, dyes, sign } = this
    yield* panels.lock.make((p) => layLock(p, dyes))
    yield* panels.living.make((p) => layLiving(p, dyes, sign))
    yield* panels.well.make((p) => layWell(p, dyes))
    yield* panels.bridge.make((p) => layBridge(p, dyes))
  }

  paint(s: Screen, X: number, Y: number, calm: boolean, him: Spot | null): void {
    const { home, home: { open, front, seen, light, lock, left }, panels, dyes } = this
    if (open === 0) {
      return
    }
    const t = calm ? 0 : home.t
    if (seen < 1) {
      this.fade.take(s)
    }
    if (front > PORTHOLE.x + PORTHOLE.r) {
      this.sky(s, X, Y, PORTHOLE, t, 40)
    }
    if (front > PANE.x + PANE.r && X + PANE.x - PANE.r < s.w) {
      this.sky(s, X, Y, PANE, t, 90)
      this.vista(s, X, Y)
    }
    for (const name of ['living', 'well', 'bridge'] as const) {
      const relit = name === 'living' && !home.breach.bright && !home.breach.open
      panels[name].paint(s, X, Y, light[name], front, 1, relit ? this.lamps : undefined)
    }
    if (front > HOLE.x + 40) {
      this.wall(s, X, Y, t, calm)
    }
    this.things(s, X, Y, him, t)
    if (front > HOLE.x + 40) {
      this.night(s, X, Y, calm)
    }
    if (front > WAY_OUT.x + WAY_OUT.w + 4) {
      paintSign(s, X, Y, dyes, { near: him === null ? 0 : smooth(LEADS.from, LEADS.to, him.x - INNER.x1), t, at: WAY_OUT })
    }
    if (seen < 1) {
      this.fade.over(s, 1 - seen)
    }
    panels.lock.paint(s, X, Y, light.lock, Infinity, open)
    paintAir(s, X, Y, lock, open, calm ? null : t)
    paintWorks(s, X, Y, lock, open, calm ? null : t)
    paintLeft(s, X, Y, left, open)
    paintDoors(s, X, Y, lock, dyes, open)
  }

  private readonly lamps = (x: number): number => this.home.breach.lit(x)

  /* What the rock left in the wall behind them all. */
  private wall(s: Screen, X: number, Y: number, t: number, calm: boolean): void {
    const { home: { breach, light: { living } }, dyes } = this
    if (breach.phase === 'none') {
      return
    }
    paintLid(s, X, Y, breach)
    if (breach.open || breach.shutS < 0.5) {
      paintHole(s, X, Y, breach.salt, { t, hot: clamp(1 - breach.t / 4) })
    }
    if (!breach.old) {
      paintRock(s, X, Y, breach, calm)
      paintRails(s, X, Y, breach)
    }
    paintPatch(s, X, Y, breach, { t: breach.t, light: living, grown: breach.old, dyes })
  }

  /* What flies through the room, and the light it has. */
  private night(s: Screen, X: number, Y: number, calm: boolean): void {
    const { home: { breach, flung }, dyes } = this
    paintDoor(s, X, Y, breach)
    paintFlung(s, X, Y, flung, dyes)
    paintJet(s, X, Y, breach, calm)
    paintAlarm(s, X, Y, breach, calm)
  }

  /* The world he turned the window to, and the one before it on its way out. */
  private vista(s: Screen, X: number, Y: number): void {
    const { kept: { world }, turns } = this.home.deeds
    const q = smooth(0, 1, turns)
    for (const [k, x] of [[world - 1, -VISTA.apart * q], [world, VISTA.apart * (1 - q)]]) {
      const sheet = k < 0 || Math.abs(x) >= VISTA.apart ? null : this.beyond(k, PANE.r - 7)
      if (sheet !== null) {
        paintFace(s, sheet, X + PANE.x + Math.round(x), Y + PANE.y, PANE.r - 7, 1)
      }
    }
  }

  /* All that moves in the rooms, as far as the wall is open: what he can use, those who live there, and what floats. */
  private things(s: Screen, X: number, Y: number, him: Spot | null, t: number): void {
    const { home: { front, light, folk, deeds }, lit } = this
    Object.assign(lit, light, { t })
    if (front > GARDEN.x + 20) {
      paintLanterns(s, X, Y, deeds, lit)
      paintGarden(s, X, Y, deeds, lit)
      if (this.home.breach.bare) {
        paintBareTable(s, X, Y)
      } else {
        paintTable(s, X, Y, lit, deeds.ball.knocks)
      }
      paintCups(s, X, Y, deeds.ball.knocks, this.dyes)
      paintSwitches(s, X, Y, lit, front)
    }
    if (front > PLACES.wheel.x + 20) {
      paintWheel(s, X, Y, deeds)
      paintHoop(s, X, Y, deeds.ball.hoop, false, this.home.calm)
    }
    if (front > PLACES.chair.x + 40) {
      paintGlasses(s, X, Y, lit)
    }
    /* Who gives way passes behind the others, and who is on his way otherwise before those who are at something. */
    for (let depth = 0; depth < 3; depth++) {
      for (const q of folk.all) {
        if ((q.back > 0.5 ? 0 : q.there ? 1 : 2) === depth) {
          this.folk.paint(s, X, Y, q, front, q.led === null ? light[roomAt(q.x)] : Math.max(0.85, light[roomAt(q.x)]))
          paintHearts(s, X + q.x, Y + q.y - 27, q.hearts, this.dyes, this.home.calm)
        }
      }
    }
    if (front > PLACES.wheel.x + 20) {
      paintLeak(s, X, Y, deeds, lit, him)
      if (!deeds.ball.his && deeds.ball.lost === 0) {
        paintBall(s, X, Y, deeds.ball, this.dyes)
      }
      paintHoop(s, X, Y, deeds.ball.hoop, true, this.home.calm)
    }
  }

  /* What he has in his hand, before him. */
  hand(s: Screen, X: number, Y: number, him: Spot, left: boolean): void {
    const { deeds: { ball }, throws } = this.home
    if (ball.his) {
      if (throws.aims) {
        paintAim(s, X, Y, ball, throws)
      }
      paintBall(s, X, Y, ball, this.dyes)
    } else if (this.home.deeds.fruit) {
      paintFruit(s, X + Math.round(him.x) + (left ? -6 : 6), Y + Math.round(him.y) - 1, 1)
    }
  }

  private sky(s: Screen, X: number, Y: number, { x, y, r }: { x: number; y: number; r: number }, t: number, many: number): void {
    s.disc(X + x, Y + y, r, VOID)
    for (let k = 0; k < many; k++) {
      const [i, j] = [mix(-r, r, (hash(k, 71) + t * 0.002) % 1), mix(-r, r, hash(k, 72))]
      if (Math.hypot(i, j) < r) {
        s.ink(X + x + i, Y + y + j, STARS[k % 3], 0.35 + 0.6 * hash(k, 73))
      }
    }
  }
}
