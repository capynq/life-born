import type { GroundKey } from '../../hands/finds'
import type { Hamlet } from '../../village/village'
import { rootedOf } from '../../village/lay/stands'
import type { Course, KeptRiver } from './course'
import type { RiverLog, Run, World } from './log'

/* A river as its ground is asked for, with what is kept of it. */
export type Told = KeptRiver & { run: Run }

/* The ground whose villages stand by a river. */
interface Peopled {
  hamlets: readonly Hamlet[]
  ruins: readonly Hamlet[]
}

/* The rivers of the story: each is written down as it runs, and read again wherever its ground is made. */
export class RiverBook {
  constructor(private readonly log: RiverLog, private readonly year: () => number) {}

  begin(ground: GroundKey, course: Course, g: Peopled | null): Run {
    const run = this.log.add(ground, this.year(), course)
    if (g !== null) {
      this.settle(ground, g)
    }
    return run
  }

  /* The villages by the water stay where they stand now, whenever he comes again. */
  settle(ground: GroundKey, { hamlets, ruins }: Peopled): void {
    this.log.settle(ground, [...hamlets, ...ruins].map(rootedOf))
  }

  /* All of a world, with how long each has run; the villages of a ground come with the first of it. */
  of(world: World): Told[] {
    return this.log.on(world).flatMap(({ ground: { spot }, runs, homes }) => runs.map((run, k) => ({
      run, id: run.id, course: run.course, spot, years: this.year() - run.year, ...(k > 0 || homes === undefined ? {} : { homes }),
    })))
  }
}
