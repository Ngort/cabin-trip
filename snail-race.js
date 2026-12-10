import { bedroomDraft } from './bedroom-draft.js?v=4';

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
const rosterKey = 'cabin-2026-snail-roster-v1';
const colors = ['#9d3f41', '#325c82', '#b3672f', '#326c55', '#795080'];
const resetRoster = derby.querySelector('.derby-reset');
const editHint = derby.querySelector('.derby-edit-hint');
const defaultRoster = () => names.map((name, slot) => ({name, slot}));
let roster = defaultRoster();
try {
  const savedRoster = JSON.parse(localStorage.getItem(rosterKey));
  if (Array.isArray(savedRoster) && savedRoster.length <= names.length &&
      new Set(savedRoster.map(r => r.slot)).size === savedRoster.length &&
      savedRoster.every(r => Number.isInteger(r.slot) && r.slot >= 0 && r.slot < names.length &&
        typeof r.name === 'string' && r.name.trim())) roster = savedRoster;
} catch { /* Use the original field when storage is unavailable. */ }
const places = ['1st', '2nd', '3rd', '4th', '5th'];
// With exponential step lengths averaging 1/32 of a track, the crossing
// step is K = 1 + Poisson(32). In mean step-time units T | K ~ Gamma(K,1).
// Each of two windows independently adds 3 s with probability .55. A nap
// costs 5 s and recovers 2 s at double speed. With G the resulting mixture
// of finish-time CDFs, integrating 1 - 5G^4 + 4G^5 gives E[fourth] = 30 s.
// Integrate the corresponding penultimate order statistic for smaller fields.
// With a single entrant, target its own finish at 30 seconds.
const meanStepMs = [0, 809.090908, 943.642677, 815.139948, 756.690721, 720.805596];
const incidentChance = .55;
let field = null;
let finishOrder = [];
let startTime = null;
let elapsedAtPause = 0;
let frame = 0;
let reducedTimer = 0;
let opener;
const draft = bedroomDraft(derby, lineUp);
let editor = null;

function saveRoster() {
  try { localStorage.setItem(rosterKey, JSON.stringify(roster)); } catch { /* In-memory edits still work. */ }
  resetRoster.hidden = roster.length === names.length && roster.every(r => r.name === names[r.slot]);
}

function finishEdit(cancel = false) {
  if (!editor) return;
  const {runner, input, label, remove} = editor;
  editor = null;
  const value = input.value.trim();
  if (!cancel && value && value !== runner.name) {
    runner.name = value;
    roster.find(r => r.slot === runner.slot).name = value;
    saveRoster();
  }
  label.textContent = runner.name;
  label.setAttribute('aria-label', 'Edit ' + runner.name);
  input.hidden = remove.hidden = true;
  label.hidden = false;
}

function editRunner(runner) {
  finishEdit();
  const input = runner.lane.querySelector('input');
  const label = runner.lane.querySelector('.derby-name');
  const remove = runner.lane.querySelector('.derby-delete');
  label.hidden = true;
  input.hidden = remove.hidden = false;
  input.value = runner.name;
  remove.setAttribute('aria-label', 'Remove ' + runner.name);
  editor = {runner, input, label, remove};
  input.focus({preventScroll:true});
  input.select();
}

lanes.addEventListener('click', event => {
  const lane = event.target.closest('.derby-lane');
  if (!lane || editHint.hidden) return;
  const runner = field.find(r => r.lane === lane);
  if (event.target.closest('.derby-delete')) {
    const index = roster.findIndex(r => r.slot === runner.slot);
    finishEdit(true);
    roster.splice(index, 1);
    saveRoster();
    lineUp();
    (field[Math.min(index, field.length - 1)]?.lane.querySelector('.derby-name') || resetRoster).focus();
  } else if (event.target.closest('.derby-name, .derby-snail')) {
    editRunner(runner);
  }
});
derby.addEventListener('pointerdown', event => {
  if (editor && !editor.runner.lane.contains(event.target)) finishEdit();
});
lanes.addEventListener('focusout', event => {
  if (editor && event.relatedTarget && !editor.runner.lane.contains(event.relatedTarget)) finishEdit();
});
lanes.addEventListener('keydown', event => {
  if (!editor || event.target !== editor.input || event.isComposing) return;
  if (event.key === 'Enter' || event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    const label = editor.label;
    finishEdit(event.key === 'Escape');
    label.focus();
  }
});
resetRoster.addEventListener('click', () => {
  finishEdit(true);
  roster = defaultRoster();
  saveRoster();
  lineUp();
  action.focus();
});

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

function enterRace({name, slot}) {
  const path = [{time:0, distance:0}];
  let distance = 0;
  let finish = 0;
  while (distance < 1) {
    distance = Math.min(1, distance + exponential(1 / 32));
    finish += exponential(meanStepMs[roster.length]);
    path.push({time:finish, distance});
  }
  const phases = planIncidents(finish);
  const lane = document.createElement('li');
  lane.className = 'derby-lane';
  lane.innerHTML = '<div class="derby-runner"><button type="button" class="derby-name"></button><input class="derby-edit" aria-label="Snail name" maxlength="40" hidden><small class="derby-place"></small></div>' +
    '<div class="derby-track" aria-hidden="true"><i class="derby-trail"></i><i class="derby-snail"><span class="derby-effect"></span></i></div>';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'derby-delete';
  remove.hidden = true;
  remove.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 9v9m4-9v9"/></svg>';
  lane.append(remove);
  lane.style.setProperty('--sprite-row', slot * 25 + '%');
  lane.style.setProperty('--silk', colors[slot]);
  lane.querySelector('.derby-name').setAttribute('aria-label', 'Edit ' + name);
  lane.querySelector('.derby-name').textContent = name;
  return {name, slot, path, phases, phase:0, step:1, finish:phases.at(-1).end, lane,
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
  finishEdit();
  field = roster.map(enterRace);
  finishOrder = [...field].sort((a, b) => a.finish - b.finish);
  lanes.replaceChildren(...field.map(runner => runner.lane));
  action.textContent = 'Start race';
  action.hidden = false;
  skip.hidden = true;
  saved.hidden = !draft.loadSaved();
  sound.hidden = true;
  editHint.hidden = !field.length;
  action.disabled = !field.length;
  resetRoster.hidden = roster.length === names.length && roster.every(r => r.name === names[r.slot]);
  if (field.length) updateRace(-1);
  else {
    call.textContent = 'No snails at the starting line';
    clock.textContent = '0.0 s';
  }
}

export function openDerby(trigger) {
  opener = trigger;
  derby.showModal();
  if (field === null) lineUp();
  if (!action.hidden) action.focus({preventScroll:true});
}

function playMusic() {
  music.play().catch(() => {
    if (startTime !== null) sound.textContent = 'Play music';
  });
}

action.addEventListener('click', () => {
  if (startTime !== null || action.hidden || !field.length) return;
  finishEdit();
  resetRoster.hidden = editHint.hidden = true;
  for (const runner of field) {
    const label = runner.lane.querySelector('.derby-name');
    label.disabled = true;
    label.removeAttribute('aria-label');
  }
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
saved.addEventListener('click', () => { finishEdit(); draft.showSaved(); });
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

