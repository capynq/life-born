import { formatBenchTable, runRenderBench } from '../src/bench/renderBench'

const quick = process.argv.includes('--quick')
console.log(formatBenchTable(runRenderBench({ quick })))
