import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Fetcher } from '../drone'
import type { Hands } from '../hands'
import { paintFind, paintLine, paintReel, paintScrap } from '../line/paintLine'
import type { StationLine } from '../line/stationLine'
import type { Carry } from '../loads/carry'
import { shine } from '../look/lights'
import { BEAM } from '../look/look.constants'
import { paintSmall } from '../look/small'
import { CHART_GLOW, CHART_LIGHTS } from '../look/things'
import { lightOf } from '../look/prizes'
import type { Walker } from '../walk/walker'
import { paintLed, type Led } from '../weight/led'
import { paintPilot } from './pilotPose'
import { laySprite, spriteOf } from './sprites'

const CORD: RGB = [150, 160, 190]
const CABLE: RGB = [96, 104, 132]
const FLAME: RGB = [255, 240, 200]
const FLAME_RIM: RGB = [255, 214, 140]
const STRING: RGB = [255, 226, 150]

/* He, and what goes with him. */
export interface Fore {
  walker: Walker
  carry: Carry
  fetcher: Fetcher
  /* His hand on that. */
  led?: Led
  hands: Pick<Hands, 'pull'>
  /* His own line, where he can have it. */
  line?: StationLine
  t: number
  calm: boolean
}

/* What is before the ship and the ground: him, what he tows, and what fetches him. X, Y is where the ground's own middle stands on the sheet. */
export function paintFore(s: Screen, X: number, Y: number, v: Fore): void {
  const { walker, walker: { middle }, line, t, calm } = v
  if (line !== undefined) {
    paintScrap(s, X, Y, line)
    paintFind(s, X, Y, line, calm)
  }
  if (v.led !== undefined) {
    paintLed(s, X, Y, v.led, middle, calm ? 0 : t)
  }
  towed(s, X, Y, v)
  fetch(s, X, Y, v)
  string(s, X, Y, v)
  paintPilot(s, walker, X, Y)
  if (line?.worn === true) {
    paintReel(s, X + middle.x, Y + middle.y, walker, line.shot)
    paintLine(s, X, Y, line, t, calm)
  }
}

/* The chart shines a little of itself. */
export function paintGlass(s: Screen, x: number, y: number, a: number, t: number): void {
  CHART_LIGHTS.forEach((l, k) => s.ink(x + l.x, y + l.y, l.c, a * (0.8 + 0.2 * Math.sin(t * 0.9 + k * 2))))
  s.glow(x, y, 34, CHART_GLOW, 0.3 * a, 6)
}

function towed(s: Screen, X: number, Y: number, { carry, walker, t, calm }: Fore): void {
  let { x, y } = walker.middle
  for (const k of carry.behind) {
    s.stroke(X + x, Y + y, X + k.x, Y + k.y, CORD, 0.7)
    carried(s, X, Y, k, 1, calm ? 0 : t)
    ;({ x, y } = k)
  }
  if (carry.going !== null) {
    carried(s, X, Y, carry.going, 1 - carry.going.f ** 3, calm ? 0 : t)
  }
}

function carried(s: Screen, X: number, Y: number, { load, x, y, turn }: Carry['behind'][number], a: number, t: number): void {
  const [cx, cy] = [Math.floor(X + x), Math.floor(Y + y)]
  if (load === 'small') {
    paintSmall(s, cx, cy, 0.8, 0)
    return
  }
  const own = lightOf(load)
  if (own !== null) {
    s.glow(cx, cy, own.r, own.c, own.a * a, 6)
  }
  const p = spriteOf(load, load === 'chart' ? 0 : turn)
  if (a > 0.3) {
    laySprite(s, p, cx, cy)
    shine(s, p, cx, cy, { x: 0, y: -10, z: 16, r: 44, c: BEAM.c, a: 1.1 })
  }
  if (load === 'chart') {
    paintGlass(s, cx, cy, a, t)
  }
}

function fetch(s: Screen, X: number, Y: number, { fetcher: f, walker: w }: Fore): void {
  const { x, y } = w.middle
  const { dock } = w.on.plan
  if (f.hook && f.state !== 'waits') {
    s.stroke(X + dock.x, Y + dock.y - 20, X + f.x, Y + f.y, CABLE, 0.8)
  }
  if (f.has) {
    s.stroke(X + f.x, Y + f.y + 3, X + x, Y + y, CORD, 0.8)
  }
  if (f.state === 'waits' && f.lamp <= 0) {
    return
  }
  if (f.hook) {
    s.stroke(X + f.x - 2, Y + f.y + 2, X + f.x + 2, Y + f.y + 2, CORD)
    s.stroke(X + f.x, Y + f.y - 2, X + f.x, Y + f.y + 3, CORD)
    s.glow(X + f.x, Y + f.y, 14, FLAME_RIM, 0.7, 4)
    s.ink(X + f.x, Y + f.y, FLAME)
    return
  }
  paintSmall(s, X + f.x, Y + f.y, 0.4 + 0.6 * f.lamp, f.lamp)
  s.glow(X + f.x, Y + f.y, 40, FLAME_RIM, 0.3 * f.lamp, 5)
}

/* The mouse has him: a string from him to it, warmer the harder it is drawn. */
function string(s: Screen, X: number, Y: number, { hands, walker }: Fore): void {
  if (hands.pull === null) {
    return
  }
  const { x, y } = walker.middle
  const { x: px, y: py, power } = hands.pull
  const n = Math.max(1, Math.round(Math.hypot(px - x, py - y) / 4))
  for (let k = 2; k <= n; k++) {
    s.ink(X + x + ((px - x) * k) / n, Y + y + ((py - y) * k) / n, STRING, 0.25 + 0.7 * power)
  }
}
