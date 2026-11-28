const stops = [...document.querySelectorAll('.stop')];
const prints = [...document.querySelectorAll('.map-print')];

const themeMeta = document.querySelector('meta[name=theme-color]');
const header = document.querySelector('header');
const atlas = document.querySelector('.atlas');
const mapObject = document.querySelector('#road-map');
const navLinks = [...document.querySelectorAll('nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
const house = document.querySelector('#amenities');
const eboracum = document.querySelector('#eboracum');
const readingRoom = eboracum.querySelector('.reading-room');
const table = eboracum.querySelector('.card-table');
const names = [...eboracum.querySelectorAll('.name-leaves span')];
const nameNote = eboracum.querySelector('.name-note');
const outingNote = eboracum.querySelector('.outing-note');
const packs = [...table.querySelectorAll('.deck-group')].map(group => ({
  group,
  cards: [...group.querySelectorAll('.deal')].map(element => ({
    element, body: element.querySelector('.card-body'), link: element.querySelector('.card-place a'),
    turn: element.querySelector('.card-turn'), shadow: element.querySelector('.card-shadow')
  }))
}));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width:680px)');
const readingMotion = matchMedia('(min-height:510px) and (prefers-reduced-motion:no-preference), (min-width:681px) and (min-height:360px) and (prefers-reduced-motion:no-preference)');
const clamp = value => Math.max(0, Math.min(1, value));
let road;
let geometry = {};
let queued = false;
let currentStop = -1;
let lastDeal = -1;
let lastProgress = -1;

function attachRoad() {
  let svg;
  try { svg = mapObject.contentDocument?.documentElement; } catch { return; }
  if (!svg?.matches('svg')) return;
  const path = svg.querySelector('#way');
  road = {
    path, ink: svg.querySelector('.ink-route'), dot: svg.querySelector('.traveller'),
    length: path.getTotalLength(), waypoints: svg.dataset.waypoints.split(',').map(Number),
    bounds: svg.viewBox.baseVal
  };
  road.ink.style.strokeDasharray = road.length + ' ' + road.length;
  lastProgress = -1;
  schedule();
}

function measure() {
  geometry = {
    stops: stops.map(stop => scrollY + stop.getBoundingClientRect().top + stop.offsetHeight * .25),
    sections: sections.map(section => scrollY + section.getBoundingClientRect().top),
    houseStart: scrollY + house.getBoundingClientRect().top - header.offsetHeight,
    readingStart: scrollY + eboracum.getBoundingClientRect().top - header.offsetHeight,
    readingRange: Math.max(1, eboracum.offsetHeight - readingRoom.offsetHeight),
    tableWidth: table.clientWidth,
    cardHeight: packs[0].cards[0].body.offsetHeight,
    // On a phone the letter is read in the space below the pinned atlas.
    sightline: small.matches ? (innerHeight + header.offsetHeight + atlas.offsetHeight) / 2 : innerHeight * .57
  };
  geometry.light = [geometry.sightline, ...geometry.stops, geometry.houseStart + geometry.sightline];
  lastDeal = -1;
  schedule();
}

function traceRoad(sightline) {
  const offsets = geometry.stops;
  let segment = 0;
  while (segment < offsets.length - 2 && sightline > offsets[segment + 1]) segment++;
  const reached = Math.max(0, offsets.filter(offset => offset <= sightline + 1).length - 1);
  if (currentStop !== reached) {
    currentStop = reached;
    prints.forEach((print, index) => {
      print.classList.toggle('pinned', index <= reached);
      print.setAttribute('aria-hidden', index !== reached ? 'true' : 'false');
    });
  }
  if (!road) return;
  const fraction = clamp((sightline - offsets[segment]) / (offsets[segment + 1] - offsets[segment]));
  const progress = road.waypoints[segment] + fraction * (road.waypoints[segment + 1] - road.waypoints[segment]);
  if (progress === lastProgress) return;
  lastProgress = progress;
  const point = road.path.getPointAtLength(progress * road.length);
  road.ink.style.strokeDashoffset = (1 - progress) * road.length;
  road.dot.setAttribute('cx', point.x);
  road.dot.setAttribute('cy', point.y);
  mapObject.style.transformOrigin = (100 * point.x / road.bounds.width) + '% ' + (100 * point.y / road.bounds.height) + '%';
}

// Smoothstep keeps each part of the deal reversible at any scroll position.
function interval(t, start, end) {
  const x = clamp((t - start) / (end - start));
  return x * x * (3 - 2 * x);
}

function drawCards() {
  if (!readingMotion.matches) return;
  const progress = clamp((scrollY - geometry.readingStart) / geometry.readingRange);
  if (progress === lastDeal) return;
  lastDeal = progress;

  const prefix = interval(progress, .012, .05);
  const translation = interval(progress, .066, .112);
  const weights = [1 - prefix, prefix * (1 - translation), translation];
  names.forEach((name, index) => {
    name.style.opacity = weights[index];
    name.style.transform = 'translateY(' + ((1 - weights[index]) * (index === 0 ? -7 : 7)) + 'px)';
  });
  const intro = interval(progress, .117, .15);
  nameNote.style.opacity = 1 - intro;
  outingNote.style.opacity = intro;

  // Clear the completed Nature reading, then slide the second pack onto
  // the same table. Each phase has a brief resting position at either end.
  const clear = interval(progress, .505, .575);
  const enter = interval(progress, .565, .615);
  packs[0].group.style.transform = 'translateX(' + (-105 * clear) + '%)';
  packs[0].group.style.opacity = 1 - clear;
  packs[1].group.style.transform = 'translateX(' + (42 * (1 - enter)) + '%)';
  packs[1].group.style.opacity = enter;
  drawPack(packs[0].cards, clamp((progress - .15) / .348), clear === 0);
  drawPack(packs[1].cards, clamp((progress - .62) / .345), enter === 1);
}

function drawPack(cards, progress, packVisible) {
  const time = progress * cards.length;
  const spread = geometry.tableWidth * (small.matches ? .46 : .413);
  cards.forEach(({element, body, turn, shadow, link}, index) => {
    const t = clamp((time - index) / .87);
    // Only the exposed card on the reading pile can receive focus or a tap.
    const readable = packVisible && t >= .83 && (index === cards.length - 1 || time < index + 1.52);
    link.tabIndex = readable ? 0 : -1;
    const slip = interval(t, 0, .18);
    const sweep = interval(t, .10, .79);
    const flip = interval(t, .32, .83);
    const land = interval(t, .76, .98);
    const lift = Math.sin(Math.PI * interval(t, .05, .97));
    const follow = Math.sin(Math.PI * interval(t, .80, 1));
    const edge = index - 1;
    // Let the next face-down card follow a few millimetres before it slips back.
    const friction = index > 0 ? Math.sin(Math.PI * interval(time - index + 1, 0, .23)) : 0;
    const x = spread * (.13 * slip + .87 * sweep) + edge * 4 * land + friction * 2;
    const y = -(cards.length - index) * 2 * (1 - slip) - lift * geometry.cardHeight * .105 + edge * 4 * land + follow * 2;
    const roll = -5 * (1 - sweep) - 6 * slip * (1 - sweep) + edge * 3.1 * land + follow * 1.2;
    const scale = 1 + lift * .065 - (small.matches ? .24 * (1 - sweep) : 0);
    element.style.zIndex = t > .20 ? cards.length + index + 1 : cards.length - index;
    body.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + roll + 'deg) scale(' + scale + ')';
    turn.style.transform = 'rotateX(' + (-12 * lift + 3 * follow) + 'deg) rotateY(' + (-180 * flip) + 'deg)';
    element.style.setProperty('--sheen', Math.sin(Math.PI * flip) * .77);
    shadow.style.transform = 'translate(' + (x + 2 + 11 * lift) + 'px,' + (y + 4 + 27 * lift) + 'px) rotate(' + roll + 'deg) scaleX(' + (.94 - .24 * Math.sin(Math.PI * flip)) + ')';
    shadow.style.opacity = .27 + lift * .18;
    shadow.style.filter = 'blur(' + (2 + lift * 8) + 'px)';
  });
}

function draw() {
  queued = false;
  const y = scrollY + geometry.sightline;
  shadePage(y);
  traceRoad(y);
  drawCards();
  stops.forEach((stop, index) => stop.classList.toggle('future', y < geometry.stops[index] - innerHeight * .16));
  const active = geometry.sections.filter(top => top <= scrollY + header.offsetHeight + 65).length - 1;
  navLinks.forEach((link, index) => {
    if (index === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(draw);
}

// These colors are anchored to places in the letter, so the light follows the drive
// even when a definition wraps or the device changes orientation.
const lightColors = [
  [246, 245, 236], // daylight on linen
  [217, 215, 193], // Cambridge
  [191, 165, 144], // supper
  [115, 111, 116], // the hills at dusk
  [52, 55, 54],    // arriving after dark
  [45, 36, 31]     // the hearth
];
let lastLight = '';
function shadePage(sightline) {
  const anchors = geometry.light;
  let index = 0;
  while (index < anchors.length - 2 && sightline > anchors[index + 1]) index++;
  const fraction = clamp((sightline - anchors[index]) / Math.max(1, anchors[index + 1] - anchors[index]));
  const rgb = lightColors[index].map((a, channel) => Math.round(a + fraction * (lightColors[index + 1][channel] - a)));
  const color = 'rgb(' + rgb.join(',') + ')';
  if (color === lastLight) return;
  lastLight = color;
  document.documentElement.style.setProperty('--ambient', color);
  document.documentElement.classList.toggle('lamplit', rgb[1] < 119);
  themeMeta.content = color;
}

document.documentElement.classList.add('js');
measure();
mapObject.addEventListener('load', attachRoad);
attachRoad();
addEventListener('scroll', schedule, {passive:true});
addEventListener('resize', measure);
new ResizeObserver(measure).observe(document.body);
document.fonts.ready.then(measure);
readingMotion.addEventListener('change', () => {
  if (!readingMotion.matches) {
    [...names, nameNote, outingNote].forEach(el => {
      el.style.removeProperty('opacity');
      el.style.removeProperty('transform');
    });
    for (const {group, cards} of packs) {
      group.style.removeProperty('transform');
      group.style.removeProperty('opacity');
      for (const {element, body, turn, link} of cards) {
        link.removeAttribute('tabindex');
        element.style.removeProperty('z-index');
        body.style.removeProperty('transform');
        turn.style.removeProperty('transform');
      }
    }
  }
  measure();
});

const paperObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('unfolded');
    paperObserver.unobserve(entry.target);
  }
}, {threshold:.16});
document.querySelectorAll('.letter,.gloss,.definition,.agenda-leaf,.packing-page').forEach(page => paperObserver.observe(page));

const pinsObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('settled');
    pinsObserver.unobserve(entry.target);
  }
}, {threshold:.22});
house.querySelectorAll('.wall-print').forEach(photo => pinsObserver.observe(photo));

for (const box of document.querySelectorAll('.inventory input')) {
  const key = 'cabin-trip-2026:packed:' + box.nextElementSibling.textContent;
  try {
    box.checked = localStorage.getItem(key) === 'yes';
    box.addEventListener('change', () => {
      try { localStorage.setItem(key, box.checked ? 'yes' : 'no'); } catch { /* Optional browser storage. */ }
    });
  } catch { /* The checklist remains usable without persistence. */ }
}

// Individual letters retain their layout space while ink appears. Screen readers
// receive the complete note once, and reduced-motion readers see it immediately.
const typeObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const note = entry.target;
    typeObserver.unobserve(note);
    if (reduced.matches) continue;
    const content = note.textContent;
    const reading = document.createElement('span');
    reading.className = 'sr-only';
    reading.textContent = content;
    const ink = document.createElement('span');
    ink.setAttribute('aria-hidden', 'true');
    for (const [index, character] of Array.from(content).entries()) {
      const letter = document.createElement('span');
      letter.className = 'type-strike';
      letter.style.animationDelay = (index * 29) + 'ms';
      letter.textContent = character;
      ink.append(letter);
    }
    note.replaceChildren(reading, ink);
  }
}, {threshold:.6});
document.querySelectorAll('[data-type]').forEach(note => typeObserver.observe(note));
