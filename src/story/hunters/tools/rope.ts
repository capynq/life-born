import { wayTo, type Beast, type Led } from '../../beasts/herd/beast'
import { steps, type Land } from '../../beasts/herd/footing'
import { backOf } from '../../beasts/body/kind'
import { weightOf } from '../../beasts/tools/blown'
import { ROPE } from '../../beasts/tools/tools.constants'
import { WET } from '../../land/ground/ground.constants'
import type { Haul } from '../../land/line/haul'
import { HAUL } from '../../land/line/line.constants'
import { apart } from '../../village/lay/lie'
import { PULLED } from '../hunters.constants'

/* It has to find its feet again, or once it tore itself loose only its breath. */
function gets(who: Beast, falls: boolean): Led {
  let s: number = PULLED.gets
  return {
    is: 'rest',
    step(dt) {
      s -= dt
      who.down = falls && s > PULLED.gets * 0.6
      who.go(dt, 0, () => true)
      return s > 0
    },
  }
}

/* The line round one of them pulls it off its feet and some way along the ground; then it is up again, braces itself and tears loose. It never comes to his feet. */
export function haulOf(who: Beast, land: () => Land, begins: () => void): Haul {
  let led: Led | null = null
  let [over, braced, s] = [false, false, 0]
  const lets = (): void => {
    if (who.led === led) {
      who.led = gets(who, !braced)
    }
    over = true
    who.crouch = 0
  }
  return {
    what: who,
    mass: weightOf(who),
    r: ROPE.r,
    up: backOf(who.kind) * PULLED.up,
    holds: () => (land().here.wet(who.col, who.row) > WET.land ? HAUL.floats * 3 : HAUL.holds),
    may: (col, row) => steps(land(), who, { col, row }),
    strives(dt, from) {
      s += dt
      if (!braced && (s > PULLED.drags || apart(who, from) < PULLED.near)) {
        [braced, s] = [true, 0]
        Object.assign(who, { down: false, crouch: 1, heeds: from, yaw: wayTo(who, from) })
      }
      if (!braced) {
        return null
      }
      over = s > PULLED.braces
      const a = wayTo(from, who)
      return { vx: Math.cos(a) * PULLED.leans, vy: Math.sin(a) * PULLED.leans }
    },
    goes(col, row) {
      who.col = col
      who.row = row
      who.speed = 0
    },
    lasts: () => !over && (led === null || who.led === led),
    get broke() {
      return over && braced
    },
    begins() {
      led = { is: 'rope', step: () => who.led === led }
      who.led = led
      who.down = true
      who.heeds = null
      who.sets(null)
      begins()
    },
    comes: () => false,
    ends: lets,
  }
}
