import type { Galaxy } from '../galaxies/trackerTypes'
import { Kind } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import type { GalaxyLook } from '../ui/galaxyPortrait'
import type { FrameData } from '../worker/protocol'

/* The galaxy card's portrait look (LB-127) from what the page tracks: its type and axis ratio, its member stars around its centre. The key (galaxy, type, axis ratio in eighths, member count in half-octaves) is all the card reads each tick; the member positions are read from the frame only when the key changes. */
export function galaxyPortraitLookOf(galaxy: Galaxy, centre: { x: number; y: number }, frame: FrameData): GalaxyLook {
  const key = `${galaxy.uid}|${galaxy.morph}|${Math.round(galaxy.axisRatio * 8)}|${Math.round(2 * Math.log2(Math.max(1, galaxy.count)))}`
  return {
    key,
    seed: galaxy.anchorId,
    morph: galaxy.morph,
    axisRatio: galaxy.axisRatio,
    points: () => {
      const out: number[] = []
      for (let i = 0; i < frame.count; i++) {
        if (frame.kind[i] === Kind.Star && galaxy.members.has(frame.id[i])) {
          const dx = frame.x[i] - centre.x
          const dy = frame.y[i] - centre.y
          out.push(frame.period > 0 ? wrapDelta(dx, frame.period) : dx, frame.period > 0 ? wrapDelta(dy, frame.period) : dy)
        }
      }
      return Float64Array.from(out)
    },
  }
}
