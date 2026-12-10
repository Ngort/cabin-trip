import { bedroomDraft } from './bedroom-draft.js';

const derby = document.getElementById('snail-derby');
const lanes = derby.querySelector('.derby-lanes');
const call = derby.querySelector('.derby-call');
const clock = derby.querySelector('.derby-clock');
const action = derby.querySelector('.derby-action');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const names = ['Selena', 'Rico', 'Juliardo', 'Tyler', 'Emily'];
const places = ['1st', '2nd', '3rd', '4th', '5th'];
// With exponential step lengths averaging 1/32 of a track, the crossing
// step is K = 1 + Poisson(32). In mean step-time units T | K ~ Gamma(K,1).
// For five starters, P(T_fourth <= t) = 5 F(t)^4 - 4 F(t)^5.
// Integrating its survival function gives 36.7544639 mean step intervals.
const meanStepMs = 30000 / 36.7544639;
const lineupMs = 1500;
let field = [];
let finishOrder = [];
let startTime = 0;
let frame = 0;
let reducedTimer = 0;
let opener;
const draft = bedroomDraft(derby, names, startRace);

function exponential(mean) {
  return -Math.log1p(-Math.random()) * mean;
}

function enterRace(name, index) {
  const path = [{time:0, distance:0}];
  let distance = 0;
  let finish = 0;
  while (distance < 1) {
    distance = Math.min(1, distance + exponential(1 / 32));
    finish += exponential(meanStepMs);
    path.push({time:finish, distance});
  }
  const lane = document.createElement('li');
  lane.className = 'derby-lane';
  lane.innerHTML = '<div class="derby-runner"><span class="derby-name"></span><small class="derby-place"></small></div>' +
    '<div class="derby-track" aria-hidden="true"><i class="derby-trail"></i><i class="derby-snail"></i></div>';
  lane.style.setProperty('--sprite-row', index * 25 + '%');
  lane.querySelector('.derby-name').textContent = name;
  return {name, path, step:1, finish, lane, track:lane.querySelector('.derby-track'), result:lane.querySelector('.derby-place')};
}

function distanceAt(runner, time) {
  if (time >= runner.finish) return 1;
  while (time >= runner.path[runner.step].time) runner.step++;
  const from = runner.path[runner.step - 1];
  const to = runner.path[runner.step];
  // Rest briefly, then extend into the next stride.
  const fraction = Math.max(0, ((time - from.time) / (to.time - from.time) - .18) / .82);
  const eased = fraction * fraction * (3 - 2 * fraction);
  return from.distance + (to.distance - from.distance) * eased;
}

function updateRace(elapsed) {
  const time = Math.max(0, elapsed);
  let leader;
  let furthest = -1;
  for (const runner of field) {
    const done = time >= runner.finish;
    const position = distanceAt(runner, time);
    runner.track.style.setProperty('--distance', position * 100 + '%');
    if (done && !runner.result.textContent) {
      const place = finishOrder.indexOf(runner);
      runner.result.textContent = places[place] + ' · ' + (runner.finish / 1000).toFixed(2) + ' s';
      runner.lane.classList.add('derby-finished');
      if (place === 0) runner.lane.classList.add('derby-winner');
    }
    if (position > furthest) {
      furthest = position;
      leader = runner;
    }
  }
  const first = finishOrder[0];
  const last = finishOrder[finishOrder.length - 1];
  const finished = time >= last.finish;
  const stamp = (Math.min(time, last.finish) / 1000).toFixed(1) + ' s';
  if (clock.textContent !== stamp) clock.textContent = stamp;
  let message = 'At the starting line…';
  if (time >= first.finish) message = first.name + ' wins!';
  else if (time > 2000) message = leader.name + ' leads.';
  else if (elapsed >= 0) message = 'They’re off!';
  if (call.textContent !== message) call.textContent = message;
  derby.classList.toggle('derby-running', elapsed >= 0 && !finished);
  if (finished) {
    draft.begin(finishOrder.map(({name, finish}) => ({name, finish})));
  }
  return finished;
}

function tick(now) {
  if (!derby.open) return;
  if (updateRace(now - startTime)) return;
  if (reducedMotion.matches) reducedTimer = setTimeout(() => tick(performance.now()), 1000);
  else frame = requestAnimationFrame(tick);
}

function stopTicker() {
  cancelAnimationFrame(frame);
  clearTimeout(reducedTimer);
}

function startRace() {
  stopTicker();
  draft.clear();
  field = names.map(enterRace);
  finishOrder = [...field].sort((a, b) => a.finish - b.finish);
  lanes.replaceChildren(...field.map(runner => runner.lane));
  startTime = performance.now() + lineupMs;
  tick(performance.now());
}

export function openDerby(trigger) {
  opener = trigger;
  derby.showModal();
  if (draft.restore()) return;
  if (field.length) tick(performance.now());
  else startRace();
}

action.addEventListener('click', () => {
  stopTicker();
  updateRace(finishOrder[finishOrder.length - 1].finish);
});
derby.querySelector('.derby-close').addEventListener('click', () => derby.close());
derby.addEventListener('close', () => {
  stopTicker();
  opener?.focus({preventScroll:true});
});
reducedMotion.addEventListener('change', () => {
  if (derby.open && !draft.visible()) {
    stopTicker();
    tick(performance.now());
  }
});

