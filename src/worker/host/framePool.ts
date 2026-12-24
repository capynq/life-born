import { allocateArrays, allocateFrame, nextPowerOfTwo } from '../frameData'
import type { FrameData } from '../protocol'

/* A frame the page handed back, grown if need be, or a new one. */
export function acquireFrame(pool: FrameData[], count: number): FrameData {
  const pooled = pool.pop()
  if (!pooled) {
    return allocateFrame(nextPowerOfTwo(count))
  }
  if (pooled.id.length < count) {
    Object.assign(pooled, allocateArrays(nextPowerOfTwo(count)))
  }
  return pooled
}
