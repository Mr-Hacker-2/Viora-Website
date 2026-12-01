const CACHE_KEY = 'viora_weather_cache_v1';
const CACHE_TTL = 15 * 60e3;
const WMO = {
  0: ['Clear sky', 'clear'], 1: ['Mainly clear', 'clear'], 2: ['Partly cloudy', 'cloud'],
  3: ['Overcast', 'cloud'], 45: ['Fog', 'fog'], 48: ['Rime fog', 'fog'],
  51: ['Light drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Heavy drizzle', 'rain'],
  56: ['Freezing drizzle', 'snow'], 57: ['Heavy freezing drizzle', 'snow'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'snow'], 67: ['Heavy freezing rain', 'snow'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'],
  77: ['Snow grains', 'snow'], 80: ['Light rain showers', 'rain'], 81: ['Rain showers', 'rain'],
  82: ['Heavy rain showers', 'rain'], 85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm with hail', 'storm'], 99: ['Heavy thunderstorm with hail', 'storm']
};
const ICONS = { clear: '☀️', cloud: '☁️', fog: '🌫️', rain: '🌧️', snow: '❄️', storm: '⛈️' };

export function detectWeatherRequest(text) {
  const value = String(text || '').trim();
  if (!value || /\b(?:explain|write|build|create|implement|code|model|algorithm|essay|poem|define)\b/i.test(value)
    || /\b(?:weather\s+(?:api|app|widget|code|data|model|forecasting)|(?:api|app|widget|code|model)\s+(?:for|about)\s+weather)\b/i.test(value)) return false;
  if (/^(?:weather|forecast|temperature|rain|snow)$/i.test(value)) return true;
  return /\b(?:weather|forecast|temperature|temps?|rain(?:ing)?|snow(?:ing)?|wind(?:y)?|humidity|sunny|cloudy)\b/i.test(value)
    && /\b(?:what|how|will|is|are|should|could|today|tomorrow|week|forecast|temperature|temp|outside|in|for|give|show|near|nearby|here|at|current)\b/i.test(value);
}

export function extractWeatherLocation(text) {
  const value = String(text || '').replace(/\b(?:near\s+me|nearby|around\s+here|(?:in|at)\s+my\s+(?:area|location|city|town|home)|(?:at|near)\s+home|where\s+i\s+am|here)\b/ig, ' ');
  const match = value.match(/\b(?:in|at|for|around|near)\s+(.+?)(?=\s+(?:today|tomorrow|tonight|this|next|and|will|should|could|what|how|for|in|at|near)\b|[?.!;]|$)/i);
  if (!match) return '';
  const location = match[1].replace(/^(?:the\s+)?/i, '').trim();
  return /^(?:today|tomorrow|tonight|this week|next week|the week|right now|now)$/i.test(location) ? '' : location;
}

function readCache(now = Date.now()) {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const fresh = Object.fromEntries(Object.entries(value).filter(([, entry]) => Number.isFinite(entry?.savedAt) && now >= entry.savedAt && now - entry.savedAt < CACHE_TTL));
    if (Object.keys(fresh).length !== Object.keys(value).length) writeCache(fresh);
    return fresh;
  } catch { return {}; }
}
function writeCache(cache) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
}
export function clearCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch {}
}
async function getJson(url, fetchFn) {
  const response = await fetchFn(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Weather service returned HTTP ' + response.status + '. Please try again shortly.');
  return response.json();
}
function weatherForCode(code) {
  const [description, kind] = WMO[code] || ['Weather conditions', 'cloud'];
  return { description, kind, icon: ICONS[kind] };
}
function finite(value, label) {
  if (value == null || (typeof value === 'string' && !value.trim())) throw new Error('Weather service did not return ' + label + '. Please try again.');
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error('Weather service did not return ' + label + '. Please try again.');
  return number;
}
function normalizeForecast(data, location, now = Date.now()) {
  const current = data.current, daily = data.daily;
  if (!current || !daily || !Array.isArray(daily.time) || daily.time.length < 7) throw new Error('Weather service returned an incomplete seven-day forecast. Please try again.');
  const conditions = weatherForCode(finite(current.weather_code, 'current conditions'));
  const days = daily.time.slice(0, 7).map((date, index) => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date + 'T12:00:00Z'))) {
      throw new Error('Weather service returned an invalid forecast date. Please try again.');
    }
    const dayConditions = weatherForCode(finite(daily.weather_code[index], 'daily conditions'));
    const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
    const precipitation = daily.precipitation_probability_max?.[index];
    return {
      date, day: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday,
      high: finite(daily.temperature_2m_max[index], 'daily high'),
      low: finite(daily.temperature_2m_min[index], 'daily low'),
      precipitation: precipitation == null || precipitation === '' ? null : finite(precipitation, 'precipitation probability'),
      ...dayConditions
    };
  });
  if (typeof data.timezone !== 'string' || !data.timezone) throw new Error('Weather service did not return the forecast timezone. Please try again.');
  let dateParts;
  try { dateParts = new Intl.DateTimeFormat('en', { timeZone: data.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now)); }
  catch { throw new Error('Weather service returned an invalid forecast timezone. Please try again.'); }
  const currentDate = `${dateParts.find(part => part.type === 'year').value}-${dateParts.find(part => part.type === 'month').value}-${dateParts.find(part => part.type === 'day').value}`;
  const today = days.find(day => day.date === currentDate);
  if (!today) throw new Error('Weather service did not include today in the local forecast. Please try again.');
  const currentTime = String(current.time || '');
  const timeHasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(currentTime);
  const localTimestamp = Date.parse(timeHasZone ? currentTime : currentTime + 'Z');
  if (!timeHasZone && data.utc_offset_seconds == null) throw new Error('Weather service did not return the timezone offset for the observation. Please try again.');
  const offset = timeHasZone ? 0 : finite(data.utc_offset_seconds, 'timezone offset');
  const updatedAt = localTimestamp - offset * 1000;
  return {
    location: { name: location.name }, timezone: data.timezone,
    updatedAt: finite(updatedAt, 'observation time'),
    temperature: finite(current.temperature_2m, 'current temperature'),
    feelsLike: finite(current.apparent_temperature, 'feels-like temperature'),
    humidity: finite(current.relative_humidity_2m, 'humidity'),
    wind: finite(current.wind_speed_10m, 'wind speed'),
    high: today.high, low: today.low, ...conditions, days
  };
}
function coordinateKey(lat, lon) { return Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3); }

export async function getWeather(text, { location, fetchFn = fetch, now = Date.now() } = {}) {
  const query = extractWeatherLocation(text);
  let place;
  if (query) {
    const params = new URLSearchParams({ name: query, count: '1', language: 'en', format: 'json' });
    const geocoding = await getJson('https://geocoding-api.open-meteo.com/v1/search?' + params, fetchFn);
    place = geocoding.results?.[0];
    if (!place) throw new Error('I couldn’t find “' + query + '”. Try a city and country, such as “London, UK”.');
    const latitude = Number(place.latitude), longitude = Number(place.longitude);
    if (place.latitude == null || place.longitude == null || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new Error('The location service returned invalid coordinates for “' + query + '”. Try a different city name.');
    }
    place = { ...place, latitude, longitude };
  } else if (location && Number.isFinite(location.lat) && Number.isFinite(location.lon)) {
    if (location.lat < -90 || location.lat > 90 || location.lon < -180 || location.lon > 180) {
      throw new Error('The saved location is invalid. Share your location again or tell me a city.');
    }
    place = { latitude: location.lat, longitude: location.lon, name: 'Your location', admin1: '', country: '' };
  } else {
    throw new Error('To get local weather, share your location or tell me a city (for example, “weather in London”).');
  }
  const label = [place.name, place.admin1 && place.admin1 !== place.name ? place.admin1 : '', place.country].filter(Boolean).join(', ');
  const key = coordinateKey(place.latitude, place.longitude);
  const cache = readCache(now), cached = cache[key];
  if (cached && now >= cached.savedAt && now - cached.savedAt < CACHE_TTL && cached.data?.days?.length === 7) {
    return { ...cached.data, location: { name: label || cached.data.location?.name || 'Your location' } };
  }

  const params = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    forecast_days: '7', timezone: 'auto', temperature_unit: 'celsius', wind_speed_unit: 'kmh'
  });
  const data = await getJson('https://api.open-meteo.com/v1/forecast?' + params, fetchFn);
  const result = normalizeForecast(data, { name: label || 'Your location', latitude: place.latitude, longitude: place.longitude }, now);
  const next = Object.fromEntries(Object.entries(cache).slice(-11));
  next[key] = { savedAt: now, data: result };
  writeCache(next);
  return result;
}

export function temperature(value, unit = 'C') {
  const converted = unit === 'F' ? value * 9 / 5 + 32 : value;
  return Math.round(converted) + '°';
}
export function weatherCardHtml(weather, unit = 'C') {
  const esc = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
  const place = String(weather?.location?.name || 'Weather forecast');
  const kind = Object.hasOwn(ICONS, weather?.kind) ? weather.kind : 'cloud';
  const days = (Array.isArray(weather?.days) ? weather.days : []).slice(0, 7).map(day => {
    const item = day && typeof day === 'object' ? day : {};
    const icon = Object.hasOwn(ICONS, item.kind) ? ICONS[item.kind] : ICONS.cloud;
    return `<div class="weather-day"><span class="weather-day-name">${esc(item.day || '')}</span><span class="weather-day-icon" aria-label="${esc(item.description || 'Weather conditions')}">${icon}</span><span class="weather-day-temps"><b>${temperature(item.high, unit)}</b><span>${temperature(item.low, unit)}</span></span></div>`;
  }).join('');
  let observed = 'Time unavailable';
  if (Number.isFinite(weather?.updatedAt)) {
    try { observed = new Intl.DateTimeFormat(undefined, { timeZone: weather.timezone || 'UTC', hour: 'numeric', minute: '2-digit' }).format(weather.updatedAt); } catch {}
  }
  return `<section class="weather-card weather-${kind}" aria-label="Live weather for ${esc(place)}">
    <header class="weather-head"><div><span class="weather-kicker">LIVE WEATHER</span><h2>${esc(place)}</h2><p>${esc(weather?.description || 'Weather conditions')} <span>·</span> Updated ${esc(observed)}</p></div><button class="weather-unit" type="button" data-weather-unit="${unit === 'C' ? 'F' : 'C'}" aria-label="Switch to degrees ${unit === 'C' ? 'Fahrenheit' : 'Celsius'}" title="Switch temperature units">°${unit === 'C' ? 'C' : 'F'} <span>↔</span> °${unit === 'C' ? 'F' : 'C'}</button></header>
    <div class="weather-now"><span class="weather-current-icon" aria-hidden="true">${ICONS[kind]}</span><div class="weather-temperature">${temperature(weather?.temperature, unit)}</div><div class="weather-high-low"><span>H:${temperature(weather?.high, unit)}</span><span>L:${temperature(weather?.low, unit)}</span></div></div>
    <div class="weather-details"><div><span>Feels like</span><b>${temperature(weather?.feelsLike, unit)}</b></div><div><span>Wind</span><b>${Math.round(Number(weather?.wind))} km/h</b></div><div><span>Humidity</span><b>${Math.round(Number(weather?.humidity))}%</b></div><div><span>Today's range</span><b>${temperature(weather?.low, unit)}–${temperature(weather?.high, unit)}</b></div></div>
    <div class="weather-forecast" aria-label="Seven-day forecast">${days}</div>
    <footer class="weather-credit">Live data · Open-Meteo</footer>
  </section>`;
}

export function explanationFacts(weather, unit = 'C') {
  const suffix = unit === 'F' ? 'F' : 'C';
  const showTemp = value => temperature(value, unit) + suffix;
  const dayLines = weather.days.map(day => `${day.day} ${day.date}: ${day.description}, high ${showTemp(day.high)}, low ${showTemp(day.low)}${day.precipitation == null ? '' : ', precipitation probability ' + day.precipitation + '%'}`).join('\n');
  return `Verified live weather from Open-Meteo. Location: ${weather.location.name}. Local timezone: ${weather.timezone}. Observed: ${new Date(weather.updatedAt).toISOString()}. Current: ${showTemp(weather.temperature)}, feels like ${showTemp(weather.feelsLike)}, ${weather.description}, humidity ${weather.humidity}%, wind ${weather.wind} km/h. Today's high ${showTemp(weather.high)} and low ${showTemp(weather.low)}.\nSeven-day forecast:\n${dayLines}`;
}
