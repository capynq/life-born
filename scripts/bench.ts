import { BENCH_SIZES, formatReport, measure } from '../src/bench/measure'

console.log(formatReport(measure(BENCH_SIZES)))
