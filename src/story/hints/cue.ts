import type { Load } from '../hands/things/load'
import type { Drawn } from '../station/view/sprites'
import type { Role } from '../village/roles/role'
import type { Body } from './near/clear'
import type { Variant } from './film/films'
import type { Key, Sign } from './hints.constants'

/* What a hint can show, each an act of the pilot's own hand. */
export type Act = 'light' | 'go' | 'land' | 'walk' | 'take' | 'set' | 'weld' | 'scoop' | 'give' | 'stow' | 'aboard' | 'sleep' | 'lift' | 'rise' | 'out' | 'scan' | 'spring' | 'over' | 'lay' | 'whole' | 'map' | 'leap' | 'read' | 'melt' | 'haul' | 'cling' | 'douse' | 'fling' | 'skim' | 'turn' | 'dock' | 'visit' | 'line' | 'reel' | 'rod' | 'crack' | 'lead' | 'steer' | 'brake' | 'bound' | 'dismount' | 'shock' | 'aside' | 'mend' | 'unmask' | 'sail' | 'burn'

/* The one of the four keys that leads there. */
export type Toward = 'w' | 'a' | 's' | 'd'

export interface Spot {
  x: number
  y: number
}

/* An act that can be done right now, and in cells of the picture the top of the thing it is about. */
export interface Cue {
  act: Act
  x: number
  y: number
  /* Too far off for his arms: the keys take him there first. */
  far?: boolean
  /* It is, but by a step or two only: he stands beside it already. */
  close?: boolean
  /* How far off it is from him, in cells; without it, it goes along with him. */
  off?: number
  /* The moving picture of that way, where it does not lead to a thing. */
  way?: Variant
  /* The key that takes him there, or over; without one it is `d`. */
  toward?: Toward
  /* Another tool than the one in hand does it: the number that takes that one, and its picture. */
  first?: { key: Key; sign: Sign }
  /* Only its key is shown, never its moving picture. */
  still?: boolean
  /* It is open and he is by it: its sign stands there as long as that is so, however often it was told, unless what he stands beside is told. */
  stays?: boolean
  /* He needs it badly: it goes before the road, and with `now` before everything. */
  need?: 'soon' | 'now'
  /* It is no danger: a thought he calls for goes before it. */
  yields?: boolean
  /* She lacks just this: its key leads there from far off too. */
  asked?: boolean
  /* The very spot, where the hint itself has to stand off from it. */
  to?: { x: number; y: number }
  /* Those it never hides. */
  clear?: readonly Body[]
  /* What his gift makes of the one it is about. */
  makes?: Role
  /* What he bears, or could take. */
  load?: Load
  /* On a station: what it is that lies there, or comes along on his cord. */
  bears?: Drawn | 'small'
  /* It looks another way here than elsewhere. */
  film?: Variant
  /* The moving picture hangs under this, where over the thing it would cover him. */
  hang?: number
}

/* Where one is, as far as the keys are concerned; `none` has no keys to show. `whole` is the view of her whole system, `map` the stars with a leap in hand, `stars` without one, `gaze` from the ground. `by`: a station is in her reach; `held`: she lies at a dark station; `hull`: he is out on it, `mast`: on its mast, and `drawn`: a drone has him and he leads it; `rides`: a beast bears him. */
export type Place = 'none' | 'waits' | 'drift' | 'cold' | 'fly' | 'over' | 'by' | 'down' | 'low' | 'foot' | 'sprung' | 'rides' | 'aboard' | 'asleep' | 'whole' | 'map' | 'stars' | 'gaze' | 'held' | 'hull' | 'mast' | 'drawn'

/* The reel of his line: how much of it is wound up, and whether a press too early has just clicked. */
export interface ReelSeen {
  readonly full: number
  readonly clicks: number
}

export type Waits = boolean | 'now'

/* What a scene tells of what can be done in it. */
export interface Talk {
  /* His hands or her engines are at something, or something else is told: no tip begins now. */
  readonly busy: boolean
  /* His thought stands before him, with the key of its own deed: no other key is seen beside it. */
  readonly thinks?: boolean
  /* A thought of his is about to come: only a deed at a thing he stands beside goes before it. 'now': it is of what can not wait, and all but danger gives way to it. */
  readonly waits?: Waits
  /* Whether that deed is on the way to what he goes for; without it every one is. */
  serves?(act: Act): boolean
  /* Where he stands, in cells of his ground; without it he is taken to stand still. */
  readonly stands?: Spot | null
  /* Whether this key, pressed just now, came to nothing. */
  dull?(key: Key): boolean
  /* He, or she he is in, in the picture, and half as high. */
  readonly him?: (Spot & { half: number }) | null
  /* Whether a tip stands before him, so that nothing else speaks by itself; `rests`: it is only the quiet after one; `urgent`: it can not wait, and a thought gives way to it. */
  tipped(on: boolean, rests?: boolean, urgent?: boolean): void
  /* The room its key or moving picture takes, for what else is shown to keep clear of. */
  hint?: Body | null
}

export interface Tells {
  readonly place?: Place
  /* The piece of gear the tool's key uses now is the chosen one; `charge`: the light in his rod. */
  readonly gear?: { readonly chosen: string | null; readonly habit?: { readonly byKeys: boolean }; readonly reel?: ReelSeen | null; readonly charge?: { readonly full: number } | null }
  /* A key of the place that does nothing there just now: the line does not tell of it. */
  readonly idle?: Key | null
  /* All that can be done now, the most wanted first. */
  cues?(): readonly Cue[]
  /* Where something else than the hints speaks too. */
  readonly talk?: Talk
  /* What this key does here when it is held; null where a tap is enough or nothing comes of it. */
  holds?(code: string): Cue | null
  /* Where a click just now asked for what cannot be done there: it is told once, and answered with a sign. */
  refused?(): Spot | null
  /* A place of the picture kept on what is seen there while the view moves. */
  pin?(x: number, y: number): () => Spot
}
