/* Viora Motion sidebar: icons and the phone menu, the same as Deep Research and Notebooks. */
import { ic } from '../x/ic.js';

const $ = s => document.querySelector(s);
document.querySelectorAll('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
const setNav = open => { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', open); };
$('#open-nav').onclick = () => setNav(true);
$('#scrim').onclick = () => setNav(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') setNav(false); });
