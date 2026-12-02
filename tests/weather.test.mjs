import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as Weather from '../assets/x/weather.js';
import * as Location from '../assets/x/location.js';

const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key)
};

const NOW = Date.parse('2026-12-01T19:00:00Z');
const forecast = {
  timezone: 'America/Detroit', utc_offset_seconds: -18000,
  current: {
    time: '2026-12-01T14:00', temperature_2m: 4, relative_humidity_2m: 67,
    apparent_temperature: 1, wind_speed_10m: 13, precipitation: 0.1, weather_code: 3
  },
  daily: {
    time: Array.from({ length: 7 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`),
    weather_code: [3, 61, 0, 2, 71, 3, 1],
    temperature_2m_max: [8, 7, 9, 6, 2, 3, 5],
    temperature_2m_min: [-1, 0, 2, 1, -3, -2, 0],
    precipitation_probability_max: [10, 80, 0, 15, 20, 5, 0]
  }
};

function fetchFixture(url) {
  const parsed = new URL(url);
  if (parsed.hostname === 'geocoding-api.open-meteo.com') {
    const name = parsed.searchParams.get('name');
    const place = name.toLowerCase().includes('london')
      ? { name: 'London', admin1: 'England', country: 'United Kingdom', latitude: 51.5, longitude: -0.12 }
      : { name: 'Dearborn Heights', admin1: 'Michigan', country: 'United States', latitude: 42.34, longitude: -83.29 };
    return Promise.resolve({ ok: true, json: async () => ({ results: [place] }) });
  }
  const isLondon = parsed.searchParams.get('latitude') === '51.5';
  return Promise.resolve({ ok: true, json: async () => isLondon ? { ...forecast, timezone: 'Europe/London', utc_offset_seconds: 0 } : forecast });
}

test('weather intent recognizes the requested forms but not weather programming questions', () => {
  for (const prompt of [
    "What's the weather?", "What's the weather today?", 'Weather tomorrow?',
    'Will it rain this week?', "What's the temperature outside?",
    "What's the weather nearby?", "What's the weather in New York?", "What's the weather in Dearborn Heights?",
    "What's the weather in London?"
  ]) assert.equal(Weather.detectWeatherRequest(prompt), true, prompt);
  for (const prompt of ['Build a weather API client', 'Explain a weather forecasting model', 'Write an essay about rain'])
    assert.equal(Weather.detectWeatherRequest(prompt), false, prompt);
});

test('weather location extraction supports multiword cities and forecast dates', () => {
  assert.equal(Weather.extractWeatherLocation("What's the weather in Dearborn Heights?"), 'Dearborn Heights');
  assert.equal(Weather.extractWeatherLocation("What's the weather in London, UK tomorrow?"), 'London, UK');
  assert.equal(Weather.extractWeatherLocation("What's the weather for London?"), 'London');
  assert.equal(Weather.extractWeatherLocation('Weather at Boston'), 'Boston');
  for (const prompt of ["What's the weather near me?", 'Weather nearby', 'Weather in my area', 'Weather at home'])
    assert.equal(Weather.extractWeatherLocation(prompt), '', prompt);
  assert.equal(Weather.extractWeatherLocation('Will it rain this week?'), '');
  assert.equal(Weather.extractWeatherLocation('Weather tomorrow'), '');
});

test('retrieves and caches real-provider-shaped current conditions and a timezone-local seven-day forecast', async () => {
  storage.clear();
  const calls = [];
  const fetchFn = async (url, init) => { calls.push({ url, init }); return fetchFixture(url); };
  const weather = await Weather.getWeather("What's the weather in Dearborn Heights?", { fetchFn, now: NOW });
  assert.equal(weather.location.name, 'Dearborn Heights, Michigan, United States');
  assert.equal(weather.timezone, 'America/Detroit');
  assert.equal(weather.updatedAt, Date.parse('2026-12-01T19:00:00Z'), 'provider-local observation time is converted with its timezone offset');
  assert.equal(weather.temperature, 4);
  assert.equal(weather.high, 8);
  assert.equal(weather.low, -1);
  assert.equal(weather.humidity, 67);
  assert.equal(weather.wind, 13);
  assert.equal(weather.precipitation, 0.1);
  assert.equal(weather.days.length, 7);
  assert.equal(weather.days[0].day, 'Today');
  assert.equal(weather.days[1].day, 'Tomorrow');
  assert.equal(weather.days[1].precipitation, 80);
  assert.match(calls[1].url, /forecast_days=7/);
  assert.match(calls[1].url, /timezone=auto/);

  const cached = await Weather.getWeather("What's the weather in Dearborn Heights?", { fetchFn, now: NOW + 1000 });
  assert.deepEqual(cached, weather);
  assert.equal(calls.length, 3, 'a fresh cached forecast avoids another weather API request');
});

test('uses consented device coordinates for local weather without saving exact coordinates in the chat card data', async () => {
  storage.clear();
  const weather = await Weather.getWeather('What is the weather?', {
    location: { lat: 42.34, lon: -83.29 }, fetchFn: fetchFixture, now: NOW
  });
  assert.equal(weather.location.name, 'Your precise device location');
  assert.equal(Object.hasOwn(weather.location, 'latitude'), false);
  assert.equal(Object.hasOwn(weather.location, 'longitude'), false);
  assert.equal(weather.days.length, 7);
});

test('sends exact device coordinates only to Open-Meteo and bypasses cache when explicitly refreshed', async () => {
  storage.clear();
  const browserCoordinates = { latitude: 42.240917, longitude: -83.269734, accuracy: 7 };
  let geoOptions;
  const coordinates = await Location.getPosition({
    getCurrentPosition(success, _failure, options) {
      geoOptions = options;
      success({ coords: browserCoordinates });
    }
  });
  assert.deepEqual(geoOptions, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  const calls = [];
  const weather = await Weather.getWeather('What is the weather?', {
    location: coordinates,
    fetchFn: async (url, init) => { calls.push({ url, init }); return fetchFixture(url); },
    forceRefresh: true,
    now: NOW
  });
  const request = new URL(calls[0].url);
  assert.equal(calls.length, 1, 'device weather does not call a reverse geocoder');
  assert.equal(request.hostname, 'api.open-meteo.com');
  assert.equal(request.searchParams.get('latitude'), String(browserCoordinates.latitude));
  assert.equal(request.searchParams.get('longitude'), String(browserCoordinates.longitude));
  assert.equal(weather.location.name, 'Your precise device location');
  assert.equal(weather.location.accuracy, coordinates.accuracy);
  assert.equal(weather.location.source, 'device');
  assert.equal(Object.hasOwn(weather.location, 'latitude'), false);
  const card = Weather.weatherCardHtml(weather, 'C', 0);
  assert.match(card, /Your precise device location/);
  assert.match(card, /GPS accuracy<\/span><b>±7 m/);
  assert.match(card, /Refresh location &amp; weather/);
  assert.match(card, /Updated [A-Za-z]{3} \d{1,2}, 2026/);

  await Weather.getWeather('What is the weather?', {
    location: coordinates, fetchFn: async url => { calls.push({ url }); return fetchFixture(url); },
    forceRefresh: true, now: NOW + 1000
  });
  assert.equal(calls.length, 2, 'explicit refresh always retrieves live weather data');
});

test('distinct precise coordinates never collide in the weather cache', async () => {
  storage.clear();
  const calls = [];
  const fetchFn = async url => { calls.push(url); return fetchFixture(url); };
  await Weather.getWeather('weather', { location: { lat: 42.24091, lon: -83.26971 }, fetchFn, now: NOW });
  await Weather.getWeather('weather', { location: { lat: 42.24099, lon: -83.26979 }, fetchFn, now: NOW + 1000 });
  assert.equal(calls.length, 2);
  assert.notEqual(new URL(calls[0]).searchParams.get('latitude'), new URL(calls[1]).searchParams.get('latitude'));
});

test('renders a safe interactive card and converts displayed temperatures without changing source data', async () => {
  storage.clear();
  const weather = await Weather.getWeather("What's the weather in London?", { fetchFn: fetchFixture, now: NOW });
  const celsius = Weather.weatherCardHtml(weather, 'C');
  const fahrenheit = Weather.weatherCardHtml(weather, 'F');
  assert.match(celsius, /London, England, United Kingdom/);
  assert.match(celsius, /Seven-day forecast/);
  assert.match(celsius, /Feels like/);
  assert.match(celsius, /Humidity/);
  assert.match(celsius, /Current precipitation/);
  assert.match(celsius, /data-weather-unit="F"/);
  assert.match(fahrenheit, /data-weather-unit="C"/);
  assert.match(fahrenheit, />39°</, '4°C converts to 39°F');
  assert.equal(weather.temperature, 4);
  assert.equal(Weather.temperature(-1, 'F'), '30°');
  assert.match(Weather.explanationFacts(weather, 'F'), /Current: 39°F/);
  assert.match(Weather.explanationFacts(weather, 'F'), /Tomorrow .* high 45°F/);

  const malicious = {
    ...weather, kind: '" onmouseover="alert(1)', icon: '<img src=x onerror=alert(1)>',
    location: { ...weather.location, name: '<img src=x onerror=alert(1)>' },
    days: [{ ...weather.days[0], kind: '<img src=x>', icon: '<img src=x>' }]
  };
  assert.doesNotMatch(Weather.weatherCardHtml(malicious), /<img src=x/);
  assert.match(Weather.weatherCardHtml(malicious), /&lt;img/);
});

test('clearing shared location removes the cached coordinate forecast too', () => {
  storage.set('viora_weather_cache_v1', '{"42.340,-83.290":{"savedAt":1}}');
  Location.clearLocal();
  assert.equal(storage.has('viora_weather_cache_v1'), false);
});

test('missing local location and failed city lookup produce clear errors instead of fabricated conditions', async () => {
  await assert.rejects(Weather.getWeather('What is the weather?', { fetchFn: fetchFixture }), /share your location or tell me a city/);
  await assert.rejects(Weather.getWeather('What is the weather near me?', { fetchFn: fetchFixture }), /share your location or tell me a city/);
  await assert.rejects(Weather.getWeather('What is the weather?', { location: { lat: 91, lon: 0 }, fetchFn: fetchFixture }), /saved location is invalid/);
  const noResults = async () => ({ ok: true, json: async () => ({ results: [] }) });
  await assert.rejects(Weather.getWeather('Weather in Nowhere?', { fetchFn: noResults }), /couldn’t find “Nowhere”/);
});

test('missing provider numbers are errors, while a null rain probability stays unavailable', async () => {
  storage.clear();
  const missingCurrentPrecipitation = async url => {
    if (new URL(url).hostname === 'geocoding-api.open-meteo.com') return fetchFixture(url);
    const data = { ...forecast, current: { ...forecast.current } }; delete data.current.precipitation;
    return { ok: true, json: async () => data };
  };
  await assert.rejects(Weather.getWeather("What's the weather in London?", { fetchFn: missingCurrentPrecipitation, now: NOW }), /did not return current precipitation/);

  const missingOffset = async url => {
    if (new URL(url).hostname === 'geocoding-api.open-meteo.com') return fetchFixture(url);
    const data = { ...forecast }; delete data.utc_offset_seconds;
    return { ok: true, json: async () => data };
  };
  await assert.rejects(Weather.getWeather("What's the weather in London?", { fetchFn: missingOffset, now: NOW }), /timezone offset for the observation/);

  storage.clear();
  const missingHigh = async url => {
    if (new URL(url).hostname === 'geocoding-api.open-meteo.com') return fetchFixture(url);
    return { ok: true, json: async () => ({ ...forecast, daily: { ...forecast.daily, temperature_2m_max: [null, ...forecast.daily.temperature_2m_max.slice(1)] } }) };
  };
  await assert.rejects(Weather.getWeather("What's the weather in London?", { fetchFn: missingHigh, now: NOW }), /did not return daily high/);

  storage.clear();
  const missingRainChance = async url => {
    if (new URL(url).hostname === 'geocoding-api.open-meteo.com') return fetchFixture(url);
    return { ok: true, json: async () => ({ ...forecast, daily: { ...forecast.daily, precipitation_probability_max: [10, null, ...forecast.daily.precipitation_probability_max.slice(2)] } }) };
  };
  const weather = await Weather.getWeather("What's the weather in London?", { fetchFn: missingRainChance, now: NOW });
  assert.equal(weather.days[1].precipitation, null);
});

test('chat rendering and Viora Flash use the persisted weather data and real forecast facts', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /import \* as Weather from '\.\/assets\/x\/weather\.js'/);
  assert.match(html, /Weather\.weatherCardHtml\(m\.weather, weatherUnit, i\)/);
  assert.match(html, /data-weather-unit/);
  assert.match(html, /unitToggle\.dataset\.weatherUnit/);
  const cardAt = html.indexOf("${m.weather ? Weather.weatherCardHtml(m.weather, weatherUnit, i) : ''}");
  const bodyAt = html.indexOf('<div class="body" id="b${i}">', cardAt);
  assert.ok(cardAt >= 0 && bodyAt > cardAt, 'the natural-language answer follows the weather card');
  assert.match(html, /weatherRequest && \['auto', 'flash'\]\.includes\(asst\)/);
  assert.match(html, /assistant: 'flash', web: false, webEnabled: false/);
  assert.match(html, /Weather\.explanationFacts\(weather, weatherUnit\)/);
  assert.match(html, /isTruncatedFinish\(NP\.streamFinishReason\(event\)\)/);
  const branch = html.slice(html.indexOf("if (!selectedHumanizer && weatherRequest"), html.indexOf("if (!selectedHumanizer && isPlannerChatRequest"));
  assert.ok(branch.indexOf('await flashWeatherExplanation') < branch.indexOf('m.weather = liveWeather'), 'card data is attached only after Flash returns its answer');
  assert.match(branch, /m\.weather = null/);
});
