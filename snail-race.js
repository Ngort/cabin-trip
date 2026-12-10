import { bedroomDraft } from './bedroom-draft.js?v=10';

import { derbySounds } from './derby-sounds.js?v=7';
import { planField, phaseAt, positionAt } from './derby-course.js?v=5';

const derby = document.getElementById('snail-derby');
const lanes = derby.querySelector('.derby-lanes');
const call = derby.querySelector('.derby-call');
const clock = derby.querySelector('.derby-clock');
const action = derby.querySelector('.derby-go');
const skip = derby.querySelector('.derby-skip');
const choose = derby.querySelector('.derby-choose');
const saved = derby.querySelector('.derby-saved');
const music = derby.querySelector('.derby-music');
if (!music.src.startsWith('data:')) music.src = 'assets/final-countdown.mp3?v=5';

// The snore credit follows the mix loaded by this module on both race pages.
const snoreNote = document.querySelector('#derby-audio-credit a')?.nextSibling;
if (snoreNote?.nodeType === Node.TEXT_NODE) {
  snoreNote.data = snoreNote.data.replace(/Pitch raised [^.]+\./, 'Pitch raised sixteen semitones from the original.');
}

const sound = derby.querySelector('.derby-sound');
const effects = derbySounds();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const names = ['Selena', 'Rico', 'Juliardo', 'Tyler', 'Emily'];
const colors = ['#9d3f41', '#325c82', '#b3672f', '#326c55', '#795080'];
const resetRoster = derby.querySelector('.derby-reset');
const editHint = derby.querySelector('.derby-edit-hint');
const defaultRoster = () => names.map((name, slot) => ({name, slot}));
let roster = defaultRoster();
const places = ['1st', '2nd', '3rd', '4th', '5th'];
let field = null;
let finishOrder = [];
let startTime = null;
let elapsedAtPause = 0;
let frame = 0;
let reducedTimer = 0;
let opener;
const draft = bedroomDraft(derby, lineUp, names);
let editor = null;

function showRosterReset() {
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
    showRosterReset();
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
  lineUp();
  action.focus();
});

function enterRace({name, slot}, plan) {
  const lane = document.createElement('li');
  lane.className = 'derby-lane';
  lane.innerHTML = '<div class="derby-runner"><button type="button" class="derby-name"></button><input class="derby-edit" aria-label="Snail name" maxlength="40" hidden><small class="derby-place"></small></div>' +
    '<div class="derby-track" aria-hidden="true"><i class="derby-trail"></i><i class="derby-snail"><b class="derby-rank"></b><span class="derby-effect"></span></i></div>';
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
  return {...plan, name, slot, lane,
    track:lane.querySelector('.derby-track'), result:lane.querySelector('.derby-place'), effect:lane.querySelector('.derby-effect')};
}

function throwConfetti() {
  const layer = document.createElement('div');
  layer.className = 'derby-confetti';
  layer.setAttribute('aria-hidden', 'true');
  const course = lanes.parentNode;
  const width = course.clientWidth, height = course.clientHeight;
  for (let i = 0; i < 48; i++) {
    const piece = document.createElement('i');
    const left = i % 2 === 0;
    const x = (left ? 1 : -1) * width * (.05 + Math.random() * .85);
    const up = height * (.25 + Math.random() * .60);
    piece.style.background = colors[i % colors.length];
    piece.style.left = (left ? 2 : 98) + '%';
    piece.style.setProperty('--rise', -up + 'px');
    piece.style.setProperty('--reach', x * .62 + 'px');
    piece.style.setProperty('--land', x + 'px');
    piece.style.setProperty('--spin', (Math.random() - .5) * 690 + 'deg');
    piece.style.setProperty('--delay', Math.random() * 140 + 'ms');
    piece.style.setProperty('--scatter', (2 + Math.random() * 96) + '%');
    layer.append(piece);
  }
  course.append(layer);
  setTimeout(() => layer.remove(), 2000);
}

function cutoffTime() {
  return finishOrder[Math.max(0, finishOrder.length - 2)].finish;
}

function updateRace(elapsed) {
  const cutoff = cutoffTime();
  const time = Math.min(cutoff, Math.max(0, elapsed));
  const finished = time >= cutoff;
  let leader;
  let furthest = -1;
  for (const runner of field) {
    const done = time >= runner.finish;
    const phase = phaseAt(runner, time);
    const mode = done || finished || elapsed < 0 ? '' : phase.mode;
    if (runner.lane.dataset.effect !== mode) {
      runner.lane.dataset.effect = mode;
      runner.effect.textContent = {confused:'?', sleep:'Zzz', boost:'!'}[mode] || '';
      if (mode) runner.lane.setAttribute('aria-label', runner.name + ', ' + {confused:'confused',sleep:'sleeping',boost:'double speed'}[mode]);
      else runner.lane.removeAttribute('aria-label');
    }
    const position = positionAt(runner, time);
    runner.track.style.setProperty('--distance', position * 100 + '%');
    if ((done || finished) && !runner.result.textContent) {
      const place = finishOrder.indexOf(runner);
      runner.lane.querySelector('.derby-rank').textContent = places[place];
      runner.result.textContent = done ? (runner.finish / 1000).toFixed(2) + ' s' : 'On course';
      runner.lane.setAttribute('aria-label', runner.name + ', ' + places[place] + ', ' + runner.result.textContent);
      if (done) runner.lane.classList.add('derby-finished');
      if (place === 0) runner.lane.classList.add('derby-winner');
    }
    if (position > furthest) {
      furthest = position;
      leader = runner;
    }
  }
  const first = finishOrder[0];
  const stamp = (time / 1000).toFixed(1) + ' s';
  if (clock.textContent !== stamp) clock.textContent = stamp;
  let message = 'At the starting line…';
  if (time >= first.finish) message = first.name + ' wins!';
  else if (time > 2000) message = leader.name + ' leads.';
  else if (elapsed >= 0) message = 'They’re off!';
  if (call.textContent !== message) call.textContent = message;
  derby.classList.toggle('derby-running', elapsed >= 0 && !finished);
  if (finished) {
    startTime = null;
    effects.finish();
    music.pause();
    draft.record(finishOrder.map(({name, slot, finish}) => ({name, slot, finish:finish <= cutoff ? finish : null})));
    skip.hidden = sound.hidden = true;
    choose.hidden = false;
    throwConfetti();
    choose.focus({preventScroll:true});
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
  choose.hidden = true;
  derby.querySelector('.derby-confetti')?.remove();
  draft.showCourse();
  finishEdit();
  field = planField(roster.length).map((plan, i) => enterRace(roster[i], plan));
  finishOrder = [...field].sort((a, b) => a.finish - b.finish);
  lanes.replaceChildren(...field.map(runner => runner.lane));
  action.textContent = 'Start race';
  action.hidden = false;
  skip.hidden = true;
  saved.hidden = !draft.loadSaved();
  sound.hidden = true;
  editHint.hidden = !field.length;
  action.disabled = !field.length;
  showRosterReset();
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
  if (!choose.hidden && !choose.closest('[hidden]')) choose.focus({preventScroll:true});
  else if (!action.hidden) action.focus({preventScroll:true});
}

function playMusic() {
  music.play().catch(() => { /* The race can continue with effects alone. */ });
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
  sound.textContent = music.muted ? 'Unmute sound' : 'Mute sound';
  sound.hidden = false;
  effects.start(field, () => performance.now() - startTime, cutoffTime(), music.muted);
  playMusic();
  tick(performance.now());
});
skip.addEventListener('click', () => {
  if (startTime === null) return;
  stopTicker();
  effects.stop();
  updateRace(cutoffTime());
});
choose.addEventListener('click', () => draft.showSaved());
saved.addEventListener('click', () => { finishEdit(); draft.showSaved(); });
sound.addEventListener('click', () => {
  music.muted = !music.muted;
  if (!music.muted && music.paused) playMusic();
  effects.mute(music.muted);
  sound.textContent = music.muted ? 'Unmute sound' : 'Mute sound';
});
derby.querySelector('.derby-close').addEventListener('click', () => derby.close());
function pauseRace() {
  effects.stop();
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

