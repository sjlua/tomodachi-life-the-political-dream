/* The Political Dream boot file, loaded last. Onboarding render, page listeners, creator forms and boot.
   Before touching state it checks every app part loaded at the
   expected version, so a stale cached part stops with a reload
   message instead of pairing new and old code. */
'use strict';
if (window.__tlplCoreMismatch) {
  throw new Error('The Political Dream stopped: stale core.js. Reload the page.');
}
(function () {
  var expected = ['foundation', 'state', 'normalise', 'officials',
    'history', 'results', 'main-polling', 'polling-history',
    'referendums', 'parties', 'election'];
  var parts = window.__tlplParts || {};
  var missing = expected.filter(function (name) {
    return parts[name] !== 194;
  });
  if (missing.length) {
    var status = document.getElementById('dataStatus');
    if (status) {
      status.textContent = 'The site has just updated and this page ' +
        'is holding an older copy of part of it, so it cannot load safely. ' +
        'Reload the page to finish updating. Your island data has not ' +
        'been changed.';
      status.className = 'data-status is-error';
      status.hidden = false;
    }
    throw new Error('The Political Dream stopped: missing or stale app parts: ' +
      missing.join(', ') + '. Reload the page.');
  }
  window.__tlplParts.boot = 194;
})();

/* Wrap the renderers once, after every part has defined them and
   before boot. Handlers registered earlier call renderers by
   name, so they pick up the wrapped versions. */
  /* Wrap the renderers once, before any event handler can capture a
     reference to one. Pure builders that return an element, such as a
     count round or a share image, are deliberately left alone. */
  renderCandidateSlots = preserveScrollPosition(renderCandidateSlots);
  renderConvertedCabinetResults = preserveScrollPosition(renderConvertedCabinetResults);
  renderCountArea = preserveScrollPosition(renderCountArea);
  renderElectionPage = preserveScrollPosition(renderElectionPage);
  renderElections = preserveScrollPosition(renderElections);
  renderHistoryPage = preserveScrollPosition(renderHistoryPage);
  renderIslandFlagOptions = preserveScrollPosition(renderIslandFlagOptions);
  renderIslanders = preserveScrollPosition(renderIslanders);
  renderMainPage = preserveScrollPosition(renderMainPage);
  renderManualVotes = preserveScrollPosition(renderManualVotes);
  renderOfficialsList = preserveScrollPosition(renderOfficialsList);
  renderOfficialsPage = preserveScrollPosition(renderOfficialsPage);
  renderOnboardingCandidateCount = preserveScrollPosition(renderOnboardingCandidateCount);
  renderParties = preserveScrollPosition(renderParties);
  renderPartyLogoOptions = preserveScrollPosition(renderPartyLogoOptions);
  renderPartyPage = preserveScrollPosition(renderPartyPage);
  renderPartyRanking = preserveScrollPosition(renderPartyRanking);
  renderPartyVisualiser = preserveScrollPosition(renderPartyVisualiser);
  renderPollResult = preserveScrollPosition(renderPollResult);
  renderPolling = preserveScrollPosition(renderPolling);
  renderPollingHistory = preserveScrollPosition(renderPollingHistory);
  renderPollingHistoryEntry = preserveScrollPosition(renderPollingHistoryEntry);
  renderReferendumCountArea = preserveScrollPosition(renderReferendumCountArea);
  renderReferendumIdeologyStances = preserveScrollPosition(renderReferendumIdeologyStances);
  renderReferendumManualVotes = preserveScrollPosition(renderReferendumManualVotes);
  renderReferendumPage = preserveScrollPosition(renderReferendumPage);
  renderReferendumStances = preserveScrollPosition(renderReferendumStances);
  renderReferendumVoteMode = preserveScrollPosition(renderReferendumVoteMode);
  renderReferendums = preserveScrollPosition(renderReferendums);
  renderResidentPage = preserveScrollPosition(renderResidentPage);
  renderResultsPage = preserveScrollPosition(renderResultsPage);
  renderVoteMode = preserveScrollPosition(renderVoteMode);

  function renderIslanders() {
    islanderListEl.innerHTML = '';
    state.islanders.forEach(function (islander, i) {
      var li = document.createElement('li');
      li.className = 'resident-item';
      li.setAttribute('data-family', islander.family);
      li.appendChild(createTemplateAvatar(islander, 'regular'));
      var text = document.createElement('div');
      text.className = 'resident-item-text';
      var name = document.createElement('div');
      name.className = 'resident-item-name';
      name.textContent = islander.name;
      var sub = document.createElement('div');
      sub.className = 'resident-item-sub';
      sub.textContent = islander.type + ' · ' + islander.family;
      text.appendChild(name);
      text.appendChild(sub);
      text.appendChild(ideologyBadge(islander.ideology));
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'resident-remove';
      remove.setAttribute('aria-label', 'Remove ' + islander.name);
      var icon = svgIcon('trash');
      remove.appendChild(icon);
      remove.addEventListener('click', function () {
        /* During setup the islander may already belong to parties
           or elections (when setup is re-run). Deleting them goes
           through the same removal as the resident page, with a
           confirm naming what they are involved in. */
        var involvement = describeIslanderInvolvement(islander.id);
        if (involvement.length === 0) {
          removeIslander(islander.id);
          renderIslanders();
          updateFinishState();
          saveWizardDraft();
          return;
        }
        var confirmBox = document.createElement('div');
        confirmBox.className = 'delete-confirm resident-delete-confirm';
        var confirmText = document.createElement('p');
        confirmText.textContent = 'Remove ' + islander.name + '? ' + involvement.join(' ') + ' This cannot be undone.';
        confirmBox.appendChild(confirmText);
        var actions = document.createElement('div');
        actions.className = 'form-actions';
        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', function () {
          confirmLi.remove();
          remove.disabled = false;
        });
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-danger';
        confirmBtn.textContent = 'Remove';
        confirmBtn.addEventListener('click', function () {
          removeIslander(islander.id);
          renderIslanders();
          updateFinishState();
          saveWizardDraft();
        });
        actions.appendChild(cancelBtn);
        actions.appendChild(confirmBtn);
        confirmBox.appendChild(actions);
        var confirmLi = document.createElement('li');
        confirmLi.className = 'delete-confirm-row';
        confirmLi.appendChild(confirmBox);
        li.parentNode.insertBefore(confirmLi, li.nextSibling);
        remove.disabled = true;
        confirmBtn.focus();
      });
      li.appendChild(text);
      li.appendChild(remove);
      islanderListEl.appendChild(li);
    });
  }

  function updateFinishState() {
    var have = state.islanders.length;
    finishBtn.disabled = false;
    islanderHintEl.textContent = have === 0
      ? 'You can finish now and add islanders later. Add at least one before creating an election.'
      : have + ' islander' + (have === 1 ? '' : 's') + ' added. You can finish now or add more.';
  }

  function buildPersonalityOptions() {
    Object.keys(PERSONALITIES).forEach(function (family) {
      var group = document.createElement('optgroup');
      group.label = family;
      PERSONALITIES[family].forEach(function (type) {
        var opt = document.createElement('option');
        opt.value = type;
        opt.textContent = type;
        group.appendChild(opt);
      });
      islanderPersonalitySelect.appendChild(group);
    });
  }

  /* ---------- Settings drawer (hamburger on mobile, sidebar on desktop) ---------- */

  var menuToggle = $('menuToggle');
  var menuClose = $('menuClose');
  var navBackdrop = $('navBackdrop');

  function setNav(open) {
    document.body.classList.toggle('nav-open', open);
    navBackdrop.hidden = !open;
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) focusWithoutScroll(menuClose); else focusWithoutScroll(menuToggle);
  }

  menuToggle.addEventListener('click', function () {
    setNav(!document.body.classList.contains('nav-open'));
  });
  menuClose.addEventListener('click', function () { setNav(false); });
  navBackdrop.addEventListener('click', function () { setNav(false); });
  document.addEventListener('keydown', function (e) {
    if (!document.body.classList.contains('nav-open')) return;
    if (e.key === 'Escape') { setNav(false); return; }
    if (e.key !== 'Tab') return;
    var sidebar = $('mobileNav');
    var items = Array.prototype.filter.call(
      sidebar.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null && !el.disabled; }
    );
    if (items.length === 0) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); focusWithoutScroll(last); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); focusWithoutScroll(first); }
  });

  /* ---------- Save and load data ---------- */

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    try {
      document.body.appendChild(a);
      a.click();
    } finally {
      if (a.parentNode) a.parentNode.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
  }

  function saveFileTimestamp(date) {
    function pad(value) { return String(value).padStart(2, '0'); }
    return pad(date.getDate()) + '-' + pad(date.getMonth() + 1) + '-' + date.getFullYear() +
      '_' + pad(date.getHours()) + '-' + pad(date.getMinutes()) + '-' + pad(date.getSeconds());
  }

  $('saveDataBtn').addEventListener('click', function () {
    var savedLocally = save();
    try {
      normaliseState();
      download('tomodachi-political-dream-' + saveFileTimestamp(new Date()) + '.json', JSON.stringify(TLPLStorage.exportEnvelope(state), null, 2));
      setDataStatus(savedLocally ? 'Backup downloaded.'
        : saveBlockedByOtherTab
          ? 'Backup downloaded. Your island was changed in another tab, so this tab has not saved over it. Reload this page to see the latest island.'
          : 'Backup downloaded, but browser storage is unavailable.', !savedLocally);
      setNav(false);
    } catch (e) {
      setDataStatus('Could not export data: ' + e.message, true);
    }
  });

  var loadDataFile = $('loadDataFile');
  $('loadDataBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      $('loadDataConfirm').hidden = false;
    } else {
      loadDataFile.click();
    }
  });
  $('loadDataCancelBtn').addEventListener('click', function () {
    $('loadDataConfirm').hidden = true;
  });
  $('loadDataConfirmBtn').addEventListener('click', function () {
    $('loadDataConfirm').hidden = true;
    /* No automatic backup download on load. The confirm above is
       the safeguard; Save data is there for a copy first. Only
       Clear data downloads a backup automatically. */
    loadDataFile.click();
  });
  loadDataFile.addEventListener('change', function () {
    var file = loadDataFile.files && loadDataFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var previousState = state;
      var previousStoredRaw = null;
      try { previousStoredRaw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
      try {
        var data = JSON.parse(reader.result);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The selected file must contain a JSON object.');
        if (!looksLikeIslandData(data)) throw new Error('That file does not look like Political Dream data. It needs an island name or a list of islanders.');
        var migrated = TLPLStorage.migrateSave(data);
        state = migrated.state;
        syncStateStore('importSave');
        lastMigrationWarnings = migrated.warnings;
        normaliseState();
        syncAllElectionsFromManagedParties();
        /* save() normalises again, which clears the warnings, so
           keep this load's warnings before saving. */
        var loadWarnings = lastMigrationWarnings.map(function (entry) { return entry.message; }).concat(normaliseWarnings);
        prefillWizard();
        /* The user confirmed replacing the island, so this save is
           allowed past the other-tab check. */
        var savedLocally = save(true);
        clearWizardDraft();
        showMainPage();
        setNav(false);
        var message = savedLocally ? 'Data loaded successfully.' : 'Data loaded, but could not be saved in browser storage.';
        if (loadWarnings.length) message += ' ' + loadWarnings.join(' ');
        setDataStatus(message, !savedLocally || loadWarnings.length > 0);
      } catch (e) {
        state = previousState;
        syncStateStore('replaceState');
        /* A failure after the new island was already written to
           storage must not leave storage and this tab disagreeing:
           put the previous island back. */
        try {
          if (localStorage.getItem(STORAGE_KEY) !== previousStoredRaw) {
            if (previousStoredRaw === null) localStorage.removeItem(STORAGE_KEY);
            else localStorage.setItem(STORAGE_KEY, previousStoredRaw);
          }
          lastKnownStoredRaw = previousStoredRaw;
        } catch (restoreError) { /* The message below still stands. */ }
        setDataStatus('Could not load data. ' + friendlyLoadMessage(e), true);
      }
      loadDataFile.value = '';
    };
    reader.onerror = function () {
      setDataStatus('Could not read the selected data file.', true);
      loadDataFile.value = '';
    };
    try {
      reader.readAsText(file);
    } catch (e) {
      setDataStatus('Could not read the selected data file: ' + e.message, true);
      loadDataFile.value = '';
    }
  });

  /* Clear data sits under Save and Load. It asks first, in the
     button's own warning: clearing deletes the island, residents,
     parties and every election, and it cannot be undone. It is the
     one destructive action that still downloads a backup of the
     current island automatically before it runs. */
  $('clearDataBtn').addEventListener('click', function () {
    $('clearDataConfirm').hidden = false;
    $('clearDataBtn').hidden = true;
  });
  $('clearDataCancelBtn').addEventListener('click', function () {
    $('clearDataConfirm').hidden = true;
    $('clearDataBtn').hidden = false;
  });
  $('clearDataConfirmBtn').addEventListener('click', function () {
    if (hasSavedIsland() && !downloadBackup()) {
      setDataStatus('Could not download a backup of your current island. Clear cancelled.', true);
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      setDataStatus('Could not clear saved data from this browser: ' + e.message, true);
      return;
    }
    lastKnownStoredRaw = null;
    state = { formatVersion: 1, islandName: '', islanders: [], parties: [], elections: [], referendums: [], polls: [], retirements: [], endedOffices: [], officialNotes: {}, officeRenames: {}, transfers: [], governmentTransfers: [], governmentRetirements: [], dissolvedGovernments: [], activeElectionId: null, createdAt: null, islandFlagId: null };
    syncStateStore('replaceState');
    $('clearDataConfirm').hidden = true;
    $('clearDataBtn').hidden = false;
    setNav(false);
    clearWizardDraft();
    prefillWizard();
    showOnboarding(1);
    setDataStatus('Saved data cleared.');
  });

  /* ---------- Island rename (S5) ---------- */

  $('renameIslandBtn').addEventListener('click', function () {
    var nameEl = $('statsIslandName');
    if (!nameEl || nameEl.tagName === 'INPUT') return;
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'rename-island-input';
    input.value = state.islandName || '';
    input.setAttribute('aria-label', 'Island name');
    input.maxLength = 60;
    nameEl.replaceWith(input);
    focusWithoutScroll(input);
    input.select();
    var finished = false;
    var done = function (keep) {
      if (finished) return;
      finished = true;
      var next = input.value.trim();
      if (keep && !next) {
        finished = false;
        setDataStatus('Give the island a name.', true);
        focusWithoutScroll(input);
        return;
      }
      var heading = document.createElement('h2');
      heading.id = 'statsIslandName';
      heading.className = 'stats-island-name';
      heading.tabIndex = -1;
      heading.textContent = keep ? next : (state.islandName || 'Your island');
      input.replaceWith(heading);
      if (keep) {
        state.islandName = next;
        if (!save()) return;
        renderMainPage();
        focusPageTitle('statsIslandName');
      }
    };
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); done(true); }
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
    });
    input.addEventListener('blur', function () { done(true); });
  });

  /* ---------- Appearance ---------- */

  function applyTheme(mode) {
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    refreshTintedSurfaces();
  }

  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; }
  }

  function initAppearance() {
    var current = storedTheme();
    var radio = document.querySelector('input[name="appearance"][value="' + current + '"]');
    if (radio) radio.checked = true;
    applyTheme(current);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="appearance"]'), function (r) {
      r.addEventListener('change', function () {
        try { localStorage.setItem(THEME_KEY, r.value); } catch (e) {}
        applyTheme(r.value);
      });
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      applyTheme(storedTheme());
    });
  }

  function initLeadershipMode() {
    var selectedValue = multiLeadershipMode ? 'multiple' : 'single';
    var selectedMode = document.querySelector('input[name="leadershipMode"][value="' + selectedValue + '"]');
    if (selectedMode) selectedMode.checked = true;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="leadershipMode"]'), function (mode) {
      mode.addEventListener('change', function () {
        if (!mode.checked) return;
        multiLeadershipMode = mode.value === 'multiple';
        try {
          localStorage.setItem(MULTI_LEADERSHIP_KEY, String(multiLeadershipMode));
        } catch (error) {
          setDataStatus('Could not save the leadership display preference: ' + error.message, true);
        }
        renderMainPage();
      });
    });
  }

  /* ---------- Main page actions ---------- */

  $('manageIslandersCard').addEventListener('click', function () {
    showResidentPage();
  });

  var governmentCardMain = $('governmentCardMain');
  if (governmentCardMain) {
    governmentCardMain.addEventListener('click', function () { showOfficialsPage(); });
  }
  $('officialsCard').addEventListener('click', function () {
    showOfficialsPage();
  });

  $('historyCard').addEventListener('click', function () {
    showHistoryPage();
  });

  $('islandFlag').addEventListener('click', function () {
    renderIslandFlagOptions();
    $('islandFlagDialog').showModal();
  });
  $('closeIslandFlagDialog').addEventListener('click', function () {
    $('islandFlagDialog').close();
  });
  /* Clicking the backdrop (the dialog element itself, not its
     content) closes the picker. */
  $('islandFlagDialog').addEventListener('click', function (e) {
    if (e.target === $('islandFlagDialog')) $('islandFlagDialog').close();
  });

  $('editElectionsBtn').addEventListener('click', function () {
    electionEditMode = !electionEditMode;
    pendingDeleteElectionId = null;
    renderElections();
  });

  /* The plus button opens a small form so the election can be named
     as it is created, instead of always starting as "Election N". */
  $('addElectionBtn').addEventListener('click', function () {
    if (state.islanders.length === 0) {
      $('electionCreateHint').hidden = false;
      return;
    }
    $('newElectionName').value = defaultElectionNameForKind('office');
    var officeKind = document.querySelector('input[name="newElectionKind"][value="office"]');
    if (officeKind) officeKind.checked = true;
    $('newElectionKindHint').textContent = 'One winner takes one job.';
    $('newElectionForm').hidden = false;
    $('newElectionName').focus();
    $('newElectionName').select();
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="newElectionKind"]'), function (radio) {
    radio.addEventListener('change', function () {
      /* Only replace the name while it still holds a preset
         default, so a name typed by hand is never overwritten. */
      var nameInput = $('newElectionName');
      var defaults = ['office', 'mayoral', 'cabinet']
        .map(defaultElectionNameForKind);
      if (defaults.indexOf(nameInput.value.trim()) !== -1) {
        nameInput.value = defaultElectionNameForKind(radio.value);
      }
      $('newElectionKindHint').textContent = radio.value === 'cabinet'
        ? 'One winner becomes the leader of ' + islandDisplayName() + ', then forms a government and chooses a cabinet.'
        : radio.value === 'mayoral'
          ? 'The Mayor is the elected local office, beside the island-wide President and government.'
          : 'One winner takes one job.';
    });
  });
  $('newElectionCancel').addEventListener('click', function () {
    $('newElectionForm').hidden = true;
  });
  $('newElectionForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.islanders.length === 0) {
      $('newElectionForm').hidden = true;
      $('electionCreateHint').hidden = false;
      return;
    }
    var kindRadio = document.querySelector('input[name="newElectionKind"]:checked');
    var kind = kindRadio ? kindRadio.value : 'office';
    var name = $('newElectionName').value.trim() ||
      defaultElectionNameForKind(kind);
    var election = kind === 'cabinet'
      ? createCabinetElection(name)
      : kind === 'mayoral'
        ? createMayoralElection(name)
        : createElection(DEFAULT_CANDIDATE_COUNT, name);
    state.elections.push(election);
    syncStateStore().openElection(election.id);
    save();
    $('newElectionForm').hidden = true;
    renderMainPage();
  });

  /* ---------- MNN Polling listeners ---------- */

  /* Info descriptions live in tooltips instead of paragraphs.
     They open on hover and keyboard focus, a tap or click pins
     them open or closed, and Escape or tapping elsewhere
     dismisses them. */
  function setupInfoTooltip(buttonId, tooltipId) {
    var button = $(buttonId);
    var tooltip = $(tooltipId);
    if (!button || !tooltip) return;
    var pinned = false;
    var setOpen = function (open) {
      tooltip.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('mouseenter', function () { setOpen(true); });
    button.addEventListener('mouseleave', function () {
      if (!pinned) setOpen(false);
    });
    button.addEventListener('focus', function () { setOpen(true); });
    button.addEventListener('blur', function () {
      if (!pinned) setOpen(false);
    });
    button.addEventListener('click', function () {
      pinned = !pinned;
      setOpen(pinned);
    });
    button.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        pinned = false;
        setOpen(false);
      }
    });
    document.addEventListener('click', function (ev) {
      if (pinned && ev.target !== button && !button.contains(ev.target)) {
        pinned = false;
        setOpen(false);
      }
    });
  }
  var SINGLE_OFFICE_TOOLTIP = 'A single-office election chooses one person for one job, Islanders rank the candidates. The lowest candidate is eliminated and preferences are distributed until a winner is clear, with the two-candidate-preferred result shown.';
  var CABINET_TOOLTIP = 'One preferential vote chooses the leader. After the count, you decide whether they govern alone or in coalition, then choose the cabinet portfolios and ministers.';
  function updateElectionTypeTooltip(cabinet) {
    var button = $('electionTypeInfoBtn');
    var tooltip = $('electionTypeInfoTooltip');
    if (!button || !tooltip) return;
    button.setAttribute('aria-label', cabinet
      ? 'About President and government elections'
      : 'About single-office elections');
    tooltip.textContent = cabinet ? CABINET_TOOLTIP : SINGLE_OFFICE_TOOLTIP;
  }
  function updateResultsTooltip(election) {
    var button = $('resultsInfoBtn');
    var tooltip = $('resultsInfoTooltip');
    if (!button || !tooltip || !election) return;
    var cabinet = isCabinetElection(election);
    button.setAttribute('aria-label', cabinet
      ? 'About President and government results'
      : 'About single-office election results');
    tooltip.textContent = cabinet
      ? CABINET_TOOLTIP + ' The vote statistics below show how preferences were distributed to choose the leader.'
      : 'Islanders ranked the candidates. The lowest candidate was eliminated and preferences were distributed until a winner was clear. The two-candidate-preferred count shows the final two after preferences.';
  }
  setupInfoTooltip('electionsInfoBtn', 'electionsInfoTooltip');
  setupInfoTooltip('singleOfficeInfoBtn', 'singleOfficeInfoTooltip');
  setupInfoTooltip('mayoralInfoBtn', 'mayoralInfoTooltip');
  setupInfoTooltip('cabinetInfoBtn', 'cabinetInfoTooltip');
  setupInfoTooltip('referendumsInfoBtn', 'referendumsInfoTooltip');
  setupInfoTooltip('electionTypeInfoBtn', 'electionTypeInfoTooltip');
  setupInfoTooltip('referendumPageInfoBtn', 'referendumPageInfoTooltip');
  setupInfoTooltip('referendumIdeologyInfoBtn', 'referendumIdeologyInfoTooltip');
  setupInfoTooltip('resultsInfoBtn', 'resultsInfoTooltip');
  setupInfoTooltip('pollingInfoBtn', 'pollingInfoTooltip');
  setupInfoTooltip('deputyLeaderInfoBtn', 'deputyLeaderTooltip');
  setupInfoTooltip('likeabilityInfoBtn', 'likeabilityTooltip');
  setupInfoTooltip('partyVisualiserInfoBtn', 'partyVisualiserTooltip');
  if ($('pollingShare')) {
    $('pollingShare').addEventListener('input', function () {
      var value = Number($('pollingShare').value);
      if (isFinite(value)) {
        pollPercent = Math.max(POLL_MIN_PERCENT, Math.min(POLL_MAX_PERCENT, value));
      }
      updatePollingShareText();
    });
  }
  if ($('conductPollBtn')) {
    $('conductPollBtn').addEventListener('click', function () { conductPoll(); });
  }
  if ($('pollingHistoryEntry')) {
    $('pollingHistoryEntry').addEventListener('click', function () {
      showPollingHistoryPage();
    });
  }
  if ($('pollingHistoryBack')) {
    $('pollingHistoryBack').addEventListener('click', function () { showMainPage(); });
  }

  /* ---------- Referendum listeners ---------- */

  $('referendumBack').addEventListener('click', function () { leaveReferendumPage(); });

  /* The plus button opens a small form so the referendum can be
     named as it is created, instead of always starting as
     "Referendum N". */
  $('addReferendumBtn').addEventListener('click', function () {
    if (state.islanders.length === 0) {
      $('referendumCreateHint').hidden = false;
      return;
    }
    $('newReferendumQuestion').value = 'Referendum ' + (state.referendums.length + 1);
    $('newReferendumForm').hidden = false;
    $('newReferendumQuestion').focus();
    $('newReferendumQuestion').select();
  });
  $('newReferendumCancel').addEventListener('click', function () {
    $('newReferendumForm').hidden = true;
  });
  $('newReferendumForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.islanders.length === 0) {
      $('newReferendumForm').hidden = true;
      $('referendumCreateHint').hidden = false;
      return;
    }
    var question = $('newReferendumQuestion').value.trim() || ('Referendum ' + (state.referendums.length + 1));
    var ref = createReferendum(question);
    state.referendums.push(ref);
    save();
    $('newReferendumForm').hidden = true;
    renderMainPage();
  });

  /* The question is editable until the referendum is counted. */
  $('referendumQuestionInput').addEventListener('change', function () {
    var ref = getEditingReferendum();
    if (!ref || ref.result) return;
    var question = $('referendumQuestionInput').value.trim();
    if (!question) {
      $('referendumQuestionInput').value = ref.question;
      return;
    }
    ref.question = question.slice(0, 120);
    $('referendumPageTitle').textContent = ref.question;
    save();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="referendumVoteMode"]'), function (radio) {
    radio.addEventListener('change', function () {
      var ref = getEditingReferendum();
      if (!ref || ref.result) return;
      /* Manual to Generate replaces hand-made votes, so it asks
         first, exactly like Generate draft votes. The radio
         reverts to Manual until the user confirms, and
         confirming completes the switch to Generate. */
      if (radio.value === 'auto' && ref.voteMode === 'manual' &&
          Object.keys(ref.votes || {}).length > 0) {
        pendingReferendumGenerateSwitch = true;
        renderReferendumVoteMode();
        $('generateDraftReferendumConfirm').hidden = false;
        focusWithoutScroll($('generateDraftReferendumCancelBtn'));
        return;
      }
      ref.voteMode = radio.value;
      /* Switching to Generate replaces the votes, so any stored
         result no longer matches them. */
      if (ref.voteMode === 'auto') {
        setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
        ref.result = null;
        ref.countedAt = null;
        delete ref.ideologyBreakdown;
        delete ref.partyBreakdown;
        delete ref.countedVotes;
      }
      if (ref.voteMode === 'manual' && Object.keys(ref.votes).length === 0) {
        setReferendumVotes(ref, generateReferendumVotes(ref), 'manual');
      }
      save();
      renderReferendumVoteMode();
      renderReferendumCountArea();
    });
  });

  /* Generating draft votes replaces hand-made votes, so it asks
     first. On a counted referendum it also clears the result. */
  $('generateDraftReferendumVotesBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (!ref) return;
    pendingReferendumGenerateSwitch = false;
    $('generateDraftReferendumConfirm').hidden = false;
  });
  $('generateDraftReferendumCancelBtn').addEventListener('click', function () {
    var wasSwitch = pendingReferendumGenerateSwitch;
    pendingReferendumGenerateSwitch = false;
    $('generateDraftReferendumConfirm').hidden = true;
    if (wasSwitch) {
      var manualRadio = document.querySelector(
        'input[name="referendumVoteMode"][value="manual"]');
      if (manualRadio) focusWithoutScroll(manualRadio);
    }
  });
  $('generateDraftReferendumConfirmBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (!ref) return;
    $('generateDraftReferendumConfirm').hidden = true;
    var wasCounted = !!ref.result;
    pendingReferendumGenerateSwitch = false;
    /* Like an election, generating draft votes switches the
       referendum to Generate mode. */
    ref.voteMode = 'auto';
    setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
    ref.result = null;
    ref.countedAt = null;
    delete ref.ideologyBreakdown;
    delete ref.partyBreakdown;
    delete ref.countedVotes;
    save();
    /* A counted referendum needs the whole page rebuilt to
       unlock it. An uncounted one only needs the votes area,
       so unsaved question text elsewhere survives. */
    if (wasCounted) {
      renderReferendumPage();
    } else {
      renderReferendumVoteMode();
      renderReferendumCountArea();
    }
  });

  $('countReferendumBtn').addEventListener('click', function () {
    countReferendum();
  });

  $('deleteReferendumBtn').addEventListener('click', function () {
    $('deleteReferendumConfirm').hidden = false;
    $('deleteReferendumBtn').hidden = true;
  });
  $('deleteReferendumCancelBtn').addEventListener('click', function () {
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
  });
  $('deleteReferendumConfirmBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (ref) deleteReferendum(ref.id);
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
    showMainPage();
  });

  /* ---------- Onboarding listeners ---------- */

  /* Page 1 -> Page 2. The island name is required. */
  document.getElementById('toIslanders').addEventListener('click', function () {
    var name = islandNameInput.value.trim();
    if (!name) {
      islandNameError.hidden = false;
      islandNameInput.focus();
      return;
    }
    islandNameError.hidden = true;
    state.islandName = name;
    updateFinishState();
    saveWizardDraft();
    goToPage(2);
  });
  islandNameInput.addEventListener('input', function () {
    islandNameError.hidden = true;
    saveWizardDraft();
  });
  /* The starting candidate count: a number box with step buttons.
     At least 2, no maximum. Typing a smaller number or clearing
     the box settles back to a valid count when the box loses
     focus, so the first election always starts with a contest. */
  $('onboardingCandidateCount').addEventListener('input', function () {
    renderOnboardingCandidateCount();
    saveWizardDraft();
  });
  $('onboardingCandidateCount').addEventListener('change', function () {
    setOnboardingCandidateCount(onboardingCandidateCount());
    saveWizardDraft();
  });
  $('onboardingCandidateMinus').addEventListener('click', function () {
    setOnboardingCandidateCount(
      Math.max(MIN_CANDIDATE_COUNT, onboardingCandidateCount() - 1));
    saveWizardDraft();
  });
  $('onboardingCandidatePlus').addEventListener('click', function () {
    setOnboardingCandidateCount(onboardingCandidateCount() + 1);
    saveWizardDraft();
  });

  /* The first screen also offers a demo or a saved island, like a
     login page. "Try a demo election" loads a ready-made island so
     the election can be counted straight away; "Load saved island
     data" opens the same file picker as the sidebar Load data. */
  /* "Try a demo election" and "Load saved island data" replace
     whatever is already here, so when an island exists they ask
     first. No backup is downloaded automatically; only Clear
     data does that. */
  var pendingOnboardingReplace = null;
  document.getElementById('tryDemoBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      pendingOnboardingReplace = 'demo';
      $('onboardingReplaceText').textContent = 'Try a demo election? This will replace your current island. Use Save data first if you want to keep a copy.';
      $('onboardingReplaceConfirm').hidden = false;
    } else {
      tryLoadDemo();
    }
  });
  document.getElementById('onboardingLoadBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      pendingOnboardingReplace = 'load';
      $('onboardingReplaceText').textContent = 'Load a saved island? This will replace your current island. Use Save data first if you want to keep a copy.';
      $('onboardingReplaceConfirm').hidden = false;
    } else {
      $('loadDataFile').click();
    }
  });
  document.getElementById('onboardingReplaceCancelBtn').addEventListener('click', function () {
    pendingOnboardingReplace = null;
    $('onboardingReplaceConfirm').hidden = true;
  });
  document.getElementById('onboardingReplaceConfirmBtn').addEventListener('click', function () {
    var action = pendingOnboardingReplace;
    pendingOnboardingReplace = null;
    $('onboardingReplaceConfirm').hidden = true;
    if (action === 'demo') tryLoadDemo();
    else $('loadDataFile').click();
  });

  /* Page 2 -> Page 1. */
  document.getElementById('backToIsland').addEventListener('click', function () {
    goToPage(1);
  });

  /* Add an islander to the list. */
  islanderForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = islanderNameInput.value.trim();
    var type = islanderPersonalitySelect.value;
    if (!name || !type) {
      islanderFormError.textContent = !name ? 'Give the islander a name.' : 'Choose a personality.';
      islanderFormError.hidden = false;
      if (!name) islanderNameInput.focus(); else islanderPersonalitySelect.focus();
      return;
    }
    islanderFormError.hidden = true;
    state.islanders.push({ id: uid('m'), name: name, type: type, family: TYPE_TO_FAMILY[type], ideology: generateIdeology(type) });
    islanderNameInput.value = '';
    islanderPersonalitySelect.value = '';
    renderIslanders();
    updateFinishState();
    saveWizardDraft();
    islanderNameInput.focus();
  });
  islanderNameInput.addEventListener('input', function () {
    islanderFormError.hidden = true;
  });
  islanderPersonalitySelect.addEventListener('change', function () {
    islanderFormError.hidden = true;
  });

  /* Finish: create the first election only when there is at least one
     islander, then land on the main page. */
  finishBtn.addEventListener('click', function () {
    /* A stored save that could not be loaded and has not been
       dealt with must not be overwritten by finishing setup. */
    if (corruptSaveRaw && !corruptSaveAcknowledged) {
      setDataStatus('Your stored island has not been loaded. Download a copy from the notice at the top before finishing setup, or discard it there.', true);
      var notice = $('corruptSaveNotice');
      if (notice) notice.hidden = false;
      return;
    }
    if (state.islanders.length > 0 && state.elections.length === 0) {
      var firstElection = createElection(onboardingCandidateCount());
      state.elections.push(firstElection);
      state.activeElectionId = firstElection.id;
    } else if (state.elections.length > 0 && state.islanders.length > 0) {
      /* Re-running setup: an un-run first election takes the
         starting candidate count chosen this time, and
         normaliseState pads or trims its slots to match. A
         counted election keeps its count and its result. */
      var first = state.elections[0];
      if (first && !first.countResult) first.candidateCount = onboardingCandidateCount();
    }
    normaliseState();
    /* A failed save is not a finished setup: stay here and say so. */
    if (!save()) return;
    clearWizardDraft();
    showMainPage();
  });

  /* If the wizard draft could not be saved (storage full or
     unavailable), warn before the page is left, so the island is
     not lost without the user knowing. */
  window.addEventListener('beforeunload', function (event) {
    if (onboardingEl.hidden) return;
    if (state.islanders.length === 0 && !islandNameInput.value.trim()) return;
    if (!saveWizardDraft()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* Boot. */
  buildPersonalityOptions();
  initAppearance();
  initLeadershipMode();
  var forceOnboarding = new URLSearchParams(window.location.search).has('onboarding');
  var saved = loadSaved();
  if (saved) {
    var initialState = state;
    try {
      state = saved;
      syncStateStore('replaceState');
      normaliseState();
      syncAllElectionsFromManagedParties();
      prefillWizard();
      save();
    } catch (e) {
      state = initialState;
      syncStateStore('replaceState');
      saved = null;
      /* The stored island is still intact. Protect it the same way
         as a damaged save, so finishing setup cannot replace an
         island this build simply could not read, such as one saved
         by a newer version. */
      if (lastKnownStoredRaw) {
        protectStoredSave(lastKnownStoredRaw,
          /newer version of the app/.test(e.message || '')
            ? 'Your saved island was made by a newer version of the app.'
            : 'Your saved island could not be loaded safely.');
      }
      setDataStatus(friendlyLoadMessage(e), true);
    }
  }
  if (saved && !forceOnboarding) {
    showMainPage();
  } else {
    if (!saved) {
      var draft = loadWizardDraft();
      if (draft) {
        state.islandName = draft.islandName || '';
        state.islanders = draft.islanders || [];
        state.islanders.forEach(function (islander) {
          if (islander && normaliseIdeology(islander.ideology) === null) {
            islander.ideology = generateIdeologySeeded(islander.type, (islander.id || '') + '|' + (islander.name || ''));
          }
        });
        islandNameInput.value = state.islandName;
        setOnboardingCandidateCount(draft.candidateCount);
      }
    }
    renderIslanders();
    updateFinishState();
    renderOnboardingCandidateCount();
    showOnboarding(1);
  }

