import { cradleSearch } from '../../features/acts/cradle'
import type { ToCradle } from './cradle'

addEventListener('message', ({ data }: MessageEvent<ToCradle>) => {
  postMessage(cradleSearch(data.frame, data.seed).cradle)
})
