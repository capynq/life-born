import { readMade } from './madeStore'
import type { ToMaker } from './make.worker'
import { unpackMade } from './pack'

/* Whether the store already holds one these rules can use. */
async function has(): Promise<boolean> {
  const packed = await readMade()
  return packed !== undefined && (await unpackMade(packed)) !== null
}

/* While one plays, the universe for the next new Story is made in the background. It lies still while the page is hidden, and while a sleep or a run-up wants the machine. */
export class Maker {
  private worker: Worker | null = null
  private asked = false
  private busy = false
  private held = false

  constructor() {
    document.addEventListener('visibilitychange', () => this.tell())
  }

  /* Once a frame of the page. `playing`: she is at a star. */
  step(playing: boolean, busy: boolean): void {
    this.busy = busy
    if (playing && !busy && !this.asked) {
      this.asked = true
      void has()
        .then((there) => (there ? undefined : this.start()))
        .catch(() => {
          /* A browser without a store keeps none: the next Story takes one of the game's. */
        })
    }
    this.tell()
  }

  private start(): void {
    const worker = new Worker(new URL('./make.worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker
    this.held = false
    /* It is over, well or not; this page asks for no other. */
    const over = (): void => {
      worker.terminate()
      this.worker = null
    }
    worker.addEventListener('message', over)
    worker.addEventListener('error', over)
    worker.postMessage({ kind: 'make', seed: (Math.random() * 2 ** 32) >>> 0 } satisfies ToMaker)
    this.tell()
  }

  private tell(): void {
    const on = this.busy || document.hidden
    if (this.worker !== null && on !== this.held) {
      this.held = on
      this.worker.postMessage({ kind: 'hold', on } satisfies ToMaker)
    }
  }
}
