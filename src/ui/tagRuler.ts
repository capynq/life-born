import { bannerSize, type BannerItem, type CivBanners } from './civBanners'
import { element } from './dom'

export interface TagSize {
  w: number
  h: number
}

/* What a name takes at UI scale 1, for a page that lays nothing out (a test's). */
const NAME_CHAR_PX = 7.4
const NAME_H_PX = 18
const PROBE_TEXT = 'Oraiel b'

/* The real size of every tag, read from the page once per text and scale: a hidden name and a hidden banner stand in for the shown ones. */
export class TagRuler {
  private readonly name: HTMLDivElement
  private readonly sizes = new Map<string, TagSize>()
  private probe = -1

  constructor(parent: HTMLElement, private readonly banners: Pick<CivBanners, 'measure'>) {
    this.name = element('div', 'system-label')
    this.name.style.visibility = 'hidden'
    parent.append(this.name)
  }

  /* Called on the panel beat: a new UI scale or a font that has just loaded drops what was read. */
  refresh(): void {
    this.name.textContent = PROBE_TEXT
    const w = this.name.offsetWidth
    if (w !== this.probe) {
      this.probe = w
      this.sizes.clear()
    }
  }

  nameSize(text: string): TagSize {
    return this.sized(`n${text}`, () => {
      this.name.textContent = text
      return this.name.offsetWidth > 0 ? { w: this.name.offsetWidth, h: this.name.offsetHeight } : { w: text.length * NAME_CHAR_PX, h: NAME_H_PX }
    })
  }

  /* Read with every digit of the count as a 0, so that a count that moves is not read again each time. */
  bannerSize(item: BannerItem): TagSize {
    const count = item.count.replace(/\d/g, '0')
    return this.sized(`b${item.name}|${count}|${item.icon === '' ? 0 : 1}|${item.small ? 1 : 0}|${Number.isNaN(item.edge) ? 0 : 1}`, () => {
      const size = this.banners.measure({ ...item, count })
      return size.w > 0 ? size : bannerSize(item)
    })
  }

  private sized(key: string, read: () => TagSize): TagSize {
    let size = this.sizes.get(key)
    if (size === undefined) {
      size = read()
      this.sizes.set(key, size)
    }
    return size
  }
}
