/* The guide pictures' manifest (LB-124 guides), written by scripts/guideShots.ts into public/guide/: each picture's size in CSS pixels (files `<name>.png` at 1x and `<name>@2x.png` at 2x), and each step's picture and highlight box in that picture's CSS pixels. Loaded on the first guide opened, never before. */

export type Box = readonly [number, number, number, number]

export interface GuideShot {
  img: string
  mark: Box | null
}

export interface GuideManifest {
  version: 1
  images: Readonly<Record<string, { w: number; h: number }>>
  steps: Readonly<Record<string, GuideShot>>
}

export const GUIDE_DIR = 'guide/'
export const MANIFEST_FILE = 'manifest.json'

function isBox(v: unknown): v is Box {
  return Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number' && Number.isFinite(n))
}

export function parseManifest(json: unknown): GuideManifest | null {
  if (typeof json !== 'object' || json === null) {
    return null
  }
  const m = json as Record<string, unknown>
  if (m.version !== 1 || typeof m.images !== 'object' || m.images === null || typeof m.steps !== 'object' || m.steps === null) {
    return null
  }
  const steps = m.steps as Record<string, unknown>
  for (const shot of Object.values(steps)) {
    const s = shot as Record<string, unknown>
    if (typeof s.img !== 'string' || !(s.mark === null || isBox(s.mark))) {
      return null
    }
  }
  return json as GuideManifest
}

export function guideBase(): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  return `${base}${GUIDE_DIR}`
}

let pending: Promise<GuideManifest | null> | null = null

export function loadGuideManifest(): Promise<GuideManifest | null> {
  pending ??= fetch(`${guideBase()}${MANIFEST_FILE}`)
    .then((response) => (response.ok ? response.json() : null))
    .then(parseManifest, () => null)
    .then((manifest) => {
      if (manifest === null) {
        pending = null
      }
      return manifest
    })
  return pending
}
