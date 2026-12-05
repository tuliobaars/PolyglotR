/* ==========================================================================
   37-pwa.js: the installable web app (see pg_export_pwa() in R).
     - registers the service worker when the page is served over http(s)
       with a manifest (the exported app folder), so it works offline
     - keeps the browser's install prompt for an "Install app" button
     - tells whether the app runs installed (standalone) and on iOS, where
       installing is "Share > Add to Home Screen"
   ========================================================================== */
PG.pwa = (function () {
  'use strict';
  var deferred = null, listeners = [], registration = null;
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } }); }
  function standalone() {
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function ios() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function served() { return /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel="manifest"]'); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', function () { deferred = null; if (PG.usage) PG.usage.track('install', { how: 'prompt' }); emit(); });
  /** Register the service worker (standalone page only: the Shiny app needs its server anyway). */
  function register(mode) {
    if (mode !== 'html' || !served() || !('serviceWorker' in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.register('sw.js').then(function (r) { registration = r; emit(); return r; }, function (e) { console.warn('PolyglotR: service worker', e); return null; });
  }
  function canInstall() { return !!deferred; }
  function install() {
    if (!deferred) return Promise.resolve(false);
    var d = deferred; deferred = null;
    d.prompt();
    return (d.userChoice || Promise.resolve({})).then(function (c) { if (PG.usage) PG.usage.track('install', { how: 'button', outcome: c && c.outcome }); emit(); return c && c.outcome === 'accepted'; });
  }
  return { register: register, canInstall: canInstall, install: install, standalone: standalone, ios: ios, served: served,
    on: function (f) { listeners.push(f); }, registration: function () { return registration; } };
})();
