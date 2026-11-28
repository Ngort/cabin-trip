const stops = [...document.querySelectorAll('.stop')];
const prints = [...document.querySelectorAll('.map-print')];
const cover = document.querySelector('.cover');
const coverStage = document.querySelector('.cover-stage');
const coverArt = document.querySelector('.cover-art');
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
    coverRun: Math.max(1, coverStage.offsetHeight - cover.offsetHeight),
    // On a phone the letter is read in the space below the pinned atlas.
    sightline: small.matches ? (innerHeight + header.offsetHeight + atlas.offsetHeight) / 2 : innerHeight * .57
  };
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
  if (!reduced.matches) cover.style.setProperty('--open', clamp(scrollY / geometry.coverRun));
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

coverArt.addEventListener('pointermove', event => {
  if (reduced.matches || event.pointerType !== 'mouse') return;
  const bounds = coverArt.getBoundingClientRect();
  coverArt.style.setProperty('--tilt-x', ((event.clientX - bounds.left) / bounds.width - .5) * 7 + 'deg');
  coverArt.style.setProperty('--tilt-y', (.5 - (event.clientY - bounds.top) / bounds.height) * 5 + 'deg');
});
coverArt.addEventListener('pointerleave', () => {
  coverArt.style.setProperty('--tilt-x', '0deg');
  coverArt.style.setProperty('--tilt-y', '0deg');
});

for (const box of document.querySelectorAll('.inventory input')) {
  const key = 'cabin-trip-2026:packed:' + box.nextElementSibling.textContent;
  try {
    box.checked = localStorage.getItem(key) === 'yes';
    box.addEventListener('change', () => {
      try { localStorage.setItem(key, box.checked ? 'yes' : 'no'); } catch { /* Optional browser storage. */ }
    });
  } catch { /* The checklist remains usable without persistence. */ }
}
