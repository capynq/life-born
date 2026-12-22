import { today, view } from './sheets'
const a = view('half', 267, 190, 0.7), p = today(a), q = today({ ...a, sel: 45 }); let n = 0; for (let i = 0; i < p.rgba.length; i += 4) if (p.rgba[i] !== q.rgba[i] || p.rgba[i + 1] !== q.rgba[i + 1]) n++; console.log('today selected: output pixels changed', n, 'of', p.rgba.length / 4)
