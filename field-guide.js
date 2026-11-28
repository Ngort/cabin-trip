// The letter, stop descriptions and packing list live in index.html.
const stops = [...document.querySelectorAll('.stop')];
const pins = [...document.querySelectorAll('[data-pin]')];
const cover = document.querySelector('.cover');
const coverArt = document.querySelector('.cover-art');
const route = document.querySelector('#way');
const routeInk = document.querySelector('.ink-route');
const traveller = document.querySelector('.traveller');
const caption = document.querySelector('#map-caption');
const map = document.querySelector('.map-surface');
const navLinks = [...document.querySelectorAll('nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen = matchMedia('(max-width: 680px)');
const routeLength = route.getTotalLength();
const waypoint = [0, .36, .69, 1];
const clamp = value => Math.max(0, Math.min(1, value));
const coverStage = document.querySelector('.cover-stage');
const filmChapter = document.querySelector('.film-chapter');
const filmStage = document.querySelector('.film-stage');
const filmWindow = document.querySelector('.film-window');
const filmTrack = document.querySelector('.film-track');
const frames = [...filmTrack.querySelectorAll('.film-frame')];
const previousFrame = document.querySelector('#film-prev');
const nextFrame = document.querySelector('#film-next');
const frameCount = document.querySelector('#film-count');
const filmPinned = matchMedia('(min-height: 540px) and (prefers-reduced-motion: no-preference)');
let filmMetrics = {};
let frameIndex = 0;
let stopOffsets = [];
let sectionOffsets = [];
let activeStop = -1;
let queued = false;

document.documentElement.classList.add('js');
routeInk.style.strokeDasharray = routeLength + ' ' + routeLength;

function measure() {
  stopOffsets = stops.map(stop => stop.getBoundingClientRect().top + scrollY + stop.offsetHeight * .28);
  sectionOffsets = sections.map(section => section.getBoundingClientRect().top + scrollY);
  filmMetrics = {
    start: filmChapter.getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight,
    range: Math.max(1, filmChapter.offsetHeight - filmStage.offsetHeight),
    travel: frames.at(-1).offsetLeft - frames[0].offsetLeft
  };
  schedule();
}

function draw() {
  queued = false;
  if (!reduced.matches && scrollY <= coverStage.offsetHeight) {
    cover.style.setProperty('--open', clamp(scrollY / Math.max(1, coverStage.offsetHeight - cover.offsetHeight)));
  }
  drawFilm();
  const sightline = scrollY + innerHeight * (smallScreen.matches ? .76 : .58);
  let segment = 0;
  while (segment < stops.length - 2 && sightline > stopOffsets[segment + 1]) segment++;
  const fraction = clamp((sightline - stopOffsets[segment]) / (stopOffsets[segment + 1] - stopOffsets[segment] || 1));
  const progress = waypoint[segment] + fraction * (waypoint[segment + 1] - waypoint[segment]);
  const point = route.getPointAtLength(routeLength * progress);
  routeInk.style.strokeDashoffset = routeLength * (1 - progress);
  traveller.setAttribute('cx', point.x);
  traveller.setAttribute('cy', point.y);
  if (!reduced.matches) {
    map.style.backgroundPosition = 'center, ' + (85 - progress * 55) + '% center';
    if (scrollY < cover.offsetHeight + 100) cover.style.setProperty('--drift', Math.min(19, scrollY * .055) + 'px');
  }
  const current = stopOffsets.filter(offset => sightline >= offset - 2).length - 1;
  if (current !== activeStop) {
    activeStop = current;
    caption.textContent = stops[Math.max(0, current)].dataset.place;
    pins.forEach((pin, i) => pin.classList.toggle('pinned', i <= current));
  }
  stops.forEach((stop, i) => stop.classList.toggle('future', sightline < stopOffsets[i] - innerHeight * .22));
  const navIndex = sectionOffsets.filter(top => top <= scrollY + Math.min(180, innerHeight * .25)).length - 1;
  navLinks.forEach((link, i) => {
    if (i === navIndex) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function schedule() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(draw);
  }
}

addEventListener('scroll', schedule, { passive: true });
new ResizeObserver(measure).observe(document.body);
addEventListener('resize', measure);
document.fonts.ready.then(measure);
measure();

const pageObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('unfolded');
      pageObserver.unobserve(entry.target);
    }
  }
}, { threshold: .14 });
document.querySelectorAll('.letter,.definition,.packing-page').forEach(page => pageObserver.observe(page));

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
      try { localStorage.setItem(key, box.checked ? 'yes' : 'no'); } catch { /* Storage may be disabled. */ }
    });
  } catch { /* The checklist also works in memory. */ }
}

const credits = document.querySelector('#credits');
document.querySelector('#credits-open').addEventListener('click', () => credits.showModal());
document.querySelector('#credits-close').addEventListener('click', () => credits.close());
credits.addEventListener('click', event => {
  if (event.target !== credits) return;
  const rect = credits.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) credits.close();
});

function updateFilmControls(position) {
  frameIndex = Math.round(position * (frames.length - 1));
  previousFrame.disabled = frameIndex === 0;
  nextFrame.disabled = frameIndex === frames.length - 1;
  frameCount.textContent = (frameIndex + 1) + ' / ' + frames.length;
}

function drawFilm() {
  if (!filmPinned.matches) {
    filmTrack.style.removeProperty('transform');
    updateFilmControls(clamp(filmWindow.scrollLeft / Math.max(1, filmWindow.scrollWidth - filmWindow.clientWidth)));
    return;
  }
  const t = clamp((scrollY - filmMetrics.start) / filmMetrics.range);
  const scene = t * (frames.length - 1);
  filmTrack.style.transform = 'translate3d(' + (-filmMetrics.travel * t) + 'px,0,0)';
  frames.forEach((frame, index) => {
    const distance = Math.max(-1, Math.min(1, index - scene));
    frame.style.setProperty('--leaf-angle', distance * -4 + 'deg');
    frame.style.setProperty('--paper-rotation', distance * 1.2 + 'deg');
    frame.style.setProperty('--image-scale', 1 + Math.abs(distance) * .035);
    frame.style.setProperty('--crop', Math.abs(distance) * 1.6 + '%');
  });
  updateFilmControls(t);
}

function goToFrame(index) {
  const t = clamp(index / (frames.length - 1));
  const behavior = reduced.matches ? 'instant' : 'smooth';
  if (filmPinned.matches) window.scrollTo({top: filmMetrics.start + t * filmMetrics.range, behavior});
  else filmWindow.scrollTo({left: t * (filmWindow.scrollWidth - filmWindow.clientWidth), behavior});
}

previousFrame.addEventListener('click', () => goToFrame(frameIndex - 1));
nextFrame.addEventListener('click', () => goToFrame(frameIndex + 1));
filmWindow.addEventListener('scroll', schedule, {passive:true});
filmPinned.addEventListener('change', () => {filmWindow.scrollLeft = 0; measure();});

const albumObserver = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  for (const frame of frames) frame.querySelector('img').loading = 'eager';
  albumObserver.disconnect();
}, {rootMargin:'100% 0px'});
albumObserver.observe(filmChapter);
