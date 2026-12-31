/* One-time recovery from mixed cached site assets.
   The version guards stop before touching saved data. When they
   find genuinely mixed assets on an http(s) page, this helper
   reloads once with a cache-busting query so the browser asks
   GitHub Pages for a fresh HTML shell and its pinned assets.
   A session marker plus the query itself guard against loops:
   if the refreshed page is still mixed, the plain banner stays
   and no further automatic reload happens. A clean boot clears
   both, so a later update can recover the same way. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.TLPLAssetRecovery = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var PARAM = 'tlpl-refresh';

  function storageKey(pathname, version) {
    return 'tlpl-asset-recovery:' + pathname + ':' + version;
  }

  function hasRefreshParam(search) {
    return new RegExp('[?&]' + PARAM + '=').test(search || '');
  }

  function shouldRecover(search, attempted) {
    return !attempted && !hasRefreshParam(search);
  }

  function recoveryUrl(href, version, now) {
    var hashIndex = href.indexOf('#');
    var hash = hashIndex === -1 ? '' : href.slice(hashIndex);
    var base = hashIndex === -1 ? href : href.slice(0, hashIndex);
    var separator = base.indexOf('?') === -1 ? '?' : '&';
    return base + separator + PARAM + '=' + version + '-' + now + hash;
  }

  function cleanUrl(href) {
    var hashIndex = href.indexOf('#');
    var hash = hashIndex === -1 ? '' : href.slice(hashIndex);
    var base = hashIndex === -1 ? href : href.slice(0, hashIndex);
    var queryIndex = base.indexOf('?');
    if (queryIndex === -1) return href;
    var path = base.slice(0, queryIndex);
    var params = base.slice(queryIndex + 1).split('&').filter(
      function (pair) {
        return pair && pair.split('=')[0] !== PARAM;
      });
    return path + (params.length ? '?' + params.join('&') : '') + hash;
  }

  function recoverOnce(version) {
    if (typeof window === 'undefined' || !window.location) {
      return false;
    }
    if (!/^https?:$/.test(window.location.protocol)) return false;
    var key = storageKey(window.location.pathname, version);
    var attempted = false;
    try {
      attempted = window.sessionStorage.getItem(key) === '1';
    } catch (e) { /* The refresh query still guards the loop. */ }
    if (!shouldRecover(window.location.search, attempted)) {
      return false;
    }
    try {
      window.sessionStorage.setItem(key, '1');
    } catch (e) { /* Continue with the query guard. */ }
    window.location.replace(recoveryUrl(
      window.location.href, version, Date.now()));
    return true;
  }

  function clearRecovery(version) {
    if (typeof window === 'undefined' || !window.location) return;
    try {
      window.sessionStorage.removeItem(
        storageKey(window.location.pathname, version));
    } catch (e) { /* Nothing to clear. */ }
    if (hasRefreshParam(window.location.search) &&
        window.history && window.history.replaceState) {
      window.history.replaceState(null, '',
        cleanUrl(window.location.href));
    }
  }

  return {
    PARAM: PARAM,
    storageKey: storageKey,
    hasRefreshParam: hasRefreshParam,
    shouldRecover: shouldRecover,
    recoveryUrl: recoveryUrl,
    cleanUrl: cleanUrl,
    recoverOnce: recoverOnce,
    clearRecovery: clearRecovery
  };
});
