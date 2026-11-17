export const MESSAGE_TEXT = {
  bang: () => 'The Big Bang · matter rushes outward',
  inflationEnd: () => 'Inflation ends · gravity takes over',
  redGiant: () => 'A star swells into a red giant',
  supernova: () => 'A supernova · a massive star explodes',
  whiteDwarf: () => 'A star fades into a white dwarf',
  pulsar: () => 'A pulsar is born',
  starDies: () => 'A star dies',
  stellarBlackHole: () => 'A star collapses into a black hole',
  starIgnites: () => 'A star ignites',
  starCollision: () => 'Two stars collide · dust scatters',
  mergeBlackHole: () => 'Two stars merge into a black hole',
  blackHoleSwallows: () => 'A black hole swallows a star',
  blackHoleJet: () => 'A black hole jet fires',
  planetRogue: (name: string) => `${name} becomes a rogue planet`,
  planetSwallowed: (name: string) => `${name} is swallowed by its star`,
  rogueSwallowed: (by: string) => `A rogue planet is swallowed by a ${by}`,
  gasRoom: (n: number) => `Room for gas clouds grows to ${n}`,
  gasRoomBurst: (n: number) => `Room for gas clouds grows ${n} times`,
  galaxyForms: (name: string) => `A galaxy forms · ${name}`,
  galaxyMerging: (into: string, absorbed: string) => `${into} and ${absorbed} merge`,
  galaxyDispersed: (name: string) => `${name} disperses`,
  habitableWorld: (name: string) => `A habitable world appears · ${name}`,
  planetarySystem: () => 'A planetary system · the green band is where water stays liquid',
  temperateHabitable: () => 'A temperate world in the habitable zone · a place life could start',
  lavaWorld: () => 'A lava world is scorched by its star',
  overlayRings: () => 'Green rings mark stars with habitable worlds',
} as const

export type MessageKey = keyof typeof MESSAGE_TEXT

export interface Message {
  key: MessageKey
  text: string
}

export function say<K extends MessageKey>(key: K, ...args: Parameters<(typeof MESSAGE_TEXT)[K]>): Message {
  const render = MESSAGE_TEXT[key] as (...values: Parameters<(typeof MESSAGE_TEXT)[K]>) => string
  return { key, text: render(...args) }
}
