import { loadView } from './lib'
import { rotationNow, nsField, eddingtonRatio, nsDeathPeriod } from './src/systems/spin'
import { Kind } from "./src/sim/bodies"
const HK = Kind.BlackHole
for (const n of ['settled-war','late','space-age','city-age','resettled']) {
  const v:any = await loadView(n); const s=v.raw.snapshot
  console.log('==',n,'t',s.time.toFixed(0),'n',v.count, Object.keys(s).join(','), Object.keys(s.featureState??{}).join(','))
  const f=s.featureState?.holeFeed
  const prog=s.bodies.arrays.progenitor
  for (let i=0;i<v.count;i++) if (v.kind[i]===HK) { const id=v.id[i]; const r=f?(f.rate[id]??0)*Math.exp(-(s.time-(f.at[id]??0))/2):0; let near=1e9,nn=0; for(let j=0;j<v.count;j++) if(v.kind[j]===2){const d=Math.hypot(v.x[j]-v.x[i],v.y[j]-v.y[i]); if(d<near){near=d;nn=v.mass[j]}}; console.log('hole',id,'m',v.mass[i].toFixed(1),'age',v.age[i].toFixed(0),'edd',eddingtonRatio(r,v.mass[i]).toExponential(1),'lastmeal',f?.at[id]?(s.time-f.at[id]).toFixed(1):'-','lz',(f?.lz[id]??0).toFixed(1),'nearstar',near.toFixed(1),nn.toFixed(1)) }
  let c=0; const rows:string[]=[]
  for (let i=0;i<v.count;i++) if (v.kind[i]===8) { c++; const r=rotationNow(8,v.mass[i],v.age[i],0,v.rot[i],v.rotAge[i]); const p0=v.rot[i]?2*Math.PI/Math.abs(v.rot[i]):0; rows.push(`m${v.mass[i].toFixed(3)} age${v.age[i].toFixed(0)} P${(r.periodS).toPrecision(3)} P0 ${p0.toPrecision(2)} ${r.pulsar?'PULSAR':''} prog${prog?prog[i].toFixed(1):'?'}`) }
  console.log('NS',c); console.log(rows.slice(0,40).join('\n'))
}
