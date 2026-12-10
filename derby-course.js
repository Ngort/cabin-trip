// Mean stride times keep proposal races near a 25-second winning time.
// With five snails, the fourth usually follows about five seconds later.
const strideMs = [0, 690, 684, 730, 750, 780];
const winningTime = 25000;
const winningTolerance = 1000;
const paceInterval = 500;
// A small change to ordinary stride pace complements the visible effects.
const maxPace = 1.05;
const eventInterval = 1280;

function nextRoll() {
  return eventInterval * (.6 + .8 * Math.random());
}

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
  return {path, movement:0, finish:Infinity, nextCheck:2000 + nextRoll(), paces:[],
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
  // Rank is zero for the leader and one for the trailer. A nap is a net
  // setback even after its wake-up boost, so its odds also favor the leader.
  const front = Math.max(0, 1 - 2 * rank);
  const back = Math.max(0, 2 * rank - 1);
  const confused = .035 + .61 * front;
  const sleep = .065 + .20 * front;
  const boost = .06 + .82 * back;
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

function drawField(count) {
  const runners = Array.from({length:count}, () => drawPath(strideMs[count]));
  let time = 0, unfinished = count;
  while (unfinished) {
    const distances = runners.map(r => distanceAt(r, r.movement));
    const center = distances.reduce((a, b) => a + b, 0) / count;
    for (let lane = 0; lane < count; lane++) {
      const runner = runners[lane];
      if (runner.nextCheck > time) continue;
      let ahead = 0;
      for (let i = 0; i < count; i++) {
        if (i === lane) continue;
        ahead += distances[i] === distances[lane] ? .5 : Number(distances[i] > distances[lane]);
      }
      applyIncident(runner, time, count === 1 ? .5 : ahead / (count - 1));
      // Give the snail a stretch of ordinary racing after the whole incident,
      // including both the nap and wake-up boost, before it can roll again.
      runner.nextCheck = Math.max(time, runner.phases.at(-1).start) + nextRoll();
    }
    // Split exactly at incident boundaries so sleep and boost durations are
    // independent of drawing speed or the frequency of pace updates.
    const phases = runners.map(r => phaseAt(r, time));
    const nextTime = Math.min(time + paceInterval, ...runners.map(r => r.nextCheck),
      ...phases.map(p => p.end > time ? p.end : Infinity));
    for (let i = 0; i < count; i++) {
      const runner = runners[i];
      if (Number.isFinite(runner.finish)) continue;
      const gap = center - distances[i];
      const pace = 1 + Math.max(1 - maxPace, Math.min(maxPace - 1, .6 * gap));
      const rate = phases[i].rate * pace;
      runner.paces.push({time, movement:runner.movement, rate});
      const end = runner.path.at(-1).time;
      if (rate > 0 && runner.movement + (nextTime - time) * rate >= end) {
        runner.finish = time + (end - runner.movement) / rate;
        runner.phases.at(-1).end = runner.finish;
        runner.nextCheck = Infinity;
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

export function planField(count) {
  if (!count) return [];
  // Choose a whole heat. Adjusting its clock after the draw would also change
  // the length of a nap or a boost. Every lane has the same chance to qualify.
  let closest, smallestError = Infinity;
  for (let attempt = 0; attempt < 96; attempt++) {
    const field = drawField(count);
    const first = Math.min(...field.map(runner => runner.finish));
    const error = Math.abs(first - winningTime);
    if (error <= winningTolerance) return field;
    if (error < smallestError) {
      smallestError = error;
      closest = field;
    }
  }
  return closest;
}
