// Each anchor is a bed position (x, y as percentages of the original photo).
// Its coordinates mark where the bottom center of the snail touches the bed.
const rooms = [
  {id:'main-queen', name:'Downstairs queen', detail:'1 queen · Desk',
    photo:'assets/bedrooms/main-queen.webp', beds:{bed:[32, 74]}},
  {id:'main-bunks', name:'Downstairs bunk room', detail:'1 bunk with a double lower bed + 1 twin',
    photo:'assets/bedrooms/main-bunks.webp', beds:{left:[22, 79], right:[59, 69]}},
  {id:'upstairs-bunks', name:'Game-room bunks', detail:'2 twin bunk sets · Upstairs',
    photo:'assets/bedrooms/upstairs-bunks.webp', beds:{left:[29, 70], right:[68, 75]}},
  {id:'upstairs-queen', name:'Upstairs queen', detail:'1 queen · Desk',
    photo:'assets/bedrooms/upstairs-queen.webp', beds:{bed:[54, 73]}},
  {id:'terrace', name:'Terrace suite', detail:'1 bed · Sitting area and private deck',
    photo:'assets/bedrooms/terrace.webp', beds:{bed:[34, 86]}}
];
const bedById = new Map();
for (const room of rooms) {
  for (const [side, [x, y]] of Object.entries(room.beds)) {
    const id = side === 'bed' ? room.id : room.id + '/' + side;
    const label = {left:'Left bed', right:'Right bed', bed:'Bed'}[side];
    bedById.set(id, {id, room, side, label, x, y});
  }
}

const storageKey = 'cabin-2026-bedroom-draft-v1';

export function bedroomDraft(derby, newRace, originalNames) {
  const panel = derby.querySelector('.derby-draft');
  const course = derby.querySelector('.derby-course');
  const footer = derby.querySelector('.derby-footer');
  const standings = panel.querySelector('.derby-order');
  const choices = panel.querySelector('.derby-rooms');
  const turn = panel.querySelector('.derby-turn');
  const undo = panel.querySelector('.derby-undo');
  const replay = panel.querySelector('.derby-replay');
  let state = null;

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch { /* The open page still holds the draft when storage is unavailable. */ }
  }

  function loadSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!Array.isArray(saved?.order) || !saved.order.length || saved.order.length > originalNames.length ||
          !Array.isArray(saved.picks) || saved.picks.length > saved.order.length) return Boolean(state);
      const validOrder = saved.order.every((r, i) => typeof r?.name === 'string' && r.name.trim() &&
        (Number.isFinite(r.finish) || (r.finish === null && i > 0 && i === saved.order.length - 1)));
      // Earlier versions assigned the left bed first and the right bed second.
      // Restore those same positions for drafts that only recorded the room.
      const used = new Set();
      const picks = [];
      for (const value of saved.picks) {
        const id = bedById.has(value) ? value : [value + '/left', value + '/right'].find(
          candidate => bedById.has(candidate) && !used.has(candidate)
        );
        if (!id || used.has(id)) return Boolean(state);
        picks.push(id);
        used.add(id);
      }
      if (validOrder) {
        // Older drafts saved names and places only. Reserve identifiable
        // racers first, then give each unknown renamed racer an unused sprite.
        const available = new Set(originalNames.keys());
        for (const r of saved.order) {
          if (!available.delete(r.slot)) delete r.slot;
        }
        for (const r of saved.order) {
          const original = originalNames.indexOf(r.name);
          if (r.slot === undefined && available.delete(original)) r.slot = original;
        }
        for (const r of saved.order) {
          if (r.slot !== undefined) continue;
          r.slot = available.values().next().value;
          available.delete(r.slot);
        }
        state = {...saved, picks};
        if (picks.some((id, i) => id !== saved.picks[i])) save();
      }
    } catch { /* A new race can start if the saved draft cannot be read. */ }
    return Boolean(state);
  }

  function render() {
    panel.hidden = false;
    course.hidden = true;
    footer.hidden = true;
    const {order, picks} = state;
    const current = order[picks.length];
    turn.textContent = current ? current.name + ', pick a bedroom' : 'Bedrooms assigned';
    standings.replaceChildren(...order.map((runner, i) => {
      const item = document.createElement('li');
      item.innerHTML = '<span class="derby-standing-name"></span><small></small>';
      item.firstChild.textContent = runner.name;
      const bed = bedById.get(picks[i]);
      const assignment = bed ? bed.room.name + (bed.side === 'bed' ? '' : ' · ' + bed.label) : '';
      const result = runner.finish === null ? 'On course at cutoff' : (runner.finish / 1000).toFixed(2) + ' s';
      item.lastChild.textContent = result + (assignment ? ' · ' + assignment : '');
      if (i === picks.length) item.setAttribute('aria-current', 'step');
      return item;
    }));
    for (const button of choices.querySelectorAll('.derby-bed')) {
      const bed = bedById.get(button.value);
      const pick = picks.indexOf(bed.id);
      const runner = order[pick];
      const split = bed.side !== 'bed';
      const sprite = button.querySelector('.derby-room-snail');
      const label = button.querySelector('.derby-bed-label');
      const claimed = Boolean(runner);
      button.disabled = !current || claimed;
      sprite.hidden = !claimed;
      let caption = split ? bed.label : 'Choose room';
      if (claimed) {
        const duplicate = order.some((other, i) => i !== pick && other.name === runner.name);
        const name = runner.name + (duplicate ? ' (#' + (pick + 1) + ')' : '');
        sprite.style.setProperty('--sprite-row', runner.slot * 25 + '%');
        caption = split ? bed.label + ' · ' + name : 'Picked by ' + name;
      } else if (!current && !split) {
        caption = 'Unclaimed';
      }
      label.textContent = caption;
      button.setAttribute('aria-label', bed.room.name + ', ' + caption);
    }
    undo.hidden = !picks.length;
    derby.classList.remove('derby-running');
  }

  for (const room of rooms) {
    const card = document.createElement('li');
    card.className = 'derby-room';
    card.dataset.room = room.id;
    card.innerHTML = '<span class="derby-room-label"><b></b><small></small></span><div class="derby-bed-options"></div>';
    const photo = document.createElement('img');
    photo.alt = '';
    photo.loading = 'lazy';
    photo.addEventListener('error', () => photo.remove(), {once:true});
    photo.src = room.photo;
    card.prepend(photo);
    card.querySelector('b').textContent = room.name;
    card.querySelector('small').textContent = room.detail;
    const options = card.querySelector('.derby-bed-options');
    for (const bed of bedById.values()) {
      if (bed.room !== room) continue;
      const button = document.createElement('button');
      button.className = 'derby-bed';
      button.type = 'button';
      button.value = bed.id;
      button.innerHTML = '<i class="derby-room-snail" aria-hidden="true" hidden></i><span class="derby-bed-label"></span>';
      const sprite = button.firstChild;
      // Split buttons each span half the photo. Convert the photo anchor
      // to that half's local coordinates, keeping its height unchanged.
      const x = bed.side === 'bed' ? bed.x : 2 * bed.x - (bed.side === 'right' ? 100 : 0);
      sprite.style.left = x + '%';
      sprite.style.top = bed.y + '%';
      options.append(button);
    }
    choices.append(card);
  }
  choices.addEventListener('click', event => {
    const button = event.target.closest('button.derby-bed');
    if (!state || !button || button.disabled || state.picks.length >= state.order.length) return;
    if (!bedById.has(button.value) || state.picks.includes(button.value)) return;
    state.picks.push(button.value);
    save();
    render();
    turn.focus({preventScroll:true});
  });
  undo.addEventListener('click', () => {
    state.picks.pop();
    save();
    render();
    turn.focus({preventScroll:true});
  });
  replay.addEventListener('click', () => {
    newRace();
    footer.querySelector('.derby-go').focus({preventScroll:true});
  });

  return {
    loadSaved,
    showSaved() {
      if (!state) return;
      render();
      derby.scrollTop = 0;
      turn.focus({preventScroll:true});
    },
    record(order) {
      state = {order, picks:[]};
      save();
    },
    showCourse() {
      panel.hidden = true;
      course.hidden = false;
      footer.hidden = false;
      derby.scrollTop = 0;
    }
  };
}
