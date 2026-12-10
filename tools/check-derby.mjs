// Run independent simulated races in parallel, with reproducible results at
// every worker count. Example: node tools/check-derby.mjs --races 25000
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { planField, positionAt } from '../derby-course.js';

const labels = ['Winner (s)', 'Cutoff (s)', 'First to cutoff (s)', 'Field spread at 15 s (%)',
  'Last snail remaining at cutoff (%)', 'Winner final 10% (s)'];

function finalTenthSeconds(runner) {
  let low = 0, high = runner.finish;
  while (high - low > 1) {
    const mid = (low + high) / 2;
    if (positionAt(runner, mid) < .90) low = mid;
    else high = mid;
  }
  return (runner.finish - high) / 1000;
}

function simulate({start, end, size, seed}) {
  let state = 0;
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ state >>> 15, 1 | state);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
  const samples = new Float64Array((end - start) * labels.length);
  const wins = Array(size).fill(0);
  for (let id = start; id < end; id++) {
    state = seed ^ Math.imul(id + 1, 0x9e3779b1);
    const field = planField(size);
    const order = [...field].sort((a, b) => a.finish - b.finish);
    const cutoff = order[Math.max(0, size - 2)].finish;
    const middle = field.map(r => positionAt(r, 15000));
    samples.set([
      order[0].finish / 1000,
      cutoff / 1000,
      (cutoff - order[0].finish) / 1000,
      100 * (Math.max(...middle) - Math.min(...middle)),
      100 * (1 - positionAt(order.at(-1), cutoff)),
      finalTenthSeconds(order[0])
    ], (id - start) * labels.length);
    wins[field.indexOf(order[0])]++;
  }
  return {samples, wins};
}

function integerArg(value, name, min, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw Error('Invalid --' + name);
  return n;
}

if (isMainThread) {
  const {values} = parseArgs({options:{
    races:{type:'string', default:'25000'}, field:{type:'string', default:'5'},
    workers:{type:'string', default:String(Math.min(8, availableParallelism()))},
    seed:{type:'string', default:'1729'}
  }});
  const races = integerArg(values.races, 'races', 1);
  const size = integerArg(values.field, 'field', 1, 5);
  const seed = integerArg(values.seed, 'seed', 0, 0xffffffff);
  const count = Math.min(races, integerArg(values.workers, 'workers', 1));
  const results = await Promise.all(Array.from({length:count}, (_, i) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {workerData:{
        start:Math.floor(i * races / count), end:Math.floor((i + 1) * races / count), size, seed
      }});
      worker.once('message', resolve);
      worker.once('error', reject);
      worker.once('exit', code => { if (code) reject(Error('Simulation worker exited with ' + code)); });
    })
  ));
  const valuesByMetric = labels.map(() => []);
  const wins = Array(size).fill(0);
  for (const worker of results) {
    worker.samples.forEach((value, i) => valuesByMetric[i % labels.length].push(value));
    worker.wins.forEach((value, i) => { wins[i] += value; });
  }
  const metrics = Object.fromEntries(valuesByMetric.map((v, i) => {
    v.sort((a, b) => a - b);
    return [labels[i], {
      mean:(v.reduce((a,b) => a+b, 0) / races).toFixed(2),
      median:v[Math.floor(races * .5)].toFixed(2), p90:v[Math.floor(races * .9)].toFixed(2)
    }];
  }));
  console.log(races + ' races, ' + size + ' snails, seed ' + seed);
  console.table(metrics);
  console.log('Wins by starting lane:', wins.join(', '));
} else {
  const result = simulate(workerData);
  parentPort.postMessage(result, [result.samples.buffer]);
}
