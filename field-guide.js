const stops = [...document.querySelectorAll('.stop')];
const prints = [...document.querySelectorAll('.map-print')];

const themeMeta = document.querySelector('meta[name=theme-color]');
const header = document.querySelector('header');
const cover = document.querySelector('.cover');
const letterTrack = document.querySelector('.letter-track');
const atlas = document.querySelector('.atlas');
const mapObject = document.querySelector('#road-map');
const navLinks = [...document.querySelectorAll('nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
const house = document.querySelector('#amenities');
const eboracum = document.querySelector('#novum-eboracum');
const readingRoom = eboracum.querySelector('.reading-room');
const table = eboracum.querySelector('.card-table');
const outingCards = [...table.querySelectorAll('.deal')].map(element => {
  const button = element.querySelector('.card-body');
  return {
    element, button, turn: button.querySelector('.card-turn'),
    shadow: element.querySelector('.card-shadow'),
    note: document.getElementById(button.getAttribute('aria-controls'))
  };
});
let latestCard = -1;
let pinnedCard = -1;
let hoverCard = -1;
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
    sheetRest: scrollY + letterTrack.getBoundingClientRect().top - header.offsetHeight,
    paintingHeight: cover.offsetHeight,
    sheetHold: letterTrack.offsetHeight - letterTrack.firstElementChild.offsetHeight,
    stops: stops.map(stop => scrollY + stop.getBoundingClientRect().top + stop.offsetHeight * .25),
    sections: sections.map(section => scrollY + section.getBoundingClientRect().top),
    houseStart: scrollY + house.getBoundingClientRect().top - header.offsetHeight,
    readingStart: scrollY + eboracum.getBoundingClientRect().top - header.offsetHeight,
    readingRange: Math.max(1, eboracum.offsetHeight - readingRoom.offsetHeight),
    cardHeight: outingCards[0].button.offsetHeight,
    // Each row deals from its rightmost slot, then stays on the table.
    dealOffsets: outingCards.map(({element}, index) =>
      outingCards[index < 3 ? 2 : 5].element.offsetLeft - element.offsetLeft),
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

function showOuting() {
  const selected = hoverCard >= 0 ? hoverCard : pinnedCard >= 0 ? pinnedCard : latestCard;
  outingCards.forEach(({button, note}, index) => {
    const active = index === selected;
    note.hidden = !active;
    button.setAttribute('aria-pressed', String(active));
  });
}

outingCards.forEach(({button}, index) => {
  button.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && hoverCard !== index) {
      hoverCard = index;
      showOuting();
    }
  });
  button.addEventListener('pointerleave', () => {
    if (hoverCard === index) {
      hoverCard = -1;
      showOuting();
    }
  });
  function selectCard() {
    pinnedCard = index;
    hoverCard = -1;
    showOuting();
  }
  button.addEventListener('click', event => {
    selectCard();
    if (event.detail === 0) outingCards[index].note.querySelector('a').focus({preventScroll:true});
  });
  button.addEventListener('focus', selectCard);
});

function drawCards() {
  const animated = readingMotion.matches;
  const progress = animated ? clamp((scrollY - geometry.readingStart) / geometry.readingRange) : 1;
  if (progress === lastDeal) return;
  if (lastDeal >= 0 && animated) {
    pinnedCard = -1;
    hoverCard = -1;
  }
  lastDeal = progress;
  const time = clamp((progress - .045) / .92) * outingCards.length;
  let lastShown = -1;
  outingCards.forEach(({element, button, turn, shadow}, index) => {
    const t = clamp((time - index) / .77);
    const sweep = interval(t, .12, .85);
    const flip = interval(t, .32, .82);
    const lift = Math.sin(Math.PI * interval(t, .06, .98));
    const settle = Math.sin(Math.PI * interval(t, .78, 1));
    const depth = 3 - index % 3;
    const tilt = [-2.6, 1.3, -1.2, 1.9, -1.6, 2.5][index];
    const height = geometry.cardHeight;
    // A short lateral pull clears the pack before the wrist turns the card.
    const x = geometry.dealOffsets[index] * (1 - sweep) +
      height * (.12 * Math.sin(Math.PI * interval(t, 0, .65)));
    const y = -depth * 1.7 * (1 - sweep) - height * .16 * lift + 2 * settle;
    const roll = -5 * (1 - sweep) + tilt * sweep - 7 * lift + settle;
    element.style.zIndex = t === 0 ? depth : t < 1 ? 8 : 1;
    button.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + roll + 'deg) scale(' + (1 + .07 * lift) + ')';
    turn.style.transform = 'rotateX(' + (-12 * lift) + 'deg) rotateY(' + (-180 * flip) + 'deg)';
    element.style.setProperty('--sheen', Math.sin(Math.PI * flip) * .7);
    shadow.style.transform = 'translate(' + (x + 2 + lift * 8) + 'px,' + (y + 4 + lift * 17) + 'px) rotate(' + roll + 'deg)';
    shadow.style.filter = 'blur(' + (2 + 6 * lift) + 'px)';
    button.disabled = t < .8;
    if (!button.disabled) lastShown = index;
  });
  latestCard = animated ? lastShown : 0;
  showOuting();
}

function drawCover() {
  const rest = geometry.sheetRest;
  const settled = scrollY >= rest - 1;
  header.classList.toggle('past-cover', settled);
  if (header.inert === settled) header.inert = !settled;
  if (reduced.matches) return;

  const progress = clamp(scrollY / Math.max(1, rest));
  const sheet = interval(progress, .30, 1);
  const release = clamp((scrollY - rest - geometry.sheetHold) / geometry.paintingHeight);
  cover.style.setProperty('--zoom', 1 + .12 * interval(progress, 0, .8));
  cover.style.setProperty('--title-alpha', 1 - interval(progress, .10, .34));
  cover.style.setProperty('--title-rise', -30 * interval(progress, .08, .34) + 'px');
  cover.style.setProperty('--route-alpha', interval(progress, .22, .44) * (1 - interval(progress, .55, .88)));
  cover.style.setProperty('--route-rise', 16 * (1 - interval(progress, .22, .48)) + 'px');
  cover.style.setProperty('--paper-alpha', .17 * sheet + .83 * interval(release, 0, 1));
  letterTrack.style.setProperty('--sheet-angle', (-2.4 + 1.8 * sheet) + 'deg');
}

function draw() {
  queued = false;
  const y = scrollY + geometry.sightline;
  drawCover();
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
  [153, 138, 130], // Chicopee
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
reduced.addEventListener('change', () => {
  cover.removeAttribute('style');
  measure();
});
new ResizeObserver(measure).observe(document.body);
document.fonts.ready.then(measure);
readingMotion.addEventListener('change', () => {
  pinnedCard = hoverCard = -1;
  measure();
});

const paperObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('unfolded');
    paperObserver.unobserve(entry.target);
  }
}, {threshold:.16});
document.querySelectorAll('.gloss,.definition,.packing-page').forEach(page => paperObserver.observe(page));

const herdObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.intersectionRatio >= .25) entry.target.classList.add('crossing');
    else if (!entry.isIntersecting) entry.target.classList.remove('crossing');
  }
}, {threshold:[0,.25]});
herdObserver.observe(document.querySelector('.herd-crossing'));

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

// Open paper slips in the wide margins. Narrow margins carry just their word.
const sideSlips = [...document.querySelectorAll('.note-slip')];
const wideMargins = matchMedia('(min-width:1100px)');
function fitSlips() {
  for (const slip of sideSlips) slip.open = wideMargins.matches;
}
fitSlips();
wideMargins.addEventListener('change', fitSlips);
document.addEventListener('pointerdown', event => {
  if (!wideMargins.matches) {
    for (const slip of sideSlips) if (!slip.contains(event.target)) slip.open = false;
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || wideMargins.matches) return;
  const open = sideSlips.find(slip => slip.open);
  if (open) {
    open.open = false;
    open.querySelector('summary').focus({preventScroll:true});
  }
});
