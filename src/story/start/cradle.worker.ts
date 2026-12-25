import type { ToCradle } from './cradle'
import { foundIn } from './wait/foundIn'

addEventListener('message', ({ data }: MessageEvent<ToCradle>) => {
  postMessage(foundIn(data.frame, data.seed, data.early))
})
