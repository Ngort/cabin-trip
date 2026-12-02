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
function connectKeys() {
  for (const key of model.contentDocument?.querySelectorAll('[data-key]') || []) {
    keyByLetter.set(key.dataset.key, key);
  }
}
model.addEventListener('load', connectKeys);
connectKeys();
const slug = desk.querySelector('.slug');
let row = 0, count = 0, phase = 'waiting', timer = 0;
let stroke, paperFeed, pressed, lastLine, spoolTurn = 0;
function rest() {
  pressed?.classList.remove('down');
  stroke?.cancel();
}
function position(bite, x) {
  desk.style.setProperty('--bite', bite + 'px');
  desk.style.setProperty('--head', x + 'px');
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
  desk.classList.remove('press-running','press-feeding');
  desk.style.removeProperty('--head');
}
function reset() {
  clearTimeout(timer);
  rest();
  paperFeed?.cancel();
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
    const insert = item.entry.nextElementSibling;
    if (insert?.classList.contains('gloss')) {
      position(insert.offsetTop + insert.offsetHeight + 8, item.left);
      feed(16);
    }
    rest();
    row++;
    phase = 'waiting';
    checkPosition();
    return;
  }
  const glyph = item.glyphs[count];
  if (lastLine !== null && Math.abs(glyph.top-lastLine) > 2) {
    lastLine = glyph.top;
    model.contentDocument?.getElementById('return-lever')?.animate(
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
  model.contentDocument?.documentElement.style.setProperty('--spool-turn', spoolTurn + 'deg');
  pressed = keyByLetter.get(char.toUpperCase());
  pressed?.classList.add('down');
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
  if (reduced.matches) return;
  const top = section.getBoundingClientRect().top;
  if (top >= innerHeight) {
    if (row || phase !== 'waiting') reset();
    return;
  }
  if (phase === 'finished') return;
  // On a fast jump, leave the passed material readable and resume at the visible entry.
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header'));
  while (row < entries.length && entries[row].entry.getBoundingClientRect().bottom < header) {
    clearTimeout(timer);
    rest();
    markDone(entries[row++]);
    phase = 'waiting';
  }
  if (row === entries.length) {
    finish();
    return;
  }
  if (phase === 'waiting' && entries[row].entry.getBoundingClientRect().top < innerHeight * .86) {
    assemble(entries[row]);
  }
}
function syncMotion() {
  if (reduced.matches) finish();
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
