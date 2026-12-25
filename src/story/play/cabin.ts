import { Dash } from '../dash/dash'
import { Glass } from '../dash/glass'

/* Her dashboard and her window. They are the ship's, made once, and go with her from star to star. */
export class Cabin {
  readonly dash = new Dash()
  readonly glass = new Glass()
}
