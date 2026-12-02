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
    style.setProperty('--from-x', (col % 2 ? .5 : -.7) + 'em');
    style.setProperty('--from-angle', (col % 2 ? 21 : -24) + 'deg');
    style.setProperty('--delay', (col * 48 + index % 3 * 13) + 'ms');
    const clipping = document.createElement('i');
    clipping.textContent = letter;
    scrap.append(clipping);
    heading.append(scrap);
  });
  const note = entry.querySelector('p');
  return {entry, note, text:note.textContent, title};
});

// Measure the real printed glyphs so the guide strikes the same line the reader sees.
const range = document.createRange();
function measure() {
  section.style.setProperty('--rise-position', entries[1].entry.offsetTop + 'px');
  const paper = sheet.getBoundingClientRect();
  const bed = desk.getBoundingClientRect();
  for (const item of entries) {
    const note = item.note.getBoundingClientRect();
    item.start = note.top - paper.top;
    item.left = note.left - bed.left;
    item.glyphs = Array.from({length:item.text.length}, (_, index) => {
      range.setStart(item.note.firstChild, index);
      range.setEnd(item.note.firstChild, index + 1);
      const glyph = range.getBoundingClientRect();
      return {left:glyph.left-note.left, right:glyph.right-note.left,
        top:glyph.top-note.top, bottom:glyph.bottom-note.top};
    });
  }
}

const model = desk.querySelector('.portable-model');
const keyByLetter = new Map();
let modelRoot, basket;
function connectKeys() {
  try { modelRoot = model.contentDocument?.querySelector('svg'); } catch { return; }
  basket = modelRoot?.querySelector('#basket-action');
  for (const key of modelRoot?.querySelectorAll('[data-key]') || []) {
    keyByLetter.set(key.dataset.key, key);
  }
}
model.addEventListener('load', connectKeys);
connectKeys();
const slug = desk.querySelector('.slug');
let row = 0, count = 0, phase = 'waiting', timer = 0;
let stroke, paperFeed, pressed, lastLine, spoolTurn = 0;
let biteAt = 0, following = false, previousScroll = scrollY;
const machine = desk.querySelector('.press-body');
function scrollLimit() {
  const bed = desk.getBoundingClientRect();
  // The first two letter rows sit above the viewport edge. The rest of the
  // keyboard is painted immediately below it at its ordinary document size.
  return Math.max(0, bed.top + scrollY + biteAt - bed.width * .031 + machine.offsetHeight * .68 - innerHeight);
}
function followPaper() {
  if (!following || reduced.matches || document.hidden) return;
  const limit = scrollLimit();
  if (Math.abs(scrollY - limit) > 1) window.scrollTo({top:limit, behavior:'instant'});
  previousScroll = scrollY;
}
function rest() {
  pressed?.classList.remove('down');
  stroke?.cancel();
}
function position(bite, x) {
  const advanced = biteAt !== bite;
  biteAt = bite;
  desk.style.setProperty('--bite', bite + 'px');
  desk.style.setProperty('--head', x + 'px');
  if (advanced) followPaper();
}
function align(item, index) {
  const glyph = item.glyphs[Math.max(0,index - 1)];
  const x = index ? glyph.right : glyph.left;
  item.note.style.setProperty('--ink-x', (x + (index ? .5 : 0)) + 'px');
  item.note.style.setProperty('--line-top', glyph.top + 'px');
  item.note.style.setProperty('--line-bottom', (glyph.bottom + 1) + 'px');
  position(item.start + glyph.bottom + 1, item.left + (index ? (glyph.left + glyph.right) / 2 : x));
}
function feed(amount) {
  desk.classList.add('press-feeding');
  paperFeed?.cancel();
  paperFeed = sheet.animate([{transform:'translateY(' + amount + 'px)'},{transform:'none'}],
    {duration:135, easing:'cubic-bezier(.2,.7,.35,1)'});
}
function markDone(item) {
  item.entry.classList.remove('pending','assembling');
}
function finish() {
  clearTimeout(timer);
  rest();
  paperFeed?.cancel();
  entries.forEach(markDone);
  row = entries.length;
  phase = 'finished';
  following = false;
  desk.classList.remove('press-running','press-feeding');
  desk.style.removeProperty('--head');
}
function reset() {
  clearTimeout(timer);
  rest();
  paperFeed?.cancel();
  following = false;
  row = count = 0;
  phase = 'waiting';
  lastLine = null;
  for (const item of entries) {
    item.entry.classList.remove('assembling');
    item.entry.classList.add('pending');
    item.note.removeAttribute('style');
  }
  desk.classList.remove('press-feeding');
  desk.classList.add('press-running');
  position(entries[0].entry.offsetTop - 8, entries[0].left);
}
function typeNext() {
  const item = entries[row];
  phase = 'typing';
  desk.classList.remove('press-feeding');
  if (count === item.text.length) {
    markDone(item);
    rest();
    row++;
    phase = 'waiting';
    checkPosition();
    return;
  }
  const glyph = item.glyphs[count];
  if (lastLine !== null && Math.abs(glyph.top-lastLine) > 2) {
    lastLine = glyph.top;
    modelRoot?.querySelector('#return-lever')?.animate(
      [{transform:'translateY(0)'}, {transform:'translateY(5px)'}, {transform:'translateY(0)'}],
      {duration:145}
    );
    position(item.start + glyph.bottom + 1, item.left + glyph.left);
    feed(Math.min(20, glyph.bottom-glyph.top));
    timer = setTimeout(typeNext, 145);
    return;
  }
  lastLine = glyph.top;
  const char = item.text[count++];
  align(item, count);
  rest();
  spoolTurn = (spoolTurn + 2) % 360;
  modelRoot?.style.setProperty('--spool-turn', spoolTurn + 'deg');
  pressed = keyByLetter.get(char.toUpperCase());
  pressed?.classList.add('down');
  if (char !== ' ') basket?.animate([
    {transform:'none'}, {transform:'translate(-4px,-14px) skewX(2deg)'}, {transform:'none'}
  ], {duration:54});
  if (char !== ' ') stroke = slug.animate([
    {transform:'scaleY(.35)'},{transform:'scaleY(1)'},{transform:'scaleY(.35)'}
  ], {duration:46});
  timer = setTimeout(typeNext, /[.,?!]/.test(char) ? 90 : 27 + count % 3 * 4);
}
function assemble(item) {
  count = 0;
  lastLine = null;
  phase = 'assembling';
  align(item, 0);
  feed(16);
  item.entry.classList.replace('pending','assembling');
  timer = setTimeout(typeNext, 405 + item.title.length * 48);
}
function checkPosition() {
  if (reduced.matches || document.hidden) return;
  const top = section.getBoundingClientRect().top;
  if (top >= innerHeight) {
    if (row || phase !== 'waiting') reset();
    return;
  }
  if (phase === 'finished') return;
  if (scrollY < previousScroll - 2) following = false;
  previousScroll = scrollY;
  if (scrollY >= scrollLimit() - 1) {
    following = true;
    followPaper();
  }
  if (row === entries.length) {
    finish();
    return;
  }
  if (phase === 'waiting' && (following || entries[row].entry.getBoundingClientRect().top < innerHeight * .86)) {
    assemble(entries[row]);
  }
}
function destinationAfterAgenda(hash) {
  const target = document.getElementById(hash.slice(1));
  return target && !section.contains(target) && (section.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
}
function syncMotion() {
  if (reduced.matches || destinationAfterAgenda(location.hash) || section.getBoundingClientRect().bottom < 0) finish();
  else {
    measure();
    reset();
    checkPosition();
  }
}
let frame = 0;
function onScroll() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; checkPosition(); });
}
function reflow() {
  if (reduced.matches) return;
  paperFeed?.cancel();
  measure();
  if (phase === 'typing' || phase === 'assembling') align(entries[row], count);
  else if (phase === 'waiting' && !row) position(entries[0].entry.offsetTop - 8, entries[0].left);
  else if (phase === 'waiting') align(entries[row-1], entries[row-1].text.length);
  checkPosition();
}
syncMotion();
new ResizeObserver(reflow).observe(sheet);
document.fonts.ready.then(reflow);
addEventListener('scroll', onScroll, {passive:true});
addEventListener('resize', onScroll);
reduced.addEventListener('change', syncMotion);

// A return through the navigation, including a second click on the same fragment,
// starts a new pass even when the previous sheet was left fully typed.
function replayAtAgenda() {
  if (reduced.matches || document.hidden) return;
  reset();
  requestAnimationFrame(checkPosition);
}
document.querySelector('nav a[href="#agenda"]').addEventListener('click', replayAtAgenda);
addEventListener('hashchange', () => { if (location.hash === '#agenda') replayAtAgenda(); });
document.addEventListener('visibilitychange', () => {
  if (reduced.matches) return;
  if (document.hidden) clearTimeout(timer);
  else if (phase === 'assembling' || phase === 'typing') {
    checkPosition();
    if (phase === 'typing' || phase === 'assembling') {
      clearTimeout(timer);
      timer = setTimeout(typeNext, phase === 'assembling' ? 405 : 0);
    }
  } else checkPosition();
});

// Native fragment navigation remains available throughout the sequence.
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && destinationAfterAgenda(link.hash)) finish();
});
addEventListener('hashchange', () => { if (destinationAfterAgenda(location.hash)) finish(); });

// Stop a wheel gesture at the moving paper edge, before the browser can paint
// the next section. Upward gestures and ordinary scrolling elsewhere stay native.
addEventListener('wheel', event => {
  if (reduced.matches || phase === 'finished' || event.ctrlKey || !event.deltaY) return;
  if (event.deltaY < 0) { following = false; return; }
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
  if (scrollY + delta < scrollLimit()) return;
  event.preventDefault();
  following = true;
  followPaper();
  checkPosition();
}, {passive:false});
