import type { Into } from '../../dash/dash.constants'
import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import type { Sheet } from '../../globes/globeClient'
import type { Hurts } from '../../hurt/hurts'
import type { StationKept } from '../kept'
import type { Worn } from '../line/find'
import type { Load } from '../loads/carry.constants'
import type { Nearby } from '../relay/relay'
import type { Faraway } from '../view/faraway'
import type { Laid } from '../view/sheets'
import type { YardView } from '../view/yardView'
import type { Yard } from '../yard/yard'
import type { StationZoom } from '../zoom/stationZoom'

/* What a station on foot asks of whoever has it. */
export interface StationPorts {
  input: Input
  calm: boolean
  kept: StationKept
  sheets: Laid
  /* The same, smaller. */
  far: Faraway | null
  /* A living yard, and how it is painted. */
  yard: Yard | null
  view: YardView | null
  /* How near it is seen, for her who lies there as well. */
  zoom?: StationZoom
  /* Paints the far sky on a whole picture, once. */
  sky(s: Screen): void
  /* The world below, `r` cells large. */
  world(r: number, nowS: number): Sheet | null
  /* His ship, lying at her clamp; X, Y is where the station's middle stands, `g` how large it is there. */
  ship(s: Screen, X: number, Y: number, g: number): void
  /* The stars about this one, the nearest first. */
  around(): readonly Nearby[]
  /* It costs him so much of his air. */
  airs?: (much: number) => void
  /* What blows leave on him. */
  hurts?: Hurts
  /* What has been set where it belongs; where on her sill that is to be seen comes back. */
  gives(load: Load): readonly Into[] | void
  /* What he wears; without it there is no line for him. */
  gear?: Worn
  /* An act the hints show was done. */
  did(act: 'line' | 'reel' | 'rod' | 'spring' | 'over' | 'take' | 'give' | 'scoop' | 'set' | 'weld' | 'stow' | 'aboard' | 'steer'): void
  /* He is back in her. */
  done(): void
}
