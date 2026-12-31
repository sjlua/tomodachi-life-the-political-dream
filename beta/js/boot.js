/* Beta boot: version guard, theme sync, save safeguards, home
   render, navigation and the More sheet. Loaded last. */
(function () {
  'use strict';

  var BETA_VERSION = 1;
  var EXPECTED_SHARED = {
    TLPLCore: ['currentGovernment', 'getCurrentLeaders',
      'winningPartyOf', 'isCabinetElection', 'referendumOutcome'],
    TLPLStorage: ['migrateSave', 'exportEnvelope', 'validateState'],
    TLPLDomain: ['generateElectionBallots', 'tallyElection'],
    TLPLStore: ['createStore', 'createResizePreserver'],
    TLPLIdentity: ['createTemplateAvatar', 'createPartyLogo',
      'createIslandFlag'],
    TLPLBetaSave: ['createSaveGuard'],
    TLPLBetaHome: ['renderHome']
  };

  function $(id) { return document.getElementById(id); }

  function sharedMismatch() {
    return Object.keys(EXPECTED_SHARED).some(function (name) {
      var api = window[name];
      return !api || EXPECTED_SHARED[name].some(function (fn) {
        return typeof api[fn] !== 'function';
      });
    });
  }

  if (sharedMismatch()) {
    var banner = $('betaBanner');
    banner.hidden = false;
    banner.className = 'beta-banner is-readonly';
    banner.textContent = 'Beta is holding an older copy of part of ' +
      'the site, so it cannot load safely. Reload the page. ' +
      'Your island data has not been changed.';
    return;
  }

  /* Theme: same tlpl-theme preference as main, resolved onto
     Bootstrap data-bs-theme before render. */
  var themeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function themePreference() {
    try { return localStorage.getItem('tlpl-theme') || 'system'; }
    catch (e) { return 'system'; }
  }
  function applyTheme() {
    var pref = themePreference();
    var dark = pref === 'dark' ||
      (pref === 'system' && themeQuery.matches);
    document.documentElement.setAttribute(
      'data-bs-theme', dark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme-pref', pref);
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-theme-choice]'),
      function (button) {
        var active = button.getAttribute('data-theme-choice') === pref;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
  }
  if (themeQuery.addEventListener) {
    themeQuery.addEventListener('change', applyTheme);
  }

  var guard = window.TLPLBetaSave.createSaveGuard(localStorage);
  var loaded = guard.load();
  var state = loaded.state;
  var store = state ? window.TLPLStore.createStore(state) : null;
  var EXPANDED_KEY = 'tlpl-beta-expanded';
  var SCROLL_KEY = 'tlpl-beta-scroll';
  var expanded = window.TLPLBetaHome.parseExpanded(
    (function () {
      try { return sessionStorage.getItem(EXPANDED_KEY); }
      catch (e) { return null; }
    })());
  function persistExpanded() {
    try {
      sessionStorage.setItem(EXPANDED_KEY, JSON.stringify(expanded));
    } catch (e) { /* expanded state still holds this visit */ }
  }
  var multiLeadership = false;
  try {
    multiLeadership =
      localStorage.getItem('tlpl-multi-leadership') === 'true';
  } catch (e) { /* keep single leader */ }

  function showBanner(text, readonly) {
    var banner = $('betaBanner');
    banner.hidden = !text;
    banner.className = 'beta-banner' + (readonly ? ' is-readonly' : '');
    banner.textContent = text || '';
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function backupFilename() {
    var stamp = new Date().toISOString().slice(0, 10);
    return 'political-dream-backup-' + stamp + '.json';
  }

  function render(anchor) {
    var mount = $('betaHome');
    mount.innerHTML = '';
    if (!state) {
      var empty = document.createElement('section');
      empty.className = 'card empty-card';
      var title = document.createElement('h1');
      title.className = 'island-name';
      title.textContent = 'No island yet';
      var copy = document.createElement('p');
      copy.textContent = loaded.hasSave
        ? 'Beta could not load your island, so nothing here can ' +
          'change it. Open the current site to check your data.'
        : 'Set up your island in the current site, or import a ' +
          'save from More. Beta shares the same island.';
      var link = document.createElement('a');
      link.className = 'btn btn-primary';
      link.href = '../index.html';
      link.textContent = 'Open the current site';
      empty.appendChild(title);
      empty.appendChild(copy);
      empty.appendChild(link);
      mount.appendChild(empty);
      return;
    }
    mount.appendChild(window.TLPLBetaHome.renderHome(
      document, state, {
        multiLeadership: multiLeadership,
        mainHref: '../index.html',
        expanded: expanded,
        onToggleList: function (kind, info) {
          expanded[kind] = !expanded[kind];
          persistExpanded();
          render({
            kind: kind,
            toggleTop: info ? info.toggleTop : null,
            scrollY: info && typeof info.scrollY === 'number'
              ? info.scrollY : window.scrollY
          });
        },
        onOpenElection: function (electionId) {
          if (!guard.writesEnabled() || !store) return;
          try {
            store.openElection(electionId);
            guard.write(store.getState());
          } catch (e) { /* navigation still proceeds */ }
        }
      }));
    if (anchor && anchor.kind) restoreToggleAnchor(anchor);
  }

  /* SEE MORE / SEE LESS must not move the page: put the toggle
     back at the exact viewport position it was clicked from and
     return focus to it, once immediately and once after the
     next frame in case fonts or portraits settle late. */
  function restoreToggleAnchor(anchor) {
    function settle() {
      var toggle = document.querySelector(
        '[data-list-toggle="' + anchor.kind + '"]');
      if (!toggle) return;
      if (anchor.toggleTop !== null &&
          anchor.toggleTop !== undefined) {
        var after = toggle.getBoundingClientRect().top;
        /* Instant, never smooth: the shell animates anchor
           jumps, and an animated restore reads as page jump. */
        window.scrollTo({ top: window.TLPLBetaHome.anchoredScrollY(
          window.scrollY, anchor.toggleTop, after),
          behavior: 'instant' });
      } else if (typeof anchor.scrollY === 'number') {
        window.scrollTo({ top: anchor.scrollY, behavior: 'instant' });
      }
      if (document.activeElement !== toggle) {
        toggle.focus({ preventScroll: true });
      }
    }
    settle();
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(settle);
    }
  }

  function syncWriteControls() {
    var enabled = guard.writesEnabled();
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-beta-write]'),
      function (control) { control.disabled = !enabled; });
    var note = $('betaWriteNote');
    if (note) {
      note.textContent = loaded.readOnly
        ? 'Beta is read-only for this save.'
        : enabled
          ? 'Beta writes to the same island as the current site.'
          : 'Finish the backup step to enable beta writes.';
    }
  }

  /* Backup offer: first visit per beta version, before writes. */
  function maybeOfferBackup() {
    if (!state || loaded.readOnly || !guard.backupOfferNeeded()) return;
    var modalEl = $('backupModal');
    var modal = window.bootstrap
      ? new window.bootstrap.Modal(modalEl,
        { backdrop: 'static', keyboard: false })
      : null;
    function finish(downloadFirst) {
      if (downloadFirst) {
        download(backupFilename(), guard.exportText(state));
      }
      guard.markBackupOffered();
      syncWriteControls();
      if (modal) modal.hide();
      else modalEl.hidden = true;
    }
    $('backupDownloadBtn').addEventListener('click', function () {
      finish(true);
    });
    $('backupSkipBtn').addEventListener('click', function () {
      finish(false);
    });
    if (modal) modal.show();
    else modalEl.hidden = false;
  }

  /* More sheet controls */
  Array.prototype.forEach.call(
    document.querySelectorAll('[data-theme-choice]'),
    function (button) {
      button.addEventListener('click', function () {
        try {
          localStorage.setItem('tlpl-theme',
            button.getAttribute('data-theme-choice'));
        } catch (e) { /* theme still applies this visit */ }
        applyTheme();
      });
    });

  var leadershipToggle = $('leadershipToggle');
  function syncLeadership() {
    leadershipToggle.setAttribute('aria-pressed',
      String(multiLeadership));
    var label = $('leadershipToggleLabel');
    if (label) {
      label.textContent = multiLeadership
        ? 'Multiple leaders: on' : 'Multiple leaders: off';
    }
  }
  leadershipToggle.addEventListener('click', function () {
    multiLeadership = !multiLeadership;
    try {
      localStorage.setItem('tlpl-multi-leadership',
        String(multiLeadership));
    } catch (e) { /* applies this visit */ }
    syncLeadership();
    render();
  });

  $('exportBtn').addEventListener('click', function () {
    if (state) download(backupFilename(), guard.exportText(state));
  });

  var importInput = $('importInput');
  $('importBtn').addEventListener('click', function () {
    importInput.click();
  });
  importInput.addEventListener('change', function () {
    var file = importInput.files && importInput.files[0];
    importInput.value = '';
    if (!file) return;
    file.text().then(function (text) {
      var migrated;
      try {
        migrated = window.TLPLStorage.migrateSave(JSON.parse(text));
      } catch (e) {
        showBanner('That file could not be imported. ' +
          (e.message || ''), true);
        return;
      }
      var blocking = window.TLPLBetaSave.blockingWarnings(
        migrated.warnings);
      if (blocking.length) {
        showBanner('That save was not imported. ' +
          window.TLPLBetaSave.displayWarnings(
            migrated.warnings)[0], true);
        return;
      }
      try {
        guard.write(migrated.state);
      } catch (e) {
        showBanner(e.message, true);
        return;
      }
      state = migrated.state;
      store = window.TLPLStore.createStore(state);
      loaded = { state: state, warnings: migrated.warnings,
        readOnly: false, reason: '', hasSave: true };
      showBanner('Save imported. Beta and the current site now ' +
        'share this island.', false);
      render();
      syncWriteControls();
    });
  });

  /* Only blocking, actionable warnings are shown, in plain
     language. Informational migration notes (history kept as
     recorded, raw internal IDs) never reach the user. */
  var warningsList = $('betaWarnings');
  var shownWarnings = window.TLPLBetaSave.displayWarnings(
    loaded.warnings);
  if (shownWarnings.length) {
    shownWarnings.forEach(function (message) {
      var item = document.createElement('li');
      item.textContent = message;
      warningsList.appendChild(item);
    });
    $('betaWarningsWrap').hidden = false;
  }

  /* Another tab saving means this tab is stale. Say so plainly
     instead of overwriting newer data on the next beta write. */
  window.addEventListener('storage', function (event) {
    if (event.key === 'tlpl-v1') {
      showBanner('Your island changed in another tab. Reload ' +
        'beta before making changes here.', true);
    }
    if (event.key === 'tlpl-theme') applyTheme();
  });

  if (store) {
    window.TLPLStore.createResizePreserver(window, store);
  }

  /* Remember scroll position for back navigation. Fresh visits
     start at the top; only a back/forward return restores it. */
  var scrollSaveQueued = false;
  window.addEventListener('scroll', function () {
    if (scrollSaveQueued) return;
    scrollSaveQueued = true;
    window.requestAnimationFrame(function () {
      scrollSaveQueued = false;
      try {
        sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
      } catch (e) { /* private mode */ }
    });
  }, { passive: true });
  function restoreScrollOnBack() {
    var nav = window.performance &&
      window.performance.getEntriesByType
      ? window.performance.getEntriesByType('navigation')[0]
      : null;
    if (!nav || nav.type !== 'back_forward') return;
    var saved = null;
    try { saved = sessionStorage.getItem(SCROLL_KEY); }
    catch (e) { saved = null; }
    var y = saved === null ? NaN : Number(saved);
    if (isFinite(y) && y > 0) {
      window.scrollTo({ top: y, behavior: 'instant' });
    }
  }

  applyTheme();
  syncLeadership();
  if (loaded.readOnly) showBanner(loaded.reason, true);
  render();
  restoreScrollOnBack();
  syncWriteControls();
  maybeOfferBackup();
  document.documentElement.setAttribute(
    'data-beta-version', String(BETA_VERSION));
})();
