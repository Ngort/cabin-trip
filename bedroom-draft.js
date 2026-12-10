// Each anchor is a bed position (x, y as percentages of the original photo).
// Its coordinates mark where the bottom center of the snail touches the bed.
const rooms = [
  {id:'main-queen', name:'Downstairs queen', detail:'1 queen · Desk',
    photo:'assets/bedrooms/main-queen.webp', beds:[[32, 74]]},
  {id:'main-bunks', name:'Downstairs bunk room', detail:'1 bunk with a double lower bed + 1 twin',
    photo:'assets/bedrooms/main-bunks.webp', beds:[[22, 79], [63, 73]]},
  {id:'upstairs-bunks', name:'Game-room bunks', detail:'2 twin bunk sets · Upstairs',
    photo:'assets/bedrooms/upstairs-bunks.webp', beds:[[29, 70], [68, 75]]},
  {id:'upstairs-queen', name:'Upstairs queen', detail:'1 queen · Desk',
    photo:'assets/bedrooms/upstairs-queen.webp', beds:[[54, 73]]},
  {id:'terrace', name:'Terrace suite', detail:'1 bed · Sitting area and private deck',
    photo:'assets/bedrooms/terrace.webp', beds:[[34, 86]]}
];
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
      const counts = new Map();
      for (const id of saved.picks) counts.set(id, (counts.get(id) || 0) + 1);
      const validPicks = [...counts].every(([id, n]) => n <= (rooms.find(room => room.id === id)?.beds.length || 0));
      if (validOrder && validPicks) {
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
        state = saved;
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
      const room = rooms.find(room => room.id === picks[i]);
      const result = runner.finish === null ? 'On course at cutoff' : (runner.finish / 1000).toFixed(2) + ' s';
      item.lastChild.textContent = result + (room ? ' · ' + room.name : '');
      if (i === picks.length) item.setAttribute('aria-current', 'step');
      return item;
    }));
    for (const [i, button] of [...choices.querySelectorAll('button')].entries()) {
      const room = rooms[i];
      const occupants = [];
      picks.forEach((id, pick) => { if (id === room.id) occupants.push(pick); });
      const remaining = room.beds.length - occupants.length;
      button.disabled = !current || remaining === 0;
      const riders = occupants.map((pick, bed) => {
        const [x, y] = room.beds[bed];
        const sprite = document.createElement('i');
        sprite.className = 'derby-room-snail';
        sprite.style.left = x + '%';
        sprite.style.top = y + '%';
        sprite.style.setProperty('--sprite-row', order[pick].slot * 25 + '%');
        return sprite;
      });
      button.querySelector('.derby-bed-occupants').replaceChildren(...riders);
      const names = occupants.map(pick => {
        const name = order[pick].name;
        return order.filter(r => r.name === name).length > 1 ? name + ' (#' + (pick + 1) + ')' : name;
      });
      const claim = names.length ? 'Picked by ' + names.join(' and ') : '';
      const spots = room.beds.length > 1 && remaining > 0 ? remaining + (remaining === 1 ? ' spot open' : ' spots open') : '';
      button.querySelector('.derby-claim').textContent = [claim, spots].filter(Boolean).join(' · ');
    }
    undo.hidden = !picks.length;
    derby.classList.remove('derby-running');
  }

  for (const room of rooms) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.value = room.id;
    button.className = 'derby-room';
    button.innerHTML = '<span class="derby-bed-occupants" aria-hidden="true"></span><span class="derby-room-label"><b></b><small></small></span><em class="derby-claim"></em>';
    if (room.photo) {
      const photo = document.createElement('img');
      photo.alt = '';
      photo.loading = 'lazy';
      photo.addEventListener('error', () => photo.remove(), {once:true});
      photo.src = room.photo;
      button.prepend(photo);
    }
    button.querySelector('b').textContent = room.name;
    button.querySelector('small').textContent = room.detail;
    item.append(button);
    choices.append(item);
  }
  choices.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!state || state.picks.length >= state.order.length || !button || button.disabled) return;
    const room = rooms.find(r => r.id === button.value);
    if (!room || state.picks.filter(id => id === room.id).length >= room.beds.length) return;
    state.picks.push(room.id);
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
