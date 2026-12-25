import { bakeAges } from '../aboard/ages/bakeAges'
import type { AgesMade } from '../aboard/ages/ages'
import { bakeGround } from './bakeGround'
import type { DeskAsk, GroundMade } from './ground'

addEventListener('message', ({ data }: MessageEvent<DeskAsk>) => {
  if (data.kind === 'ages') {
    const ages = bakeAges(data)
    const made: AgesMade = { kind: 'ages', key: data.key, ages }
    postMessage(made, { transfer: [ages.words.buffer, ages.place.buffer] })
    return
  }
  const ground = bakeGround(data)
  const made: GroundMade = { kind: 'ground', key: data.key, ground }
  postMessage(made, { transfer: [ground.tones, ground.ink, ground.bare, ground.green, ground.cell, ground.top, ground.floor, ground.wet, ground.shore, ground.soon].map((a) => a.buffer) })
})
