// analytics-init.js
//
// Consent Mode + GA4 bootstrap, extracted from index.html.
//
// WHY THIS FILE EXISTS: the SPA is served as a static build (see .htaccess),
// so it ships a strict Content-Security-Policy with NO 'unsafe-inline' in
// script-src (nonces/hashes aren't viable on a static host: see .htaccess
// comments). That means index.html cannot contain inline <script> blocks;
// everything has to live in an external, same-origin file like this one.
//
// Load order matters: index.html loads this file as a normal blocking
// <script> BEFORE the async gtag.js tag, so Consent Mode defaults are
// registered before that library does anything.
//
// GDPR: Microsoft Clarity has no Consent Mode equivalent (no default-denied
// state, loading it starts session recording immediately), so it is NOT
// started here. window.__loadClarity below is exposed for
// src/utils/consentGatedScripts.js to call, but ONLY after
// CookieConsent.jsx confirms the visitor actually granted consent.

window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
window.gtag = gtag;

// Google Consent Mode v2: deny by default until the cookie banner grants consent.
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
});

// Google Analytics 4 (the gtag.js library itself is loaded async from index.html).
// Safe to run unconditionally: Consent Mode means no cookies are set and no
// personal data is processed until consent is granted (see index.html).
gtag('js', new Date());
gtag('config', 'G-Z7VCE9MCPT');

// Microsoft Clarity: idempotent, NOT auto-invoked. Only called from
// src/utils/consentGatedScripts.js once the visitor has granted consent.
window.__loadClarity = function () {
  if (window.clarity) return; // already loaded
  (function (c, l, a, r, i) {
    c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
    var t = l.createElement(r);
    t.async = 1;
    t.src = 'https://www.clarity.ms/tag/' + i;
    var y = l.getElementsByTagName(r)[0];
    y.parentNode.insertBefore(t, y);
  })(window, document, 'clarity', 'script', 'xk8cqym8o2');
};

// 'vite:preloadError' (a lazy chunk failing to load) is handled in
// src/index.jsx only: preventing it unconditionally here made Vite resolve a
// failed import with undefined and React crashed to a blank page.

// Early Entry / Module-Preload Auto-Recovery:
// If the initial entry bundle or vendor chunk in index.html fails to load
// (e.g. after a new deployment when an older chunk hash 404s), Vite's runtime
// never initializes so 'vite:preloadError' cannot fire.
// Catching resource load failures on window during capture phase allows the
// browser to auto-reload once, fetching the latest index.html and self-healing.
// Stylesheets are left alone (the page works without one), and it never reloads twice within
// 5 minutes, or at all when it cannot remember that it did: a file that keeps failing on a weak
// signal used to reload the login page forever (29 Dec 2026). Same key and wait as
// src/utils/lazyWithRetry.js. Changed this file? Bump its ?v= in index.html (the host caches it).
window.addEventListener('error', function (e) {
  var target = e.target;
  if (!target || target === window) return;

  var tag = target.tagName;
  if (tag === 'SCRIPT' || (tag === 'LINK' && target.rel !== 'stylesheet')) {
    var url = target.src || target.href || '';
    if (url && (url.indexOf('/assets/') !== -1 || url.indexOf('index-') !== -1 || url.indexOf('vendor-') !== -1)) {
      var key = 'chunk-load-reload-at';
      var now = Date.now();
      var last = 0;
      try { last = Number(sessionStorage.getItem(key)) || 0; } catch (_) {}
      if (now - last > 300000) {
        try { sessionStorage.setItem(key, String(now)); } catch (_) { return; }
        window.location.reload();
      }
    }
  }
}, true);

