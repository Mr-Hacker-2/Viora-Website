import test from 'node:test';
import assert from 'node:assert/strict';
import * as Weather from '../assets/x/weather.js';
import * as Location from '../assets/x/location.js';
const storage = new Map();
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) };
const NOW = Date.parse('2026-12-01T19:00:00Z');
const hours = Array.from({ length: 48 }, (_, i) => `2026-12-0${1 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
const forecast = {
   timezone: 'America/Detroit', utc_offset_seconds: -18000,
   current: { time: '2026-12-01T14:00', temperature_2m: 4, relative_humidity_2m: 67, apparent_temperature: 1, wind_speed_10m: 13, precipitation: 0.1, weather_code: 3 },
   daily: {
     time: Array.from({ length: 7 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`),
     weather_code: [3, 61, 0, 2, 71, 3, 1],
     temperature_2m_max: [8, 7, 9, 6, 2, 3, 5], temperature_2m_min: [-1, 0, 2, 1, -3, -2, 0],
     precipitation_probability_max: [10, 80, 0, 15, 20, 5, 0]
   }
};
const rich = {
   ...forecast, current: { ...forecast.current, is_day: 1 },
   hourly: { time: hours, temperature_2m: hours.map((_, i) => i), weather_code: hours.map(() => 3), precipitation_probability: hours.map(() => 20) },
   daily: { ...forecast.daily, sunrise: forecast.daily.time.map(d => d + 'T07:34'), sunset: forecast.daily.time.map(d => d + 'T16:57'), uv_index_max: [1.4, 2, 2, 2, 1, 1, 1] }
};
function fetchFixture(url) { return fixtureWith(url, forecast); }
function fixtureWith(url, body) {
   const p = new URL(url);
   if (p.hostname === 'geocoding-api.open-meteo.com') {
     const london = p.searchParams.get('name').toLowerCase().includes('london');
     const place = london ? { name: 'London', admin1: 'England', country: 'United Kingdom', latitude: 51.5, longitude: -0.12 } : { name: 'Dearborn Heights', admin1: 'Michigan', country: 'United States', latitude: 42.34, longitude: -83.29 };
     return Promise.resolve({ ok: true, json: async () => ({ results: [place] }) });
   }
   const isLondon = p.searchParams.get('latitude') === '51.5';
   return Promise.resolve({ ok: true, json: async () => isLondon ? { ...body, timezone: 'Europe/London', utc_offset_seconds: 0 } : body });
}
test('intent + location', () => {
   for (const q of ["What's the weather?", "What's the weather today?", 'Weather tomorrow?', 'Will it rain this week?', "What's the temperature outside?", "What's the weather nearby?", "What's the weather in London?", 'Give me a 7-day forecast', 'Is it going to snow?', "What's the weather this weekend?"])
     assert.equal(Weather.detectWeatherRequest(q), true, q);
   for (const q of ['Build a weather API client', 'Explain a weather forecasting model', 'Write an essay about rain']) assert.equal(Weather.detectWeatherRequest(q), false, q);
   assert.equal(Weather.extractWeatherLocation("What's the weather in Dearborn Heights?"), 'Dearborn Heights');
   assert.equal(Weather.extractWeatherLocation("What's the weather in London, UK tomorrow?"), 'London, UK');
   for (const q of ['Weather nearby', 'Weather in my area', 'Weather at home', 'Will it rain this week?', 'Weather tomorrow', 'Give me a 7-day forecast', "What's the weather this weekend?", 'Is it going to snow?'])
     assert.equal(Weather.extractWeatherLocation(q), '', q);
});
test('period + topic detection', () => {
   const p = Weather.detectForecastPeriod;
   assert.equal(p('Will it rain tomorrow?'), 'tomorrow');
   assert.equal(p("What's the weather this weekend?"), 'weekend');
   assert.equal(p('Give me a 7-day forecast'), 'week');
   assert.equal(p("What's the weather?"), 'today');
   assert.equal(Weather.detectWeatherTopic('Is it going to snow?'), 'snow');
   assert.equal(Weather.detectWeatherTopic('Will it rain tomorrow?'), 'rain');
   assert.equal(Weather.detectWeatherTopic("What's the temperature outside?"), 'temperature');
});
test('city path, cache and call count (original contract)', async () => {
   storage.clear();
   const calls = [];
   const fetchFn = async url => { calls.push(url); return fetchFixture(url); };
   const w = await Weather.getWeather("What's the weather in Dearborn Heights?", { fetchFn, now: NOW });
   assert.equal(w.location.name, 'Dearborn Heights, Michigan, United States');
   assert.equal(w.updatedAt, Date.parse('2026-12-01T19:00:00Z'));
   assert.equal(w.temperature, 4); assert.equal(w.high, 8); assert.equal(w.low, -1);
   assert.equal(w.days.length, 7); assert.equal(w.days[1].day, 'Tomorrow'); assert.equal(w.days[1].precipitation, 80);
   assert.match(calls[1], /forecast_days=7/); assert.match(calls[1], /timezone=auto/);
   assert.match(calls[1], /sunrise/); assert.match(calls[1], /uv_index_max/); assert.match(calls[1], /hourly=/);
   const cached = await Weather.getWeather("What's the weather in Dearborn Heights?", { fetchFn, now: NOW + 1000 });
   assert.deepEqual(cached, w);
   assert.equal(calls.length, 3);
   assert.equal(Object.hasOwn(w, 'hourly'), false, 'no hourly data from provider -> none invented');
});

test('device weather uses exact GPS coordinates without a reverse-geocoding request', async () => {
  storage.clear();
  const coordinates = { lat: 42.240917, lon: -83.269734, accuracy: 7 };
  const urls = [];
  const w = await Weather.getWeather('What is the weather?', { location: coordinates, fetchFn: async url => { urls.push(url); return fetchFixture(url); }, now: NOW, forceRefresh: true });
  assert.equal(w.location.name, 'Your precise device location');
  assert.equal(w.location.accuracy, 7);
  assert.equal(w.location.source, 'device');
  assert.equal(Object.hasOwn(w.location, 'latitude'), false);
  assert.equal(urls.length, 1, 'the weather API is the only service that receives device coordinates');
  const request = new URL(urls[0]);
  assert.equal(request.hostname, 'api.open-meteo.com');
  assert.equal(request.searchParams.get('latitude'), String(coordinates.lat));
  assert.equal(request.searchParams.get('longitude'), String(coordinates.lon));
});
test('hourly, sunrise/sunset, UV and focus render from real provider data only', async () => {
  storage.clear();
  const fetchFn = url => fixtureWith(url, rich);
  const w = await Weather.getWeather("Will it rain tomorrow in London?", { fetchFn, now: NOW });
  assert.equal(w.focus, 'tomorrow'); assert.equal(w.topic, 'rain');
  assert.equal(w.hourly.length, 12);
  assert.equal(w.hourly[0].time, '2026-12-01T14:00');
  assert.equal(w.hourly[0].night, false); assert.equal(w.hourly[11].night, true);
  assert.equal(w.precipitation, 0.1);
  assert.equal(w.sunrise, '2026-12-01T07:34'); assert.equal(w.uvMax, 1.4); assert.equal(w.isDay, true);
  const html = Weather.weatherCardHtml(w, 'C', 4);
  assert.match(html, /data-weather-refresh="4"/);
  for (const re of [/Sunrise/, /7:34 AM/, /4:57 PM/, /UV index/, /1 · Low/, /Current precipitation/, /Rain probability/, /HOURLY/, /weather-hour/, /is-focus/, /<img class="wx-art wx-lg" data-wx="/, /Seven-day forecast/, /Feels like/, /Humidity/, /data-weather-unit="F"/])
     assert.match(html, re);
  assert.equal((html.match(/is-focus/g) || []).length, 1);
  assert.match(Weather.weatherCardHtml(w, 'F'), />39°</);
  assert.match(Weather.weatherCardHtml(w, 'F'), /8 mph/);
  const facts = Weather.explanationFacts(w, 'F');
  assert.match(facts, /Current: 39°F/); assert.match(facts, /Tomorrow .* high 45°F/);
  assert.match(facts, /asked about tomorrow/); assert.match(facts, /Rain or storms are forecast on: Tomorrow/);
  const plain = Weather.weatherCardHtml({ ...w, hourly: undefined, sunrise: undefined, sunset: undefined, uvMax: undefined }, 'C');
  assert.doesNotMatch(plain, /HOURLY|Sunrise|UV index/);
  const snow = Weather.explanationFacts({ ...w, topic: 'snow' }, 'C');
  assert.match(snow, /Snow is forecast on: Fri \(Light snow\)|Snow is forecast on: .*Light snow/);
});
test('escaping, errors, never fabricating', async () => {
  storage.clear();
  const w = await Weather.getWeather("What's the weather in London?", { fetchFn: fetchFixture, now: NOW });
  const bad = { ...w, kind: '" onmouseover="alert(1)', location: { name: '<img src=x onerror=alert(1)>' }, days: [{ ...w.days[0], kind: '<img src=x>', description: '<b>' }] };
  const html = Weather.weatherCardHtml(bad);
  assert.doesNotMatch(html, /<img src=x/); assert.match(html, /&lt;img/);
  assert.equal(Weather.temperature(-1, 'F'), '30°');
  Location.clearLocal(); assert.equal(storage.has('viora_weather_cache_v1'), false);
  await assert.rejects(Weather.getWeather('What is the weather?', { fetchFn: fetchFixture }), /share your location or tell me a city/);
  await assert.rejects(Weather.getWeather('weather', { location: { lat: 91, lon: 0 }, fetchFn: fetchFixture }), /saved location is invalid/);
  await assert.rejects(Weather.getWeather('Weather in Nowhere?', { fetchFn: async () => ({ ok: true, json: async () => ({ results: [] }) }) }), /couldn’t find “Nowhere”/);
  await assert.rejects(Weather.getWeather("weather in London", { fetchFn: async () => ({ ok: false, status: 503 }) }), /HTTP 503/);
  storage.clear();
  const noOffset = async url => { if (new URL(url).hostname === 'geocoding-api.open-meteo.com') return fetchFixture(url); const d = { ...forecast }; delete d.utc_offset_seconds; return { ok: true, json: async () => d }; };
  await assert.rejects(Weather.getWeather("weather in London", { fetchFn: noOffset, now: NOW }), /timezone offset for the observation/);
});
test('3D art follows the exact weather code, not just the broad group', async () => {
  const { weatherVariant, weatherArt } = await import('../assets/x/weather-art.js');
  assert.equal(weatherVariant('rain', 51), 'drizzle');
  assert.equal(weatherVariant('rain', 65), 'heavy-rain');
  assert.equal(weatherVariant('storm', 99), 'hail-storm');
  assert.equal(weatherVariant('snow', 66), 'sleet');
  assert.equal(weatherVariant('rain', undefined), 'rain');
  assert.equal(weatherVariant('nonsense', null), 'cloud');
  assert.match(weatherArt('clear', 0, true, 'wx-xs'), /data-wx="clear night"/);
});
