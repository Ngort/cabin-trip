// Mean time between exponential strides. Each stride averages 1/32 of a track.
// The penultimate finish (the only finish for one snail) targets 30 seconds.
const strideMs = [0, 866, 992, 879, 822, 786];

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
  return {path, finish:time, phases:[{mode:'', start:0, end:time, movement:0, rate:1}]};
}

export function phaseAt(runner, time) {
  return runner.phases.find(phase => time < phase.end) || runner.phases.at(-1);
}

export function positionAt(runner, time, phase = phaseAt(runner, time)) {
  if (time >= runner.finish) return 1;
  const movement = phase.movement + (time - phase.start) * phase.rate;
  const next = runner.path.findIndex(step => step.time > movement);
  if (next < 0) return 1;
  const from = runner.path[next - 1], to = runner.path[next];
  const fraction = Math.max(0, ((movement - from.time) / (to.time - from.time) - .18) / .82);
  const eased = fraction * fraction * (3 - 2 * fraction);
  return from.distance + (to.distance - from.distance) * eased;
}

function applyIncident(runner, time, rank) {
  const roll = Math.random();
  const confused = .48 - .40 * rank;
  const sleep = .14;
  const boost = .05 + .50 * rank;
  if (roll >= confused + sleep + boost) return;
  const tail = runner.phases.at(-1);
  const remaining = tail.end - time;
  // A nap and an instant boost both need four seconds of ordinary movement
  // left on the track for the full two-second double-speed run.
  if (roll >= confused && remaining < 4000) return;
  let movement = tail.movement + time - tail.start;
  tail.end = time;
  function append(mode, duration, rate) {
    runner.phases.push({mode, start:time, end:time + duration, movement, rate});
    time += duration;
    movement += duration * rate;
  }
  if (roll < confused) {
    append('confused', 3000, 0);
  } else {
    if (roll < confused + sleep) append('sleep', 5000, 0);
    append('boost', 2000, 2);
  }
  append('', runner.path.at(-1).time - movement, 1);
  runner.finish = time;
}

export function planField(count) {
  const runners = Array.from({length:count}, () => drawPath(strideMs[count]));
  const checks = [];
  for (const runner of runners) {
    // Leave more than seven seconds between this snail's checks, so a
    // previous sleep and its full boost have ended before the next roll.
    for (const start of [4000, 16000]) {
      checks.push({runner, time:start + 4000 * Math.random()});
    }
  }
  for (const {runner, time} of checks.sort((a, b) => a.time - b.time)) {
    if (time >= runner.finish) continue;
    const here = positionAt(runner, time);
    let ahead = 0;
    for (const other of runners) {
      if (runner === other) continue;
      const there = positionAt(other, time);
      ahead += there === here ? .5 : Number(there > here);
    }
    // Zero is the leader. One is last. Ties share the midpoint of their ranks.
    applyIncident(runner, time, count === 1 ? .5 : ahead / (count - 1));
  }
  return runners;
}
