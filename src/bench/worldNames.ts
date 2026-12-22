import { ART_SCALE } from '../config'
import type { SceneTags } from '../render/systemTag'
import { SystemLabels } from '../ui/systemLabels'
import { TagBoard, type TagAsk } from '../ui/tagPlacement'

const NAME_CHAR_PX = 7
const NAME_HEIGHT_PX = 14

/* The planets' names of a lab, placed by the game's own rules at a rough text width. */
export class WorldNames {
  private readonly board = new TagBoard()
  private readonly labels: SystemLabels

  constructor(parent: HTMLElement) {
    this.labels = new SystemLabels(parent)
  }

  update(tags: SceneTags): void {
    const asks: TagAsk[] = tags.names.map((n, k) => ({ key: `${k}${n.text}`, x: n.x * ART_SCALE, y: n.y * ART_SCALE, r: n.r * ART_SCALE, w: n.text.length * NAME_CHAR_PX, h: NAME_HEIGHT_PX, rank: n.size, over: false }))
    const discs = tags.discs.map((d) => ({ x: d.x * ART_SCALE, y: d.y * ART_SCALE, r: d.r * ART_SCALE }))
    const placed = this.board.place(asks, discs, [], window.innerWidth, window.innerHeight)
    this.labels.update(tags.names.flatMap((n, k) => {
      const box = placed.get(`${k}${n.text}`)
      return box === undefined ? [] : [{ text: n.text, x: box.x, y: box.y }]
    }))
  }
}
