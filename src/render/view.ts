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
}
