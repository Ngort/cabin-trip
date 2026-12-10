import { openDerby } from './snail-race.js?v=13';

// A scrap keeps its cut and its final registration when the reader returns to the page.
const section = document.querySelector('#agenda');
const desk = section.querySelector('.agenda-desk');
const sheet = desk.querySelector('.agenda-leaf');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const cuts = [
  'polygon(1% 4%, 94% 0, 100% 93%, 5% 100%)',
  'polygon(4% 0, 100% 6%, 96% 96%, 0 100%, 2% 47%)',
  'polygon(0 8%, 84% 0, 99% 5%, 97% 100%, 1% 95%)',
  'polygon(0 1%, 95% 4%, 100% 80%, 92% 98%, 3% 100%)'
];
function accessibleCopy(text) {
  const copy = document.createElement('span');
  copy.className = 'sr-only';
  copy.textContent = text;
  return copy;
}
const entries = Array.from(section.querySelectorAll('.agenda-entry'), (entry, row) => {
  entry.classList.add('pending');
  const heading = entry.querySelector('h3');
  const title = heading.textContent;
  heading.replaceChildren(accessibleCopy(title));
  Array.from(title).forEach((letter, col) => {
    const index = row * 7 + col;
    const opensDerby = letter === heading.dataset.raceLetter;
    const scrap = document.createElement(opensDerby ? 'button' : 'span');
    if (opensDerby) {
      heading.setAttribute('aria-label', title);
      scrap.type = 'button';
      scrap.setAttribute('aria-label', 'Open the snail derby');
      scrap.setAttribute('aria-haspopup', 'dialog');
      scrap.setAttribute('aria-controls', 'snail-derby');
      scrap.addEventListener('click', () => openDerby(scrap));
    } else {
      scrap.setAttribute('aria-hidden', 'true');
    }
    scrap.className = 'scrap stock-' + ((row + col * 5 + Math.floor(col / 3)) % 6);
    const style = scrap.style;
    style.setProperty('--cut', cuts[index % cuts.length]);
    style.setProperty('--tilt', ((index * 7 % 13) - 6) + 'deg');
    style.setProperty('--baseline', ((index * 3 % 7) - 3) * .023 + 'em');
    style.setProperty('--from-x', (col % 2 ? .5 : -.7) + 'em');
    style.setProperty('--from-angle', (col % 2 ? 21 : -24) + 'deg');
    style.setProperty('--delay', (col * 48 + index % 3 * 13) + 'ms');
    const clipping = document.createElement('i');
    clipping.textContent = letter;
    scrap.append(clipping);
    heading.append(scrap);
  });
  const note = entry.querySelector('p');
  return {entry, heading, scraps:[...heading.querySelectorAll('.scrap')], note, text:note.textContent, title};
});

// Each heading and line of type occupies a measured stretch of native page scroll.
const range = document.createRange();
const model = desk.querySelector('.portable-model');
const slug = desk.querySelector('.slug');
const keys = new Map();
let modelRoot, basket, pressed;
let eyeLine = null;
let frame = 0;
let endOfPaper = 0;
let writtenThrough = 0; // Entry index plus the fraction of that entry already printed.
let returningFromBelow = false;
let lastScroll = scrollY;

function connectKeys() {
  try { modelRoot = model.contentDocument?.querySelector('svg'); } catch { return; }
  keys.clear();
  basket = modelRoot?.querySelector('#basket-action');
  for (const key of modelRoot?.querySelectorAll('[data-key]') || []) keys.set(key.dataset.key, key);
  schedule();
}
function measure() {
  const bed = desk.getBoundingClientRect();
  for (const item of entries) {
    item.top = item.heading.getBoundingClientRect().top - bed.top;
    const box = item.note.getBoundingClientRect();
    item.glyphs = Array.from({length:item.text.length}, (_, i) => {
      range.setStart(item.note.firstChild, i);
      range.setEnd(item.note.firstChild, i + 1);
      const g = range.getBoundingClientRect();
      return {x:g.left - box.left, right:g.right - box.left, y:g.top - box.top, bottom:g.bottom - box.top};
    });
    item.noteTop = box.top - bed.top;
    item.noteLeft = box.left - bed.left;
  }
  endOfPaper = sheet.offsetHeight;
  schedule();
}

function resetOutsideAgenda() {
  const bounds = section.getBoundingClientRect();
  if (bounds.bottom > 0 && bounds.top < innerHeight) return false;
  writtenThrough = 0;
  eyeLine = null;
  returningFromBelow = bounds.bottom <= 0;
  return true;
}

function render() {
  frame = 0;
  if (!resetOutsideAgenda() && !returningFromBelow) {
    const readingY = (eyeLine ?? innerHeight * .76) - desk.getBoundingClientRect().top;
    const i = entries.findLastIndex(item => item.top <= readingY);
    if (i >= 0) {
      const start = entries[i].top;
      const end = entries[i + 1]?.top ?? endOfPaper;
      const requested = i + Math.min(1, (readingY - start) / (end - start));
      // Keep the ink even if the reader scrolls back, points earlier, or resizes.
      writtenThrough = Math.max(writtenThrough, requested);
    }
  }
  const running = !reduced.matches && writtenThrough < entries.length;
  desk.classList.toggle('press-running', running);
  pressed?.classList.remove('down');
  pressed = null;
  let printed = 0;
  let head = desk.clientWidth / 2;
  let bite = entries[0].top - 8;
  let strike = 0;
  for (const [i, item] of entries.entries()) {
    const units = item.scraps.length + item.glyphs.length;
    const progress = running ? Math.min(1, Math.max(0, writtenThrough - i)) : 1;
    const step = progress * units;
    const count = Math.max(0, Math.floor(step) - item.scraps.length);
    item.entry.classList.toggle('pending', progress === 0);
    item.entry.classList.toggle('assembling', progress > 0 && progress < 1);
    printed += count;
    if (!running || progress === 0) continue;
    if (progress === 1) {
      const last = item.glyphs[item.glyphs.length - 1];
      bite = item.noteTop + last.bottom + 1;
      head = item.noteLeft + last.right;
      continue;
    }
    const g = item.glyphs[Math.max(0, count - 1)];
    const x = count ? g.right + .5 : 0;
    item.note.style.setProperty('--ink-x', x + 'px');
    item.note.style.setProperty('--line-top', g.y + 'px');
    item.note.style.setProperty('--line-bottom', (g.bottom + 1) + 'px');
    // Expose the full heading while its clippings land, even if scrolling pauses.
    bite = step < item.scraps.length ? item.noteTop : item.noteTop + g.bottom + 1;
    head = item.noteLeft + (count ? (g.x + g.right) / 2 : g.x);
    if (count && item.text[count - 1] !== ' ') {
      strike = Math.sin(Math.PI * (step % 1));
      pressed = keys.get(item.text[count - 1].toUpperCase());
      if (strike > .25) pressed?.classList.add('down');
    }
  }
  desk.style.setProperty('--bite', bite + 'px');
  desk.style.setProperty('--head', head + 'px');
  modelRoot?.style.setProperty('--spool-turn', (printed * 2) + 'deg');
  slug.style.transform = 'scaleY(' + (.35 + .65 * strike) + ')';
  if (basket) basket.style.transform = 'translate(' + (-4 * strike) + 'px,' + (-14 * strike) + 'px)';
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(render);
}

// Pointing ahead can advance the carriage. Earlier words stay available to read.
desk.addEventListener('pointermove', event => {
  if (reduced.matches || event.pointerType === 'touch' || !entries[0].glyphs) return;
  const bed = desk.getBoundingClientRect();
  const y = event.clientY - bed.top;
  const i = entries.findLastIndex(item => item.top <= y);
  if (i < 0 || y > endOfPaper) return;
  const item = entries[i];
  const end = entries[i + 1]?.top ?? endOfPaper;
  const x = event.clientX - bed.left - item.noteLeft;
  const lineY = y - item.noteTop;
  let step;
  if (lineY < 0) {
    step = item.scraps.filter(scrap => scrap.getBoundingClientRect().left < event.clientX).length;
  } else {
    let nearest = 0, distance = Infinity;
    for (const [index, g] of item.glyphs.entries()) {
      const dy = Math.max(g.y - lineY, lineY - g.bottom, 0);
      const dx = Math.max(g.x - x, x - g.right, 0);
      const candidate = dy * 10000 + dx;
      if (candidate < distance) { nearest = index; distance = candidate; }
    }
    step = item.scraps.length + nearest + 1;
  }
  returningFromBelow = false;
  eyeLine = bed.top + item.top + (end - item.top) * step / (item.scraps.length + item.glyphs.length);
  schedule();
});
function onScroll() {
  const delta = scrollY - lastScroll;
  lastScroll = scrollY;
  if (!resetOutsideAgenda() && returningFromBelow && delta > 0) {
    // Start the new sheet on the first forward gesture after coming back from below.
    const firstLine = desk.getBoundingClientRect().top + entries[0].top;
    eyeLine = Math.min(innerHeight * .76, firstLine + delta);
    returningFromBelow = false;
  }
  schedule();
}
model.addEventListener('load', connectKeys);
connectKeys();
measure();
new ResizeObserver(measure).observe(sheet);
document.fonts.ready.then(measure);
addEventListener('resize', () => { eyeLine = null; measure(); });
addEventListener('scroll', onScroll, {passive:true});
reduced.addEventListener('change', measure);
