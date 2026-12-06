// Dates stay attached to the trip, even if the field guide is opened months later.
const days = [...document.querySelectorAll('.weather-day')];
const dates = days.map(day => day.querySelector('time').dateTime);
const cacheKey = 'cabin-trip:saugerties:forecast:' + dates[0];
const source = document.querySelector('.weather-source');
const unitLabel = document.querySelector('#weather-unit');
const unitNote = document.querySelector('.unit-note');
let celsius = false;
let temperatures = days.map(day => ({
  high:Number(day.querySelector('.day-high').textContent),
  low:Number(day.querySelector('.day-low').textContent)
}));
const localDate = new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'
});

const conditions = [
  [[0], 'sunny', 'Clear skies'], [[1], 'fair', 'Mostly sunny'],
  [[2], 'partly', 'Partly cloudy'], [[3], 'cloudy', 'Overcast'],
  [[45, 48], 'fog', 'Fog'],
  [[51, 53, 55], 'rain', 'Drizzle'], [[56, 57], 'ice', 'Freezing drizzle'],
  [[61, 63, 65], 'rain', 'Rain'], [[66, 67], 'ice', 'Freezing rain'],
  [[71, 73, 75, 77], 'snow', 'Snow'], [[80, 81, 82], 'rain', 'Rain showers'],
  [[85, 86], 'snow', 'Snow showers'], [[95, 96, 99], 'storm', 'Thunderstorms']
];
function usable(record) {
  return record && Number.isFinite(record.readAt) && Array.isArray(record.rows)
    && record.rows.length === dates.length && record.rows.every((row, i) =>
      row?.date === dates[i] && Number.isFinite(row.high) && Number.isFinite(row.low)
      && conditions.some(([codes]) => codes.includes(row.code)));
}
function displayTemperatures() {
  const degrees = f => Math.round(celsius ? (f - 32) * 5 / 9 : f);
  temperatures.forEach(({high, low}, i) => {
    days[i].querySelector('.day-high').textContent = degrees(high);
    days[i].querySelector('.day-low').textContent = degrees(low);
  });
  unitLabel.textContent = celsius ? '°C' : '°F';
  unitNote.textContent = celsius ? 'Freedom units' : 'Switch to Celsius';
  unitNote.setAttribute('aria-label', celsius ? 'Freedom units (switch to Fahrenheit)' : 'Switch to Celsius');
}
unitNote.addEventListener('click', () => {
  celsius = !celsius;
  displayTemperatures();
});
unitNote.hidden = false;

function writeForecast(record) {
  temperatures = record.rows;
  displayTemperatures();
  for (const [i, row] of record.rows.entries()) {
    const day = days[i];
    const [, sky, text] = conditions.find(([codes]) => codes.includes(row.code));
    day.dataset.sky = sky;
    day.querySelector('.sky-description').textContent = text;
    const mercuryTop = Math.max(5, Math.min(30, 31 - (row.high + 5) * .33));
    day.querySelector('.mercury').setAttribute('d', 'M10 33V' + mercuryTop.toFixed(1));
    day.querySelector('.wet-chance').textContent = Number.isFinite(row.precip) ? Math.round(row.precip) + '% precip.' : '';
  }
  const stamp = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}).format(record.readAt);
  source.querySelector('span').textContent = 'Read ' + stamp + ' ET';
  const link = source.querySelector('a');
  link.href = 'https://open-meteo.com/';
  link.textContent = 'Open-Meteo';
}
async function refresh() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(cacheKey)); } catch { /* Printed page still works. */ }
  if (usable(saved)) writeForecast(saved);
  if (localDate.format(new Date()) > dates[dates.length - 1]) return;
  const params = new URLSearchParams({
    latitude:'42.003', longitude:'-73.990', timezone:'America/New_York', temperature_unit:'fahrenheit',
    start_date:dates[0], end_date:dates[dates.length - 1],
    daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  });
  try {
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {cache:'no-store'});
    if (!res.ok) return;
    const {daily} = await res.json();
    const record = {readAt:Date.now(), rows:daily.time.map((date, i) => ({
      date, code:daily.weather_code[i], high:daily.temperature_2m_max[i], low:daily.temperature_2m_min[i],
      precip:daily.precipitation_probability_max?.[i]
    }))};
    if (!usable(record)) return;
    writeForecast(record);
    try { localStorage.setItem(cacheKey, JSON.stringify(record)); } catch { /* No offline cache. */ }
  } catch { /* Keep the dated, sourced forecast already on the paper. */ }
}
refresh();
addEventListener('pageshow', event => { if (event.persisted) refresh(); });
