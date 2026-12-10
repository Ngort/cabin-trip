import { bedroomDraft } from './bedroom-draft.js?v=3';

const derby = document.getElementById('snail-derby');
const lanes = derby.querySelector('.derby-lanes');
const call = derby.querySelector('.derby-call');
const clock = derby.querySelector('.derby-clock');
const action = derby.querySelector('.derby-go');
const skip = derby.querySelector('.derby-skip');
const saved = derby.querySelector('.derby-saved');
const music = derby.querySelector('.derby-music');
const sound = derby.querySelector('.derby-sound');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const names = ['Selena', 'Rico', 'Juliardo', 'Tyler', 'Emily'];
const places = ['1st', '2nd', '3rd', '4th', '5th'];
// With exponential step lengths averaging 1/32 of a track, the crossing
// step is K = 1 + Poisson(32). In mean step-time units T | K ~ Gamma(K,1).
// Each of two windows independently adds 3 s with probability .55. A nap
// costs 5 s and recovers 2 s at double speed. With G the resulting mixture
// of finish-time CDFs, integrating 1 - 5G^4 + 4G^5 gives E[fourth] = 30 s.
const meanStepMs = 720.805596;
const incidentChance = .55;
let field = [];
let finishOrder = [];
let startTime = null;
let elapsedAtPause = 0;
let frame = 0;
let reducedTimer = 0;
let opener;
const draft = bedroomDraft(derby, names, lineUp);

function exponential(mean) {
  return -Math.log1p(-Math.random()) * mean;
}

// Map wall time to the snail's ordinary movement clock. A sleeping snail
// has four seconds of ordinary movement reserved for its two-second boost.
function planIncidents(movingTime) {
  const phases = [];
  let wall = 0, movement = 0;
  function add(mode, duration, rate) {
    if (duration <= 0) return;
    phases.push({mode, start:wall, end:wall + duration, movement, rate});
    wall += duration;
    movement += duration * rate;
  }
  for (let half = 0; half < 2; half++) {
    const end = movingTime * (half + 1) / 2;
    const available = end - movement;
    if (Math.random() < incidentChance) {
      const sleep = available > 4000 && Math.random() < .5;
      add('', (.05 + .9 * Math.random()) * (available - (sleep ? 4000 : 0)), 1);
      if (sleep) {
        add('sleep', 5000, 0);
        add('boost', 2000, 2);
      } else {
        add('confused', 3000, 0);
      }
    }
    add('', end - movement, 1);
  }
  return phases;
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
  const phases = planIncidents(finish);
  const lane = document.createElement('li');
  lane.className = 'derby-lane';
  lane.innerHTML = '<div class="derby-runner"><span class="derby-name"></span><small class="derby-place"></small></div>' +
    '<div class="derby-track" aria-hidden="true"><i class="derby-trail"></i><i class="derby-snail"><span class="derby-effect"></span></i></div>';
  lane.style.setProperty('--sprite-row', index * 25 + '%');
  lane.querySelector('.derby-name').textContent = name;
  return {name, path, phases, phase:0, step:1, finish:phases.at(-1).end, lane,
    track:lane.querySelector('.derby-track'), result:lane.querySelector('.derby-place'), effect:lane.querySelector('.derby-effect')};
}

function distanceAt(runner, time) {
  if (time >= runner.path.at(-1).time) return 1;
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
    while (runner.phase < runner.phases.length - 1 && time >= runner.phases[runner.phase].end) runner.phase++;
    const phase = runner.phases[runner.phase];
    const mode = done || elapsed < 0 ? '' : phase.mode;
    if (runner.lane.dataset.effect !== mode) {
      runner.lane.dataset.effect = mode;
      runner.effect.textContent = {confused:'?', sleep:'Zzz', boost:'!'}[mode] || '';
      if (mode) runner.lane.setAttribute('aria-label', runner.name + ', ' + {confused:'confused',sleep:'sleeping',boost:'double speed'}[mode]);
      else runner.lane.removeAttribute('aria-label');
    }
    const position = done ? 1 : distanceAt(runner, phase.movement + (time - phase.start) * phase.rate);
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
    startTime = null;
    music.pause();
    draft.begin(finishOrder.map(({name, finish}) => ({name, finish})));
  }
  return finished;
}

function tick(now) {
  if (!derby.open || startTime === null) return;
  if (updateRace(now - startTime)) return;
  if (reducedMotion.matches) reducedTimer = setTimeout(() => tick(performance.now()), 1000);
  else frame = requestAnimationFrame(tick);
}

function stopTicker() {
  cancelAnimationFrame(frame);
  clearTimeout(reducedTimer);
}

function lineUp() {
  stopTicker();
  startTime = null;
  elapsedAtPause = 0;
  music.pause();
  music.currentTime = 0;
  draft.showCourse();
  field = names.map(enterRace);
  finishOrder = [...field].sort((a, b) => a.finish - b.finish);
  lanes.replaceChildren(...field.map(runner => runner.lane));
  action.textContent = 'Start race';
  action.hidden = false;
  skip.hidden = true;
  saved.hidden = !draft.loadSaved();
  sound.hidden = true;
  updateRace(-1);
}

export function openDerby(trigger) {
  opener = trigger;
  derby.showModal();
  if (!field.length) lineUp();
  if (!action.hidden) action.focus({preventScroll:true});
}

function playMusic() {
  music.play().catch(() => {
    if (startTime !== null) sound.textContent = 'Play music';
  });
}

action.addEventListener('click', () => {
  if (startTime !== null || action.hidden) return;
  startTime = performance.now() - elapsedAtPause;
  action.hidden = true;
  saved.hidden = true;
  skip.hidden = false;
  sound.textContent = music.muted ? 'Unmute music' : 'Mute music';
  sound.hidden = false;
  playMusic();
  tick(performance.now());
});
skip.addEventListener('click', () => {
  if (startTime === null) return;
  stopTicker();
  updateRace(finishOrder.at(-1).finish);
});
saved.addEventListener('click', () => draft.showSaved());
sound.addEventListener('click', () => {
  if (music.paused) {
    music.muted = false;
    playMusic();
  } else {
    music.muted = !music.muted;
  }
  sound.textContent = music.muted ? 'Unmute music' : 'Mute music';
});
derby.querySelector('.derby-close').addEventListener('click', () => derby.close());
function pauseRace() {
  stopTicker();
  music.pause();
  if (startTime === null) return;
  elapsedAtPause = performance.now() - startTime;
  startTime = null;
  action.textContent = 'Resume race';
  action.hidden = false;
  skip.hidden = true;
  call.textContent = 'Race paused';
  sound.hidden = true;
  derby.classList.remove('derby-running');
}
derby.addEventListener('close', () => {
  pauseRace();
  opener?.focus({preventScroll:true});
});
window.addEventListener('pagehide', pauseRace);
reducedMotion.addEventListener('change', () => {
  if (derby.open && startTime !== null) {
    stopTicker();
    tick(performance.now());
  }
});

