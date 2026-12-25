import { Growth } from './growth'

/* Nothing grows here. */
export class Bare extends Growth {
  step(): void {
    this.front = 1
  }
}
