import type { RigPrep } from '../../render/closeBodyRig'
import type { ActRow } from '../../systems/acts'
import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Dash } from '../dash/dash'
import type { Deeds } from '../deeds/deeds'
import type { Input } from '../flight/input'
import type { Gear } from '../gear/gear'
import type { Needs } from '../flight/needs'
import type { Sheet } from '../globes/globeClient'
import type { Limb } from '../grow/grown'
import type { Finds } from '../hands/finds'
import type { RiverLog } from '../river/keep/log'
import type { People } from '../village/village'
import type { Night } from './aboard/steer/night'
import type { Near } from './near/near'

/* Where she comes from: her place on the screen, the world under her and how it is lit. */
export interface Fall {
  prep: RigPrep
  sysId: number
  slot: number
  /* The place of the disc one pointed at, right and down from its middle in its radii. */
  u: number
  v: number
  /* The way over the screen to the sun, a unit long, and the game's own time by which the world has turned. */
  light: { x: number; y: number }
  time: number
  /* How far the world is turned beside its own spin. */
  turn: number
  /* Her place, heading and length on the screen, the middle of the world and its radius there. */
  ship: { x: number; y: number; heading: number; len: number }
  world: { x: number; y: number; r: number }
  /* The world's own air, as the flight paints its glow. */
  air: RGB
  /* How bright that glow is. */
  glow: number
  /* How she slides over the world as she is sent down, in cells a second. */
  slide: { x: number; y: number }
  /* How hard she comes down, 0 a landing to 1 a fall. */
  fast?: number
  /* The cell of its map he is brought down on, whatever place was pointed at. */
  place?: number
  /* Which moon of the planet it is, -1 for the planet itself. */
  moon: number
}

/* What the newest frame says of the world she stands on. */
export interface News {
  year: number
  /* Years until the world under him is lost, as far as the star's light tells ahead; null where neither life nor people would be, or it is safe. */
  turn: number | null
  /* The same for every world of this star that can carry life or has people. */
  turns: readonly number[]
  /* Null: the world is no more. */
  prep: RigPrep | null
  /* Its life's mode and rung as `lifeRowsOf` gives them, and whether a people holds it. */
  mode: number
  rung: number
  peopled: boolean
  /* A people lives or has lived on this planet: there is word of its towns. */
  lived: boolean
  /* That people and its villages; null while nothing is known of them. */
  people: People | null
  acts: readonly ActRow[]
  star: 'burns' | 'dead' | 'gone'
  /* The run of years asked for has ended, at its year or earlier because a people has its first villages. */
  arrived: boolean
  sun: RGB
  /* What a sleeper can know of it. */
  night: Night
}

/* What a landing asks of the page about it. */
export interface LandPorts {
  input: Input
  /* How near one looks, the same on every world of a session; without it the view stays from afar. */
  near?: Near
  needs: Needs
  /* The sill of her cockpit, the same as in flight. */
  dash: Dash
  /* What was found and taken since the story began. */
  finds: Finds
  /* What he wears and what was done; without them, as at the beginning. */
  gear?: Gear
  deeds?: Deeds
  rivers?: RiverLog
  calm: boolean
  /* The picture of the world she lands on, at radius `r`, as it stood when she began. */
  face(r: number, nowS: number): Sheet | null
  /* All that lies behind the world, while its middle is at a cell of the picture and it is `r` cells large. */
  behind(s: Screen, x: number, y: number, r: number, nowS: number): void
  /* All that is seen before it and is no part of it. */
  before(s: Screen, x: number, y: number, r: number, nowS: number): void
  /* What is on her window, `share` of it still seen. */
  pane(s: Screen, share: number): void
  /* The world where the piece for a part lies, tiny, once it was seen from near. */
  worldOf(limb: Limb): Sheet | null
  sow(sysId: number, slot: number, cell: number): void
  /* The sim's clock to a year, or called off; a people that rises on `world` ends the run at its first villages. `rate` is years a second, as fast as the machine goes without it; the same year and world again is the same run at another rate. */
  runTo(year: number | null, world?: { sysId: number; slot: number }, rate?: number): void
  /* A world of this star by its slot, `r` cells large, where it can be drawn. */
  world?(slot: number, r: number, nowS: number): Sheet | null
  news(): News
  /* She is out in space again: over this place of the disc, or where the world was. */
  done(over: { u: number; v: number } | null): void
}
