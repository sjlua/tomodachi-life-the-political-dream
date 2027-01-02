/* Boot: version guard, theme sync, save safeguards, home
   render, navigation and the More sheet. Loaded last. */
(function () {
  'use strict';

  var BACKUP_OFFER_VERSION = 1;
  var EXPECTED_SHARED = {
    TLPLCore: ['currentGovernment', 'getCurrentLeaders',
      'winningPartyOf', 'isCabinetElection', 'referendumOutcome'],
    TLPLStorage: ['migrateSave', 'exportEnvelope', 'validateState'],
    TLPLDomain: ['generateElectionBallots', 'tallyElection',
      'saveParty', 'removeParty', 'moveParty',
      'recentPreferenceFlow', 'buildHistoryGlance',
      'setOfficialNote', 'setPolicyStatus', 'saveIslander',
      'removeIslander', 'describeIslanderInvolvement',
      'appointOfficial', 'retireOccupier', 'endRole',
      'transferOffice', 'saveOfficeRename',
      'transferGovernmentRole', 'retireGovernmentRole',
      'dissolveGovernment', 'savePortfolioRename',
      'formGovernment', 'newFormationDraft',
      'finishOnboarding', 'islandHasContent', 'newIslandState',
      'buildDemoState', 'pollableItems', 'conductPoll', 'deletePolls'],
    TLPLStore: ['createStore', 'createResizePreserver'],
    TLPLIdentity: ['createTemplateAvatar', 'createPartyLogo',
      'createIslandFlag'],
    TLPLSave: ['createSaveGuard'],
    TLPLHome: ['renderHome'],
    TLPLParties: ['renderParties', 'newDraft', 'reconcileDraft'],
    TLPLMnn: ['lineupShareSvg', 'downloadImage'],
    TLPLEditors: ['renderEditors', 'parseRoute'],
    TLPLDialogs: ['createHelpers'],
    TLPLIslanders: ['renderIslanders'],
    TLPLOfficials: ['renderOfficials', 'parseRoute'],
    TLPLOnboarding: ['renderOnboarding',
      'hasReplaceableIsland']
  };

  function $(id) { return document.getElementById(id); }

  /* Input modality: script focus after a tap or click can
     inherit the browser focus-visible heuristic and ring the
     new screen title, which reads as the page selecting its
     top element. Track the last input type on the root element
     so CSS can keep rings for keyboard use only. Keydown fires
     before link activation, so Enter navigation counts as
     keyboard; Tab always does. */
  var inputModality = 'pointer';
  function setModality(next) {
    if (inputModality === next &&
        document.documentElement.getAttribute(
          'data-input-modality') === next) return;
    inputModality = next;
    document.documentElement.setAttribute(
      'data-input-modality', next);
  }
  document.addEventListener('pointerdown', function () {
    setModality('pointer');
  }, true);

  /* Collapsible sidebar: preference only, never island data.
     Intermediate widths use the designed icon rail in CSS
     regardless; the toggle governs desktop widths. Registered
     once at boot: v230 nested this inside the pointerdown
     handler, so every press anywhere added another click
     handler and one toggle click flipped the sidebar (with a
     full relayout and storage write) once per past press.
     The layout swap itself stays instant, with no width
     transition, so content relayouts once instead of on
     every animation frame. */
  function applySidebar() {
    var collapsed = document.documentElement.getAttribute(
      'data-sidebar') === 'collapsed';
    var toggle = $('sidebarToggle');
    if (!toggle) return;
    var expanded = collapsed ? 'false' : 'true';
    var action = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    if (toggle.getAttribute('aria-expanded') !== expanded) {
      toggle.setAttribute('aria-expanded', expanded);
    }
    if (toggle.getAttribute('aria-label') !== action) {
      toggle.setAttribute('aria-label', action);
    }
    if (toggle.getAttribute('title') !== action) {
      toggle.setAttribute('title', action);
    }
    var label = toggle.querySelector('.nav-label');
    var labelText = collapsed ? 'Expand' : 'Collapse';
    if (label && label.textContent !== labelText) {
      label.textContent = labelText;
    }
  }
  applySidebar();
  var sidebarToggle = $('sidebarToggle');
  if (sidebarToggle) {
    sidebarToggle.addEventListener('click', function () {
      var collapsed = document.documentElement.getAttribute(
        'data-sidebar') !== 'collapsed';
      document.documentElement.setAttribute('data-sidebar',
        collapsed ? 'collapsed' : 'expanded');
      try {
        localStorage.setItem('tlpl-sidebar',
          collapsed ? 'collapsed' : 'expanded');
      } catch (e) { /* preference applies this visit */ }
      applySidebar();
    });
  }
  document.addEventListener('touchstart', function () {
    setModality('pointer');
  }, { capture: true, passive: true });
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Shift' && event.key !== 'Control' &&
        event.key !== 'Alt' && event.key !== 'Meta') {
      setModality('keyboard');
    }
  }, true);
  setModality('pointer');

  function sharedMismatch() {
    return Object.keys(EXPECTED_SHARED).some(function (name) {
      var api = window[name];
      return !api || EXPECTED_SHARED[name].some(function (fn) {
        return typeof api[fn] !== 'function';
      });
    });
  }

  if (sharedMismatch()) {
    if (window.TLPLAssetRecovery &&
        window.TLPLAssetRecovery.recoverOnce(239)) {
      return;
    }
    var banner = $('appBanner');
    banner.hidden = false;
    banner.className = 'app-banner is-readonly';
    banner.textContent = 'This page is holding an older copy of part of ' +
      'the site, so it cannot load safely. Reload the page. ' +
      'Your island data has not been changed. ';
    var reloadButton = document.createElement('button');
    reloadButton.type = 'button';
    reloadButton.className = 'btn btn-outline-primary btn-sm';
    reloadButton.textContent = 'Reload';
    reloadButton.addEventListener('click', function () {
      window.location.reload();
    });
    banner.appendChild(reloadButton);
    return;
  }
  if (window.TLPLAssetRecovery) {
    window.TLPLAssetRecovery.clearRecovery(239);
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

  var guard = window.TLPLSave.createSaveGuard(localStorage);
  var loaded = guard.load();
  var state = loaded.state;
  var store = state ? window.TLPLStore.createStore(state) : null;
  var EXPANDED_KEY = 'tlpl-app-expanded';
  var SCROLL_KEY = 'tlpl-app-scroll';
  var expanded = window.TLPLHome.parseExpanded(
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

  var partyDraft = null;
  var partyConfirmDeleteId = null;
  var editorUi = {};
  var peopleUi = {};
  var homeUi = {};
  var emergencyConfirm = false;
  var pendingCreateKind = null;
  var partySortMode = 'custom';
  try {
    partySortMode =
      sessionStorage.getItem('tlpl-app-party-sort') || 'custom';
  } catch (e) { /* custom order */ }
  function legacyMnnRedirect() {
    if (window.location.hash === '#history') {
      return 'mnn/index.html#/history';
    }
    if (window.location.hash === '#polling') {
      return 'mnn/index.html#/polling';
    }
    return '';
  }
  function currentScreen() {
    if (window.location.hash === '#parties') return 'parties';
    if (window.location.hash === '#islanders') return 'islanders';
    if (window.TLPLOfficials.parseRoute(window.location.hash)) {
      return 'officials';
    }
    var editorRoute = window.TLPLEditors.parseRoute(
      window.location.hash);
    if (editorRoute) return editorRoute.section || 'elections';
    return 'home';
  }
  function syncNav() {
    var screen = currentScreen();
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-nav-screen]'),
      function (link) {
        var active = link.getAttribute('data-nav-screen') === screen;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    /* More carries the active highlight for screens its
       nav does not list directly: Referendums, Islanders
       and Officials in the phone bottom nav, Islanders and
       Officials in the rail. Without it the bottom nav
       showed nothing active on the Referendums page. */
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-more-toggle]'),
      function (toggle) {
        var listed = toggle.getAttribute('data-more-toggle') ===
          'bottom'
          ? ['home', 'elections', 'parties']
          : ['home', 'elections', 'referendums', 'parties'];
        var active = listed.indexOf(screen) === -1;
        toggle.classList.toggle('is-active', active);
        if (active) toggle.setAttribute('aria-current', 'true');
        else toggle.removeAttribute('aria-current');
      });
    document.title = screen === 'parties'
      ? 'Parties - The Political Dream'
      : screen === 'elections'
        ? 'Elections - The Political Dream'
        : screen === 'referendums'
          ? 'Referendums - The Political Dream'
          : screen === 'islanders'
            ? 'Islanders - The Political Dream'
            : screen === 'officials'
              ? 'Officials - The Political Dream'
              : 'The Political Dream';
  }

  function showBanner(text, readonly) {
    var banner = $('appBanner');
    banner.hidden = !text;
    banner.className = 'app-banner' + (readonly ? ' is-readonly' : '');
    banner.textContent = text || '';
  }

  function download(filename, text) {
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      return true;
    } catch (error) {
      showBanner('That download could not be prepared. ' +
        'Try again.', true);
      return false;
    }
  }

  function backupFilename() {
    var stamp = new Date().toISOString().slice(0, 10);
    return 'political-dream-backup-' + stamp + '.json';
  }

  /* Shared options for islanders, officials and onboarding:
     one ui object so drafts, confirms and pickers survive
     in-place rerenders, persistence only through the guard. */
  function peopleOptions() {
    return {
      writesEnabled: guard.writesEnabled(),
      ui: peopleUi,
      multiLeadership: multiLeadership,
      storage: localStorage,
      makeId: function (prefix) {
        return (prefix || 'x') + Date.now().toString(36) +
          Math.random().toString(36).slice(2, 7);
      },
      onUi: function (ui) { peopleUi = ui; },
      onRerender: function (focusKey) {
        render({ focusKey: focusKey, scrollY: window.scrollY });
      },
      onPersist: function (focusKey) {
        try {
          guard.write(state);
          loaded.hasSave = true;
          showBanner('', false);
        } catch (e) {
          showBanner(e.message, true);
        }
        render({ focusKey: focusKey, scrollY: window.scrollY });
      },
      onDemo: function (demoState) {
        state = demoState;
        store = window.TLPLStore.createStore(state);
        try {
          guard.write(state);
          loaded.hasSave = true;
          showBanner('', false);
        } catch (e) {
          showBanner(e.message, true);
        }
        window.location.hash = '#home';
        render();
      },
      onFinish: function () {
        window.location.hash = '#home';
      }
    };
  }

  /* Damaged, newer or blocking save: read-only emergency
     panel instead of any screen. The raw save can be
     downloaded exactly as stored, or discarded only after an
     inline confirmation. Nothing writes until then, and the
     rolling backup copy is preserved either way. */
  function renderEmergency(mount) {
    syncNav();
    document.title = 'Save needs attention - ' +
      'The Political Dream';
    var info = guard.emergencyInfo() || loaded.emergency || {};
    var panel = document.createElement('section');
    panel.className = 'card emergency-panel';
    panel.setAttribute('role', 'alert');
    var title = document.createElement('h1');
    title.className = 'screen-title';
    title.setAttribute('tabindex', '-1');
    title.setAttribute('data-screen-title', '');
    title.textContent = 'Your saved island could not be opened';
    panel.appendChild(title);
    var copy = document.createElement('p');
    copy.className = 'emergency-copy';
    copy.textContent = (info.reason || loaded.reason || '') +
      ' Download the damaged data first if you want to keep a ' +
      'copy for recovery. Discarding removes it from this ' +
      'device and starts island setup again. Your rolling ' +
      'backup copy on this device is kept.';
    panel.appendChild(copy);
    var actions = document.createElement('div');
    actions.className = 'emergency-actions';
    var downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'btn btn-primary';
    downloadBtn.setAttribute('data-focus-key', 'emergency-download');
    downloadBtn.textContent = 'Download damaged data';
    downloadBtn.addEventListener('click', function () {
      var raw = guard.rawSaveText();
      if (raw === null) {
        showBanner('The damaged data is no longer on this ' +
          'device.', true);
        return;
      }
      download(guard.damagedFilename(), raw);
    });
    actions.appendChild(downloadBtn);
    if (!emergencyConfirm) {
      var discardBtn = document.createElement('button');
      discardBtn.type = 'button';
      discardBtn.className = 'btn btn-danger';
      discardBtn.setAttribute('data-focus-key', 'emergency-discard');
      discardBtn.textContent = 'Discard damaged save';
      discardBtn.addEventListener('click', function () {
        emergencyConfirm = true;
        render({ focusKey: 'emergency-discard-confirm',
          scrollY: window.scrollY });
      });
      actions.appendChild(discardBtn);
    }
    panel.appendChild(actions);
    if (emergencyConfirm) {
      var confirm = document.createElement('div');
      confirm.className = 'confirm-box app-dialog emergency-confirm';
      var confirmCopy = document.createElement('p');
      confirmCopy.className = 'confirm-copy';
      confirmCopy.textContent = 'Discard the damaged save? ' +
        'This will start island setup again. Download the ' +
        'damaged data first if you may want to recover it.';
      confirm.appendChild(confirmCopy);
      var confirmActions = document.createElement('div');
      confirmActions.className = 'editor-actions confirm-actions';
      var confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'btn btn-danger';
      confirmBtn.setAttribute('data-focus-key',
        'emergency-discard-confirm');
      confirmBtn.textContent = 'Discard and start again';
      confirmBtn.addEventListener('click', function () {
        try {
          guard.discardDamaged({ confirmed: true });
        } catch (e) {
          showBanner(e.message, true);
          return;
        }
        emergencyConfirm = false;
        state = null;
        store = null;
        partyDraft = null;
        editorUi = {};
        peopleUi = {};
        homeUi = {};
        loaded = { state: null, warnings: [], readOnly: false,
          reason: '', hasSave: false, emergency: null };
        showBanner('', false);
        if (window.location.hash &&
            window.location.hash !== '#home') {
          window.location.hash = '#home';
        } else {
          render();
        }
        syncWriteControls();
      });
      confirmActions.appendChild(confirmBtn);
      var keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'btn btn-outline-primary';
      keepBtn.setAttribute('data-focus-key', 'emergency-keep');
      keepBtn.textContent = 'Keep damaged save';
      keepBtn.addEventListener('click', function () {
        emergencyConfirm = false;
        render({ focusKey: 'emergency-discard',
          scrollY: window.scrollY });
      });
      confirmActions.appendChild(keepBtn);
      confirm.appendChild(confirmActions);
      panel.appendChild(confirm);
    }
    mount.appendChild(panel);
  }

  function render(anchor) {
    var redirect = legacyMnnRedirect();
    if (redirect) {
      window.location.replace(redirect);
      return;
    }
    var mount = $('appHome');
    /* In-place rerenders anchor the active control at its
       exact viewport position, not just the scroll offset:
       if the layout above it changes height (a ranking row
       added, a section kept open), the control Sean just used
       stays where his eye and finger already are. Only the
       control that actually has focus is anchored, so
       deliberate focus moves keep their scroll position. */
    if (anchor && anchor.focusKey &&
        typeof anchor.toggleTop !== 'number') {
      var activeEl = document.activeElement;
      if (activeEl && activeEl.getAttribute &&
          activeEl.getAttribute('data-focus-key') ===
            anchor.focusKey) {
        anchor.toggleTop =
          activeEl.getBoundingClientRect().top;
      }
    }
    mount.innerHTML = '';
    if (guard.emergencyInfo()) {
      renderEmergency(mount);
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (!state && !loaded.hasSave) {
      /* No save at all: onboarding, following main. Finishing
         creates the shared save; nothing is written before. */
      state = window.TLPLDomain.newIslandState();
      loaded = { state: state, warnings: [], readOnly: false,
        reason: '', hasSave: false };
      store = window.TLPLStore.createStore(state);
    }
    if (state && !window.TLPLDomain.islandHasContent(state)) {
      syncNav();
      document.title = 'Set up your island - ' +
        'The Political Dream';
      mount.appendChild(window.TLPLOnboarding.renderOnboarding(
        document, state, peopleOptions()));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (!state) {
      var empty = document.createElement('section');
      empty.className = 'card empty-card';
      var title = document.createElement('h1');
      title.className = 'island-name';
      title.textContent = 'No island yet';
      var copy = document.createElement('p');
      copy.textContent = 'This page could not load your island, so ' +
        'nothing here can change it. Reload the page to try again.';
      var link = document.createElement('button');
      link.type = 'button';
      link.className = 'btn btn-primary';
      link.textContent = 'Reload';
      link.addEventListener('click', function () {
        window.location.reload();
      });
      empty.appendChild(title);
      empty.appendChild(copy);
      empty.appendChild(link);
      mount.appendChild(empty);
      return;
    }
    syncNav();
    if (currentScreen() === 'parties') {
      mount.appendChild(window.TLPLParties.renderParties(
        document, state, {
          writesEnabled: guard.writesEnabled(),
          sortMode: partySortMode,
          draft: partyDraft,
          confirmDeleteId: partyConfirmDeleteId,
          onAdd: function () {
            partyDraft = window.TLPLParties.newDraft(
              state, null, window.TLPLIdentity);
            partyConfirmDeleteId = null;
            render({ focusKey: 'appPartyName', scrollY: window.scrollY });
          },
          onEdit: function (partyId) {
            var party = state.parties.filter(function (entry) {
              return entry.id === partyId;
            })[0];
            if (!party) return;
            partyDraft = window.TLPLParties.newDraft(
              state, party, window.TLPLIdentity);
            partyConfirmDeleteId = null;
            render({ focusKey: 'appPartyName', scrollY: window.scrollY });
          },
          onCancelForm: function () {
            var focusKey = partyDraft && partyDraft.id
              ? 'edit-' + partyDraft.id : 'add-party';
            partyDraft = null;
            partyConfirmDeleteId = null;
            render({ focusKey: focusKey, scrollY: window.scrollY });
          },
          onDraftChange: function (draft, rerender) {
            partyDraft = draft;
            if (rerender) {
              var active = document.activeElement;
              render({
                focusKey: active && active.getAttribute
                  ? active.getAttribute('data-focus-key') : null,
                scrollY: window.scrollY
              });
            }
          },
          onSaveForm: function () {
            if (!partyDraft || !guard.writesEnabled()) return;
            var result = window.TLPLDomain.saveParty(state, {
              id: partyDraft.id, name: partyDraft.name,
              leaderId: partyDraft.leaderId,
              deputyLeaderId: partyDraft.deputyLeaderId,
              ranking: partyDraft.ranking,
              slogan: partyDraft.slogan,
              presidentialPolicy: partyDraft.presidentialPolicy,
              mayoralPolicy: partyDraft.mayoralPolicy,
              colour: partyDraft.colour, logoId: partyDraft.logoId,
              ideology: partyDraft.ideology,
              leaderLikeability: partyDraft.leaderLikeability,
              deputyLeaderLikeability:
                partyDraft.deputyLeaderLikeability,
              swing: partyDraft.swing
            }, function () {
              return 'p' + Date.now().toString(36) +
                Math.random().toString(36).slice(2, 6);
            });
            if (result.error) {
              partyDraft.error = result.error;
              render({ focusKey: 'party-save',
                scrollY: window.scrollY });
              return;
            }
            try {
              guard.write(state);
            } catch (e) {
              partyDraft.error = e.message;
              render({ focusKey: 'party-save',
                scrollY: window.scrollY });
              return;
            }
            var savedId = result.party.id;
            partyDraft = null;
            partyConfirmDeleteId = null;
            showBanner('', false);
            render({ focusKey: 'edit-' + savedId,
              scrollY: window.scrollY });
          },
          onConfirmDelete: function (partyId) {
            partyConfirmDeleteId = partyId;
            render({
              focusKey: partyId ? 'delete-confirm' : 'add-party',
              scrollY: window.scrollY
            });
          },
          onDelete: function (partyId) {
            if (!guard.writesEnabled()) return;
            window.TLPLDomain.removeParty(state, partyId);
            try { guard.write(state); } catch (e) {
              showBanner(e.message, true);
              return;
            }
            partyDraft = null;
            partyConfirmDeleteId = null;
            render({ focusKey: 'add-party', scrollY: window.scrollY });
          },
          onMove: function (partyId, offset) {
            if (!guard.writesEnabled()) return;
            if (!window.TLPLDomain.moveParty(state, partyId, offset)) {
              return;
            }
            try { guard.write(state); } catch (e) {
              showBanner(e.message, true);
              return;
            }
            render({
              focusKey: 'move-' + (offset < 0 ? 'up' : 'down') +
                '-' + partyId,
              scrollY: window.scrollY
            });
          },
          onSortChange: function (mode) {
            partySortMode = mode;
            try {
              sessionStorage.setItem('tlpl-app-party-sort', mode);
            } catch (e) { /* this visit only */ }
            render({ focusKey: 'party-sort', scrollY: window.scrollY });
          }
        }));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'elections' ||
        currentScreen() === 'referendums') {
      var editorRoute = window.TLPLEditors.parseRoute(
        window.location.hash);
      if (editorRoute && editorRoute.name === 'election' &&
          state && state.activeElectionId !== editorRoute.id &&
          guard.writesEnabled() &&
          (state.elections || []).some(function (election) {
            return election.id === editorRoute.id;
          })) {
        state.activeElectionId = editorRoute.id;
        try { guard.write(state); } catch (e) { /* banner on edit */ }
      }
      mount.appendChild(window.TLPLEditors.renderEditors(
        document, state, {
          writesEnabled: guard.writesEnabled(),
          route: window.TLPLEditors.parseRoute(
            window.location.hash),
          ui: editorUi,
          makeId: function (prefix) {
            return (prefix || 'e') + Date.now().toString(36) +
              Math.random().toString(36).slice(2, 7);
          },
          onUi: function (ui) { editorUi = ui; },
          onRerender: function (focusKey) {
            render({ focusKey: focusKey, scrollY: window.scrollY });
          },
          onPersist: function (focusKey) {
            try {
              guard.write(state);
              showBanner('', false);
            } catch (e) {
              showBanner(e.message, true);
            }
            render({ focusKey: focusKey, scrollY: window.scrollY });
          }
        }));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'islanders') {
      mount.appendChild(window.TLPLIslanders.renderIslanders(
        document, state, peopleOptions()));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'officials') {
      var officialOptions = peopleOptions();
      officialOptions.route =
        window.TLPLOfficials.parseRoute(window.location.hash);
      mount.appendChild(window.TLPLOfficials.renderOfficials(
        document, state, officialOptions));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    mount.appendChild(window.TLPLHome.renderHome(
      document, state, {
        multiLeadership: multiLeadership,
        mainHref: '#home',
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
        writesEnabled: guard.writesEnabled(),
        ui: homeUi,
        onUi: function (ui) { homeUi = ui; },
        onIslandChange: function (focusKey, uiOnly) {
          if (!uiOnly) {
            try {
              guard.write(state);
              showBanner('', false);
            } catch (e) {
              showBanner(e.message, true);
            }
          }
          render({ focusKey: focusKey, scrollY: window.scrollY });
        },
        onCreate: function (kind) {
          pendingCreateKind = kind === 'referendum'
            ? 'referendum' : 'election';
          var targetHash = pendingCreateKind === 'referendum'
            ? '#referendums' : '#elections';
          if (window.location.hash === targetHash) {
            render();
            applyPendingCreate();
          } else {
            window.location.hash = targetHash;
          }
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
        window.scrollTo({ top: window.TLPLHome.anchoredScrollY(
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

  /* In-place rerenders keep scroll and focus: restore the
     exact scroll position and refocus the replacement control
     without scrolling. */
  function restoreAnchor(anchor) {
    function settle() {
      if (anchor.focusKey &&
          typeof anchor.toggleTop === 'number') {
        var toggle = document.querySelector(
          '[data-focus-key="' + anchor.focusKey + '"]');
        if (toggle) {
          window.scrollTo({ top: window.TLPLHome.anchoredScrollY(
            window.scrollY, anchor.toggleTop,
            toggle.getBoundingClientRect().top),
            behavior: 'instant' });
        }
      } else if (typeof anchor.scrollY === 'number') {
        window.scrollTo({ top: anchor.scrollY, behavior: 'instant' });
      }
      if (anchor.focusKey) {
        var target = document.querySelector(
          '[data-focus-key="' + anchor.focusKey + '"]');
        if (target && !target.disabled) {
          target.focus({ preventScroll: true });
        }
      }
    }
    settle();
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(settle);
    }
  }

  /* Home create choices land on the existing Elections
     creator, anchored to the right form. Pointer users are
     scrolled there without a focus ring; keyboard users get
     focus in the first field. */
  function applyPendingCreate() {
    if (!pendingCreateKind) return;
    var kind = pendingCreateKind;
    pendingCreateKind = null;
    var field = document.querySelector('[data-focus-key="' +
      (kind === 'referendum' ? 'new-referendum-question'
        : 'new-election-name') + '"]');
    if (!field) return;
    var card = field.closest
      ? field.closest('.editor-card') : null;
    (card || field).scrollIntoView(
      { behavior: 'instant', block: 'start' });
    if (inputModality === 'keyboard') {
      field.focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', function () {
    /* A route change never leaves the More sheet open over
       the new page, including Back while it is open. The
       nav-link handler below closes it first; this covers
       every other hash change. */
    closeMoreSheet(true);
    if (pendingCreateKind && moreNavClose) {
      moreNavClose.scrollTop = false;
    }
    partyConfirmDeleteId = null;
    editorUi = {};
    peopleUi = {};
    render();
    if (pendingCreateKind) {
      applyPendingCreate();
      return;
    }
    var title = document.querySelector('[data-screen-title]');
    if (title && inputModality === 'keyboard') {
      /* Keyboard navigation lands on the new title. Pointer
         and touch navigation deliberately do not focus it:
         script focus was leaving a ring or selection that
         read as the page selecting its top section, even
         with the outline suppressed. */
      title.focus({ preventScroll: true });
    } else if (window.getSelection) {
      var selection = window.getSelection();
      if (selection && selection.anchorNode && title &&
          title.contains(selection.anchorNode)) {
        selection.removeAllRanges();
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  function syncWriteControls() {
    var enabled = guard.writesEnabled();
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-write]'),
      function (control) { control.disabled = !enabled; });
    var note = $('appWriteNote');
    if (note) {
      note.textContent = loaded.readOnly
        ? 'This page is read-only for this save.'
        : enabled
          ? 'Your island is saved on this device. A rolling backup copy is also kept here.'
          : 'Finish the backup step to enable changes.';
    }
  }

  /* Backup offer: once, before writes are enabled. */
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

  /* More sheet controls. Navigation links in the sheet
     close it as they navigate. The sheet links carried no
     dismiss behaviour, so tapping Referendums changed the
     hash and rendered the page behind the still-open
     panel (Sean, 2 Jan 2027). Bootstrap's own
     data-bs-dismiss cannot go on the links: its handler
     preventDefaults anchors, which would stop the
     navigation itself. Non-navigation controls in the
     sheet (appearance, leadership, island data) keep the
     sheet open as before. */
  var moreSheet = $('moreSheet');
  var moreNavClose = null;
  function moreSheetOpen() {
    return !!moreSheet &&
      (moreSheet.classList.contains('show') ||
        moreSheet.classList.contains('showing'));
  }
  function syncMoreToggles(open) {
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-more-toggle]'),
      function (toggle) {
        toggle.setAttribute('aria-expanded', String(open));
      });
  }
  function settleMoreNavFocus(navClose) {
    if (!navClose) return;
    if (navClose.scrollTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    if (navClose.keyboard) {
      var title = document.querySelector('[data-screen-title]');
      if (title) title.focus({ preventScroll: true });
    } else if (document.activeElement &&
        (moreSheet.contains(document.activeElement) ||
          document.activeElement.hasAttribute('data-more-toggle'))) {
      document.activeElement.blur();
    }
  }
  function closeMoreSheet(fromRouteChange) {
    if (!moreSheetOpen()) return;
    if (fromRouteChange && !moreNavClose) {
      moreNavClose = {
        keyboard: inputModality === 'keyboard',
        scrollTop: true
      };
    }
    if (window.bootstrap && window.bootstrap.Offcanvas) {
      window.bootstrap.Offcanvas
        .getOrCreateInstance(moreSheet).hide();
    } else {
      moreSheet.classList.remove('show', 'showing');
      moreSheet.setAttribute('aria-hidden', 'true');
      syncMoreToggles(false);
      var navClose = moreNavClose;
      moreNavClose = null;
      settleMoreNavFocus(navClose);
    }
  }
  if (moreSheet) {
    moreSheet.addEventListener('show.bs.offcanvas', function () {
      moreNavClose = null;
      moreSheet.removeAttribute('aria-hidden');
      syncMoreToggles(true);
    });
    moreSheet.addEventListener('shown.bs.offcanvas', function () {
      moreSheet.removeAttribute('aria-hidden');
      syncMoreToggles(true);
    });
    moreSheet.addEventListener('hide.bs.offcanvas', function () {
      syncMoreToggles(false);
    });
    moreSheet.addEventListener('hidden.bs.offcanvas', function () {
      moreSheet.setAttribute('aria-hidden', 'true');
      syncMoreToggles(false);
      var navClose = moreNavClose;
      moreNavClose = null;
      if (navClose) {
        /* Bootstrap refocuses the More toggle on hidden.
           After navigation that steals focus back from the
           new page title, so settle focus a frame later:
           title for keyboard, blur for pointer. */
        window.requestAnimationFrame(function () {
          settleMoreNavFocus(navClose);
        });
      }
    });
    /* Resizing across the phone/rail breakpoints keeps the
       expanded state honest whichever toggle is visible. */
    window.addEventListener('resize', function () {
      syncMoreToggles(moreSheetOpen());
    });
    Array.prototype.forEach.call(
      moreSheet.querySelectorAll('a[href]'),
      function (link) {
        link.addEventListener('click', function (event) {
          if (event.defaultPrevented || event.button > 0 ||
              event.metaKey || event.ctrlKey || event.shiftKey ||
              event.altKey ||
              (link.target && link.target !== '_self')) {
            return;
          }
          var wasOpen = moreSheetOpen();
          moreNavClose = {
            keyboard: inputModality === 'keyboard',
            scrollTop: link.pathname ===
              window.location.pathname
          };
          var sameHash = !!link.hash &&
            link.pathname === window.location.pathname &&
            link.hash === window.location.hash;
          closeMoreSheet(false);
          if (sameHash) {
            /* Already on this page: no hashchange fires, so
               close, rerender and start at the top here. */
            event.preventDefault();
            partyConfirmDeleteId = null;
            editorUi = {};
            peopleUi = {};
            render();
            window.scrollTo({ top: 0, behavior: 'instant' });
            if (!wasOpen) {
              var navClose = moreNavClose;
              moreNavClose = null;
              settleMoreNavFocus(navClose);
            }
          }
        });
      });
  }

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
    if (guard.emergencyInfo()) {
      var raw = guard.rawSaveText();
      if (raw !== null) download(guard.damagedFilename(), raw);
      return;
    }
    if (state) download(backupFilename(), guard.exportText(state));
  });

  $('clearBtn').addEventListener('click', function () {
    $('clearConfirm').hidden = false;
    $('clearConfirmBtn').focus();
  });
  $('clearCancelBtn').addEventListener('click', function () {
    $('clearConfirm').hidden = true;
    $('clearBtn').focus();
  });
  $('clearConfirmBtn').addEventListener('click', function () {
    if (!guard.writesEnabled()) return;
    if (state) download(backupFilename(), guard.exportText(state));
    ['tlpl-v1', 'tlpl-v1-backup-beta', 'tlpl-wizard-draft']
      .forEach(function (key) {
        try { localStorage.removeItem(key); } catch (e) {}
      });
    window.location.hash = '#home';
    window.location.reload();
  });

  var importInput = $('importInput');
  $('importBtn').addEventListener('click', function () {
    $('importConfirm').hidden = false;
    $('importConfirmBtn').focus();
  });
  $('importCancelBtn').addEventListener('click', function () {
    $('importConfirm').hidden = true;
    $('importBtn').focus();
  });
  $('importConfirmBtn').addEventListener('click', function () {
    $('importConfirm').hidden = true;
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
      var blocking = window.TLPLSave.blockingWarnings(
        migrated.warnings);
      if (blocking.length) {
        showBanner('That save was not imported. ' +
          window.TLPLSave.displayWarnings(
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
      partyDraft = null;
        partyConfirmDeleteId = null;
      editorUi = {};
      peopleUi = {};
      store = window.TLPLStore.createStore(state);
      loaded = { state: state, warnings: migrated.warnings,
        readOnly: false, reason: '', hasSave: true };
      showBanner('Save imported. This island is now saved on this device.', false);
      render();
      syncWriteControls();
    });
  });

  /* Only blocking, actionable warnings are shown, in plain
     language. Informational migration notes (history kept as
     recorded, raw internal IDs) never reach the user. */
  var warningsList = $('appWarnings');
  var shownWarnings = window.TLPLSave.displayWarnings(
    loaded.warnings);
  if (shownWarnings.length) {
    shownWarnings.forEach(function (message) {
      var item = document.createElement('li');
      item.textContent = message;
      warningsList.appendChild(item);
    });
    $('appWarningsWrap').hidden = false;
  }

  /* Another tab saving means this tab is stale. Say so plainly
     instead of overwriting newer data on the next write. */
  window.addEventListener('storage', function (event) {
    if (event.key === 'tlpl-v1') {
      showBanner('Your island changed in another tab. Reload ' +
        'this page before making changes here.', true);
    }
    if (event.key === 'tlpl-theme') applyTheme();
    if (event.key === 'tlpl-sidebar') {
      document.documentElement.setAttribute('data-sidebar',
        event.newValue === 'collapsed' ? 'collapsed' : 'expanded');
      applySidebar();
    }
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
  if (loaded.readOnly && !guard.emergencyInfo()) {
    showBanner(loaded.reason, true);
  }
  render();
  restoreScrollOnBack();
  syncWriteControls();
  maybeOfferBackup();
  document.documentElement.setAttribute(
    'data-app-version', String(BACKUP_OFFER_VERSION));
})();
