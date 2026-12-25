import type { Ray } from '../scan/ray'
import { TELLS } from '../scan/scan.constants'

/* Tells once for each thing that the light has lain on long enough. */
export class Looked {
  private id = ''

  told({ sight, age }: Ray): boolean {
    if (sight === null) {
      this.id = ''
      return false
    }
    const fresh = age > TELLS.part && sight.id !== this.id
    if (fresh) {
      this.id = sight.id
    }
    return fresh
  }
}
