// Mean time per stride for fields of one through five. Calibrated against the
// penultimate finish with both the distance feedback and random incidents on.
const strideMs = [0, 867, 995, 993, 987, 979];
const paceInterval = 500;
// At five percentage points behind the pack center, an ordinary stride runs
// about 2.2x faster. The limits keep even the widest gap visibly raceable.
const gapGain = 16;
const maxPace = 2.6;

function exponential(mean) {
  return -Math.log1p(-Math.random()) * mean;
}

function drawPath(mean) {
  const path = [{time:0, distance:0}];
  let distance = 0, time = 0;
  while (distance < 1) {
    distance = Math.min(1, distance + exponential(1 / 32));
    time += exponential(mean);
    path.push({time, distance});
  }
  // path uses the snail's ordinary movement clock. paces maps race time to
  // that clock. phases records unsplit incidents for the badges and audio.
  return {path, movement:0, finish:Infinity, paces:[],
    phases:[{mode:'', start:0, end:Infinity, rate:1}]};
}

export function phaseAt(runner, time) {
  return runner.phases.find(phase => time < phase.end) || runner.phases.at(-1);
}

// Find the last checkpoint at or before the requested clock time.
function checkpoint(points, time) {
  let lo = 0, hi = points.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].time <= time) lo = mid;
    else hi = mid;
  }
  return lo;
}

function distanceAt(runner, movement) {
  const index = checkpoint(runner.path, movement);
  const from = runner.path[index], to = runner.path[index + 1];
  if (!to) return 1;
  const fraction = Math.max(0, ((movement - from.time) / (to.time - from.time) - .18) / .82);
  return from.distance + (to.distance - from.distance) * fraction * fraction * (3 - 2 * fraction);
}

export function positionAt(runner, time) {
  if (time >= runner.finish) return 1;
  const pace = runner.paces[checkpoint(runner.paces, time)];
  return distanceAt(runner, pace.movement + (time - pace.time) * pace.rate);
}

function applyIncident(runner, time, rank) {
  const roll = Math.random();
  const confused = .48 - .40 * rank;
  const sleep = .14;
  const boost = .05 + .50 * rank;
  if (roll >= confused + sleep + boost) return;
  // Leave enough movement for the full boost, even at maximum catch-up pace.
  if (roll >= confused && runner.path.at(-1).time - runner.movement <= 4000 * maxPace) return;
  runner.phases.at(-1).end = time;
  function append(mode, duration, rate) {
    runner.phases.push({mode, start:time, end:time + duration, rate});
    time += duration;
  }
  if (roll < confused) {
    append('confused', 3000, 0);
  } else {
    if (roll < confused + sleep) append('sleep', 5000, 0);
    append('boost', 2000, 2);
  }
  append('', Infinity, 1);
}

export function planField(count) {
  const runners = Array.from({length:count}, () => drawPath(strideMs[count]));
  const checks = [];
  for (let lane = 0; lane < count; lane++) {
    for (const start of [4000, 16000]) {
      checks.push({lane, time:start + 4000 * Math.random()});
    }
  }
  checks.sort((a, b) => a.time - b.time);
  let checkIndex = 0, time = 0, unfinished = count;
  while (unfinished) {
    const distances = runners.map(r => distanceAt(r, r.movement));
    const center = distances.reduce((a, b) => a + b, 0) / count;
    while (checkIndex < checks.length && checks[checkIndex].time <= time) {
      const {lane} = checks[checkIndex++];
      if (Number.isFinite(runners[lane].finish)) continue;
      let ahead = 0;
      for (let i = 0; i < count; i++) {
        if (i === lane) continue;
        ahead += distances[i] === distances[lane] ? .5 : Number(distances[i] > distances[lane]);
      }
      applyIncident(runners[lane], time, count === 1 ? .5 : ahead / (count - 1));
    }
    // Split exactly at incident boundaries so sleep and boost durations are
    // independent of drawing speed or the frequency of pace updates.
    const phases = runners.map(r => phaseAt(r, time));
    const nextTime = Math.min(time + paceInterval, checks[checkIndex]?.time ?? Infinity,
      ...phases.map(p => p.end > time ? p.end : Infinity));
    for (let i = 0; i < count; i++) {
      const runner = runners[i];
      if (Number.isFinite(runner.finish)) continue;
      const gap = center - distances[i];
      const pace = Math.max(.32, Math.min(maxPace, Math.exp(gapGain * gap)));
      const rate = phases[i].rate * pace;
      runner.paces.push({time, movement:runner.movement, rate});
      const end = runner.path.at(-1).time;
      if (rate > 0 && runner.movement + (nextTime - time) * rate >= end) {
        runner.finish = time + (end - runner.movement) / rate;
        runner.phases.at(-1).end = runner.finish;
        runner.movement = end;
        unfinished--;
      } else {
        runner.movement += (nextTime - time) * rate;
      }
    }
    time = nextTime;
  }
  return runners;
}
