import { hash, mix, turnTo } from '../../../base/math'
import { NO } from '../folk.constants'
import { strokeOf } from './strokes'
import type { Person } from '../person'
import { ASIDE, GAIT, LYING } from './villager.constants'

const WAYS = { front: Math.PI / 2, back: -Math.PI / 2, side: ASIDE } as const

/* How one of them holds himself: he turns, bends and falls into step a little later than he is told to. */
export class Stance {
  yaw: number
  head = 0
  going = 0
  phase = 0
  bend = 0
  up = 0
  wave = 0
  bears = 0
  sits = 0
  lies = 0
  pours = 0
  breath = 0
  blinks = false
  private was = -1

  constructor(q: Person) {
    this.yaw = wayOf(q)
  }

  step(q: Person, t: number): void {
    const past = t - this.was
    const dt = past < 0 || past > 0.5 ? 1 : past
    this.was = t
    const to = (now: number, goal: number, eager: number): number => mix(now, goal, 1 - Math.exp(-dt * eager))
    const { bend, up } = q.fallen > 0 || q.down ? { bend: 0, up: 0 } : strokeOf(q)
    this.going = to(this.going, q.gait > 0 ? 1 : 0, GAIT.eager)
    if (q.gait > 0) {
      this.phase = q.gait
    }
    this.yaw += turnTo(this.yaw, wayOf(q)) * (1 - Math.exp(-dt * GAIT.turn))
    this.bend = to(this.bend, bend, 22)
    this.up = to(this.up, up, 26)
    this.wave = to(this.wave, q.waves && q.load !== 'jar' && q.bears === null ? 1 : 0, 9)
    this.bears = to(this.bears, q.bears !== null ? 1 : 0, 9)
    const { lies } = q
    this.lies = to(this.lies, lies ? 1 : 0, LYING.eager)
    this.sits = to(this.sits, !lies && (q.does === 'sit' || q.fallen > 0) ? 1 : 0, 9)
    this.pours = to(this.pours, q.does === 'pour' && q.fallen === 0 ? 1 : 0, 8)
    this.breath = Math.sin(t * GAIT.breath + q.id)
    const said = NO.lasts - q.refuses - NO.looks
    const looks = q.gait > 0 || hash(Math.floor(t / 2.7), q.id) < 0.5 ? 0 : (hash(q.id, Math.floor(t / 2.7)) - 0.5) * 1.1
    this.head = to(this.head, q.refuses > 0 && said > 0 ? Math.sin(said * NO.sways * Math.PI * 2) * 0.9 : looks, 11)
    this.blinks = (t * 0.31 + hash(q.id, 3)) % 1 < 0.035
  }
}

function wayOf({ face, left, refuses }: Person): number {
  return refuses > 0 ? WAYS.front : face === 'side' && left ? Math.PI - ASIDE : WAYS[face]
}
