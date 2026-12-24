/* The words of the works over a world, shown when one is hovered in the system view (LB-143). `people` as in "the Kelani". Each says only what the sim holds. */

export const WORKS_TIP = {
  guards: (people: string): string => `Warship of ${people} · guards this world`,
  otherSide: (people: string): string => `Warship of ${people} · the other side of their war`,
  wreck: (people: string): string => `Wreck of a warship of ${people}`,
  depot: (people: string): string => `Fuel depot of ${people}`,
  depotDark: (people: string): string => `Fuel depot of ${people} · dark`,
  depotBroken: (people: string): string => `Broken fuel depot · ${people} are gone`,
  yard: (people: string): string => `Shipyard of ${people}`,
  yardSwarm: (people: string): string => `Shipyard of ${people} · builds craft for their swarm`,
  yardShip: (people: string): string => `Shipyard of ${people} · a colony ship left from here`,
  flagship: (people: string): string => `Flagship of ${people}`,
  fleet: (people: string): string => `Fleet of ${people} · a golden age`,
  derelict: (people: string): string => `Cold ship · ${people} are long gone`,
  launch: (probe: boolean, people: string): string => `${probe ? 'Probe' : 'Colony ship'} of ${people}`,
  to: (what: string, place: string): string => `${what} · to ${place}`,
  from: (what: string, place: string): string => `${what} · from ${place}`,
  moonBase: 'a moon base',
  moonBaseDark: 'a moon base, dark',
  moonBaseRuin: 'ruins of a moon base',
} as const
