/* ==========================================================================
   99-boot.js: start the app on #polyglotr (created if absent)
   ========================================================================== */
(function () {
  'use strict';
  function start() {
    var root = document.getElementById('polyglotr');
    if (!root) { root = document.createElement('div'); root.id = 'polyglotr'; document.body.appendChild(root); }
    if (root.getAttribute('data-pg-booted')) return;
    root.setAttribute('data-pg-booted', '1');
    PG.app.boot(root);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
