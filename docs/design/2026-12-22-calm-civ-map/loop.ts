import { mine, view } from './sheets'
const f = (t: number): Uint8Array => mine(view('giant', 360, 240, 0.85, { t, k: 1 }), 'A').rgba, d = (a: Uint8Array, b: Uint8Array): number => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n }
const a = f(7.3); console.log('next frame', d(a, f(7.3 + 1 / 12)), 'after a loop', d(a, f(13.3)))
