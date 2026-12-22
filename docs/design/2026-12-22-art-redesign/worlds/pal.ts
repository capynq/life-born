import { C, PALETTE_RGB } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
console.log(Object.entries(C).map(([k,v])=>k+':'+[0,1,2].map(e=>PALETTE_RGB[(v as number)*3+e]).join(',')).join('  '))
