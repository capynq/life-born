import type { Beast } from '../../beasts/herd/beast'
import type { Land } from '../../beasts/herd/footing'
import { HABITS } from '../../beasts/herd/herd.constants'
import type { Evening } from '../../evening/evening'
import { apart } from '../../village/lay/lie'
import { DEN, FED, NIGHTS } from '../hunters.constants'
import type { Field } from './field'
import type { Pack } from './pack'
import { slips, sneaks, stares } from './sneak'

/* Home, and there it lies till it is dark, but for one who comes too near. */
export function rests(dt: number, who: Beast, n: number, pack: Pack, field: Field, { hour, dark }: Evening): void {
  const { run, walk } = HABITS[who.kind.plan]
  const slot = pack.slot(n)
  const far = apart(who, slot)
  const near = field.him === null ? Infinity : apart(field.him.at, who)
  const about = far < DEN.back && field.him?.at.suit?.wears('mask') !== true ? field.him : null
  if (about !== null && near < DEN.shies) {
    slips(dt, who, field, about.at, run * 0.7)
    return
  }
  if (about !== null && near < DEN.wakes) {
    stares(dt, who, field, about.at, 0.35)
    return
  }
  if (far > 4) {
    sneaks(dt, who, field, slot, far > DEN.back ? run * 0.8 : walk, 0.15)
    return
  }
  /* A friend that lies there while the others are out does not call them home. */
  if (who !== pack.friend || pack.beasts.length === 1) {
    pack.mood = 'den'
  }
  who.crouch = 0
  who.heeds = null
  if (hour === 'dusk' && dark > NIGHTS.wakes * (n + 1)) {
    if (who.does !== 'look') {
      who.begin('look', 1e9)
    }
  } else if (who.does !== 'lie') {
    who.begin('lie', 1e9)
  }
  who.go(dt, 0, () => true)
}

/* It goes some steps behind him, stands where something is on (`hunts`), and lies down where he stays. */
export function goesWith(dt: number, who: Beast, n: number, pack: Pack, field: Field, { evening, hunts }: { readonly evening: Evening; readonly hunts: boolean }): void {
  const { him } = field
  const free = { ...field, bars: [] }
  who.crouch = 0
  if (him === null || apart(him.at, who) > FED.runs * 8) {
    rests(dt, who, n, pack, field, evening)
    return
  }
  const far = apart(who, him.at)
  const { run, walk } = HABITS[who.kind.plan]
  if (far > FED.beside + (who.does === 'walk' ? 0 : 9)) {
    sneaks(dt, who, free, him.at, far > FED.runs ? run : Math.max(walk, Math.min(run, him.speed * 1.05 + (far - FED.beside) * 0.5)), 0)
    return
  }
  if (hunts || him.speed > 4) {
    stares(dt, who, free, him.at, 0)
    return
  }
  if (who.does !== 'lie') {
    who.begin('lie', 1e9)
  }
  who.go(dt, 0, () => true)
}

/* What their feet leave on dry ground. */
export function leavesPrints(dt: number, { prints, beasts }: Pack, { here }: Land): void {
  prints.forEach((k) => (k.s += dt))
  while (prints.length > 0 && (prints[0].s > DEN.fades || prints.length > DEN.most)) {
    prints.shift()
  }
  for (const who of beasts) {
    who.trod += who.speed * dt
    if (who.trod > DEN.every && who.up === 0) {
      who.trod = 0
      if (here.wet(who.col, who.row) === 0) {
        prints.push({ at: { col: who.col, row: who.row }, yaw: who.yaw, s: 0 })
      }
    }
  }
}
