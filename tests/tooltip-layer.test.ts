import { describe, expect, test } from 'bun:test'
import { STYLE_CSS } from './helpers/styleSheet'
import { anchorPlacement, attachElementTip, BodyTooltip, pointFlips, refreshElementTip, TipLayer, TOOLTIP_EDGE_PX, TOOLTIP_OFFSET_PX, Z_SCALE } from '../src/ui/tooltip'

const VIEW = { width: 1280, height: 800 }

type Listener = () => void

class StubElement {
  readonly listeners = new Map<string, Listener[]>()
  readonly dataset: Record<string, string | undefined> = {}
  focusVisible = false
  box = { left: 0, top: 0, width: 0, height: 0 }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  fire(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener()
    }
  }

  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    return this.box
  }

  matches(selector: string): boolean {
    return selector === ':focus-visible' && this.focusVisible
  }
}

class StubParent {
  readonly children: StubNode[] = []

  get lastElementChild(): StubNode | null {
    return this.children[this.children.length - 1] ?? null
  }

  append(node: StubNode): void {
    const at = this.children.indexOf(node)
    if (at >= 0) {
      this.children.splice(at, 1)
    }
    this.children.push(node)
    node.parentElement = this
  }
}

class StubNode {
  hidden = false
  textContent = ''
  parentElement: StubParent | null = null
  readonly dataset: Record<string, string | undefined> = {}
  readonly style: Record<string, string> = {}
  get offsetWidth(): number {
    return 120
  }

  readonly offsetHeight = 20
}

function fixture(): { node: StubNode; layer: TipLayer; button: StubElement } {
  const node = new StubNode()
  const layer = new TipLayer(node as unknown as HTMLDivElement, () => VIEW)
  const button = new StubElement()
  button.box = { left: 500, top: 760, width: 28, height: 28 }
  button.dataset.tip = 'Pause - Space'
  attachElementTip(layer, button as unknown as HTMLElement)
  return { node, layer, button }
}

describe('z-order scale', () => {
  test('layers rise from canvas labels through the finale veil, panels, the Codex and hints to popovers and tooltips', () => {
    expect(Object.keys(Z_SCALE)).toEqual(['canvas', 'veil', 'panel', 'codex', 'hint', 'popover', 'tip'])
    const values = Object.values(Z_SCALE)
    values.slice(1).forEach((value, index) => {
      expect(value).toBeGreaterThan(values[index])
    })
  })

  test('style.css declares the same tokens on #ui', () => {
    const declared = new Map<string, number>()
    for (const match of STYLE_CSS.matchAll(/--z-(\w+):\s*(\d+);/g)) {
      declared.set(match[1], Number(match[2]))
    }
    expect(Object.fromEntries(declared)).toEqual(Z_SCALE)
  })

  test('only scale tokens use z-index, and inside one window: the speed track, the life line, the card and the works on its row, the rail and a settings row', () => {
    const values = [...STYLE_CSS.matchAll(/z-index:\s*([^;]+);/g)].map((match) => match[1].trim())
    const literal = values.filter((value) => !value.startsWith('var(--z-'))
    expect(literal).toEqual(['1', '2', '1', '2', '1', '1', '2', '4', '3', '1', '1'])
  })

  test('the ::after tooltip rules are gone', () => {
    expect(STYLE_CSS).not.toContain('attr(data-tip)')
  })

  test('tips sit on the top layer, above the panels and hints', () => {
    expect(Z_SCALE.tip).toBeGreaterThan(Z_SCALE.popover)
    expect(STYLE_CSS).toMatch(/\.tooltip\s*\{[^}]*z-index:\s*var\(--z-tip\)/)
  })
})

describe('tips never take the pointer', () => {
  test('every tip is pointer-events none, element-anchored tips included', () => {
    const tipRule = STYLE_CSS.match(/\.tooltip\s*\{([^}]*)\}/)
    expect(tipRule).not.toBeNull()
    expect(tipRule![1]).toMatch(/pointer-events:\s*none;/)
    expect(tipRule![1]).not.toMatch(/pointer-events:\s*auto/)
    expect(STYLE_CSS).not.toMatch(/\.tooltip\[data-anchor='element'\][^}]*pointer-events:\s*auto/)
  })

  test('showing a tip moves its node to the end of #ui, so it stacks last', () => {
    const { node, layer, button } = fixture()
    const ui = new StubParent()
    ui.append(new StubNode())
    ui.append(node)
    ui.append(new StubNode())
    button.fire('pointerenter')
    expect(ui.lastElementChild).toBe(node)
    expect(node.hidden).toBe(false)
    layer.hide(button as unknown as HTMLElement)
    expect(node.hidden).toBe(true)
  })
})

describe('tooltip placement', () => {
  test('a control tip sits centred above its button with the 12 px offset', () => {
    const at = anchorPlacement({ left: 500, top: 760, width: 28, height: 28 }, { width: 120, height: 20 }, VIEW)
    expect(at.left).toBe(500 + 14 - 60)
    expect(at.top).toBe(760 - TOOLTIP_OFFSET_PX - 20)
  })

  test('the tip is clamped to the right and left viewport edges', () => {
    const right = anchorPlacement({ left: 1270, top: 760, width: 28, height: 28 }, { width: 120, height: 20 }, VIEW)
    expect(right.left).toBe(VIEW.width - 120 - TOOLTIP_EDGE_PX)
    const left = anchorPlacement({ left: 0, top: 760, width: 10, height: 28 }, { width: 120, height: 20 }, VIEW)
    expect(left.left).toBe(TOOLTIP_EDGE_PX)
  })

  test('a tip with no room above drops below the button', () => {
    const at = anchorPlacement({ left: 100, top: 6, width: 28, height: 28 }, { width: 120, height: 20 }, VIEW)
    expect(at.top).toBe(6 + 28 + TOOLTIP_OFFSET_PX)
  })

  test('point tips flip left near the right edge', () => {
    expect(pointFlips(VIEW.width - 300, VIEW.width)).toBe(false)
    expect(pointFlips(VIEW.width - 100, VIEW.width)).toBe(true)
  })
})

describe('element tips on enter, leave, focus and blur', () => {
  test('pointerenter shows the tip above the control and pointerleave hides it', () => {
    const { node, button } = fixture()
    expect(node.hidden).toBe(true)
    button.fire('pointerenter')
    expect(node.hidden).toBe(false)
    expect(node.textContent).toBe('Pause - Space')
    expect(node.dataset.anchor).toBe('element')
    expect(node.style.top).toBe(`${760 - TOOLTIP_OFFSET_PX - 20}px`)
    button.fire('pointerleave')
    expect(node.hidden).toBe(true)
  })

  test('keyboard focus shows the tip only when focus is visible, and blur hides it', () => {
    const { node, button } = fixture()
    button.fire('focus')
    expect(node.hidden).toBe(true)
    button.focusVisible = true
    button.fire('focus')
    expect(node.hidden).toBe(false)
    button.fire('blur')
    expect(node.hidden).toBe(true)
  })

  test('a control with no tip text shows nothing on enter', () => {
    const { node, button } = fixture()
    delete button.dataset.tip
    button.fire('pointerenter')
    expect(node.hidden).toBe(true)
  })

  test('the lag tone is carried to the tip node', () => {
    const { node, button } = fixture()
    button.dataset.tipTone = 'warn'
    button.fire('pointerenter')
    expect(node.dataset.tone).toBe('warn')
  })
})

describe('one tooltip at a time', () => {
  test('a body tip replaces a control tip, and the control leave does not hide the body tip', () => {
    const { node, layer, button } = fixture()
    button.fire('pointerenter')
    const body = new BodyTooltip(layer)
    body.show('Planet A', 300, 300)
    expect(node.textContent).toBe('Planet A')
    button.fire('pointerleave')
    expect(node.hidden).toBe(false)
    expect(node.textContent).toBe('Planet A')
  })

  test('a control tip replaces a body tip, and a stale body hide does not clear it', () => {
    const { node, layer, button } = fixture()
    const body = new BodyTooltip(layer)
    body.show('Planet A', 300, 300)
    button.fire('pointerenter')
    expect(node.textContent).toBe('Pause - Space')
    body.hide()
    expect(node.hidden).toBe(false)
    expect(node.textContent).toBe('Pause - Space')
  })

  test('the owner of the visible tip hides it and nothing else can', () => {
    const { node, layer } = fixture()
    const body = new BodyTooltip(layer)
    body.show('Planet A', 300, 300)
    expect(node.dataset.anchor).toBe('point')
    body.hide()
    expect(node.hidden).toBe(true)
  })

  test('refreshing a shown control tip updates its text and hides it when the text is cleared', () => {
    const { node, layer, button } = fixture()
    button.fire('pointerenter')
    button.dataset.tip = 'No habitable worlds yet'
    refreshElementTip(layer, button as unknown as HTMLElement)
    expect(node.textContent).toBe('No habitable worlds yet')
    delete button.dataset.tip
    refreshElementTip(layer, button as unknown as HTMLElement)
    expect(node.hidden).toBe(true)
  })

  test('refreshing a control that does not own the tip leaves the visible tip alone', () => {
    const { node, layer, button } = fixture()
    const other = new StubElement()
    other.dataset.tip = 'Zoom in'
    button.fire('pointerenter')
    refreshElementTip(layer, other as unknown as HTMLElement)
    expect(node.textContent).toBe('Pause - Space')
  })
})

class ShrinkNode extends StubNode {
  override get offsetWidth(): number {
    return Number.parseFloat(this.style.left ?? '0') > VIEW.width / 2 ? 60 : 200
  }
}

describe('a tip is measured before it is moved, so its width does not shrink with its position', () => {
  test('a point tip near the right edge is clamped by its full width', () => {
    const node = new ShrinkNode()
    node.style.left = '1200px'
    const layer = new TipLayer(node as unknown as HTMLDivElement, () => VIEW)
    new BodyTooltip(layer).show('A long planet tip', VIEW.width - 300, 300)
    expect(Number.parseFloat(node.style.left)).toBeLessThanOrEqual(VIEW.width - 200 - TOOLTIP_EDGE_PX)
  })

  test('an element tip near the right edge is clamped by its full width', () => {
    const node = new ShrinkNode()
    node.style.left = '1200px'
    const layer = new TipLayer(node as unknown as HTMLDivElement, () => VIEW)
    const button = new StubElement()
    button.box = { left: VIEW.width - 40, top: 760, width: 28, height: 28 }
    button.dataset.tip = 'A long control tip'
    attachElementTip(layer, button as unknown as HTMLElement)
    button.fire('pointerenter')
    expect(Number.parseFloat(node.style.left)).toBeLessThanOrEqual(VIEW.width - 200 - TOOLTIP_EDGE_PX)
  })
})
