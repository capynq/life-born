/* So many deeds by the keys alone, one after the other, and the signs show the key. */
const TWICE = 2

/* How he works with his hands: the signs show the mouse, until he has done such work by the keys twice and touched no mouse. */
export class Habit {
  private keys = 0

  did(by: 'keys' | 'mouse'): void {
    this.keys = by === 'keys' ? this.keys + 1 : 0
  }

  get byKeys(): boolean {
    return this.keys >= TWICE
  }
}
