import { CIV, RELATION, SALT, TP } from './config'
import { unit } from './draws'
import { triggerTp } from './turns'
import type { Civ, CivWorld } from './types'
import { emit, isLive, pairKey } from './world'

/* First meeting of two civs (design 2.6): a foreign target on arrival, a new light with a foreign light within reach, a galaxy merger, or the zoo case. Kin (parent and breakaway) never count. Each side that still has its contact TP opens it; when neither has, the pair's relation is one keyed draw. */
export function contact(w: CivWorld, a: Civ, b: Civ, year: number): void {
  if (a.id === b.id || !isLive(a) || !isLive(b)) {
    return
  }
  const key = pairKey(a.id, b.id)
  if (w.pairs.has(key)) {
    return
  }
  if (a.parent === b.id || b.parent === a.id) {
    w.pairs.set(key, RELATION.kin)
    return
  }
  w.pairs.set(key, RELATION.met)
  emit(w, 'contact', a.id, year, b.id)
  const opened = triggerTp(w, a, TP.contact, year, b.id)
  const openedB = triggerTp(w, b, TP.contact, year, a.id)
  if (!opened && !openedB) {
    w.pairs.set(key, unit(w.seed, key, year, SALT.pair) < CIV.pairTrade ? RELATION.trade : RELATION.border)
  }
}

/* A contact TP's Trade or Border sets the pair; Border wins over Trade when the two sides differ. */
export function setRelation(w: CivWorld, a: number, b: number, relation: number): void {
  const key = pairKey(a, b)
  const now = w.pairs.get(key)
  if (now === RELATION.kin || now === RELATION.border) {
    return
  }
  w.pairs.set(key, relation)
}
