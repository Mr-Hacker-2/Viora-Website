const CACHE_KEY = 'viora_weather_cache_v1';
const CACHE_TTL = 15 * 60e3;
const SCHEMA = 2;
const WMO = {
   0: ['Clear sky', 'clear'], 1: ['Mainly clear', 'clear'], 2: ['Partly cloudy', 'partly'],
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
const SNOW_CODES = [71, 73, 75, 77, 85, 86];
/* Emoji stay in the stored data for older code that reads weather.icon; the card itself draws SVG art. */
const ICONS = { clear: '\u2600\uFE0F', partly: '\u26C5', cloud: '\u2601\uFE0F', fog: '\uD83C\uDF2B\uFE0F', rain: '\uD83C\uDF27\uFE0F', snow: '\u2744\uFE0F', storm: '\u26C8\uFE0F' };
const CLOUD = '<path d="M20 47h25a10.5 10.5 0 0 0 1.6-20.9A15 15 0 0 0 17.8 29.500 8.700 8.700 0 0 0 20 47z" fill="#efeaff"/>';
const SUN = '<circle cx="32" cy="32" r="11.500" fill="#ffd166"/><path d="M32 7v6M32 51v6M7 32h6M51 32h6M14.300 14.300l4.200 4.200M45.500 45.500l4.200 4.200M14.300 49.700l4.200-4.200M45.500 18.500l4.200-4.200" stroke="#ffd166" stroke-width="3.500" stroke-linecap="round"/>';
const MOON = '<path d="M42 46A19 19 0 0 1 28 12a16 16 0 1 0 14 34z" fill="#e7e0ff"/>';
function art(kind, night) {
   const body = night ? MOON : SUN;
   switch (kind) {
     case 'clear': return body;
     case 'partly': return `<g transform="translate(-2 -4) scale(.7)">${body}</g><g transform="translate(6 6) scale(.9)">${CLOUD}</g>`;
     case 'rain': return `<g transform="translate(0 -7)">${CLOUD}</g><path d="M23 50l-2.500 6M33 50l-2.500 6M43 50l-2.500 6" stroke="#8ab4ff" stroke-width="3.200" stroke-linecap="round"/>`;
     case 'snow': return `<g transform="translate(0 -7)">${CLOUD}</g><g fill="#fff"><circle cx="23" cy="52" r="2.600"/><circle cx="33" cy="56" r="2.600"/><circle cx="43" cy="52" r="2.600"/></g>`;
     case 'storm': return `<g transform="translate(0 -9)">${CLOUD}</g><path d="M35 37l-9 13h6.500l-3 10 11-14h-6.500z" fill="#ffd166"/>`;
     case 'fog': return `<g transform="translate(0 -6)">${CLOUD}</g><path d="M16 46h32M20 53h28" stroke="#cbc3f2" stroke-width="3.200" stroke-linecap="round"/>`;
     default: return CLOUD;
   }
}
function svg(kind, night, cls) {
   const safe = Object.hasOwn(ICONS, kind) ? kind : 'cloud';
   return `<svg class="wx-art ${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${art(safe, night)}</svg>`;
}
export function detectWeatherRequest(text) {
   const value = String(text || '').trim();
   if (!value || /\b(?:explain|write|build|create|implement|code|model|algorithm|essay|poem|define)\b/i.test(value)
     || /\b(?:weather\s+(?:api|app|widget|code|data|model|forecasting)|(?:api|app|widget|code|model)\s+(?:for|about)\s+weather)\b/i.test(value)) return false;
   if (/^(?:weather|forecast|temperature|rain|snow)$/i.test(value)) return true;
   return /\b(?:weather|forecast|temperature|temps?|rain(?:ing)?|snow(?:ing)?|wind(?:y)?|humidity|sunny|cloudy)\b/i.test(value)
     && /\b(?:what|how|will|is|are|should|could|today|tomorrow|week|weekend|forecast|temperature|temp|outside|in|for|give|show|near|nearby|here|at|current)\b/i.test(value);
}
export function extractWeatherLocation(text) {
   const value = String(text || '').replace(/\b(?:near\s+me|nearby|around\s+here|(?:in|at)\s+my\s+(?:area|location|city|town|home)|(?:at|near)\s+home|where\s+i\s+am|here)\b/ig, ' ');
   const match = value.match(/\b(?:in|at|for|around|near)\s+(.+?)(?=\s+(?:today|tomorrow|tonight|this|next|and|will|should|could|what|how|for|in|at|near)\b|[?.!;]|$)/i);
   if (!match) return '';
   const location = match[1].replace(/^(?:the\s+)?/i, '').trim();
   return /^(?:today|tomorrow|tonight|this week|next week|the week|right now|now|a week|the weekend|7 days|seven days)$/i.test(location) ? '' : location;
}
/* Which part of the forecast the person asked about: today, tomorrow, the weekend or the whole week. */
export function detectForecastPeriod(text) {
   const value = String(text || '').toLowerCase();
   if (/\bweekend\b|\bsaturday\b|\bsunday\b/.test(value)) return 'weekend';
   if (/\btomorrow\b/.test(value)) return 'tomorrow';
   if (/\b(?:7|seven)[- ]days?\b|\bweek(?:ly)?\b|\bforecast\b|\bnext few days\b/.test(value)) return 'week';
   return 'today';
}
export function detectWeatherTopic(text) {
   const value = String(text || '').toLowerCase();
   if (/\b(?:snow(?:ing|fall|y)?|flurries|blizzard)\b/.test(value)) return 'snow';
   if (/\b(?:rain(?:ing|y)?|umbrella|showers?|drizzle|storm(?:s|y)?)\b/.test(value)) return 'rain';

  if (/\b(?:temperature|temps?|how (?:hot|cold|warm))\b/.test(value)) return 'temperature';
  return '';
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
/* Provider times are local ISO strings such as 2026-12-01T07:34. They are read as text, never through the browser's own timezone. */
function timeParts(value) {
   const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(String(value || ''));
   return match ? { date: match[1], hour: Number(match[2]), minute: Number(match[3]) } : null;
}
function clock(value) {
   const parts = timeParts(value);
   return parts ? ((parts.hour % 12) || 12) + ':' + String(parts.minute).padStart(2, '0') + ' ' + (parts.hour < 12 ? 'AM' : 'PM') : '';
}
function hourLabel(value) {
   const parts = timeParts(value);
   return parts ? ((parts.hour % 12) || 12) + (parts.hour < 12 ? ' AM' : ' PM') : '';
}
function buildHours(data, current) {
   const hourly = data.hourly, daily = data.daily;
   if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.temperature_2m) || !Array.isArray(hourly.weather_code)) return [];
   const from = String(current.time || '').slice(0, 13) + ':00';
   const start = hourly.time.findIndex(time => typeof time === 'string' && time >= from);
   if (start < 0) return [];
   const hours = [];
   for (let index = start; index < hourly.time.length && hours.length < 12; index++) {
     const temp = hourly.temperature_2m[index], code = hourly.weather_code[index], time = hourly.time[index];
     if (!timeParts(time) || temp == null || code == null || !Number.isFinite(Number(temp)) || !Number.isFinite(Number(code))) continue;
     const dayIndex = Array.isArray(daily.time) ? daily.time.indexOf(time.slice(0, 10)) : -1;
     const rise = daily.sunrise?.[dayIndex], set = daily.sunset?.[dayIndex];
     const night = typeof rise === 'string' && typeof set === 'string' ? (time < rise || time >= set) : false;
     const chance = hourly.precipitation_probability?.[index];
     const { description, kind } = weatherForCode(Number(code));
     hours.push({
       time, temperature: Number(temp), night, description, kind,
       precipitation: chance == null || chance === '' || !Number.isFinite(Number(chance)) ? null : Number(chance)
     });
   }
   return hours;
}
function normalizeForecast(data, location, now = Date.now()) {
   const current = data.current, daily = data.daily;
   if (!current || !daily || !Array.isArray(daily.time) || daily.time.length < 7) throw new Error('Weather service returned an incomplete seven-day forecast. Please try again.');
   const currentCode = finite(current.weather_code, 'current conditions');
   const conditions = weatherForCode(currentCode);
   const days = daily.time.slice(0, 7).map((date, index) => {

     if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date + 'T12:00:00Z'))) {
        throw new Error('Weather service returned an invalid forecast date. Please try again.');
     }
     const code = finite(daily.weather_code[index], 'daily conditions');
     const dayConditions = weatherForCode(code);
     const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
     const precipitation = daily.precipitation_probability_max?.[index];
     return {
        date, day: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday, code,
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
  const result = {
     v: SCHEMA, location: { name: location.name }, timezone: data.timezone,
     updatedAt: finite(updatedAt, 'observation time'),
     temperature: finite(current.temperature_2m, 'current temperature'),
     feelsLike: finite(current.apparent_temperature, 'feels-like temperature'),
     humidity: finite(current.relative_humidity_2m, 'humidity'),
     wind: finite(current.wind_speed_10m, 'wind speed'),
     high: today.high, low: today.low, code: currentCode, ...conditions, days
  };
  /* Optional extras are added only when the provider really returned them; nothing is filled in. */
  if (current.is_day != null && Number.isFinite(Number(current.is_day))) result.isDay = Number(current.is_day) === 1;
  const rise = daily.sunrise?.[0], set = daily.sunset?.[0];
  if (timeParts(rise)) result.sunrise = rise;
  if (timeParts(set)) result.sunset = set;
  const uv = daily.uv_index_max?.[0];
  if (uv != null && uv !== '' && Number.isFinite(Number(uv))) result.uvMax = Number(uv);
  const hours = buildHours(data, current);
  if (hours.length) result.hourly = hours;
  return result;
}
function coordinateKey(lat, lon) { return Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3); }
/* Turns device coordinates into a city name. Coordinates are rounded to about 1 km first; any failure just keeps "Your location". */
async function reverseName(lat, lon, fetchFn) {
  let timer = 0;
  try {
     const params = new URLSearchParams({ latitude: Number(lat).toFixed(2), longitude: Number(lon).toFixed(2), localityLanguage: 'en' });
     const controller = typeof AbortController === 'function' ? new AbortController() : null;
     if (controller) timer = setTimeout(() => controller.abort(), 4000);
     const response = await fetchFn('https://api.bigdatacloud.net/data/reverse-geocode-client?' + params, { headers: { Accept: 'application/json' }, signal: controller?.signal });
     if (!response.ok) return '';
     const data = await response.json();
     const city = String(data.city || data.locality || '').trim();
     if (!city) return '';
     const region = String(data.principalSubdivision || '').trim();
     return [city, region && region !== city ? region : '', String(data.countryName || '').trim()].filter(Boolean).join(', ');
  } catch { return ''; }
  finally { if (timer) clearTimeout(timer); }
}
export async function getWeather(text, { location, fetchFn = fetch, now = Date.now() } = {}) {
  const query = extractWeatherLocation(text);
  const ask = { focus: detectForecastPeriod(text), topic: detectWeatherTopic(text) };
  let place, fromDevice = false;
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
     fromDevice = true;
  } else {
     throw new Error('To get local weather, share your location or tell me a city (for example, “weather in London”).');
  }
  const label = [place.name, place.admin1 && place.admin1 !== place.name ? place.admin1 : '', place.country].filter(Boolean).join(', ');
  const key = coordinateKey(place.latitude, place.longitude);
  const cache = readCache(now), cached = cache[key];
  if (cached && now >= cached.savedAt && now - cached.savedAt < CACHE_TTL && cached.data?.days?.length === 7 && cached.data?.v === SCHEMA) {
     const name = fromDevice ? (cached.data.location?.name || 'Your location') : (label || cached.data.location?.name || 'Your location');
     return { ...cached.data, location: { name }, ...ask };
  }
  const params = new URLSearchParams({
     latitude: String(place.latitude), longitude: String(place.longitude),
     current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
     hourly: 'temperature_2m,precipitation_probability,weather_code',
     daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max',
     forecast_days: '7', timezone: 'auto', temperature_unit: 'celsius', wind_speed_unit: 'kmh'
  });
  const [data, cityName] = await Promise.all([
     getJson('https://api.open-meteo.com/v1/forecast?' + params, fetchFn),
     fromDevice ? reverseName(place.latitude, place.longitude, fetchFn) : Promise.resolve('')
  ]);
  const result = normalizeForecast(data, { name: (fromDevice ? cityName : label) || 'Your location' }, now);
  const next = Object.fromEntries(Object.entries(cache).slice(-11));
  next[key] = { savedAt: now, data: result };
  writeCache(next);
  return { ...result, ...ask };
}
export function temperature(value, unit = 'C') {
  const converted = unit === 'F' ? value * 9 / 5 + 32 : value;
  return Math.round(converted) + '°';
}
function speed(value, unit) {
  const number = Number(value);
  return unit === 'F' ? Math.round(number * 0.621371) + ' mph' : Math.round(number) + ' km/h';
}
function uvLabel(value) {
  return value < 3 ? 'Low' : value < 6 ? 'Moderate' : value < 8 ? 'High' : value < 11 ? 'Very high' : 'Extreme';
}
function focusIndexes(days, focus) {
  if (focus === 'tomorrow') return [1];
  if (focus === 'weekend') return days.map((day, index) => [0, 6].includes(new Date(String(day.date) + 'T12:00:00Z').getUTCDay()) ? index : -1).filter(index => index >= 0);
  return [];
}
const esc = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
export function weatherCardHtml(weather, unit = 'C') {
  const place = String(weather?.location?.name || 'Weather forecast');
  const kind = Object.hasOwn(ICONS, weather?.kind) ? weather.kind : 'cloud';
  const night = weather?.isDay === false;
  const allDays = (Array.isArray(weather?.days) ? weather.days : []).slice(0, 7).map(day => day && typeof day === 'object' ? day : {});
  const focused = focusIndexes(allDays, weather?.focus);
  const days = allDays.map((item, index) => {
     const dayKind = Object.hasOwn(ICONS, item.kind) ? item.kind : 'cloud';
     const rain = item.precipitation == null ? '' : `<span class="weather-day-rain">${Math.round(Number(item.precipitation))}%</span>`;
     return `<div class="weather-day${index === 0 ? ' is-today' : ''}${focused.includes(index) ? ' is-focus' : ''}"><span class="weather-day-name">${esc(item.day || '')}</span><span class="weather-day-icon" role="img" aria-label="${esc(i
tem.description || 'Weather conditions')}">${svg(dayKind, false, 'wx-sm')}</span><span class="weather-day-temps"><b>${temperature(item.high, unit)}</b><span>${temperature(item.low, unit)}</span></span>${rain}</div>`;
  }).join('');
  const hours = (Array.isArray(weather?.hourly) ? weather.hourly : []).slice(0, 12).map((item, index) => {
     const hourKind = Object.hasOwn(ICONS, item?.kind) ? item.kind : 'cloud';
     const rain = item?.precipitation == null ? '' : `<i>${Math.round(Number(item.precipitation))}%</i>`;
     return `<div class="weather-hour"><span>${index === 0 ? 'Now' : esc(hourLabel(item?.time))}</span><span role="img" aria-label="${esc(item?.description || 'Weather conditions')}">${svg(hourKind, item?.night === true, 'wx-xs')}</span><b>${temperature(item?.temperature, unit)}</b>${rain}</div>`;
  }).join('');
  let observed = 'Time unavailable', localNow = '';
  if (Number.isFinite(weather?.updatedAt)) {
     try { observed = new Intl.DateTimeFormat(undefined, { timeZone: weather.timezone || 'UTC', hour: 'numeric', minute: '2-digit' }).format(weather.updatedAt); } catch {}
     try { localNow = new Intl.DateTimeFormat(undefined, { timeZone: weather.timezone || 'UTC', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(Date.now()); } catch {}
  }
  const items = [
     ['Feels like', temperature(weather?.feelsLike, unit)],
     ['Wind', speed(weather?.wind, unit)],
     ['Humidity', Math.round(Number(weather?.humidity)) + '%']
  ];
  if (allDays[0]?.precipitation != null) items.push(['Precipitation', Math.round(Number(allDays[0].precipitation)) + '%']);
  if (Number.isFinite(weather?.uvMax)) items.push(['UV index', Math.round(weather.uvMax) + ' · ' + uvLabel(weather.uvMax)]);
  if (clock(weather?.sunrise)) items.push(['Sunrise', clock(weather.sunrise)]);
  if (clock(weather?.sunset)) items.push(['Sunset', clock(weather.sunset)]);
  const details = items.map(([label, value]) => `<div><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('');
  return `<section class="weather-card weather-${kind}${night ? ' is-night' : ''}" aria-label="Live weather for ${esc(place)}">
     <div class="weather-sky" aria-hidden="true">${svg(kind, night, 'wx-lg')}</div>
     <header class="weather-head"><div><span class="weather-kicker">VIORA WEATHER · LIVE</span><h2>${esc(place)}</h2><p>${localNow ? 'Local time ' + esc(localNow) : ''}</p></div><button class="weather-unit" type="button" data-weather-unit="${unit === 'C' ? 'F' : 'C'}" aria-label="Switch to degrees ${unit === 'C' ? 'Fahrenheit' : 'Celsius'}" title="Switch temperature units">°${unit === 'C' ? 'C' : 'F'} <span>↔</span> °${unit === 'C' ? 'F' : 'C'}</button></header>
     <div class="weather-now"><div class="weather-temperature">${temperature(weather?.temperature, unit)}</div><div class="weather-now-side"><span class="weather-condition">${esc(weather?.description || 'Weather conditions')}</span><span class="weather-high-low"><span>H:${temperature(weather?.high, unit)}</span><span>L:${temperature(weather?.low, unit)}</span></span></div></div>
     <div class="weather-details">${details}</div>
     ${hours ? `<h3 class="weather-section">HOURLY</h3><div class="weather-hours" aria-label="Hourly forecast">${hours}</div>` : ''}
     <h3 class="weather-section">7-DAY FORECAST</h3>
     <div class="weather-forecast" aria-label="Seven-day forecast">${days}</div>
     <footer class="weather-credit">Updated ${esc(observed)} · Open-Meteo</footer>
  </section>`;
}
export function explanationFacts(weather, unit = 'C') {
  const suffix = unit === 'F' ? 'F' : 'C';
  const showTemp = value => temperature(value, unit) + suffix;
  const dayLines = weather.days.map(day => `${day.day} ${day.date}: ${day.description}, high ${showTemp(day.high)}, low ${showTemp(day.low)}${day.precipitation == null ? '' : ', precipitation probability ' + day.precipitation + '%'}`).join('\n');
  const lines = [`Verified live weather from Open-Meteo. Location: ${weather.location.name}. Local timezone: ${weather.timezone}. Observed: ${new Date(weather.updatedAt).toISOString()}. Current: ${showTemp(weather.temperature)}, feels like ${showTemp(weather.feelsLike)}, ${weather.description}, humidity ${weather.humidity}%, wind ${weather.wind} km/h. Today's high ${showTemp(weather.high)} and low ${showTemp(weather.low)}.`];
  const extras = [];
  if (Number.isFinite(weather.uvMax)) extras.push(`today's maximum UV index ${Math.round(weather.uvMax)} (${uvLabel(weather.uvMax)})`);
  if (weather.sunrise && weather.sunset) extras.push(`sunrise ${clock(weather.sunrise)}, sunset ${clock(weather.sunset)} local time`);
  if (extras.length) lines.push('Also: ' + extras.join('; ') + '.');
  if (Array.isArray(weather.hourly) && weather.hourly.length) {
     lines.push('Next hours: ' + weather.hourly.map(hour => `${hourLabel(hour.time)} ${showTemp(hour.temperature)} ${hour.description}${hour.precipitation == null ? '' : ' ' + hour.precipitation + '%'}`).join(', ') + '.');
  }
  lines.push('Seven-day forecast:\n' + dayLines);
  const periods = { today: 'today', tomorrow: 'tomorrow', weekend: 'this weekend', week: 'the coming week' };
  if (periods[weather.focus] && weather.focus !== 'today') lines.push(`The person asked about ${periods[weather.focus]}; answer for that period from the forecast above.`);
  if (weather.topic === 'snow') {
     const snowDays = weather.days.filter(day => SNOW_CODES.includes(day.code));
     lines.push(snowDays.length ? 'Snow is forecast on: ' + snowDays.map(day => `${day.day} (${day.description})`).join(', ') + '.' : 'No snow is forecast in the next seven days.');
  } else if (weather.topic === 'rain') {
     const wet = weather.days.filter(day => day.kind === 'rain' || day.kind === 'storm');
     lines.push(wet.length ? 'Rain or storms are forecast on: ' + wet.map(day => `${day.day} (${day.description}${day.precipitation == null ? '' : ', ' + day.precipitation + '%'})`).join(', ') + '.' : 'No rain is forecast in the next seven days.');
  }

    return lines.join('\n');
}