import type { PairsNow } from './pairNow'

export interface BodyView {
  count: number
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  radius: ArrayLike<number>
  mass?: ArrayLike<number>
  id?: ArrayLike<number>
  flags?: ArrayLike<number>
  age?: ArrayLike<number>
  life?: ArrayLike<number>
  sysId?: ArrayLike<number>
  sysMask?: ArrayLike<number>
  sysCut?: ArrayLike<number>
  sysForming?: ArrayLike<number>
  sysTraits?: ArrayLike<number>
  sysCeiling?: ArrayLike<number>
  /* Of a lost world: the mass of its star as it let go, before any end of that star, 0 where no one knows. */
  originMass?: ArrayLike<number>
  hand?: Float64Array
  sysHit?: ArrayLike<number>
  sysBornAt?: ArrayLike<number>
  pairStage?: ArrayLike<number>
  pairMassA?: ArrayLike<number>
  pairMassB?: ArrayLike<number>
  pairSep?: ArrayLike<number>
  rot?: ArrayLike<number>
  rotAge?: ArrayLike<number>
  feed?: ArrayLike<number>
  holeJet?: ArrayLike<number>
  holeState?: ArrayLike<number>
  progenitor?: ArrayLike<number>
  rogueIdx?: ArrayLike<number>
  /* The pairs on screen as they are drawn now (app/pairBook.ts); the places above already hold each at the middle of its planets' paths. */
  pairs?: PairsNow
}
