import { ART_SCALE } from '../config'
import type { SceneTags, TagDisc } from '../render/systemTag'
import type { BannerItem, Box } from '../ui/civBanners'
import type { NameTag } from '../ui/systemLabels'
import { TagBoard, type TagAsk } from '../ui/tagPlacement'
import { BANNER_RANK, SAME_WORLD_PX } from './systemTags.constants'
import type { WorldLabel } from './civMap'

export interface TagSizes {
  name(text: string): { w: number; h: number }
  banner(item: BannerItem): { w: number; h: number }
}

export interface PlacedTags {
  names: NameTag[]
  banners: { item: BannerItem; box: Box }[]
}

const scaled = (d: TagDisc): TagDisc => ({ x: d.x * ART_SCALE, y: d.y * ART_SCALE, r: d.r * ART_SCALE, ...(d.side === undefined ? {} : { side: d.side * ART_SCALE }), ...(d.soft === true ? { soft: true } : {}) })

/* One placement for everything written inside a system: the civilisations' banners first (capital, home, colony), then the planets' names, the biggest planet first. */
export class SystemTags {
  private readonly board = new TagBoard()

  place(scene: SceneTags, worlds: readonly WorldLabel[], itemOf: (w: WorldLabel) => BannerItem, sizes: TagSizes, boxes: readonly Box[], width: number, height: number): PlacedTags {
    const items = worlds.map(itemOf)
    const discs = [...scene.discs, ...worlds].map(scaled)
    /* A world's reach is the most of its own disc and its people's marks: a tag measured from less would touch its own world everywhere and never show. */
    const reachOf = (at: TagDisc): TagDisc => {
      const same: TagDisc[] = [at, ...scene.discs.filter((d) => d.soft !== true), ...worlds].filter((d) => Math.hypot(d.x - at.x, d.y - at.y) < SAME_WORLD_PX)
      const r = Math.max(...same.map((d) => d.r))
      return { x: at.x, y: at.y, r, ...(same.some((d) => d.side !== undefined) ? { side: Math.max(r, ...same.map((d) => d.side ?? 0)) } : {}) }
    }
    const asks: TagAsk[] = worlds.map((w, k) => ({ ...scaled(reachOf(w)), ...sizes.banner(items[k]), key: items[k].key, rank: BANNER_RANK + items[k].size, over: true }))
    for (const n of scene.names) {
      asks.push({ ...scaled(reachOf(n)), ...sizes.name(n.text), key: `n${n.text}`, rank: n.size, over: false })
    }
    const placed = this.board.place(asks, discs, boxes, width, height)
    return {
      names: scene.names.flatMap((n) => {
        const box = placed.get(`n${n.text}`)
        return box === undefined ? [] : [{ text: n.text, x: box.x, y: box.y }]
      }),
      banners: items.flatMap((item) => {
        const box = placed.get(item.key)
        return box === undefined ? [] : [{ item, box }]
      }),
    }
  }
}
