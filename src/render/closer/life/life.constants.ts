import { M } from '../mats.constants'

/* What moves in a city (LB-149): people, carts and trams, boats, birds, smoke and rain. Times in seconds, ways in ground units. */

/* A point of the streets no house needs yet. */
export const NEVER_NEEDED = 32767
export const PATH_MOST = 320
/* The height of a deck over water. */
export const DECK = 2

export const PEOPLE = 320
/* How many people are out by day: this many for each house, and at least the first number in the smallest camp. */
export const OUT = { least: 9, perLot: 1.05 } as const
/* How far from the middle of the road people walk at most, by kind of way (plan/streets.constants.ts WAY): on the grand ones between its trees. */
export const FOOT_HALF = [2.3, 1.5, 0.9, 2.2, 1.6, 3.9] as const
export const PACE = [2.1, 3.6] as const
/* How long one stays at the market or before a door. */
export const STAY = [3, 16] as const
/* How many people step out of their doors in a second at most, for each hundred who are out. */
export const DOORS = 9
/* The star's height from which people begin to go home and below which only the last are out, and their share. */
export const DUSK = { from: 0.16, to: -0.24, left: 0.12 } as const
export const HEADS = [M.dark, M.timberDark, M.dark, M.timber] as const
export const COATS = [M.peopleA, M.canvas, M.peopleC, M.tileA, M.plasterA, M.peopleA, M.cropA, M.shell, M.peopleC, M.bone] as const

/* Wheels by age: how many carts, how many trams and how many cars or pods a full town has, and the lots a town needs for one. */
export const CARTS = [0, 3, 7, 11, 7, 0, 0, 0] as const
export const TRAMS = [0, 0, 0, 0, 5, 5, 3, 3] as const
export const CARS = [0, 0, 0, 0, 0, 13, 15, 16] as const
export const WHEELS = 28
export const LOTS_A_WHEEL = 7
export const TRAIL = 24
export const RIG = { cart: 0, tram: 1, car: 2, pod: 3 } as const
export const RIG_LONG = [5, 9, 3, 4] as const
export const RIG_PACE = [2.6, 7, 9, 10] as const
export const CAR_COATS = [M.peopleA, M.plasterA, M.tileB, M.metalB, M.peopleC, M.steelB] as const

/* Boats by age. */
export const BOATS = [1, 3, 5, 7, 6, 5, 5, 5] as const
export const BOAT_LONG = [1.5, 2, 3, 3.6, 5, 5.4, 4.6, 4.6] as const
export const BOAT_PACE = [1.6, 1.9, 2.6, 3.2, 3.6, 4.4, 6, 6.5] as const
export const LANES_MOST = 4
/* Units between two points of a lane. */
export const LANE_STEP = 3

/* Smoke: chimneys at most, puffs of one, how high it climbs and how far the wind takes it (pixels), and seconds for one puff's way. */
export const VENTS = 90
export const PUFFS = 22
export const PLUME = { up: 26, drift: 24, life: 9 } as const
export const VENT = { hearth: 0, works: 1 } as const

export const FLOCK = 7
export const FLOCKS = 2

/* The weather of one place: how long one spell lasts, the share of the sky clouded by it, and from which share rain or snow falls. */
export const SPELL_S = 45
export const CLOUDED = { least: 0.12, most: 0.72 } as const
export const FALLS_FROM = 0.52
export const DROPS = 260
