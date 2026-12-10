// The Airbnb photo tour and the host's Esopus House gallery show five distinct rooms.
const rooms = [
  {id:'main-queen', name:'Downstairs queen', detail:'1 queen · Desk'},
  {id:'main-bunks', name:'Downstairs bunk room', detail:'1 bunk with a double lower bed + 1 twin'},
  {id:'upstairs-bunks', name:'Game-room bunks', detail:'2 twin bunk sets · Upstairs'},
  {id:'upstairs-queen', name:'Upstairs queen', detail:'1 queen · Desk',
    photo:'https://media.vrbo.com/lodging/96000000/95390000/95382200/95382191/996e4627.jpg?impolicy=resizecrop&ra=fit&rw=297'},
  {id:'terrace', name:'Terrace suite', detail:'1 bed · Sitting area and private deck'}
];
const storageKey = 'cabin-2026-bedroom-draft-v1';

export function bedroomDraft(derby, newRace) {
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
      if (Array.isArray(saved?.order) && saved.order.length > 0 && saved.order.length <= rooms.length &&
          saved.order.every((r, i) => typeof r?.name === 'string' && r.name.trim() &&
            (Number.isFinite(r.finish) || (r.finish === null && i > 0 && i === saved.order.length - 1))) &&
          Array.isArray(saved.picks) && saved.picks.length <= saved.order.length &&
          saved.picks.length === new Set(saved.picks).size &&
          saved.picks.every(id => rooms.some(room => room.id === id))) state = saved;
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
    for (const button of choices.querySelectorAll('button')) {
      const pick = picks.indexOf(button.value);
      button.disabled = !current || pick !== -1;
      button.querySelector('.derby-claim').textContent = pick === -1 ? '' : 'Picked by ' + order[pick].name;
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
    button.innerHTML = '<span class="derby-room-label"><b></b><small></small></span><em class="derby-claim"></em>';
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
    if (!state || state.picks.length >= state.order.length || !button || button.disabled || state.picks.includes(button.value)) return;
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
      turn.focus({preventScroll:true});
    },
    begin(order) {
      state = {order, picks:[]};
      save();
      render();
      derby.scrollTop = 0;
      turn.focus({preventScroll:true});
    },
    showCourse() {
      panel.hidden = true;
      course.hidden = false;
      footer.hidden = false;
      derby.scrollTop = 0;
    }
  };
}
