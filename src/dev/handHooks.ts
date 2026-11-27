import type { HandWiring } from '../app/handWiring'
import type { HandKey } from '../app/handControl'

/* Dev only (LB-8 page): the hand through `window.__lifeborn`. `hand()` reads the budget, the earned keys, spent, the last answer, the stage and the open preview; `handGrant(n)` adds sparks that are never saved; `handPreview(key)` presses a power on the selected world, `handSend()` confirms it, `handCancel()` closes it; `handWorld()` is the page's view of the selected world's hand record and the verdict of each power. */
export interface HandHooks {
  hand(): { budget: number; earned: readonly string[]; sparks: number; spent: number; last: readonly number[]; stage: string; open: unknown }
  handGrant(n: number): number
  handPreview(key: HandKey): string
  handSend(): boolean
  handCancel(): void
  handLast(): readonly number[]
  handWorld(): unknown
  handCost(): { observe: number[]; card: number[]; calls: [number, number] }
}

const SAMPLES = 600

/* Times the census and card calls in place, for the frame-cost probe: [median, p95, max] ms over the last SAMPLES calls. */
function timeCalls(hand: HandWiring): () => { observe: number[]; card: number[]; calls: [number, number] } {
  const obs: number[] = []
  const card: number[] = []
  const wrap = <A extends unknown[], R>(fn: (...args: A) => R, into: number[]) => (...args: A): R => {
    const t = performance.now()
    const out = fn(...args)
    into.push(performance.now() - t)
    if (into.length > SAMPLES) {
      into.shift()
    }
    return out
  }
  hand.observe = wrap(hand.observe.bind(hand), obs)
  hand.cardOf = wrap(hand.cardOf.bind(hand), card)
  const q = (xs: number[]): number[] => {
    const s = [...xs].sort((a, b) => a - b)
    return s.length === 0 ? [] : [s[Math.floor(s.length / 2)], s[Math.floor(s.length * 0.95)], s[s.length - 1]]
  }
  return () => ({ observe: q(obs), card: q(card), calls: [obs.length, card.length] })
}

export function handHooksOf(hand: HandWiring): HandHooks {
  const c = hand.control
  const cost = timeCalls(hand)
  return {
    handCost: cost,
    hand: () => ({ budget: c.budget, earned: hand.earn.earned, sparks: hand.earn.sparks, spent: c.spent, last: [...c.last], stage: c.stage, open: c.open }),
    handGrant: (n) => {
      hand.devGrant(n)
      return c.budget
    },
    handPreview: (key) => {
      c.press(key)
      return c.stage
    },
    handSend: () => c.confirm(),
    handCancel: () => {
      c.cancel()
    },
    handLast: () => [...c.last],
    handWorld: () => ({ target: c.current, verdicts: Object.fromEntries((['comet', 'shield', 'warmer', 'cooler'] as const).map((key) => [key, c.verdictOf(key) ?? null])), record: hand.lastRecord }),
  }
}

export function installHandHooks(hand: HandWiring): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, handHooksOf(hand))
}
