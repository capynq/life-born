/* A guide popover (LB-124 guides) floats over the window it explains, outside that window's box: a press inside one, or on a [?] that opens one, is never an outside click for the window, and while one is open a window's own key handler lets Esc through to the Esc chain (Esc closes the guide first) and the arrows through to the guide when focus is in it. */
export const GUIDE_PANEL = '.panel.guide'
export const GUIDE_ZONE = `${GUIDE_PANEL}, .guide-btn`

interface Closest {
  closest(selector: string): unknown
}

export function inGuide(target: unknown): boolean {
  return typeof target === 'object' && target !== null && typeof (target as Closest).closest === 'function' && (target as Closest).closest(GUIDE_ZONE) !== null
}

export function guideShown(root: Pick<ParentNode, 'querySelector'> | null = typeof document === 'undefined' ? null : document): boolean {
  return root !== null && root.querySelector(GUIDE_PANEL) !== null
}
