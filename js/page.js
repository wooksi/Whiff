// where the weather is from (open-meteo.com, no key needed)
const PLACE = 'latitude=54.8985&longitude=23.9036';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;

// ---- greeting and clock
const greeting = (h) => (h < 5 || h >= 22 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
(function tick() {
  const d = new Date();
  $('#hello').textContent = greeting(d.getHours());
  $('#time').textContent = d.toLocaleTimeString('en-GB');
  setTimeout(tick, 1000 - d.getMilliseconds());
})();

// ---- weather: the number switches between °C and °F
const SKY = {
  0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'freezing fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'showers', 81: 'showers', 82: 'heavy showers',
  85: 'snow showers', 86: 'snow showers', 95: 'thunderstorm', 96: 'thunder and hail', 99: 'thunder and hail',
};
let celsius = null;
let unit = localStorage.unit === 'F' ? 'F' : 'C';
function showTemp() {
  const t = Math.round(unit === 'C' ? celsius : celsius * 1.8 + 32);
  $('#temp').textContent = `${t < 0 ? '−' : ''}${Math.abs(t)} °${unit}`;
  $('#temp').title = `Show °${unit === 'C' ? 'F' : 'C'}`;
}
async function weather() {
  try {
    const w = (await (await fetch(`https://api.open-meteo.com/v1/forecast?${PLACE}&current_weather=true`)).json()).current_weather;
    celsius = w.temperature;
    showTemp();
    $('#sky').textContent = SKY[w.weathercode] ?? '';
    $('#weather').hidden = false;
  } catch {} // offline: just the clock
}
$('#temp').onclick = () => {
  unit = localStorage.unit = unit === 'C' ? 'F' : 'C';
  showTemp();
};
weather();
setInterval(weather, 30 * 60_000);

// ---- search
const form = $('form'), input = $('input'), shelf = $('.shelf'), mark = $('.mark');
const items = [...shelf.querySelectorAll('.item')];
const engine = () => shelf.querySelector('[aria-pressed="true"]');
let nudge = () => {};

// slides the lens under the chosen engine
function placeMark() {
  const a = engine().getBoundingClientRect(), s = shelf.getBoundingClientRect();
  mark.style.width = a.width.toFixed(1) + 'px';
  mark.style.transform = `translateX(${(a.left - s.left).toFixed(1)}px)`;
  mark.style.opacity = '1';
  nudge();
}
shelf.onclick = (e) => {
  const item = e.target.closest('.item');
  if (!item) return;
  for (const i of items) i.ariaPressed = String(i === item);
  input.ariaLabel = 'Search with ' + item.textContent;
  placeMark();
  input.focus();
};
form.onsubmit = (e) => {
  e.preventDefault();
  const q = input.value.trim();
  if (!q) return;
  window.open(engine().dataset.url + encodeURIComponent(q), '_blank', 'noopener');
  input.value = '';
};
new ResizeObserver(placeMark).observe(shelf);
document.fonts.ready.then(placeMark);
requestAnimationFrame(() => (mark.dataset.live = ''));

// ---- china club bangers
// mai stands in the background, made of its characters; she dances while the music plays
const mai = $('#mai'), song = $('#song');
const party = () => !song.paused && !song.ended;
const picture = (src) => Object.assign(new Image(), { src, onload: () => nudge() });
const figure = { el: mai, still: picture('assets/mai-glyphs.webp'), dance: picture('assets/march-glyphs.webp'), frames: 10, frameMs: 100, dancing: party };
mai.onclick = () => (song.paused ? song.play().catch(() => {}) : song.pause());
song.onplay = song.onpause = song.onended = () => {
  mai.ariaPressed = String(party());
  root.classList.toggle('party', party());
  nudge();
};

// ---- the background and the glass, once the page itself is there
import('./scene.js')
  .then(({ start, addPiece, nudge: wake, reveal }) => {
    nudge = wake;
    addPiece({ el: $('.field'), rad: 999, z: 0, alpha: reveal });
    addPiece({ el: shelf, lens: mark, rad: 999, z: 1, alpha: reveal });
    start($('.bg'), figure);
  })
  .catch(() => root.classList.add('noglass', 'shown'));
