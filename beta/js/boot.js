/* Beta boot: version guard, theme sync, save safeguards, home
   render, navigation and the More sheet. Loaded last. */
(function () {
  'use strict';

  var BETA_VERSION = 1;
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
    TLPLBetaSave: ['createSaveGuard'],
    TLPLBetaHome: ['renderHome'],
    TLPLBetaParties: ['renderParties', 'newDraft', 'reconcileDraft'],
    TLPLBetaHistory: ['renderHistory', 'historyModel'],
    TLPLBetaEditors: ['renderEditors', 'parseRoute'],
    TLPLBetaDialogs: ['createHelpers'],
    TLPLBetaIslanders: ['renderIslanders'],
    TLPLBetaOfficials: ['renderOfficials', 'parseRoute'],
    TLPLBetaOnboarding: ['renderOnboarding',
      'hasReplaceableIsland'],
    TLPLBetaPolling: ['renderPolling']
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
  document.addEventListener('touchstart', function () {
    setModality('pointer');
  }, { capture: true, passive: true });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Tab' || event.key === 'Enter' ||
        event.key === ' ' || event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' || event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' || event.key === 'Home' ||
        event.key === 'End' || event.key === 'PageUp' ||
        event.key === 'PageDown') {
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
        window.TLPLAssetRecovery.recoverOnce(204)) {
      return;
    }
    var banner = $('betaBanner');
    banner.hidden = false;
    banner.className = 'beta-banner is-readonly';
    banner.textContent = 'Beta is holding an older copy of part of ' +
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
    window.TLPLAssetRecovery.clearRecovery(204);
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

  var partyDraft = null;
  /* History screen state lives here so in-place rerenders keep
     the selected timeline entry, archived toggle, referendum
     expansion and unsaved note text. */
  var historySelectedEntryId = null;
  var historyArchivedOpen = false;
  var historyReferendumEntryId = null;
  var historyReferendumsExpanded = false;
  var historyNoteDraft = null;
  var partyConfirmDeleteId = null;
  var editorUi = {};
  var peopleUi = {};
  var homeUi = {};
  var emergencyConfirm = false;
  var pendingCreateKind = null;
  var partySortMode = 'custom';
  try {
    partySortMode =
      sessionStorage.getItem('tlpl-beta-party-sort') || 'custom';
  } catch (e) { /* custom order */ }
  function currentScreen() {
    if (window.location.hash === '#parties') return 'parties';
    if (window.location.hash === '#history') return 'history';
    if (window.location.hash === '#islanders') return 'islanders';
    if (window.location.hash === '#polling') return 'polling';
    if (window.TLPLBetaOfficials.parseRoute(window.location.hash)) {
      return 'officials';
    }
    if (window.TLPLBetaEditors.parseRoute(window.location.hash)) {
      return 'elections';
    }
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
    document.title = screen === 'parties'
      ? 'Parties - The Political Dream (beta)'
      : screen === 'history'
        ? 'History - The Political Dream (beta)'
        : screen === 'elections'
          ? 'Elections - The Political Dream (beta)'
          : screen === 'islanders'
            ? 'Islanders - The Political Dream (beta)'
            : screen === 'officials'
              ? 'Officials - The Political Dream (beta)'
              : screen === 'polling'
                ? 'Polling - The Political Dream (beta)'
                : 'The Political Dream - Beta redesign';
  }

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
      'The Political Dream (beta)';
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
    var currentLink = document.createElement('a');
    currentLink.className = 'btn btn-outline-primary';
    currentLink.href = '../index.html';
    currentLink.textContent = 'Open the current site';
    actions.appendChild(currentLink);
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
      confirm.className = 'confirm-box beta-dialog emergency-confirm';
      var confirmCopy = document.createElement('p');
      confirmCopy.className = 'confirm-copy';
      confirmCopy.textContent = 'Discard the damaged save? ' +
        'Beta will start island setup again. Download the ' +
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
    var mount = $('betaHome');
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
        'The Political Dream (beta)';
      mount.appendChild(window.TLPLBetaOnboarding.renderOnboarding(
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
      copy.textContent = 'Beta could not load your island, so ' +
        'nothing here can change it. Open the current site to ' +
        'check your data.';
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
    syncNav();
    if (currentScreen() === 'parties') {
      mount.appendChild(window.TLPLBetaParties.renderParties(
        document, state, {
          writesEnabled: guard.writesEnabled(),
          sortMode: partySortMode,
          draft: partyDraft,
          confirmDeleteId: partyConfirmDeleteId,
          onAdd: function () {
            partyDraft = window.TLPLBetaParties.newDraft(
              state, null, window.TLPLIdentity);
            partyConfirmDeleteId = null;
            render({ focusKey: 'betaPartyName', scrollY: window.scrollY });
          },
          onEdit: function (partyId) {
            var party = state.parties.filter(function (entry) {
              return entry.id === partyId;
            })[0];
            if (!party) return;
            partyDraft = window.TLPLBetaParties.newDraft(
              state, party, window.TLPLIdentity);
            partyConfirmDeleteId = null;
            render({ focusKey: 'betaPartyName', scrollY: window.scrollY });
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
              sessionStorage.setItem('tlpl-beta-party-sort', mode);
            } catch (e) { /* this visit only */ }
            render({ focusKey: 'party-sort', scrollY: window.scrollY });
          }
        }));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'elections') {
      var editorRoute = window.TLPLBetaEditors.parseRoute(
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
      mount.appendChild(window.TLPLBetaEditors.renderEditors(
        document, state, {
          writesEnabled: guard.writesEnabled(),
          route: window.TLPLBetaEditors.parseRoute(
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
      mount.appendChild(window.TLPLBetaIslanders.renderIslanders(
        document, state, peopleOptions()));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'officials') {
      var officialOptions = peopleOptions();
      officialOptions.route =
        window.TLPLBetaOfficials.parseRoute(window.location.hash);
      mount.appendChild(window.TLPLBetaOfficials.renderOfficials(
        document, state, officialOptions));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'polling') {
      mount.appendChild(window.TLPLBetaPolling.renderPolling(
        document, state, peopleOptions()));
      if (anchor) restoreAnchor(anchor);
      return;
    }
    if (currentScreen() === 'history') {
      mount.appendChild(window.TLPLBetaHistory.renderHistory(
        document, state, {
          writesEnabled: guard.writesEnabled(),
          selectedEntryId: historySelectedEntryId,
          archivedOpen: historyArchivedOpen,
          referendumEntryId: historyReferendumEntryId,
          referendumsExpanded: historyReferendumsExpanded,
          noteDraft: historyNoteDraft,
          onSelectEntry: function (entryId, focusKey) {
            historySelectedEntryId = entryId;
            render({ focusKey: focusKey, scrollY: window.scrollY });
          },
          onToggleArchived: function (info) {
            historyArchivedOpen = !historyArchivedOpen;
            render({
              focusKey: info ? info.focusKey : 'archived-toggle',
              toggleTop: info ? info.toggleTop : null,
              scrollY: window.scrollY
            });
          },
          onToggleReferendums: function (entryId, info) {
            if (historyReferendumEntryId === entryId) {
              historyReferendumsExpanded = !historyReferendumsExpanded;
            } else {
              historyReferendumEntryId = entryId;
              historyReferendumsExpanded = true;
            }
            render({
              focusKey: info ? info.focusKey : null,
              toggleTop: info ? info.toggleTop : null,
              scrollY: window.scrollY
            });
          },
          onNoteOpen: function (termId, value) {
            historyNoteDraft = { termId: termId, value: value || '' };
            render({
              focusKey: 'note-input-' + termId,
              scrollY: window.scrollY
            });
          },
          onNoteDraft: function (termId, value) {
            historyNoteDraft = { termId: termId, value: value };
          },
          onNoteCancel: function (termId) {
            historyNoteDraft = null;
            render({
              focusKey: 'note-add-' + termId,
              scrollY: window.scrollY
            });
          },
          onNoteSave: function (termId, value) {
            if (!guard.writesEnabled()) return;
            window.TLPLDomain.setOfficialNote(state, termId, value);
            try { guard.write(state); } catch (e) {
              showBanner(e.message, true);
              return;
            }
            historyNoteDraft = null;
            showBanner('', false);
            render({
              focusKey: 'note-add-' + termId,
              scrollY: window.scrollY
            });
          },
          onPolicyStatus: function (electionId, status, focusKey) {
            if (!guard.writesEnabled()) return;
            if (!window.TLPLDomain.setPolicyStatus(
                state, electionId, status)) return;
            try { guard.write(state); } catch (e) {
              showBanner(e.message, true);
              return;
            }
            showBanner('', false);
            render({ focusKey: focusKey, scrollY: window.scrollY });
          }
        }));
      if (anchor) restoreAnchor(anchor);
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
          if (window.location.hash === '#elections') {
            render();
            applyPendingCreate();
          } else {
            window.location.hash = '#elections';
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
          window.scrollTo({ top: window.TLPLBetaHome.anchoredScrollY(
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
    partyConfirmDeleteId = null;
    historyNoteDraft = null;
    editorUi = {};
    peopleUi = {};
    render();
    if (pendingCreateKind) {
      applyPendingCreate();
      return;
    }
    var title = document.querySelector('[data-screen-title]');
    if (title) {
      /* Focus the title for screen readers and keyboard
         position, but a pointer navigation must not leave a
         ring or a text selection on it. CSS keys the ring
         off modality; any stray selection is cleared here. */
      title.focus({ preventScroll: true });
      if (inputModality !== 'keyboard' && window.getSelection) {
        var selection = window.getSelection();
        if (selection && selection.anchorNode &&
            title.contains(selection.anchorNode)) {
          selection.removeAllRanges();
        }
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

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
      partyDraft = null;
      historySelectedEntryId = null;
      historyArchivedOpen = false;
      historyReferendumEntryId = null;
      historyReferendumsExpanded = false;
      historyNoteDraft = null;
      partyConfirmDeleteId = null;
      editorUi = {};
      peopleUi = {};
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
  if (loaded.readOnly && !guard.emergencyInfo()) {
    showBanner(loaded.reason, true);
  }
  render();
  restoreScrollOnBack();
  syncWriteControls();
  maybeOfferBackup();
  document.documentElement.setAttribute(
    'data-beta-version', String(BETA_VERSION));
})();
