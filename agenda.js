// A scrap keeps its cut and its final registration when the reader returns to the page.
const section = document.querySelector('#agenda');
const machine = section.querySelector('.portable');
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
  const text = note.textContent;
  const ink = document.createElement('span');
  ink.className = 'ink-copy';
  ink.setAttribute('aria-hidden', 'true');
  const struck = document.createTextNode('');
  const tail = document.createElement('span');
  tail.className = 'ink-tail';
  ink.append(struck, tail);
  note.replaceChildren(accessibleCopy(text), ink);
  return {entry, text, struck, tail, title, done:false, inView:false};
});

const ns = 'http://www.w3.org/2000/svg';
function svg(tag, attrs) {
  const element = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  return element;
}
const keys = new Map([[' ', machine.querySelector('.space-key')]]);
const board = machine.querySelector('.machine-keys');
['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM,.'].forEach((row, line) => {
  const y = 138 + line * 15;
  Array.from(row).forEach((label, col) => {
    const x = 160 + (col - (row.length - 1) / 2) * 20 + line * 2;
    const key = svg('g', {class:'key'});
    key.append(svg('ellipse', {cx:x, cy:y + 2, rx:7.9, ry:5.7, fill:'#182820'}));
    key.append(svg('ellipse', {cx:x, cy:y, rx:7.6, ry:5.3, fill:'#e8dfc3', stroke:'#929382'}));
    const face = svg('text', {x, y:y+2.3, 'text-anchor':'middle', 'font-family':'monospace', 'font-size':6.8, fill:'#34463d'});
    face.textContent = label;
    key.append(face);
    board.append(key);
    keys.set(label.toLowerCase(), key);
  });
});
const carriage = machine.querySelector('.carriage');
const bar = machine.querySelector('.typebar');
const line = machine.querySelector('.platen-line');
const formerLine = machine.querySelector('.former-line');
let active, timer, pressed, stroke, column = 0;
function liftKey() {
  pressed?.classList.remove('down');
  pressed = null;
  stroke?.cancel();
}
function typeCharacter(letter) {
  liftKey();
  pressed = keys.get(letter.toLowerCase()) || keys.get('.');
  pressed.classList.add('down');
  stroke = bar.animate([
    {transform:'scaleY(.28) skewX(-14deg)'}, {transform:'scaleY(1)'}, {transform:'scaleY(.28) skewX(-14deg)'}
  ], {duration:32});
  line.textContent += letter;
  column++;
  carriage.setAttribute('transform', 'translate(' + (40 - 3 * column) + ' 0)');
}
function returnCarriage() {
  formerLine.textContent = line.textContent;
  line.textContent = '';
  column = 0;
  carriage.setAttribute('transform', 'translate(40 0)');
}
function complete(item) {
  item.struck.data = item.text;
  item.tail.textContent = '';
  item.entry.classList.remove('waiting','striking','assembling');
  item.done = true;
  if (active === item) {
    clearTimeout(timer);
    liftKey();
    active = null;
  }
}
function runNext() {
  if (active || reduced.matches) return;
  const item = entries.find(item => item.inView && !item.done);
  if (!item) return;
  active = item;
  item.entry.classList.replace('waiting','striking');
  line.textContent = formerLine.textContent = '';
  returnCarriage();
  let index = 0;
  function tick() {
    if (index === item.text.length) {
      complete(item);
      runNext();
      return;
    }
    if (column === 19) {
      liftKey();
      returnCarriage();
      timer = setTimeout(tick, 78);
      return;
    }
    const letter = item.text[index++];
    typeCharacter(letter);
    item.struck.data = item.text.slice(0, index);
    item.tail.textContent = item.text.slice(index);
    timer = setTimeout(tick, /[.,?!]/.test(letter) ? 87 : 24 + index % 4 * 3);
  }
  const titleLanded = item.assemblyStart + 390 + item.title.length * 48;
  timer = setTimeout(tick, Math.max(0, titleLanded - performance.now()));
}
const observer = new IntersectionObserver(changes => {
  for (const change of changes) {
    const item = entries.find(item => item.entry === change.target);
    item.inView = change.isIntersecting;
    if (item.inView && !item.done && item.assemblyStart === undefined) {
      item.assemblyStart = performance.now();
      item.entry.classList.add('assembling');
    }
    if (!item.inView && active === item) complete(item);
  }
  runNext();
}, {rootMargin:'-18% 0px -12% 0px'});
for (const item of entries) {
  if (reduced.matches) complete(item);
  else {
    item.tail.textContent = item.text;
    item.entry.classList.add('waiting');
    observer.observe(item.entry);
  }
}
reduced.addEventListener('change', () => {
  if (reduced.matches) {
    observer.disconnect();
    entries.forEach(complete);
  }
});
