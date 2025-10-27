const weatherIconElem = document.getElementById('weather-icon');
const currentTempElem = document.getElementById('current-temp');
const tempCelsiusElem = document.getElementById('temp-celsius');
const tempFahrenheitElem = document.getElementById('temp-fahrenheit');

const weatherCodeMap = {
  0: "☀️",    //Clear sky
  1: "🌤️",   //Mainly clear
  2: "⛅",    //Partly cloudy
  3: "☁️",    //Overcast
  45: "🌫️",   //Fog
  48: "🌫️",   //Depositing rime fog
  51: "🌦️",   //Drizzle: Light
  53: "🌦️",   //Drizzle: Moderate
  55: "🌧️",   //Drizzle: Dense
  61: "🌧️",   //Rain: Slight
  63: "🌧️",   //Rain: Moderate
  65: "🌧️",   //Rain: Heavy
  71: "❄️",   //Snow: Slight
  73: "❄️",   //Snow: Moderate
  75: "❄️",   //Snow: Heavy
  95: "⚡",    //Thunderstorm: Slight or moderate
  99: "⚡❄️",  //Thunderstorm with heavy hail
};

let currentUnit = 'C';

//fetch weather for k*unas
async function fetchWeather(unit = 'C') {
  const tempUnit = unit === 'C' ? 'celsius' : 'fahrenheit';
  const url = `https://api.open-meteo.com/v1/forecast?latitude=54.8985&longitude=23.9036&current_weather=true&temperature_unit=${tempUnit}`;
  
  try {
    const response = await fetch(url);
    const data = await response.json();

    const weather = data.current_weather;
    const emoji = weatherCodeMap[weather.weathercode] || "🌈";

    currentTempElem.textContent = `${Math.round(weather.temperature)}`;
    weatherIconElem.textContent = emoji;

    tempCelsiusElem.classList.toggle('active', unit === 'C');
    tempFahrenheitElem.classList.toggle('active', unit === 'F');

    currentUnit = unit;
  } catch (err) {
    console.error('Weather fetch error:', err);
    currentTempElem.textContent = 'N/A';
    weatherIconElem.textContent = '⚠️';
  }
}

tempCelsiusElem.addEventListener('click', () => {
  if (currentUnit !== 'C') fetchWeather('C');
});
tempFahrenheitElem.addEventListener('click', () => {
  if (currentUnit !== 'F') fetchWeather('F');
});

// Initial fetch
document.addEventListener('DOMContentLoaded', () => fetchWeather('C'));