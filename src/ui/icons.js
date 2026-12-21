/* Cute, consistent inline SVG icon set (24×24, currentColor). */
const S = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const F = (body) =>
  `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  fish: F(
    '<path d="M2.4 12c2.7-4.4 7.5-5.8 11.4-4.6 2.2.6 4 2 5.2 3.3l2.3-2.2c.5-.5 1.3 0 1.3.7v5.6c0 .7-.8 1.1-1.3.7L19 13.3c-1.2 1.3-3 2.7-5.2 3.3-3.9 1.2-8.7-.2-11.4-4.6Z"/><circle cx="7.6" cy="11" r="1.15" fill="#fff"/><path d="M11.6 8.1c.5-1.3 1.4-2.1 2.6-2.4-.2 1.3-.2 2.4.2 3.5Z" opacity=".75"/>',
  ),
  trophy: F(
    '<path d="M7 3.5h10v2.2h2.8c.7 0 1.2.6 1.2 1.3 0 3-1.8 5.3-4.5 6-.9 1-2 1.7-3.3 2v2h3.3c.7 0 1.2.6 1.2 1.2s-.5 1.3-1.2 1.3H7.5c-.7 0-1.2-.6-1.2-1.3s.5-1.2 1.2-1.2h3.3v-2c-1.3-.3-2.4-1-3.3-2-2.7-.7-4.5-3-4.5-6 0-.7.5-1.3 1.2-1.3H7V3.5Zm0 4.2H4.9c.3 1.6 1.3 2.7 2.8 3.2-.4-1-.6-2.1-.7-3.2Zm10 0c-.1 1.1-.3 2.2-.7 3.2 1.5-.5 2.5-1.6 2.8-3.2H17Z"/>',
  ),
  heart: F('<path d="M12 20.6s-7.8-4.5-7.8-10.2A4.6 4.6 0 0 1 12 7.5a4.6 4.6 0 0 1 7.8 2.9c0 5.7-7.8 10.2-7.8 10.2Z"/>'),
  heartEmpty: S('<path d="M12 20.2s-7.4-4.3-7.4-9.7A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7.4 2.8c0 5.4-7.4 9.7-7.4 9.7Z"/>'),
  pause: F('<rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/>'),
  play: F('<path d="M7 4.6c0-.9 1-1.4 1.7-.9l10.2 6.5c.7.4.7 1.4 0 1.8L8.7 18.5c-.7.5-1.7 0-1.7-.9V4.6Z"/>'),
  camera: S('<path d="M4 7.5h3l1.3-2h7.4l1.3 2h3a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5Z"/><circle cx="12" cy="13" r="3.3"/>'),
  clock: S('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.2 2"/>'),
  gauge: S('<path d="M4.2 17.5a8.8 8.8 0 1 1 15.6 0"/><path d="M12 13.2l4-4.2"/><circle cx="12" cy="13.5" r="1.5" fill="currentColor" stroke="none"/>'),
  flag: S('<path d="M6 21V4"/><path d="M6 5h11.5l-2.2 3.6 2.2 3.6H6" fill="currentColor" stroke="none"/><path d="M6 5h11.5l-2.2 3.6 2.2 3.6H6"/>'),
  bolt: F('<path d="M13.6 2.2 5 13.4h5.3L8.9 21.8 19 9.9h-5.6l.2-7.7Z"/>'),
  bat: F('<g transform="rotate(45 12 12)"><rect x="9.8" y="2.2" width="4.4" height="12" rx="2.2"/><rect x="10.7" y="12.8" width="2.6" height="8" rx="1.3"/><rect x="9.4" y="19.4" width="5.2" height="2.4" rx="1.2"/></g>'),
  crowbar: F('<g transform="rotate(45 12 12)"><path d="M10.8 19.6V5.2A3.9 3.9 0 1 1 15.9 8.9L15.2 6.6A1.5 1.5 0 0 0 13.2 5.2V19.6Z"/><rect x="9.4" y="19.4" width="4.8" height="2.3" rx="1.15"/></g>'),
  slingshot: F('<path d="M10.5 21.4v-7.1c0-.7-.25-1.35-.72-1.87L5.95 7.36A1.38 1.38 0 0 1 7.92 5.45l3.02 3.2a1.5 1.5 0 0 0 2.12 0l3.02-3.2a1.38 1.38 0 0 1 1.97 1.91l-3.83 5.07c-.47.52-.72 1.17-.72 1.87v7.1Z"/><rect x="9.4" y="18.6" width="5.2" height="3.2" rx="1.5"/><path d="M6.75 5.55 10.55 10.1M17.25 5.55 13.45 10.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="10.6" r="2.1"/>'),
  boomerang: F('<path d="M9.4 3.4C8 3.3 6.8 4.2 6.6 5.6 6.1 9.5 5.4 13.6 4.9 16.6c-.5 3 1.4 4.8 4.3 4.2 3.7-.7 7.6-2.7 11.7-5.6 1.1-.8.9-2.5-.4-2.8-.5-.1-1.1 0-1.7.3-3.2 1.6-6.2 2.8-8.5 3.1-.9.1-1.3-.4-1.2-1.2.5-3.2 1.2-6.4 1.8-9.4.2-1.1-.5-1.7-1.5-1.8Z"/>'),
  shield: F('<path d="M12 2.4 4.3 5.4v6.2c0 4.7 3.2 8.4 7.7 10 4.5-1.6 7.7-5.3 7.7-10V5.4L12 2.4Zm-.9 12.3-3-3 1.4-1.4 1.6 1.6 3.9-4 1.4 1.5-5.3 5.3Z"/>'),
  magnet: S('<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4H6Z" fill="currentColor" fill-opacity=".16"/><path d="M6 7.5h4M14 7.5h4"/>'),
  banana: F('<path d="M4.6 6.2c.2 6 4.2 10.8 10.2 12.3 2.1.5 4.1.3 5.6-.5-.5 1.6-2.4 2.6-4.8 2.4C8.3 19.6 3 14 3 7.4c0-1 .7-1.5 1.6-1.2Z"/><path d="M17.8 18.1c1.2-.5 2.1-1.3 2.6-2.3l.8 1.7c-.6 1-1.6 1.6-2.7 1.9Z" opacity=".7"/>'),
  arrowLeft: S('<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>'),
  arrowRight: S('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'),
  arrowUp: S('<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>'),
  jump: S('<path d="M4.5 19.5h15"/><path d="M12 16.5V5"/><path d="m6.8 10.2 5.2-5.2 5.2 5.2"/><path d="M8.6 15.2 12 11.8l3.4 3.4" opacity=".45"/>'),
  bike: S('<circle cx="5.6" cy="16.5" r="3.4"/><circle cx="18.4" cy="16.5" r="3.4"/><path d="M5.6 16.5 9.4 8h4.2l3.2 8.5"/><path d="M9.4 8h6.6l2.4 8.5"/><path d="M8 8h3.2"/><path d="m14.6 8-2 5"/>'),
  car: S('<path d="M4 15.5v-2.2l1.8-4.2A2 2 0 0 1 7.6 8h8.8a2 2 0 0 1 1.8 1.1l1.8 4.2v2.2"/><path d="M3 15.5h18v2.6a1 1 0 0 1-1 1h-1.4a1 1 0 0 1-1-1v-.6H8.4v.6a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-2.6Z"/><path d="M5.8 13.5h12.4"/><circle cx="7.2" cy="17" r=".9" fill="currentColor" stroke="none"/><circle cx="16.8" cy="17" r=".9" fill="currentColor" stroke="none"/>'),
  fist: S('<path d="M7.2 11.4V7.4a1.5 1.5 0 0 1 3 0v3m0-3.6V5.6a1.5 1.5 0 0 1 3 0v4.4m0-3.4a1.5 1.5 0 0 1 3 0v3.8m0-0.6a1.5 1.5 0 0 1 2.8.7v5.4c0 3.2-2.2 5.3-5.4 5.3-2.6 0-4.3-1-5.7-3.3l-2.2-3.6a1.5 1.5 0 0 1 2.5-1.6l1.2 1.4"/>'),
  walk: S('<circle cx="13" cy="4.2" r="2"/><path d="M11.5 8.2 9 11.5l2.4 2.3-.6 5"/><path d="m11.4 13.8 3 2.2 1.4 4.8"/><path d="m9 11.5-3 4.2"/><path d="m12.6 8.6 3.2 1.6 2.4-.4"/>'),
  arrowDown: S('<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>'),
  fuel: S('<path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M3 21h14"/><path d="M15 9h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/><path d="M8 8h4"/>'),
  wrench: S('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z"/>'),
  door: S('<path d="M5 21V4a1 1 0 0 1 1-1h8l4 3v15"/><path d="M3 21h18"/><circle cx="13" cy="12" r="1"/><path d="M10 3v18"/>'),
  coin: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9"/><path d="M9.5 10.2c0-1 1.1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.6-2.5 1.8-2.5.8-2.5 1.8 1.1 1.6 2.5 1.6 2.5-.6 2.5-1.6"/>'),
  settings: S('<circle cx="12" cy="12" r="3.1"/><path d="M19.4 13.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V20a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H4a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V4a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H20a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z"/>'),
  music: S('<path d="M9 18V6.2l10-2v11.6"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor" stroke="none"/><circle cx="16.5" cy="15.8" r="2.6" fill="currentColor" stroke="none"/>'),
  musicOff: S('<path d="M9 18V6.2l10-2v11.6"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor" stroke="none"/><circle cx="16.5" cy="15.8" r="2.6" fill="currentColor" stroke="none"/><path d="M3 3l18 18" stroke-width="2.6"/>'),
  sound: S('<path d="M4 9.5h3.2L12 5.4v13.2l-4.8-4.1H4v-5Z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.2 6.4a8 8 0 0 1 0 11.2"/>'),
  soundOff: S('<path d="M4 9.5h3.2L12 5.4v13.2l-4.8-4.1H4v-5Z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5" stroke-width="2.4"/>'),
  close: S('<path d="M6 6l12 12M18 6 6 18" stroke-width="2.6"/>'),
  help: S('<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.8 2.8 0 0 1 5.4 1c0 1.9-2.8 2.3-2.8 4"/><circle cx="12" cy="17.3" r="1.1" fill="currentColor" stroke="none"/>'),
  book: S('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/><path d="M8 7.5h8M8 11h5"/>'),
  home: S('<path d="m3.5 11.5 8.5-8 8.5 8"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-6h4v6"/>'),
  restart: S('<path d="M20 11.5A8 8 0 1 0 17.6 17"/><path d="M20 5v6.5h-6.5"/>'),
  check: S('<path d="m4.5 12.5 5 5L19.5 6.5" stroke-width="2.8"/>'),
  star: F('<path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6Z"/>'),
  crown: F('<path d="m3 7.5 4.6 4L12 4l4.4 7.5 4.6-4-1.5 10.5H4.5L3 7.5Z"/><rect x="5" y="19" width="14" height="2.4" rx="1.1"/>'),
  sparkles: F('<path d="M11 3.5 12.7 8l4.5 1.7-4.5 1.7L11 16l-1.7-4.6L4.8 9.7 9.3 8 11 3.5Zm7.5 10 .9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.2-.9 2.2-.9.9-2.3Zm-12 2.2.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>'),
  keyboard: S('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7 14h10"/>'),
  touch: S('<path d="M9 11V5.5a1.8 1.8 0 0 1 3.6 0V10l4.8 1.1a2 2 0 0 1 1.5 2.3l-.8 3.7a3 3 0 0 1-2.9 2.4h-3.3a3 3 0 0 1-2.3-1.1L6 14.6a1.6 1.6 0 0 1 2.4-2L9 13.2"/>'),
  info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>'),
  chevronRight: S('<path d="m9 5.5 6.5 6.5L9 18.5"/>'),
  medal: F('<path d="M7.5 2.8 11 8.2H8.2L4.8 2.8h2.7Zm9 0L13 8.2h2.8l3.4-5.4h-2.7ZM12 8.5a6.7 6.7 0 1 0 0 13.4 6.7 6.7 0 0 0 0-13.4Zm0 2.8 1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4L12 11.3Z"/>'),
  gamepad: S('<path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.6 3a2.6 2.6 0 0 1-4.5 1.2L14.8 16H9.2l-1.5 1.6a2.6 2.6 0 0 1-4.5-1.2l-.6-3A4.5 4.5 0 0 1 7 8Z"/><path d="M7.5 11v3M6 12.5h3"/><circle cx="16" cy="11.6" r="1" fill="currentColor" stroke="none"/><circle cx="18" cy="13.6" r="1" fill="currentColor" stroke="none"/>'),
  logoPelican: `<svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="56" fill="#ffd45a"/>
    <circle cx="60" cy="60" r="56" fill="none" stroke="#0f6d7a" stroke-width="6"/>
    <circle cx="60" cy="60" r="47" fill="#fff8e8"/>
    <path d="M44 82c-12-2-19-12-18-24 1-13 11-23 25-24 10-1 17 3 23 9 3-3 7-4 11-3-2 3-2 6-1 8 6 3 9 8 8 14-1 7-7 12-13 11-2 5-8 9-15 10l4 19H55l-3-12-3 14H36l8-22Z" fill="#fff" stroke="#0f6d7a" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M69 46c12 1 28 7 39 17-9 10-22 19-39 21-7 1-11-4-11-11V57c0-6 4-11 11-11Z" fill="#ff6a3d" stroke="#0f6d7a" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M62 60c11 2 25 7 36 15-8 6-17 11-27 13-5 1-8-2-9-7V60Z" fill="#e8394f"/>
    <path d="M68 47c11 1 22 4 31 9" fill="none" stroke="#ffb23d" stroke-width="6" stroke-linecap="round"/>
    <circle cx="53" cy="52" r="6.5" fill="#162a3a"/><circle cx="55" cy="50" r="2.2" fill="#fff"/>
    <path d="M42 41c4-4 10-4 14-1" fill="none" stroke="#0f6d7a" stroke-width="4" stroke-linecap="round"/>
    <path d="M36 83c6 2 12 2 18 0" fill="none" stroke="#18a7a0" stroke-width="6" stroke-linecap="round"/>
  </svg>`,
};

/** Fill every element with [data-icon] inside root (defaults to document). */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const name = el.getAttribute('data-icon');
    if (name && ICONS[name] && !el.dataset.hydrated) {
      el.innerHTML = ICONS[name];
      el.dataset.hydrated = '1';
    }
  });
}

export function iconSvg(name) {
  return ICONS[name] || '';
}
