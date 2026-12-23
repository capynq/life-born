import { GAP, LABEL_HEIGHT, SHEET_MAX_PX, THUMB_SHRINK, THUMB_WIDTH } from './shots.constants'

export interface SheetItem {
  label: string
  /* The pictures side by side, before first: a file, or null where one side failed. */
  pictures: (string | null)[]
}

export interface SheetGroup {
  items: SheetItem[]
  /* Height over width of its pictures. */
  aspect: number
}

export interface Placed {
  item: SheetItem
  x: number
  y: number
  width: number
  height: number
}

export interface Sheet {
  width: number
  height: number
  thumb: number
  placed: Placed[]
}

/* One row a shot, wrapped where it is too wide; the thumbnails shrink until both sides stay under the limit. */
export function layoutSheet(groups: readonly SheetGroup[], limit = SHEET_MAX_PX): Sheet {
  const sides = Math.max(1, ...groups.flatMap((g) => g.items.map((item) => item.pictures.length)))
  for (let thumb = THUMB_WIDTH; ; thumb = Math.floor(thumb * THUMB_SHRINK)) {
    const itemWidth = sides * thumb
    const columns = Math.max(1, Math.floor((limit - GAP) / (itemWidth + GAP)))
    const placed: Placed[] = []
    let y = GAP
    let width = 0
    for (const group of groups) {
      const height = Math.round(thumb * group.aspect) + LABEL_HEIGHT
      group.items.forEach((item, i) => {
        const x = GAP + (i % columns) * (itemWidth + GAP)
        placed.push({ item, x, y: y + Math.floor(i / columns) * (height + GAP), width: itemWidth, height })
        width = Math.max(width, x + itemWidth + GAP)
      })
      y += Math.ceil(group.items.length / columns) * (height + GAP)
    }
    if ((width <= limit && y <= limit) || thumb <= 1) {
      return { width, height: y, thumb, placed }
    }
  }
}

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

export function sheetHtml(sheet: Sheet, source: (file: string) => string): string {
  const figures = sheet.placed.map(({ item, x, y, width, height }) => {
    const pictures = item.pictures.map((file) => (file === null ? '<p>failed</p>' : `<img src="${escape(source(file))}">`))
    return `<figure style="left:${x}px;top:${y}px;width:${width}px;height:${height}px"><figcaption>${escape(item.label)}</figcaption>${pictures.join('')}</figure>`
  })
  return `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:${sheet.width}px;height:${sheet.height}px;background:#3a3a44;color:#fff;font:12px sans-serif}figure{position:absolute;margin:0;overflow:hidden}figcaption{height:${LABEL_HEIGHT}px;line-height:${LABEL_HEIGHT}px;white-space:nowrap}img,p{width:${sheet.thumb}px;height:calc(100% - ${LABEL_HEIGHT}px);object-fit:contain;display:inline-block;margin:0;vertical-align:top}img:nth-of-type(2){box-shadow:inset 0 0 0 1px #fff;border-left:2px solid #ffd35a;box-sizing:border-box}</style>${figures.join('')}`
}
