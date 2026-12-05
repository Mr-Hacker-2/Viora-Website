/* Viora's own 3D-style weather artwork. Each picture is a self-contained SVG image, so gradient ids can never clash
   between the many icons on one card. The variant follows the exact WMO weather code, not just the broad group. */
const radial = (id, stops, cx = '35%', cy = '30%', r = '75%') =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
const linear = (id, top, bottom) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;
const DEFS = '<defs>'
  + radial('sun', [[0, '#fff7c2'], [.45, '#ffcb3d'], [1, '#f28a12']])
  + radial('glow', [[.45, '#ffc93c88'], [1, '#ffc93c00']], '50%', '50%', '50%')
  + radial('moon', [[0, '#fffdf2'], [.55, '#e3dcf8'], [1, '#9d8fd0']])
  + linear('cl', '#ffffff', '#b9c4e8') + linear('cd', '#c3c9e2', '#6f78a8')
  + linear('drop', '#a8e0ff', '#2877e8') + linear('bolt', '#fff08a', '#ff9f0a') + linear('ice', '#ffffff', '#9fd4ff')
  + '<filter id="soft" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2.200" stdDeviation="1.800" flood-color="#1b1148" flood-opacity=".38"/></filter>'
  + '</defs>';

const sun = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 1.75}" fill="url(#glow)"/><g filter="url(#soft)"><circle cx="${x}" cy="${y}" r="${r}" fill="url(#sun)"/></g>`
  + `<ellipse cx="${x - r * .3}" cy="${y - r * .45}" rx="${r * .42}" ry="${r * .24}" fill="#fff" opacity=".55"/>`;
const moon = (x, y, r) => `<g filter="url(#soft)" transform="translate(${x} ${y}) scale(${r / 16})"><path d="M5-15.200A16 16 0 1 0 15.200 5 12.500 12.500 0 0 1 5-15.200z" fill="url(#moon)"/><circle cx="-6" cy="2" r="2.600" fill="#8f80c4" opacity=".35"/><circle cx="1" cy="10" r="1.700" fill="#8f80c4" opacity=".35"/></g>`;
/* A puffy cloud: overlapping shapes sharing one shading, with a highlight on the upper left. */
const cloud = (x, y, s, tone = 'cl') => `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#soft)">`
  + `<g fill="url(#${tone}g)"><circle cx="17" cy="25" r="10"/><circle cx="30" cy="19" r="14"/><circle cx="43" cy="26" r="9.500"/><rect x="7" y="22" width="46" height="14" rx="7"/></g>`
  + `<ellipse cx="25" cy="11.500" rx="7" ry="3.200" fill="#fff" opacity="${tone === 'cl' ? '.9' : '.4'}" transform="rotate(-18 25 11.500)"/></g>`;
/* One gradient across the whole cloud (user space), so the puffs read as a single volume. */
const CLOUD_FILL = '<defs>'
  + '<linearGradient id="clg" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="36"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#b4bfe6"/></linearGradient>'
  + '<linearGradient id="cdg" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="36"><stop offset="0" stop-color="#c9cfe8"/><stop offset="1" stop-color="#66709f"/></linearGradient>'
  + '</defs>';
const drop = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-5C2.500-1.500 4 .500 4 2.500a4 4 0 0 1-8 0C-4 .500-2.500-1.500 0-5z" fill="url(#drop)"/>`;
const flake = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="url(#ice)" stroke-width="1.700" stroke-linecap="round" filter="url(#soft)"><path d="M-4.500 0h9M-2.300-3.900l4.600 7.800M2.300-3.900l-4.600 7.800" fill="none" stroke="#e8f6ff"/></g>`;
const hail = (x, y) => `<circle cx="${x}" cy="${y}" r="3" fill="url(#ice)" filter="url(#soft)"/>`;
const bolt = '<g filter="url(#soft)"><path d="M33 36 24 50h7l-3 12 13-17h-7.500l4.500-9z" fill="url(#bolt)"/></g>';
const fogBar = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="5" rx="2.500" fill="url(#cl)" filter="url(#soft)"/>`;

export function weatherVariant(kind, code) {
  const c = Number(code);
  if (c === 1) return 'mostly-clear';
  if (c >= 51 && c <= 55) return 'drizzle';
  if ([56, 57, 66, 67].includes(c)) return 'sleet';
  if ([65, 82].includes(c)) return 'heavy-rain';
  if ([80, 81].includes(c)) return 'showers';
  if ([75, 86].includes(c)) return 'heavy-snow';
  if ([96, 99].includes(c)) return 'hail-storm';
  return ['clear', 'partly', 'cloud', 'fog', 'rain', 'snow', 'storm'].includes(kind) ? kind : 'cloud';
}
function scene(variant, night) {
  const body = (x, y, r) => night ? moon(x, y, r) : sun(x, y, r);
  const wet = cloud(3, 5, .96, 'cd');
  switch (variant) {
    case 'clear': return body(32, 32, 18);
    case 'mostly-clear': return body(28, 27, 17) + cloud(26, 30, .6);
    case 'partly': return body(23, 22, 14) + cloud(9, 18, .9);
    case 'cloud': return cloud(18, 6, .72, 'cd') + cloud(2, 17, .95);
    case 'fog': return cloud(5, 3, .9) + fogBar(8, 42, 40) + fogBar(16, 50, 42) + fogBar(11, 58, 32);
    case 'drizzle': return wet + drop(21, 49, .7) + drop(33, 54, .7) + drop(44, 49, .7);
    case 'showers': return body(43, 17, 11) + wet + drop(22, 50) + drop(35, 55) + drop(46, 49);
    case 'rain': return wet + drop(20, 50) + drop(32, 55) + drop(44, 50);
    case 'heavy-rain': return cloud(18, 0, .68) + wet + drop(15, 50) + drop(25, 57, 1.15) + drop(36, 50, 1.15) + drop(46, 57) + drop(54, 49, .85);
    case 'sleet': return wet + drop(20, 51) + flake(33, 54) + drop(45, 51);
    case 'snow': return cloud(3, 5, .96) + flake(20, 50) + flake(33, 56) + flake(45, 50);
    case 'heavy-snow': return cloud(18, 0, .68, 'cd') + cloud(3, 5, .96) + flake(16, 50) + flake(27, 57, 1.15) + flake(39, 50, 1.15) + flake(50, 57);
    case 'storm': return wet + bolt + drop(18, 51) + drop(47, 51);
    case 'hail-storm': return wet + bolt + hail(17, 50) + hail(21, 59) + hail(47, 50) + hail(51, 58);
    default: return cloud(2, 14, .95);
  }
}
export function weatherArtSvg(variant, night = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68">${DEFS}${CLOUD_FILL}${scene(variant, night)}</svg>`;
}
const cache = new Map();
export function weatherArt(kind, code, night, cls) {
  const variant = weatherVariant(kind, code), key = variant + (night ? ':n' : '');
  if (!cache.has(key)) cache.set(key, 'data:image/svg+xml,' + encodeURIComponent(weatherArtSvg(variant, night)));
  return `<img class="wx-art ${cls}" data-wx="${variant}${night ? ' night' : ''}" src="${cache.get(key)}" alt="" draggable="false">`;
}
