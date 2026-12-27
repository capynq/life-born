import { expect } from 'bun:test'
import type { Place } from '../../src/story/gear/pieces.constants'
import { farming, landing, peopleWith, quietNews, withWorker } from './storyGround'

export type Landing = ReturnType<typeof landing>

/* He stands beside her on a ground with a village, with a piece of gear on or none. */
export function standsBy(what: (l: Landing) => void, worn: [piece: string, place: Place] | null): void {
  withWorker((worker) => {
    const l = landing(worker)
    const { scene, says, go } = l
    go(40, () => scene.phase === 'foot')
    const { spot } = scene.here.ground!
    says.news = quietNews({ people: peopleWith([farming(spot)]), peopled: true, lived: true })
    scene.afoot.send(null)
    go(20, () => scene.phase === 'aboard')
    go(4)
    go(60, () => scene.here.ground!.hamlets.length > 0 && scene.villages.folk.all.length > 0)
    /* Out again beside her, by E. */
    ;(l.input as unknown as { fresh: Set<string> }).fresh.add('KeyE')
    go(8, () => scene.phase === 'foot')
    go(2.2)
    expect([scene.phase, scene.here.ground!.hamlets.length > 0]).toEqual(['foot', true])
    const { bench, hands } = scene.works
    bench.gear = hands.gear
    if (worn !== null) {
      hands.gear.wear(...worn)
    }
    what(l)
  })
}
