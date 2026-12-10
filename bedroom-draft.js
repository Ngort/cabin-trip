// The Airbnb photo tour and the host's Esopus House gallery show five distinct rooms.
const rooms = [
  {id:'main-queen', name:'Downstairs queen', detail:'Main floor · Queen bed and desk'},
  {id:'main-bunks', name:'Bunk & single', detail:'Main floor · Bunk with double lower bed, plus a single'},
  {id:'upstairs-bunks', name:'Game-room bunks', detail:'Upstairs · Two twin bunk sets beside the media room'},
  {id:'upstairs-queen', name:'Upstairs queen', detail:'Upstairs · Queen bed and desk'},
  {id:'terrace', name:'Terrace suite', detail:'Upstairs · Private deck and sitting area'}
];
const storageKey = 'cabin-2026-bedroom-draft-v1';

export function bedroomDraft(derby, names, newRace) {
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
      if (state) localStorage.setItem(storageKey, JSON.stringify(state));
      else localStorage.removeItem(storageKey);
    } catch { /* The open page still holds the draft when storage is unavailable. */ }
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved?.order) && saved.order.length === names.length &&
          names.every(name => saved.order.some(r => r.name === name && Number.isFinite(r.finish))) &&
          Array.isArray(saved.picks) && saved.picks.length === new Set(saved.picks).size &&
          saved.picks.every(id => rooms.some(room => room.id === id))) state = saved;
    } catch { /* A new race can start if the saved draft cannot be read. */ }
    if (state) render();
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
      item.lastChild.textContent = (runner.finish / 1000).toFixed(2) + ' s' + (room ? ' · ' + room.name : '');
      if (i === picks.length) item.setAttribute('aria-current', 'step');
      return item;
    }));
    for (const button of choices.querySelectorAll('button')) {
      const pick = picks.indexOf(button.value);
      button.disabled = pick !== -1;
      button.querySelector('.derby-claim').textContent = pick === -1 ? '' : 'Picked by ' + order[pick].name;
    }
    undo.hidden = !picks.length;
    replay.hidden = Boolean(current && picks.length);
    derby.classList.remove('derby-running');
  }

  for (const room of rooms) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.value = room.id;
    button.className = 'derby-room';
    button.innerHTML = '<span class="derby-room-label"><b></b><small></small><em class="derby-claim"></em></span>';
    button.querySelector('b').textContent = room.name;
    button.querySelector('small').textContent = room.detail;
    item.append(button);
    choices.append(item);
  }
  choices.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!state || !button || button.disabled || state.picks.includes(button.value)) return;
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
    footer.querySelector('button').focus({preventScroll:true});
  });

  return {
    restore,
    visible:() => !panel.hidden,
    begin(order) {
      state = {order, picks:[]};
      save();
      render();
      derby.scrollTop = 0;
      turn.focus({preventScroll:true});
    },
    clear() {
      state = null;
      save();
      panel.hidden = true;
      course.hidden = false;
      footer.hidden = false;
      derby.scrollTop = 0;
    }
  };
}
