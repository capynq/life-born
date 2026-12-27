import type { SeenDeed } from '../deeds/deeds'
import type { GroundKey } from '../hands/finds'
import { moved } from '../land/edge/moved'
import type { Cell } from '../land/here'
import { apart } from '../village/lay/lie'
import type { Hamlet, Hut } from '../village/village'
import type { Away } from './away'
import type { Blaze } from './fire'

/* The house a deed tells of. Past a pole all stands the other way round, so there the nearest stands for it. */
export function hutOf(huts: readonly Hut[], deed: SeenDeed): Hut | undefined {
  const [near] = [...huts].sort((a, b) => apart(a, deed) - apart(b, deed))
  return near !== undefined && (deed.over || apart(near, deed) < near.r) ? near : undefined
}

/* All that fire has done to the houses of a ground, or does. */
export interface Burns<W> {
  blazes: Blaze[]
  lost: Map<Hut, number>
  warm: Map<Hut, W>
}

/* What burnt, burns or is warm on one ground goes on at the same houses of the next, whose key and `homes` these are and which lies `by` from it. What burns at a house that does not stand there goes `away`. */
export function carryBurns<W>(from: Burns<W>, to: Burns<W>, homes: readonly Hamlet[], key: GroundKey, by: Cell, away: Away): void {
  const standing = (at: Cell): { hut: Hut; home: Hamlet } | undefined => homes.flatMap((home) => home.huts.map((hut) => ({ hut, home }))).find((k) => apart(k.hut, at) < 1)
  const goesOn = (k: Blaze, at: Cell): boolean => {
    const on = standing(at)
    if (on !== undefined) {
      to.blazes.push(Object.assign(k, on, { lit: { ...k.lit, at: on.hut } }))
    }
    return on !== undefined
  }
  const marks = <T>(was: Map<Hut, T>, now: Map<Hut, T>): void => was.forEach((k, hut) => {
    const on = standing(moved(hut, by))
    if (on !== undefined) {
      now.set(on.hut, k)
    }
  })
  away.back(key.spot, goesOn)
  for (const k of from.blazes) {
    const at = moved(k.hut, by)
    if (!goesOn(k, at) && k.out === null) {
      away.add(k, key, at)
    }
  }
  /* Those from before he came are read from the deeds, by their years. */
  marks(new Map([...from.lost].filter(([, s]) => s < Infinity)), to.lost)
  marks(from.warm, to.warm)
}
