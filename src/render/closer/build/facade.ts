import { M } from '../mats.constants'

/* How a front is drawn, by its pattern: the material at `along` steps from its corner and `up` pixels over its foot. */
export const FACADE = { plain: 0, hut: 1, house: 2, timbered: 3, shop: 4, tenement: 5, works: 6, office: 7, ribbon: 8, curtain: 9, slits: 10, arcade: 11, grid: 12, hall: 13, crystal: 14, stilts: 15, ports: 16, fan: 17, skylight: 18 } as const

const hash = (a: number, b: number): number => ((Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) >>> 24) & 255

type Front = (along: number, up: number, tall: number, wall: number, owner: number) => number

const FRONTS: Readonly<Record<number, Front>> = {
  [FACADE.hut]: (along, up, _tall, wall) => (along % 5 === 2 && up <= 2 ? M.door : along % 5 === 4 && up === 2 ? M.pane : wall),
  [FACADE.house]: (along, up, tall, wall) => (up <= 2 && along % 7 === 3 ? M.door : up % 3 === 2 && along % 2 === 1 && up < tall ? M.pane : wall),
  [FACADE.timbered]: (along, up, tall, wall, owner) => (up % 3 === 0 || (along + owner) % 4 === 0 ? M.timberDark : up % 3 === 2 && along % 2 === 1 && up < tall ? M.pane : wall),
  [FACADE.shop]: (along, up, tall, wall) => (up <= 2 ? (along % 4 === 0 ? wall : M.pane) : up % 3 === 1 && along % 2 === 1 && up < tall ? M.pane : wall),
  [FACADE.tenement]: (along, up, tall, wall) => (up % 3 === 1 && along % 2 === 1 && up < tall - 1 ? M.pane : up === tall ? M.stoneA : wall),
  [FACADE.works]: (along, up, _tall, wall) => (up >= 2 && up <= 4 && along % 4 !== 0 ? M.pane : wall),
  [FACADE.office]: (along, up, tall, wall) => (up % 2 === 1 && along % 3 !== 0 && up < tall ? M.pane : wall),
  [FACADE.ribbon]: (_along, up, tall, wall) => (up % 3 !== 0 && up < tall ? M.pane : wall),
  [FACADE.curtain]: (along, up, _tall, wall, owner) => (along % 4 === 0 ? wall : up % 8 === 0 ? M.steelB : hash(owner, (along >> 1) * 61 + (up >> 1)) < 150 ? M.pane : hash(owner, up >> 3) < 120 ? M.glassB : M.glassA),
  [FACADE.slits]: (along, up, _tall, wall) => (up % 5 === 3 && along % 3 === 1 ? M.dark : wall),
  [FACADE.arcade]: (along, up, tall, wall) => (up <= 3 && along % 3 !== 0 ? M.dark : up % 4 === 2 && along % 2 === 1 && up < tall - 1 ? M.pane : wall),
  [FACADE.grid]: (along, up, tall, wall) => (up % 2 === 1 && along % 2 === 1 && up < tall ? M.pane : wall),
  [FACADE.hall]: (along, up, tall, wall) => (along % 3 === 1 && up >= 2 && up < tall - 1 ? M.pane : wall),
  [FACADE.crystal]: (along, up, _tall, wall, owner) => (hash(owner, along * 3 + (up >> 2)) < 70 ? M.pane : hash(owner, (along >> 1) + 7) < 128 ? M.iceDark : wall),
  [FACADE.stilts]: (along, up, tall, wall) => (up <= 2 ? (along % 3 === 0 ? M.timberDark : M.dark) : up % 3 === 1 && along % 2 === 1 && up < tall ? M.pane : wall),
  [FACADE.ports]: (along, up, tall, wall) => (up % 4 === 2 && along % 3 === 1 && up < tall ? M.pane : wall),
  [FACADE.fan]: (along, up, tall, wall) => (up === tall ? M.steelA : along % 3 === 0 ? wall : M.pane),
}

export function facade(pattern: number, along: number, up: number, tall: number, wall: number, owner: number): number {
  return FRONTS[pattern]?.(along, up, tall, wall, owner) ?? wall
}
