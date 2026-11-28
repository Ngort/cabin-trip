const stops = [...document.querySelectorAll('.stop')];
const prints = [...document.querySelectorAll('.map-print')];

const themeMeta = document.querySelector('meta[name=theme-color]');
const header = document.querySelector('header');
const atlas = document.querySelector('.atlas');
const mapObject = document.querySelector('#road-map');
const navLinks = [...document.querySelectorAll('nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
const album = document.querySelector('.film-chapter');
const filmStage = document.querySelector('.film-stage');
const filmTrack = document.querySelector('.film-track');
const frames = [...document.querySelectorAll('.film-frame')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width:680px)');
const pinnedFilm = matchMedia('(min-height:540px) and (prefers-reduced-motion:no-preference)');
const clamp = value => Math.max(0, Math.min(1, value));
let road;
let geometry = {};
let queued = false;
let currentStop = -1;
let lastFilm = -1;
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
    filmStart: scrollY + album.getBoundingClientRect().top - header.offsetHeight,
    filmRange: Math.max(1, album.offsetHeight - filmStage.offsetHeight),
    filmTravel: frames.at(-1).offsetLeft - frames[0].offsetLeft,

    // On a phone the letter is read in the space below the pinned atlas.
    sightline: small.matches ? (innerHeight + header.offsetHeight + atlas.offsetHeight) / 2 : innerHeight * .57
  };
  geometry.light = [geometry.sightline, ...geometry.stops, geometry.filmStart + geometry.sightline];
  lastFilm = -1;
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

function drawFilm() {
  if (!pinnedFilm.matches) {
    filmTrack.style.removeProperty('transform');
    return;
  }
  const progress = clamp((scrollY - geometry.filmStart) / geometry.filmRange);
  if (progress === lastFilm) return;
  lastFilm = progress;
  const position = progress * (frames.length - 1);
  filmTrack.style.transform = 'translate3d(' + (-geometry.filmTravel * progress) + 'px,0,0)';
  frames.forEach((frame, index) => {
    const depth = Math.min(1, Math.max(-1, index - position));
    frame.style.setProperty('--leaf-angle', -5 * depth + 'deg');
    frame.style.setProperty('--paper-rotation', 1.45 * depth + 'deg');
    frame.style.setProperty('--image-scale', 1 + Math.abs(depth) * .03);
    frame.style.setProperty('--crop', Math.abs(depth) * 1.5 + '%');
  });
}

function draw() {
  queued = false;
  const y = scrollY + geometry.sightline;
  shadePage(y);
  traceRoad(y);
  drawFilm();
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
pinnedFilm.addEventListener('change', measure);

const paperObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('unfolded');
    paperObserver.unobserve(entry.target);
  }
}, {threshold:.16});
document.querySelectorAll('.letter,.gloss,.definition,.agenda-leaf,.packing-page').forEach(page => paperObserver.observe(page));

const albumObserver = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  frames.forEach(frame => frame.querySelector('img').loading = 'eager');
  albumObserver.disconnect();
}, {rootMargin:'100% 0px'});
albumObserver.observe(album);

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
