/* ==========================================================================
   40-fx.js: icons, SVG charts, confetti, sound, motion helpers, toasts
   ========================================================================== */
PG.icons = (function () {
  'use strict';
  var S = function (body, vb) {
    return '<svg viewBox="' + (vb || '0 0 24 24') + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  };
  return {
    check: S('<path d="M4.5 12.5l5 5L19.5 7"/>'),
    x: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    minus: S('<path d="M5 12h14"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>'),
    arrow: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    back: S('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
    chevron: S('<path d="M6 9l6 6 6-6"/>'),
    sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: S('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    sound: S('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
    mute: S('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>'),
    download: S('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    upload: S('<path d="M12 21V9M7 14l5-5 5 5"/><path d="M5 3h14"/>'),
    play: S('<path d="M7 4.5v15l12-7.5z"/>'),
    redo: S('<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>'),
    flame: S('<path d="M12 22c4 0 7-2.7 7-7 0-3.5-2.2-5.6-3.6-7.3-.4 1.7-1.4 2.8-2.6 3.3.3-3.1-1-6-3.8-8-.2 3-1.6 4.7-3 6.4C4.6 11.2 5 13 5 15c0 4.3 3 7 7 7z"/>'),
    bolt: S('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>'),
    compass: S('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    mirror: S('<ellipse cx="12" cy="10" rx="6" ry="7.5"/><path d="M12 17.5V22M9 22h6"/><path d="M9.5 7.5l3-2M9.5 10.5l5-3.5"/>'),
    shield: S('<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.4-7.5 9.5-4.3-1.1-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    mountain: S('<path d="M3 20l6.5-11 4 6.5 2.5-3.5L21 20z"/><path d="M9.5 9l1.8 2.9"/>'),
    hex: S('<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z"/>'),
    dive: S('<path d="M2 15c2 0 2-1.5 4-1.5S8 15 10 15s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 19.5c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M12 3v7M9 7l3 3 3-3"/>'),
    crown: S('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'),
    flag: S('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
    star: S('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    lock: S('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>'),
    users: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.2c2.7.3 4.5 2.3 4.5 5.3"/>'),
    mic: S('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
    doc: S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    grip: S('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>'),
    search: S('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
    trash: S('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    eye: S('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    timer: S('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'),
    sparkle: S('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
    up: S('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    down: S('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    equal: S('<path d="M5 9h14M5 15h14"/>'),
    logo: '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="pgLogoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#06B6D4"/><stop offset=".5" stop-color="#6366F1"/><stop offset="1" stop-color="#EC4899"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#pgLogoG)"/><path d="M7.5 8.5h11a3 3 0 0 1 3 3v4.2a3 3 0 0 1-3 3h-5.6l-4 3.3v-3.3H7.5a3 3 0 0 1-3-3v-4.2a3 3 0 0 1 3-3z" fill="#fff"/><path d="M23.6 13.2h.9a3 3 0 0 1 3 3v3.6a3 3 0 0 1-3 3h-.9v2.6l-3.3-2.6h-2.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><circle cx="9.6" cy="13.6" r="1.3" fill="#6366F1"/><circle cx="13" cy="13.6" r="1.3" fill="#6366F1"/><circle cx="16.4" cy="13.6" r="1.3" fill="#6366F1"/></svg>'
  };
})();

Object.assign(PG.icons, (function () {
  var S = function (body) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'; };
  return {
    home: S('<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'),
    path: S('<circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="5.5" r="2.2"/><path d="M8.2 18.5h6.3a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7h6.3"/>'),
    book: S('<path d="M5 4.8A1.8 1.8 0 0 1 6.8 3H19v15H6.8A1.8 1.8 0 0 0 5 19.8z"/><path d="M5 19.8A1.8 1.8 0 0 0 6.8 21.6H19"/><path d="M9 7.5h6M9 11h4"/>'),
    cards: S('<rect x="3" y="7.5" width="13.5" height="12.5" rx="2.2"/><path d="M7 7.5V5.8A1.8 1.8 0 0 1 8.8 4h10.4A1.8 1.8 0 0 1 21 5.8v9.4a1.8 1.8 0 0 1-1.8 1.8h-2.7"/>'),
    chat: S('<path d="M4 5.5h16v10.5H10l-5.5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    puzzle: S('<path d="M9 3.5h4.5v2.6a1.9 1.9 0 1 0 3.8 0V3.5h3.2v6.8h-2.6a1.9 1.9 0 1 0 0 3.8h2.6v6.4h-6.8v-2.6a1.9 1.9 0 1 0-3.8 0v2.6H3.5v-6.4h2.6a1.9 1.9 0 1 0 0-3.8H3.5V3.5z"/>'),
    wave: S('<path d="M3 12h1.5M7 8v8M11 4.5v15M15 8v8M19 10.5v3"/>'),
    ear: S('<path d="M6.5 9a5.5 5.5 0 1 1 11 0c0 3.8-3 4.6-3 7.6a2.9 2.9 0 0 1-5.8.4"/><path d="M9.5 9.2a2.5 2.5 0 0 1 5 0c0 1.7-1.7 1.9-1.7 3.6"/>'),
    quote: S('<path d="M5 7h5v5c0 3-1.8 5-4.2 5.5"/><path d="M14 7h5v5c0 3-1.8 5-4.2 5.5"/>'),
    pen: S('<path d="M4 20l1.2-4.6L16 4.6a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z"/><path d="M14.5 6.2l3.3 3.3"/>'),
    globe: S('<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6"/><path d="M12 3.2c2.5 2.4 3.9 5.4 3.9 8.8s-1.4 6.4-3.9 8.8c-2.5-2.4-3.9-5.4-3.9-8.8s1.4-6.4 3.9-8.8z"/>'),
    gear: S('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M4.2 7.5l2.3 1.3M17.5 15.2l2.3 1.3M4.2 16.5l2.3-1.3M17.5 8.8l2.3-1.3"/><circle cx="12" cy="12" r="7"/>'),
    logout: S('<path d="M14.5 4H18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5"/><path d="M10 16.5L5.5 12 10 7.5M5.5 12H16"/>'),
    turtle: S('<path d="M4 15.5c0-4.2 3.6-7.5 8-7.5s8 3.3 8 7.5z"/><path d="M6.5 15.5v2.5M17.5 15.5v2.5M20 15.5h1.8"/><circle cx="20.8" cy="11.2" r="1.6"/><path d="M9 9.5l3 6 3-6"/>'),
    record: S('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.6" fill="currentColor"/>'),
    stop: S('<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/>'),
    pause: S('<path d="M8.5 5v14M15.5 5v14"/>'),
    trophy: S('<path d="M8 4h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 6H5.2a3 3 0 0 0 3.1 4.2M16 6h2.8a3 3 0 0 1-3.1 4.2M12 13.5V17M8.5 20.5h7M9.5 17h5"/>'),
    gem: S('<path d="M6.5 4h11l3.5 5-9 11L3 9z"/><path d="M3 9h18M9.2 4L12 9l2.8-5M12 20L8.7 9M12 20l3.3-11"/>'),
    calendar: S('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    chart: S('<path d="M4.5 19.5v-6M10 19.5V5M15.5 19.5v-9M21 19.5v-4M3 20.5h19"/>'),
    bulb: S('<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.3h5c0-.9.4-1.7 1.1-2.3A6 6 0 0 0 12 3z"/>'),
    image: S('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 15.5l-5-4.5-8.5 8.5"/>'),
    translate: S('<path d="M3 5h9M7.5 3v2M5 5c.9 3.6 3.5 6.3 6.5 7.5M10 5c-.9 3.6-3.5 6.3-6.5 7.5"/><path d="M13 21l4-9 4 9M14.5 18h5"/>'),
    keyboard: S('<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7.5 14h9"/>'),
    heart: S('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
    school: S('<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.3c0 1.6 2.5 3.2 5.5 3.2s5.5-1.6 5.5-3.2v-4.3M21.5 9.5v5"/>'),
    skip: S('<path d="M5 5l9 7-9 7z"/><path d="M18 5v14"/>')
  };
})());

/* Unit, mission and objective icons (line drawings in the same style; no emoji anywhere in the interface). */
Object.assign(PG.icons, (function () {
  var S = function (body) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'; };
  return {
    hand: S('<path d="M8 12.5V6.2a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4.7a1.5 1.5 0 0 1 3 0v5.8"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v6"/><path d="M17 11.5V9.2a1.5 1.5 0 0 1 3 0v4.3a7.5 7.5 0 0 1-7.5 7.5h-.8a6 6 0 0 1-4.7-2.3l-3.1-4a1.6 1.6 0 0 1 2.4-2.1L8 14.3"/>'),
    hash: S('<path d="M9.5 3.5L7.5 20.5M16.5 3.5l-2 17M4.5 8.5h16M3.5 15.5h16"/>'),
    question: S('<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4.1"/><path d="M12 17.6v.1"/>'),
    apple: S('<path d="M12 7.6c-1.6-1.2-3.6-1.3-5-.5C4.6 8.4 4 11.7 5.2 15.1c1.1 3 3.3 5.4 5.2 5.4.7 0 1-.4 1.6-.4s.9.4 1.6.4c1.9 0 4.1-2.4 5.2-5.4 1.2-3.4.6-6.7-1.8-8-1.4-.8-3.4-.7-5 .5z"/><path d="M12 7.6c0-2 .8-3.6 2.6-4.6"/>'),
    clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'),
    palette: S('<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.4 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.2-4-7.6-9-7.6z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.2" r="1.1"/><circle cx="14.5" cy="7.2" r="1.1"/><circle cx="17" cy="11" r="1.1"/>'),
    run: S('<circle cx="15" cy="4.6" r="1.9"/><path d="M5 12.5l2.8-3.6 4.7-.4 2.2 3.6 3.3 1.2"/><path d="M12.5 8.5l-2 5.5 3.6 2.6-1 4.9"/><path d="M10.5 14l-2.3 3.4H4.5"/>'),
    building: S('<path d="M3.5 20.5h17"/><path d="M5.5 20.5V5A1.5 1.5 0 0 1 7 3.5h6A1.5 1.5 0 0 1 14.5 5v15.5"/><path d="M14.5 9.5h3A1.5 1.5 0 0 1 19 11v9.5"/><path d="M8.5 7.5h3M8.5 11h3M8.5 14.5h3"/>'),
    car: S('<path d="M5 12l1.8-4.6A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.4L19 12"/><rect x="3.5" y="12" width="17" height="5" rx="1.5"/><path d="M6 17v2.5M18 17v2.5M7 14.5h.1M17 14.5h.1"/>'),
    pulse: S('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M3 12.5h5l1.5-2.5 2.5 5 1.5-2.5H21"/>'),
    cloudsun: S('<path d="M8 2.8V4M3.6 4.6l.9.9M2 9h1.3M12.4 4.6l-.9.9"/><path d="M5.2 11.6A3.5 3.5 0 1 1 11 7"/><path d="M17.5 20.5H8a3.8 3.8 0 1 1 .9-7.5 5 5 0 0 1 9.6 1.3 3.1 3.1 0 0 1-1 6.2z"/>'),
    briefcase: S('<rect x="3" y="7.5" width="18" height="12.5" rx="2"/><path d="M8.5 7.5v-2A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5v2"/><path d="M3 12.5h18M10.5 12.5v1.5h3v-1.5"/>'),
    bag: S('<path d="M5.5 7.5h13l-1 13h-11z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>'),
    music: S('<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
    smile: S('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.2a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5v.1M15 9.5v.1"/>'),
    leaf: S('<path d="M6 20c-1-8.5 4-15 14-15.5C20.3 14 14.5 19.5 6 20z"/><path d="M6 20c2.5-4.5 6-8 10-10.5"/>'),
    newspaper: S('<path d="M4.5 5h12v14a1.5 1.5 0 0 0 1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M16.5 9h3v10a1.5 1.5 0 0 1-1.5 1.5"/><path d="M7.5 8.5h6M7.5 12h6M7.5 15.5h4"/>'),
    laptop: S('<rect x="4.5" y="4.5" width="15" height="10.5" rx="1.5"/><path d="M2.5 19h19M6 15l-1.5 4M18 15l1.5 4"/>'),
    shirt: S('<path d="M8.5 3.5L4 6l-1.5 4.5 3 1.2 1-2.2v11h11v-11l1 2.2 3-1.2L20 6l-4.5-2.5c-.6 1.5-1.9 2.4-3.5 2.4s-2.9-.9-3.5-2.4z"/>'),
    alarm: S('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.3 1.6"/><path d="M3.8 5.2L6.6 3M20.2 5.2L17.4 3M7 19.5l-1.5 2M17 19.5l1.5 2"/>'),
    badge: S('<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><circle cx="12" cy="10" r="2.6"/><path d="M8 16.5c.8-1.8 2.2-2.7 4-2.7s3.2.9 4 2.7"/><path d="M10 3.5v2h4v-2"/>'),
    plane: S('<path d="M21 12c0-.9-.8-1.5-1.7-1.5H14L9.5 3.5h-2l2.3 7H5.2L3.5 8H2l1 4-1 4h1.5l1.7-2.5h4.6l-2.3 7h2l4.5-7h5.3c.9 0 1.7-.6 1.7-1.5z"/>'),
    utensils: S('<path d="M7 3v7.5M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 10.5V21"/><path d="M17.5 21V3c-2.2 1.2-3.5 3.6-3.5 7v3.5h3.5"/>'),
    pill: S('<path d="M10.5 20.2a4.9 4.9 0 0 1-6.9-6.9l9.7-9.7a4.9 4.9 0 0 1 6.9 6.9z"/><path d="M8.5 8.5l7 7"/>'),
    broom: S('<path d="M20.5 3.5l-8 8"/><path d="M12.5 11.5l-2-2-4.5 2.5L3 21l9-3 2.5-4.5z"/><path d="M6.5 15.5l-1.5 4M9.5 16.8l-2 2.4"/>'),
    ball: S('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>'),
    hourglass: S('<path d="M6.5 3h11M6.5 21h11"/><path d="M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9"/>'),
    clipboard: S('<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M8.5 10l1.3 1.3L12 9M8.5 15l1.3 1.3L12 14M14 10.2h2M14 15.2h2"/>'),
    tv: S('<rect x="3" y="6.5" width="18" height="12.5" rx="2"/><path d="M8.5 2.5L12 6.5l3.5-4M8 22h8"/>'),
    sprout: S('<path d="M12 21v-9"/><path d="M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.8 6.5-7 6.5z"/><path d="M12 14.5c0-3.4-2.2-5.5-6.5-5.5 0 3.8 2.4 5.5 6.5 5.5z"/><path d="M7 21h10"/>'),
    wallet: S('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="12" rx="2"/><path d="M20.5 12h-4a2 2 0 0 0 0 4h4"/>'),
    flask: S('<path d="M9.5 3h5M10.5 3v6.2L4.8 18.5A1.7 1.7 0 0 0 6.3 21h11.4a1.7 1.7 0 0 0 1.5-2.5L13.5 9.2V3"/><path d="M7.5 15h9"/>'),
    landmark: S('<path d="M3.5 9.5L12 4l8.5 5.5z"/><path d="M5.5 9.5v8M10 9.5v8M14 9.5v8M18.5 9.5v8"/><path d="M3 20.5h18M4 17.5h16"/>'),
    trend: S('<path d="M3 17.5l6-6 4 4 8-8"/><path d="M15 7.5h6v6"/>'),
    brush: S('<path d="M18.4 2.8a1.9 1.9 0 0 1 2.8 2.8L12 14.8 9.2 12z"/><path d="M9.2 12c-2.5 0-4.2 1.7-4.2 4.2 0 1.9-1 2.9-2.5 3.5 4.6 1.6 9.5.6 9.5-4.2"/>'),
    debate: S('<path d="M3.5 4.5h11V12h-6L5 15v-3H3.5z"/><path d="M14.5 8.5h6V16H19v3l-3.5-3H10v-4"/>'),
    scale: S('<path d="M12 3.5v17M7 20.5h10M4.5 6.5h15"/><path d="M4.5 6.5L2 12.5a2.7 2.7 0 0 0 5 0zM19.5 6.5L17 12.5a2.7 2.7 0 0 0 5 0z"/>'),
    lifebuoy: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>'),
    film: S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4"/>'),
    burst: S('<path d="M12 2.5l2 4.5 4.6-1.9-1.6 4.7 4.5 2.2-4.5 2 1.6 4.7-4.6-1.9-2 4.7-2-4.7-4.6 1.9 1.6-4.7-4.5-2 4.5-2.2-1.6-4.7L10 7z"/>'),
    camera: S('<path d="M4 7.5h3.2L9 5h6l1.8 2.5H20a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5z"/><circle cx="12" cy="13.5" r="3.6"/>'),
    party: S('<path d="M4 20.5l4.5-12.5 8 8z"/><path d="M13.5 3.5c.5 1.5 0 3-1.5 3.5M20.5 10.5c-1.5-.5-3 0-3.5 1.5M16.5 4.5l.1.1M19.5 7.5l.1.1M9.5 4.5l.1.1"/>')
  };
})());

PG.fx = (function () {
  'use strict';
  var U = PG.util, h = U.h;
  var NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  // ----------------------------------------------------------- radar chart
  function radarPoints(values, cx, cy, r, max) {
    var n = values.length;
    return values.map(function (v, i) {
      var a = -Math.PI / 2 + (2 * Math.PI * i) / n, rr = r * U.clamp(v, 0, max) / max;
      return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    });
  }
  function ptsStr(p) { return p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }

  /** radar({axes:[{label,color,icon}], series:[{values, color, fill, dashed, label, id}], size, max}) */
  function radar(o) {
    var size = o.size || 420, cx = size / 2, cy = size / 2, r = size * 0.36, max = o.max || 5, n = o.axes.length;
    var s = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size, class: 'pg-radar', role: 'img', 'aria-label': o.ariaLabel || 'Radar chart' });
    var defs = svgEl('defs');
    s.appendChild(defs);
    var step = o.step || (max > 5 ? max / 5 : 1);   // five rings: one per level band
    for (var lv = step; lv <= max + 1e-9; lv += step) {
      s.appendChild(svgEl('polygon', { points: ptsStr(radarPoints(o.axes.map(function () { return lv; }), cx, cy, r, max)), class: 'pg-radar-grid' + (lv === max ? ' outer' : '') }));
    }
    o.axes.forEach(function (ax, i) {
      var p = radarPoints(o.axes.map(function (_, k) { return k === i ? max : 0; }), cx, cy, r, max)[i];
      s.appendChild(svgEl('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], class: 'pg-radar-axis' }));
      var ang = -Math.PI / 2 + (2 * Math.PI * i) / n, ca = Math.cos(ang), sa = Math.sin(ang);
      var lr = r + 16 + (Math.abs(sa) > 0.9 ? 8 : 0);
      var lp = [cx + lr * ca, cy + lr * sa];
      var t = svgEl('text', { x: lp[0], y: lp[1], class: 'pg-radar-label', 'text-anchor': Math.abs(ca) < 0.2 ? 'middle' : ca > 0 ? 'start' : 'end', 'dominant-baseline': 'middle' });
      t.textContent = ax.label;
      if (ax.color) t.style.fill = ax.color;
      s.appendChild(t);
    });
    var polys = {};
    (o.series || []).forEach(function (se, k) {
      var gid = 'pgRadarFill' + k + Math.random().toString(36).slice(2, 6);
      var g = svgEl('radialGradient', { id: gid, cx: '50%', cy: '50%', r: '60%' });
      g.appendChild(svgEl('stop', { offset: '0', 'stop-color': se.color, 'stop-opacity': se.fill === false ? 0 : 0.05 }));
      g.appendChild(svgEl('stop', { offset: '1', 'stop-color': se.color, 'stop-opacity': se.fill === false ? 0 : 0.32 }));
      defs.appendChild(g);
      var start = o.animate === false ? se.values : se.values.map(function () { return 0; });
      var poly = svgEl('polygon', { points: ptsStr(radarPoints(start, cx, cy, r, max)), class: 'pg-radar-series' + (se.dashed ? ' dashed' : ''), fill: 'url(#' + gid + ')', stroke: se.color });
      s.appendChild(poly);
      var dots = svgEl('g', { class: 'pg-radar-dots' });
      radarPoints(start, cx, cy, r, max).forEach(function (p) { dots.appendChild(svgEl('circle', { cx: p[0], cy: p[1], r: se.dashed ? 2.5 : 4, fill: se.color })); });
      s.appendChild(dots);
      polys[se.id || k] = { poly: poly, dots: dots, values: start.slice() };
    });
    function set(id, values) {
      var P = polys[id]; if (!P) return;
      var pts = radarPoints(values, cx, cy, r, max);
      P.poly.setAttribute('points', ptsStr(pts));
      Array.prototype.forEach.call(P.dots.children, function (c, i) { c.setAttribute('cx', pts[i][0]); c.setAttribute('cy', pts[i][1]); });
      P.values = values.slice();
    }
    function animateTo(id, values, ms, delay) {
      var P = polys[id]; if (!P) return;
      var from = P.values.slice(), t0 = null; ms = U.reducedMotion() ? 1 : (ms || 1100);
      setTimeout(function () {
        requestAnimationFrame(function step(ts) {
          if (!t0) t0 = ts;
          var t = Math.min(1, (ts - t0) / ms), e = 1 - Math.pow(1 - t, 4);
          set(id, from.map(function (v, i) { return U.lerp(v, values[i], e); }));
          if (t < 1) requestAnimationFrame(step);
        });
      }, delay || 0);
    }
    s.pgSet = set;
    s.pgAnimateTo = animateTo;
    s.pgPlay = function () { (o.series || []).forEach(function (se, k) { animateTo(se.id || k, se.values, 1200, 150 * k); }); };
    return s;
  }

  // ------------------------------------------------------------ score ring
  /** ring({value 0-100, size, stroke, color, color2, label, sub}) returns a wrapper element. */
  function ring(o) {
    var size = o.size || 120, sw = o.stroke || 10, r = (size - sw) / 2, c = 2 * Math.PI * r;
    var gid = 'pgRing' + Math.random().toString(36).slice(2, 8);
    var wrap = h('div.pg-ring', { style: { width: size + 'px', height: size + 'px' } });
    var s = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size });
    var defs = svgEl('defs'), g = svgEl('linearGradient', { id: gid, x1: '0', y1: '0', x2: '1', y2: '1' });
    g.appendChild(svgEl('stop', { offset: '0', 'stop-color': o.color || '#0071e3' }));
    g.appendChild(svgEl('stop', { offset: '1', 'stop-color': o.color2 || o.color || '#7c3aed' }));
    defs.appendChild(g); s.appendChild(defs);
    s.appendChild(svgEl('circle', { cx: size / 2, cy: size / 2, r: r, class: 'pg-ring-track', 'stroke-width': sw }));
    var arc = svgEl('circle', { cx: size / 2, cy: size / 2, r: r, class: 'pg-ring-arc', 'stroke-width': sw, stroke: 'url(#' + gid + ')',
      'stroke-dasharray': c.toFixed(2), 'stroke-dashoffset': c.toFixed(2), transform: 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')' });
    s.appendChild(arc);
    wrap.appendChild(s);
    var center = h('div.pg-ring-center', h('div.pg-ring-value', o.label !== undefined ? o.label : ''), o.sub ? h('div.pg-ring-sub', o.sub) : null);
    wrap.appendChild(center);
    wrap.pgPlay = function (delay) {
      var v = U.clamp(o.value || 0, 0, 100);
      setTimeout(function () { arc.style.strokeDashoffset = (c * (1 - v / 100)).toFixed(2); }, delay || 60);
      if (o.countUp !== false && typeof o.label === 'number') countUp(center.firstChild, o.label, 1200, o.fmt, delay);
    };
    if (o.autoplay !== false) requestAnimationFrame(function () { wrap.pgPlay(o.delay); });
    return wrap;
  }

  /** Horizontal mini bars: [{label, value 0..1, color, note}] */
  function bars(rows, opts) {
    opts = opts || {};
    return h('div.pg-bars', rows.map(function (r, i) {
      var fill = h('div.pg-bar-fill', { style: { background: r.color || 'var(--accent)', transitionDelay: (120 + i * 90) + 'ms' } });
      var el = h('div.pg-bar-row',
        h('div.pg-bar-label', r.label),
        h('div.pg-bar-track', fill),
        h('div.pg-bar-val', r.note !== undefined ? r.note : U.pct(r.value)));
      requestAnimationFrame(function () { requestAnimationFrame(function () { fill.style.width = (r.value === null ? 0 : U.clamp(r.value, 0, 1) * 100) + '%'; }); });
      if (r.value === null) el.classList.add('is-empty');
      return el;
    }));
  }

  // ---------------------------------------------------------------- motion
  function countUp(el, to, ms, fmt, delay) {
    if (!el) return;
    fmt = fmt || function (v) { return Math.round(v).toLocaleString(); };
    if (U.reducedMotion()) { el.textContent = fmt(to); return; }
    var from = 0, t0 = null; ms = ms || 1000;
    el.textContent = fmt(from);
    setTimeout(function () {
      requestAnimationFrame(function step(ts) {
        if (!t0) t0 = ts;
        var t = Math.min(1, (ts - t0) / ms);
        el.textContent = fmt(U.lerp(from, to, U.easeOutCubic(t)));
        if (t < 1) requestAnimationFrame(step);
      });
    }, delay || 0);
  }

  var io = null;
  function reveal(root) {
    var els = U.$$('.pg-reveal:not(.is-in)', root);
    if (!('IntersectionObserver' in window) || U.reducedMotion()) { els.forEach(function (e) { e.classList.add('is-in'); }); return; }
    if (!io) io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          if (en.target.pgOnReveal) { en.target.pgOnReveal(); en.target.pgOnReveal = null; }
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  function tilt(el, strength) {
    if (U.reducedMotion() || !window.matchMedia('(hover: hover)').matches) return el;
    strength = strength || 8;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', ((0.5 - y) * strength).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((x - 0.5) * strength).toFixed(2) + 'deg');
      el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    });
    el.addEventListener('pointerleave', function () { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    return el;
  }

  function magnetic(el) {
    if (U.reducedMotion() || !window.matchMedia('(hover: hover)').matches) return el;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.12).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.18).toFixed(1) + 'px)';
    });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    return el;
  }

  // -------------------------------------------------------------- confetti
  var cv = null, parts = [], running = false;
  function confetti(opts) {
    if (U.reducedMotion()) return;
    opts = opts || {};
    if (!cv) {
      cv = h('canvas.pg-confetti', { 'aria-hidden': 'true' });
      document.body.appendChild(cv);
    }
    var lite = PG.perf && PG.perf.lite(), dpr = lite ? 1 : Math.min(2, window.devicePixelRatio || 1);
    cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr; cv.pgDpr = dpr;
    var colors = opts.colors || ['#2563EB', '#A855F7', '#F97316', '#10B981', '#F59E0B', '#EC4899', '#0EA5E9'];
    var n = Math.round((opts.count || 160) * (lite ? 0.35 : 1)), ox = (opts.x === undefined ? 0.5 : opts.x) * window.innerWidth, oy = (opts.y === undefined ? 0.35 : opts.y) * window.innerHeight;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * (opts.power || 9);
      parts.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, g: 0.22 + Math.random() * 0.1, w: 5 + Math.random() * 7, hgt: 3 + Math.random() * 6,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35, c: colors[i % colors.length], life: 0, max: 110 + Math.random() * 70, shape: Math.random() < 0.3 ? 1 : 0 });
    }
    if (!running) { running = true; requestAnimationFrame(tick); if (PG.perf) PG.perf.sample('confetti', 1500).then(PG.perf.tune); }
  }
  function tick() {
    var ctx = cv.getContext('2d'), dpr = cv.pgDpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(function (p) { return p.life < p.max && p.y < window.innerHeight + 40; });
    parts.forEach(function (p) {
      p.life++; p.vx *= 0.985; p.vy = p.vy * 0.985 + p.g; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      ctx.fillStyle = p.c;
      if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.hgt / 1.5, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.hgt / 2, p.w, p.hgt * Math.abs(Math.cos(p.r * 2)) + 1);
      ctx.restore();
    });
    if (parts.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
  }

  // ----------------------------------------------------------------- sound
  var actx = null;
  var sound = {
    // effects play unless the learner switched them off (Settings > Audio) or muted everything (nav button)
    on: function () { return U.store.get('fxSound', true) !== false; },
    enabled: function () { return this.on() && !(PG.speech && PG.speech.isMuted()); },
    set: function (v) { U.store.set('fxSound', !!v); if (this.enabled()) this.play('click'); return this.on(); },
    play: function (kind) {
      if (!this.enabled()) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        var seqs = {
          click: [[880, 0.04, 0.05]],
          select: [[660, 0.05, 0.05]],
          correct: [[660, 0.09, 0.09], [990, 0.16, 0.09]],
          partial: [[600, 0.1, 0.08], [700, 0.14, 0.07]],
          wrong: [[240, 0.14, 0.1], [190, 0.22, 0.1]],
          streak: [[784, 0.07, 0.07], [988, 0.07, 0.07], [1318, 0.2, 0.07]],
          levelup: [[523, 0.1, 0.08], [659, 0.1, 0.08], [784, 0.1, 0.08], [1046, 0.35, 0.09]]
        }[kind] || [[600, 0.05, 0.05]];
        var t = actx.currentTime;
        seqs.forEach(function (n) {
          var o = actx.createOscillator(), g = actx.createGain();
          o.type = kind === 'wrong' ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(n[0], t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(n[2], t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
          o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + n[1] + 0.02);
          t += n[1] * 0.75;
        });
      } catch (e) { /* audio unavailable */ }
    }
  };
  function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { /* ignore */ } }

  // ------------------------------------------------------------ activity heatmap
  /** heatmap({values: {'YYYY-MM-DD': xp}, end: 'YYYY-MM-DD', weeks: 18, goal, label(key, v)}) -> SVG (GitHub-style calendar) */
  function heatmap(o) {
    var weeks = o.weeks || 18, cell = 13, gap = 3, top = 16, left = 22, E = PG.engine;
    var end = o.end, endDow = (new Date(end + 'T12:00:00').getDay() + 6) % 7;     // Monday = 0
    var start = E.addDays(end, -(weeks - 1) * 7 - endDow);
    var W = left + weeks * (cell + gap), H = top + 7 * (cell + gap);
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'pg-heat-svg', role: 'img', 'aria-label': o.aria || 'Activity' });
    var max = Math.max(o.goal || 20, 1), lastMonth = '';
    for (var w = 0; w < weeks; w++) for (var d = 0; d < 7; d++) {
      var key = E.addDays(start, w * 7 + d);
      if (key > end) continue;
      var v = o.values[key] || 0, lvl = v <= 0 ? 0 : v < max * 0.5 ? 1 : v < max ? 2 : v < max * 2 ? 3 : 4;
      var r = svgEl('rect', { x: left + w * (cell + gap), y: top + d * (cell + gap), width: cell, height: cell, rx: 3, class: 'pg-heat-c is-' + lvl + (key === end ? ' is-today' : '') });
      var tt = svgEl('title'); tt.textContent = o.label ? o.label(key, v) : key + ': ' + v; r.appendChild(tt);
      s.appendChild(r);
      if (d === 0) {
        var m = key.slice(0, 7);
        if (m !== lastMonth && w < weeks - 1) {
          lastMonth = m;
          var lt = svgEl('text', { x: left + w * (cell + gap), y: 10, class: 'pg-heat-m' });
          lt.textContent = new Date(key + 'T12:00:00').toLocaleDateString(PG.i18n.locale(), { month: 'short' });
          s.appendChild(lt);
        }
      }
    }
    (o.dayLabels || []).forEach(function (t, i) {
      if (i % 2) return;
      var dl = svgEl('text', { x: 0, y: top + i * (cell + gap) + cell - 2, class: 'pg-heat-m' }); dl.textContent = t; s.appendChild(dl);
    });
    return s;
  }

  // --------------------------------------------------------------- bar chart
  /** barChart({values: [{label, value, sub, today}], goal, height}) -> SVG with a dashed goal line */
  function barChart(o) {
    var n = o.values.length, bw = 22, gap = 10, H = o.height || 150, top = 14, bottom = 22, W = n * (bw + gap) + 30;
    var max = Math.max(o.goal || 0, 1, Math.max.apply(null, o.values.map(function (v) { return v.value; }))) * 1.1;
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-bars-svg', role: 'img', 'aria-label': o.aria || '' });
    var y = function (v) { return top + (H - top - bottom) * (1 - v / max); };
    o.values.forEach(function (v, i) {
      var x = 6 + i * (bw + gap), hgt = Math.max(2, H - bottom - y(v.value));
      var r = svgEl('rect', { x: x, y: H - bottom - hgt, width: bw, height: hgt, rx: 5, class: 'pg-bar' + (o.goal && v.value >= o.goal ? ' is-goal' : '') + (v.today ? ' is-today' : '') });
      r.style.setProperty('--d', (i * 35) + 'ms');
      var tt = svgEl('title'); tt.textContent = v.title || (v.label + ': ' + v.value); r.appendChild(tt);
      s.appendChild(r);
      var lab = svgEl('text', { x: x + bw / 2, y: H - 6, class: 'pg-bar-lab', 'text-anchor': 'middle' }); lab.textContent = v.label; s.appendChild(lab);
    });
    if (o.goal) {
      s.appendChild(svgEl('line', { x1: 0, x2: W - 24, y1: y(o.goal), y2: y(o.goal), class: 'pg-bar-goal' }));
      var gl = svgEl('text', { x: W - 2, y: y(o.goal) + 4, class: 'pg-bar-goal-lab', 'text-anchor': 'end' }); gl.textContent = o.goal; s.appendChild(gl);
    }
    return s;
  }

  // -------------------------------------------------------------- line chart
  /** lineChart({series: [{label, color, points: [{x: ms, y}]}], yMax: 10, bands: [2,4,6,8], xLabel(ms)}) */
  function lineChart(o) {
    var W = o.width || 560, H = o.height || 220, L = 30, R = 12, T = 12, B = 26, yMax = o.yMax || 10;
    var xs = []; o.series.forEach(function (se) { se.points.forEach(function (p) { xs.push(p.x); }); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs); if (x1 === x0) { x0 -= 864e5; x1 += 864e5; }
    var X = function (v) { return L + (W - L - R) * (v - x0) / (x1 - x0); }, Y = function (v) { return T + (H - T - B) * (1 - v / yMax); };
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-line-svg', role: 'img', 'aria-label': o.aria || '' });
    (o.bands || [0, 2, 4, 6, 8, 10]).forEach(function (b) {
      s.appendChild(svgEl('line', { x1: L, x2: W - R, y1: Y(b), y2: Y(b), class: 'pg-line-grid' }));
      var tl = svgEl('text', { x: L - 6, y: Y(b) + 4, class: 'pg-line-tick', 'text-anchor': 'end' }); tl.textContent = b; s.appendChild(tl);
    });
    (o.bandLabels || []).forEach(function (bl) {
      var tx = svgEl('text', { x: W - R - 2, y: Y(bl.y) - 4, class: 'pg-line-band', 'text-anchor': 'end' }); tx.textContent = bl.label; s.appendChild(tx);
    });
    var seen = {};
    o.series.forEach(function (se) {
      se.points.forEach(function (p) {
        var k = Math.round(X(p.x));
        if (!seen[k]) { seen[k] = 1; var tl = svgEl('text', { x: X(p.x), y: H - 8, class: 'pg-line-tick', 'text-anchor': 'middle' }); tl.textContent = o.xLabel ? o.xLabel(p.x) : ''; s.appendChild(tl); }
      });
    });
    o.series.forEach(function (se, k) {
      var pts = se.points.slice().sort(function (a, b) { return a.x - b.x; });
      if (pts.length > 1) s.appendChild(svgEl('polyline', { points: pts.map(function (p) { return X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1); }).join(' '),
        class: 'pg-line' + (se.main ? ' is-main' : ''), stroke: se.color, style: 'animation-delay:' + (k * 80) + 'ms' }));
      pts.forEach(function (p) {
        var c = svgEl('circle', { cx: X(p.x), cy: Y(p.y), r: se.main ? 4.5 : 3, fill: se.color, class: 'pg-line-dot' });
        var tt = svgEl('title'); tt.textContent = se.label + ': ' + p.y; c.appendChild(tt); s.appendChild(c);
      });
    });
    return s;
  }

  // ------------------------------------------------------------- tone contour
  // Chao tone letters on a 1-5 pitch scale: T1 55, T2 35, T3 214, T4 51; T0 is a short neutral dot.
  var TONE_PATH = { 1: [[0, 5], [1, 5]], 2: [[0, 3], [1, 5]], 3: [[0, 2], [0.45, 1], [1, 4]], 4: [[0, 5], [1, 1]] };
  function toneContour(tone, size) {
    size = size || 44;
    var pad = 6, w = size, h = size, s = svgEl('svg', { viewBox: '0 0 ' + w + ' ' + h, class: 'pg-tone-svg', 'aria-hidden': 'true' });
    for (var lv = 1; lv <= 5; lv++) s.appendChild(svgEl('line', { x1: pad, x2: w - pad, y1: h - pad - (lv - 1) * (h - 2 * pad) / 4, y2: h - pad - (lv - 1) * (h - 2 * pad) / 4, class: 'pg-tone-grid' }));
    var P = function (p) { return [pad + p[0] * (w - 2 * pad), h - pad - (p[1] - 1) * (h - 2 * pad) / 4]; };
    if (!TONE_PATH[tone]) { var c = P([0.5, 2.2]); s.appendChild(svgEl('circle', { cx: c[0], cy: c[1], r: 3.2, class: 'pg-tone-dot' })); return s; }
    var pts = TONE_PATH[tone].map(P);
    s.appendChild(svgEl('polyline', { points: pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '), class: 'pg-tone-line' }));
    return s;
  }

  // --------------------------------------------------------------- sparkline
  function sparkline(values, o) {
    o = o || {};
    var W = o.width || 90, H = o.height || 24, max = Math.max.apply(null, values.concat([1]));
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-spark', 'aria-hidden': 'true' });
    var pts = values.map(function (v, i) { return [(i / Math.max(1, values.length - 1)) * (W - 2) + 1, H - 2 - (H - 4) * v / max]; });
    s.appendChild(svgEl('polyline', { points: pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '), class: 'pg-spark-line' }));
    return s;
  }

  /** Segmented bar: [{value, color, label}] -> element */
  function stack(parts) {
    var total = parts.reduce(function (a, p) { return a + p.value; }, 0) || 1;
    return h('div.pg-stackbar', parts.map(function (p) {
      return h('i', { style: { width: (100 * p.value / total) + '%', background: p.color }, title: p.label + ': ' + p.value });
    }));
  }

  return { radar: radar, radarPoints: radarPoints, ring: ring, bars: bars, countUp: countUp, reveal: reveal,
    heatmap: heatmap, barChart: barChart, lineChart: lineChart, toneContour: toneContour, sparkline: sparkline, stack: stack,
    tilt: tilt, magnetic: magnetic, confetti: confetti, sound: sound, haptic: haptic, svgEl: svgEl };
})();

PG.ui = (function () {
  'use strict';
  var U = PG.util, h = U.h;
  var host = null;
  function toastHost() {
    if (!host || !document.body.contains(host)) { host = h('div.pg-toasts', { 'aria-live': 'polite' }); document.body.appendChild(host); }
    return host;
  }
  function toast(msg, kind, ms) {
    var t = h('div.pg-toast' + (kind ? '.is-' + kind : ''), { role: 'status' },
      kind === 'good' ? U.svg(PG.icons.check) : kind === 'bad' ? U.svg(PG.icons.info) : kind === 'fire' ? U.svg(PG.icons.flame) : U.svg(PG.icons.sparkle),
      h('span', msg));
    toastHost().appendChild(t);
    requestAnimationFrame(function () { t.classList.add('is-in'); });
    setTimeout(function () { t.classList.remove('is-in'); setTimeout(function () { t.remove(); }, 400); }, ms || 2600);
  }
  function modal(content, opts) {
    opts = opts || {};
    var close = function () { ov.classList.remove('is-in'); document.removeEventListener('keydown', onKey); setTimeout(function () { ov.remove(); }, 350); if (opts.onClose) opts.onClose(); };
    var onKey = function (e) { if (e.key === 'Escape' && opts.dismissable !== false) close(); };
    var card = h('div.pg-modal-card' + (opts.wide ? '.is-wide' : ''), { role: 'dialog', 'aria-modal': 'true' }, content);
    var ov = h('div.pg-modal', { onclick: function (e) { if (e.target === ov && opts.dismissable !== false) close(); } }, card);
    (opts.root || document.querySelector('#polyglotr') || document.body).appendChild(ov);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () { ov.classList.add('is-in'); });
    return { close: close, el: card };
  }
  return { toast: toast, modal: modal };
})();
