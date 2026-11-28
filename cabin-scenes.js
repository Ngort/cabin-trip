// Each scene is drawn in the coordinates of its 200 × 250 portrait crop.
const ns = 'http://www.w3.org/2000/svg';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function node(parent, name, attributes = {}) {
  const element = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  parent.append(element);
  return element;
}

function group(parent, x, y) {
  return node(parent, 'g', {transform: 'translate(' + x + ' ' + y + ')'});
}

// Key poses share the same joints. Splines ease each gesture into the next pose.
function cycle(element, attribute, duration, poses, type) {
  if (reducedMotion.matches || poses.length < 2) return;
  const attributes = {
    attributeName: attribute, dur: duration + 's', repeatCount: 'indefinite',
    values: [...poses, poses[0]].join(';'), calcMode: 'spline',
    keySplines: poses.map(() => '.38 0 .55 1').join(';')
  };
  if (type) attributes.type = type;
  node(element, type ? 'animateTransform' : 'animate', attributes);
}

function line(parent, first, duration, ...poses) {
  const path = node(parent, 'path', {d: first});
  cycle(path, 'd', duration, [first, ...poses]);
  return path;
}

function head(parent, x, y, r = 6) {
  return node(parent, 'circle', {cx:x, cy:y, r});
}

function rocking(parent, pivotX, pivotY, degrees, duration) {
  const result = node(parent, 'g');
  cycle(result, 'transform', duration, [0, degrees].map(a => [a,pivotX,pivotY].join(' ')), 'rotate');
  return result;
}

function fireplace(svg) {
  // The logs run diagonally behind the screen. Keep the base of each flame
  // on its log while the tips stretch, fold over and separate.
  const fire = node(svg, 'g', {'stroke-width':1.65});
  line(fire, 'M47 116 C51 109 46 105 50 95 C48 104 60 107 55 114', .96,
             'M47 116 C56 110 49 101 55 90 C51 102 60 107 55 114',
             'M47 116 C44 111 51 107 48 102 C56 105 58 110 55 114');
  line(fire, 'M55 113 C64 102 53 97 57 82 C58 95 69 101 62 112', 1.31,
             'M55 113 C61 105 64 102 62 95 C70 101 67 107 62 112',
             'M55 113 C57 104 52 97 53 91 C53 100 67 103 62 112');
  line(fire, 'M64 112 C70 107 66 102 69 96 C70 103 76 106 71 111', .79,
             'M64 112 C66 106 71 102 74 100 C72 106 77 106 71 111',
             'M64 112 C68 109 65 105 66 101 C68 106 74 106 71 111');
  line(fire, 'M33 119 Q39 113 36 106 Q42 112 39 117', 1.1,
             'M33 119 Q35 115 38 112 Q43 114 39 117');
  // A rising ember briefly draws its own trail, then burns out.
  const ember = line(fire, 'M60 96 q1 -1 1 -3', 1.55,
                          'M61 87 q2 -2 2 -4', 'M58 76 q0 -1 1 -2');
  ember.setAttribute('opacity', '0');
  cycle(ember, 'opacity', 1.55, [0, 1, 0]);
}

function tub(svg) {
  // Only draw the parts above the water. Short open arcs mark the waterline.
  const left = group(svg, 26, 153);
  const speaker = rocking(left, 1, 29, -6, 3.2);
  head(speaker, 0, 0);
  line(speaker, 'M0 7 Q-2 16 1 29 M-1 12 L-9 20 L-18 19');
  line(speaker, 'M0 12 L9 22 L17 15 m-1 -3 1 3 3 -1', 1.8,
                'M0 12 L10 17 L14 1 m-1 -3 1 3 3 -1',
                'M0 12 L11 18 L20 10 m-1 -3 1 3 3 -1');
  line(left, 'M-14 29 Q-3 32 8 29 M11 28 q5 1 8 -1', 3.2,
             'M-17 30 Q-3 34 9 30 M13 29 q6 1 10 -1');

  const right = group(svg, 80, 149);
  const soaker = rocking(right, -2, 28, 5, 3.8);
  head(soaker, 2, 1);
  line(soaker, 'M2 8 Q2 18 -2 28 M1 13 L14 18 L25 16');
  line(soaker, 'M1 13 L-7 20 L-17 16', 3.8, 'M1 13 L-9 21 L-13 11');
  line(right, 'M-12 28 q10 3 18 0 M10 27 q5 1 8 -1', 3.8,
              'M-15 29 q13 4 22 0 M12 28 q6 1 9 -2');
}

function sauna(svg) {
  const bench = group(svg, 23, 118);
  line(bench, 'M0 37 L16 39 L13 63 l6 1 M0 37 L5 46 L1 66 l6 1');
  const bather = rocking(bench, 0, 37, -5, 4);
  head(bather, -2, 0); line(bather, 'M-1 7 Q-6 23 0 37 M-2 12 L-9 28 L2 35');
  // Dab a folded towel against the forehead.
  line(bather, 'M-1 12 L10 22 L8 6 M5 4 l6 2 -2 6 -6 -2 Z', 3,
               'M-1 12 L12 12 L3 -2 M0 -4 l6 2 -2 6 -6 -2 Z');
  // The foreground floor is below the photograph. The near figure extends
  // through that edge while the ladle still reaches the photographed stones.
  const attendant = node(svg, 'g', {transform:'translate(171 117) scale(1.74)', 'stroke-width':1.65});
  line(attendant, 'M-1 43 L-9 66 L-12 87 l-6 0 M-1 43 L9 64 L12 86 l6 0');
  const leaning = rocking(attendant, -1, 43, -6, 3.4);
  head(leaning, -6, 0); line(leaning, 'M-5 7 Q-2 20 -1 43 M-4 14 L7 25 L1 35');
  line(leaning, 'M-4 13 L-15 27 L-24 31 M-24 31 l-14 8 q-6 -4 -8 0 q3 8 8 0', 3.4,
                'M-4 13 L-16 24 L-29 20 M-29 20 l-15 4 q-5 -6 -8 -3 q0 8 8 3');
}

function firepit(svg) {
  const seat = group(svg, 40, 158);
  line(seat, 'M1 42 Q12 44 22 40 L30 62 l7 0 M1 42 L12 49 L16 68 l7 1');
  const listener = rocking(seat, 1, 42, -4, 3);
  head(listener, -3, 0);
  line(listener, 'M-3 7 Q-6 26 1 42 M-3 13 L-9 28 L3 32');
  line(listener, 'M-2 13 L10 27 L21 22 M18 17 l7 0 -1 6 -6 0 Z', 3,
                 'M-2 13 L8 19 L3 9 M0 4 l7 0 -1 6 -6 0 Z');

  const dancer = group(svg, 145, 135);
  const sway = rocking(dancer, -1, 54, 8, 1.6);
  head(sway, 1, 0); line(sway, 'M1 7 Q5 19 0 30');
  line(sway, 'M1 11 L-10 4 L-13 -9 M2 11 L14 16 L23 7', 1.6,
             'M1 11 L-14 17 L-23 9 M2 11 L12 1 L15 -11');
  line(sway, 'M0 30 L-10 43 L-17 50 l-4 -2 M0 30 L6 43 L5 55 l5 0', 1.6,
             'M0 30 L-4 44 L-5 55 l-5 0 M0 30 L13 38 L17 29 l4 1');
}

function pingpong(svg) {
  // The far player's lower legs are hidden by the far edge of the actual table.
  const far = group(svg, 49, 103);
  head(far, 0, 0); line(far, 'M0 7 L3 32 M3 32 L-6 43 L-8 53 M3 32 L13 43 L14 51');
  line(far, 'M0 12 L-8 20 L-19 17');
  line(far, 'M0 12 L10 24 L20 25 l3 5 c0 7 10 7 9 0 s-7 -8 -9 -1', 2,
            'M0 12 L4 22 L-2 28 l1 5 c-5 4 0 13 5 9 s3 -10 -3 -10',
            'M0 12 L8 21 L14 23 l4 5 c0 7 9 6 8 -1 s-7 -7 -9 -1');
  const near = group(svg, 181, 145);
  head(near, 0, 0, 8); line(near, 'M-1 9 Q7 25 5 49 M5 49 L-9 69 L-13 94 l-8 1 M5 49 L18 70 L23 96 l7 1');
  line(near, 'M1 15 L15 26 L23 19');
  line(near, 'M0 16 L-10 34 L-18 26 l-4 -5 c0 -9 -10 -12 -12 -5 s6 14 12 7', 2,
             'M0 16 L-15 38 L-27 41 l-5 1 c-3 -7 -15 -6 -15 2 s11 11 15 3',
             'M0 16 L-16 29 L-29 23 l-4 -5 c0 -9 -10 -12 -12 -5 s6 14 12 7');
  const ball = head(svg, 0, 0, 2.2);
  // Two bounces per rally, one on each player's half of the tabletop.
  const trajectory = 'M76 133 Q104 116 123 172 Q135 158 146 188 Q119 141 94 160 Q84 142 76 133';
  if (reducedMotion.matches) ball.setAttribute('transform','translate(109 141)');
  else node(ball, 'animateMotion', {path:trajectory, dur:'2s', keyPoints:'0;.5;1', keyTimes:'0;.5;1', calcMode:'linear', repeatCount:'indefinite'});
}

function kitchen(svg) {
  const cook = group(svg, 50, 102);
  line(cook, 'M2 47 L-1 72 L-4 92 l-7 0 M2 47 L12 70 L11 91 l6 1');
  const stir = rocking(cook, 2, 47, 3, 2.2);
  head(stir, 0, 0, 6.5); line(stir, 'M0 8 Q-2 25 2 47 M-1 15 L-11 32 L-18 36');
  line(stir, 'M0 14 L-12 25 L-20 22 l-3 13', 2.2, 'M0 14 L-9 28 L-15 25 l-6 12',
             'M0 14 L-15 27 L-24 23 l2 13');
  line(cook, 'M-38 36 Q-29 40 -16 36 Q-19 45 -28 44 Q-35 43 -38 36 M-16 36 l8 -3');
  const prep = group(svg, 144, 100);
  line(prep, 'M-2 49 L-9 72 L-10 94 l-6 0 M-2 49 L7 72 L10 94 l7 0');
  const chop = rocking(prep, -2, 49, 2, 1.3);
  head(chop, 1, 0, 6.5); line(chop, 'M1 8 Q-3 25 -2 49 M1 16 L11 32 L21 37');
  line(chop, 'M1 15 L13 19 L21 19 M21 19 l9 3 5 6 -13 -4 Z', 1.1,
             'M1 15 L12 29 L21 34 M21 34 l9 1 5 4 -13 -1 Z');
  line(prep, 'M15 40 l20 1 M25 38 l2 -1 m3 1 2 -1');
}

const scenes = {fireplace, tub, sauna, firepit, pingpong, kitchen};
let activePrint = null;
let prepared = new WeakMap();

function prepare(print) {
  if (!prepared.has(print)) {
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 200 250');
    svg.setAttribute('aria-hidden', 'true');
    const ink = node(svg, 'g', {
      fill:'none', stroke:'#000', 'stroke-width':2.15,
      'stroke-linecap':'round', 'stroke-linejoin':'round'
    });
    // Register the animation elements on the mounted SVG's own clock.
    svg.style.visibility = 'hidden';
    print.querySelector('.photo-window').append(svg);
    scenes[print.dataset.scene](ink);
    svg.pauseAnimations();
    prepared.set(print, svg);
  }
  return prepared.get(print);
}

function dismiss() {
  if (!activePrint) return;
  const svg = prepared.get(activePrint);
  svg.pauseAnimations();
  svg.style.visibility = 'hidden';
  activePrint.querySelector('.scene-switch').setAttribute('aria-pressed', 'false');
  activePrint = null;
}

function reveal(print) {
  if (print === activePrint) return;
  dismiss();
  const svg = prepare(print);
  // Open mid-gesture, past the slow ease into the first pose.
  if (!reducedMotion.matches) {
    svg.setCurrentTime(print.dataset.scene === 'sauna' ? .65 : .20);
    svg.unpauseAnimations();
  }
  svg.style.visibility = 'visible';
  print.querySelector('.scene-switch').setAttribute('aria-pressed', 'true');
  activePrint = print;
}

// Assemble each small vector drawing as its postcard approaches the viewport.
const warmPrints = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      prepare(entry.target);
      warmPrints.unobserve(entry.target);
    }
  }
}, {rootMargin:'700px 0px'});

const visibility = new IntersectionObserver(entries => {
  for (const entry of entries) if (!entry.isIntersecting && entry.target === activePrint) dismiss();
});

for (const print of document.querySelectorAll('.wall-print[data-scene]')) {
  const button = print.querySelector('.scene-switch');
  button.hidden = false;
  visibility.observe(print);
  warmPrints.observe(print);
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') reveal(print);
  });
  button.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch' && print === activePrint) dismiss();
  });
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) reveal(print);
  });
  button.addEventListener('blur', () => { if (print === activePrint) dismiss(); });
  button.addEventListener('click', event => {
    if (event.pointerType === 'mouse') reveal(print);
    else if (print === activePrint) dismiss();
    else reveal(print);
  });
}
document.addEventListener('pointerdown', event => {
  if (activePrint && !activePrint.contains(event.target)) dismiss();
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') dismiss(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) dismiss(); });
reducedMotion.addEventListener('change', () => {
  const print = activePrint;
  dismiss();
  for (const svg of document.querySelectorAll('.photo-window svg')) svg.remove();
  prepared = new WeakMap();
  if (print) reveal(print);
});
