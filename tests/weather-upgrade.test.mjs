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
   current: { time: '2026-12-01T14:00', temperature_2m: 4, relative_humidity_2m: 67, apparent_temperature: 1, wind_speed_10m: 13, weather_code: 3 },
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

test('device coordinates: reverse-geocoded city, falls back to Your location, no coordinates in card data', async () => {
  storage.clear();
  const w = await Weather.getWeather('What is the weather?', { location: { lat: 42.34, lon: -83.29 }, fetchFn: fetchFixture, now: NOW });
  assert.equal(w.location.name, 'Your location');
  assert.equal(Object.hasOwn(w.location, 'latitude'), false);
  storage.clear();
  const urls = [];
  const fetchFn = async url => {
     urls.push(url);
     if (new URL(url).hostname === 'api.bigdatacloud.net') return { ok: true, json: async () => ({ city: 'Taylor', principalSubdivision: 'Michigan', countryName: 'United States of America (the)' }) };
     return fetchFixture(url);
  };
  const named = await Weather.getWeather('What is the weather?', { location: { lat: 42.2409, lon: -83.2697 }, fetchFn, now: NOW });
  assert.equal(named.location.name, 'Taylor, Michigan, United States of America (the)');
  assert.match(urls.find(u => u.includes('bigdatacloud')), /latitude=42\.24&longitude=-83\.27/, 'coordinates rounded before leaving the device');
  const again = await Weather.getWeather('What is the weather?', { location: { lat: 42.2409, lon: -83.2697 }, fetchFn, now: NOW + 1000 });
  assert.equal(again.location.name, named.location.name);
  assert.equal(urls.filter(u => u.includes('bigdatacloud')).length, 1, 'cached forecast does not repeat the reverse lookup');
  const failing = async url => { if (new URL(url).hostname === 'api.bigdatacloud.net') throw new Error('offline'); return fetchFixture(url); };
  storage.clear();
  assert.equal((await Weather.getWeather('weather', { location: { lat: 42.2, lon: -83.2 }, fetchFn: failing, now: NOW })).location.name, 'Your location');
});
test('hourly, sunrise/sunset, UV and focus render from real provider data only', async () => {
  storage.clear();
  const fetchFn = url => fixtureWith(url, rich);
  const w = await Weather.getWeather("Will it rain tomorrow in London?", { fetchFn, now: NOW });
  assert.equal(w.focus, 'tomorrow'); assert.equal(w.topic, 'rain');
  assert.equal(w.hourly.length, 12);
  assert.equal(w.hourly[0].time, '2026-12-01T14:00');
  assert.equal(w.hourly[0].night, false); assert.equal(w.hourly[11].night, true);
  assert.equal(w.sunrise, '2026-12-01T07:34'); assert.equal(w.uvMax, 1.4); assert.equal(w.isDay, true);
  const html = Weather.weatherCardHtml(w, 'C');
  for (const re of [/Sunrise/, /7:34 AM/, /4:57 PM/, /UV index/, /1 · Low/, /Precipitation/, /HOURLY/, /weather-hour/, /is-focus/, /<svg class="wx-art wx-lg"/, /Seven-day forecast/, /Feels like/, /Humidity/, /data-weather-unit="F"/])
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