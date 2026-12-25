import type { AskItemView } from './ask.types'

function typing(target: EventTarget | null): boolean {
  const node = target as HTMLElement | null
  return node !== null && ((node.tagName === 'INPUT' && (node as HTMLInputElement).type !== 'range') || node.tagName === 'TEXTAREA' || node.isContentEditable === true)
}

/* The number keys of a question on the people's card: 1 to n pick its answers in the order shown, the next one lets them decide. */
export class AskKeys {
  constructor(
    private readonly item: () => AskItemView | null,
    private readonly choose: (key: string, option: number) => void,
    /* The number keys belong to something else now. */
    private readonly off: () => boolean,
  ) {
    window.addEventListener('keydown', (event) => this.onKey(event))
  }

  private onKey(event: KeyboardEvent): void {
    const item = this.item()
    if (item === null || item.over || event.repeat || event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || this.off()) {
      return
    }
    const n = Number.parseInt(event.key, 10)
    if (!Number.isInteger(n) || n < 1 || n > item.options.length + 1) {
      return
    }
    event.preventDefault()
    this.choose(item.key, n <= item.options.length ? item.options[n - 1].option : -1)
  }
}
