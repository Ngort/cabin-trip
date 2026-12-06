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
  const heading = entry.querySelector('h3');
  const title = heading.textContent;
  heading.replaceChildren(accessibleCopy(title));
  Array.from(title).forEach((letter, col) => {
    const index = row * 7 + col;
    const scrap = document.createElement('span');
    scrap.setAttribute('aria-hidden', 'true');
    scrap.className = 'scrap stock-' + ((row + col * 5 + Math.floor(col / 3)) % 6);
    const style = scrap.style;
    style.setProperty('--cut', cuts[index % cuts.length]);
    style.setProperty('--tilt', ((index * 7 % 13) - 6) + 'deg');
    style.setProperty('--baseline', ((index * 3 % 7) - 3) * .023 + 'em');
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

function render() {
  frame = 0;
  const bed = desk.getBoundingClientRect();
  const readingY = (eyeLine ?? innerHeight * .55) - bed.top;
  const running = !reduced.matches && readingY < endOfPaper;
  desk.classList.toggle('press-running', running);
  pressed?.classList.remove('down');
  pressed = null;
  let printed = 0;
  let head = desk.clientWidth / 2;
  let bite = entries[0].top - 8;
  let strike = 0;
  for (const [i, item] of entries.entries()) {
    const end = entries[i + 1]?.top ?? endOfPaper;
    const units = item.scraps.length + item.glyphs.length;
    const progress = running ? Math.min(1, Math.max(0, (readingY - item.top) / (end - item.top))) : 1;
    const step = progress * units;
    const count = Math.max(0, Math.floor(step) - item.scraps.length);
    item.entry.classList.toggle('pending', progress === 0);
    item.entry.classList.toggle('assembling', progress > 0 && progress < 1);
    item.scraps.forEach((scrap, j) => { scrap.style.visibility = step >= j + 1 ? '' : 'hidden'; });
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
    bite = step < item.scraps.length ? item.top + (item.noteTop - item.top) * step / item.scraps.length : item.noteTop + g.bottom + 1;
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

// Pointing at a word sets the carriage there. Subsequent scrolling continues
// from that same position, including when the reader reverses direction.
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
  eyeLine = bed.top + item.top + (end - item.top) * step / (item.scraps.length + item.glyphs.length);
  schedule();
});
function onScroll() {
  const bed = desk.getBoundingClientRect();
  if (bed.bottom <= 0 || bed.top >= innerHeight) eyeLine = null;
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
