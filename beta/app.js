/* Beta redesign: paginated onboarding wizard, then a main page.
   First launch (no beta save in storage) walks the user through island
   details, then adding islanders, then lands on the main page: a stats
   card, a manage-islanders card, and the elections list. The first
   election is created when onboarding finishes; the plus button adds
   more. Saves to its own key (tlpl-beta-v1) so it never touches the
   main site's save (tlpl-v1). Add ?onboarding to the URL to force the
   wizard open again for testing. */
(function () {
  'use strict';

  var STORAGE_KEY = 'tlpl-beta-v1';
  var THEME_KEY = 'tlpl-theme';

  var PERSONALITIES = {
    'Easy-going': ['Softie', 'Optimist', 'Carer', 'Dreamer'],
    'Energetic': ['Charmer', 'Adventurer', 'Bubbly', 'Hot-Blooded'],
    'Confident': ['Busy Bee', 'Leader', 'Individualist', 'Headstrong'],
    'Reserved': ['Patient', 'Perfectionist', 'Introvert', 'Thinker']
  };

  var TYPE_TO_FAMILY = {};
  Object.keys(PERSONALITIES).forEach(function (family) {
    PERSONALITIES[family].forEach(function (type) {
      TYPE_TO_FAMILY[type] = family;
    });
  });

  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var state = { islandName: '', candidateCount: 4, islanders: [], elections: [], activeElectionId: null, createdAt: null };

  var onboardingEl = document.getElementById('onboarding');
  var mainPageEl = document.getElementById('mainPage');
  var pageIslandEl = document.getElementById('pageIsland');
  var pageIslandersEl = document.getElementById('pageIslanders');
  var progressFill = document.getElementById('progressFill');
  var progressText = document.getElementById('progressText');
  var islandNameInput = document.getElementById('islandName');
  var islandNameError = document.getElementById('islandNameError');
  var islanderNameInput = document.getElementById('islanderName');
  var islanderPersonalitySelect = document.getElementById('islanderPersonality');
  var islanderLevelInput = document.getElementById('islanderLevel');
  var islanderForm = document.getElementById('islanderForm');
  var islanderFormError = document.getElementById('islanderFormError');
  var islanderListEl = document.getElementById('islanderList');
  var islanderHintEl = document.getElementById('islanderHint');
  var finishBtn = document.getElementById('finishSetup');

  function $(id) { return document.getElementById(id); }

  function uid() {
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- Storage ---------- */

  function loadSaved() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      if (typeof data.islandName !== 'string') data.islandName = '';
      if ([2, 3, 4].indexOf(data.candidateCount) === -1) data.candidateCount = 4;
      if (!Array.isArray(data.islanders)) data.islanders = [];
      if (!Array.isArray(data.elections)) data.elections = [];
      if (typeof data.createdAt !== 'number') data.createdAt = null;
      if (typeof data.activeElectionId !== 'string') data.activeElectionId = null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* private mode: the wizard still works, it just is not saved */ }
  }

  /* ---------- Elections ---------- */

  function createElection(candidateCount) {
    return {
      id: uid(),
      name: 'Election ' + (state.elections.length + 1),
      candidateCount: candidateCount,
      createdAt: Date.now(),
      countedAt: null,
      winnerName: null,
      winnerTitle: 'Mayor'
    };
  }

  /* Make sure the state has a first-used date, a first election, and
     an active election. Used after loading an older save and on Finish. */
  function normaliseState() {
    if (!Array.isArray(state.elections)) state.elections = [];
    if (!state.createdAt) state.createdAt = Date.now();
    if (state.elections.length === 0) {
      state.elections.push(createElection(state.candidateCount));
    }
    if (!state.activeElectionId) state.activeElectionId = state.elections[0].id;
    /* A re-run of onboarding with a different candidate count updates
       the first election, as long as it has not been run yet. A counted
       election is history and keeps its count. */
    var first = state.elections.slice().sort(function (a, b) { return a.createdAt - b.createdAt; })[0];
    if (first && !first.countedAt) {
      first.candidateCount = state.candidateCount;
    }
  }

  function formatMonthYear(ts) {
    var d = new Date(ts);
    return MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  function formatShortDate(ts) {
    var d = new Date(ts);
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* The winner of the most recently counted election, or null. */
  function getCurrentLeader() {
    var counted = state.elections.filter(function (e) { return e.countedAt && e.winnerName; });
    if (counted.length === 0) return null;
    counted.sort(function (a, b) { return b.countedAt - a.countedAt; });
    var latest = counted[0];
    var islander = null;
    state.islanders.forEach(function (isl) { if (isl.name === latest.winnerName) islander = isl; });
    return { election: latest, islander: islander };
  }

  /* ---------- Pages ---------- */

  function showMainPage() {
    onboardingEl.hidden = true;
    mainPageEl.hidden = false;
    renderMainPage();
    window.scrollTo(0, 0);
  }

  function showOnboarding(page) {
    mainPageEl.hidden = true;
    onboardingEl.hidden = false;
    goToPage(page || 1);
  }

  function goToPage(n) {
    var isPage1 = n === 1;
    pageIslandEl.hidden = !isPage1;
    pageIslandersEl.hidden = isPage1;
    progressFill.style.width = isPage1 ? '50%' : '100%';
    progressText.textContent = isPage1 ? 'Step 1 of 2' : 'Step 2 of 2';
    var heading = document.getElementById(isPage1 ? 'pageIslandHeading' : 'pageIslandersHeading');
    if (heading) heading.focus();
    window.scrollTo(0, 0);
  }

  function readCandidateCount() {
    var checked = document.querySelector('input[name="candidateCount"]:checked');
    return checked ? parseInt(checked.value, 10) : 4;
  }

  function prefillWizard() {
    islandNameInput.value = state.islandName || '';
    var radio = document.querySelector('input[name="candidateCount"][value="' + state.candidateCount + '"]');
    if (radio) radio.checked = true;
    renderIslanders();
    updateFinishState();
  }

  /* ---------- Main page ---------- */

  function renderMainPage() {
    $('statsIslandName').textContent = state.islandName || 'Your island';
    $('statsResidents').textContent = String(state.islanders.length);
    $('statsElections').textContent = String(state.elections.length);
    $('statsFirstUsed').textContent = state.createdAt ? formatMonthYear(state.createdAt) : '-';
    $('manageIslandersSub').textContent = state.islanders.length + ' resident' + (state.islanders.length === 1 ? '' : 's') + (state.islandName ? ' on ' + state.islandName : '');

    var leader = getCurrentLeader();
    var leaderCard = $('leaderCard');
    if (leader) {
      leaderCard.hidden = false;
      $('leaderName').textContent = leader.election.winnerName;
      var detail = leader.election.winnerTitle + ' · ' + leader.election.name;
      if (leader.islander) detail += ' · ' + leader.islander.type + ' · Level ' + leader.islander.level;
      $('leaderDetail').textContent = detail;
    } else {
      leaderCard.hidden = true;
    }

    renderElections();
  }

  function renderElections() {
    var list = $('electionList');
    list.innerHTML = '';
    var sorted = state.elections.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    sorted.forEach(function (election) {
      var li = document.createElement('li');
      li.className = 'election-item';
      var text = document.createElement('div');
      text.className = 'election-item-text';
      var name = document.createElement('div');
      name.className = 'election-item-name';
      name.textContent = election.name;
      var sub = document.createElement('div');
      sub.className = 'election-item-sub';
      sub.textContent = election.candidateCount + ' candidates · ' + formatShortDate(election.createdAt);
      text.appendChild(name);
      text.appendChild(sub);
      var status = document.createElement('span');
      status.className = 'election-item-status';
      if (election.winnerName) {
        status.textContent = election.winnerName;
        status.classList.add('is-winner');
      } else {
        status.textContent = 'Not run yet';
      }
      li.appendChild(text);
      li.appendChild(status);
      list.appendChild(li);
    });
  }

  /* ---------- Onboarding: islanders ---------- */

  function renderIslanders() {
    islanderListEl.innerHTML = '';
    state.islanders.forEach(function (islander, i) {
      var li = document.createElement('li');
      li.className = 'resident-item';
      li.setAttribute('data-family', islander.family);
      var text = document.createElement('div');
      text.className = 'resident-item-text';
      var name = document.createElement('div');
      name.className = 'resident-item-name';
      name.textContent = islander.name;
      var sub = document.createElement('div');
      sub.className = 'resident-item-sub';
      sub.textContent = islander.type + ' · ' + islander.family + ' · Level ' + islander.level;
      text.appendChild(name);
      text.appendChild(sub);
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'resident-remove';
      remove.setAttribute('aria-label', 'Remove ' + islander.name);
      var icon = document.createElement('span');
      icon.className = 'material-symbols-outlined';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = 'close';
      remove.appendChild(icon);
      remove.addEventListener('click', function () {
        state.islanders.splice(i, 1);
        renderIslanders();
        updateFinishState();
      });
      li.appendChild(text);
      li.appendChild(remove);
      islanderListEl.appendChild(li);
    });
  }

  function updateFinishState() {
    var needed = state.candidateCount;
    var have = state.islanders.length;
    var remaining = needed - have;
    if (remaining > 0) {
      finishBtn.disabled = true;
      islanderHintEl.textContent = 'Add at least ' + remaining + ' more islander' + (remaining === 1 ? '' : 's') + ' to continue.';
    } else {
      finishBtn.disabled = false;
      islanderHintEl.textContent = have + ' islander' + (have === 1 ? '' : 's') + ' ready for a ' + needed + '-candidate race. You can add more if you like.';
    }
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
    if (open) menuClose.focus(); else menuToggle.focus();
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
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- Save and load data ---------- */

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  $('saveDataBtn').addEventListener('click', function () {
    save();
    download('tomodachi-political-dream-beta.json', JSON.stringify(state, null, 2));
    setNav(false);
  });

  var loadDataFile = $('loadDataFile');
  $('loadDataBtn').addEventListener('click', function () { loadDataFile.click(); });
  loadDataFile.addEventListener('change', function () {
    var file = loadDataFile.files && loadDataFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data || typeof data !== 'object') throw new Error('bad file');
        if (typeof data.islandName !== 'string') data.islandName = '';
        if ([2, 3, 4].indexOf(data.candidateCount) === -1) data.candidateCount = 4;
        if (!Array.isArray(data.islanders)) data.islanders = [];
        if (!Array.isArray(data.elections)) data.elections = [];
        if (typeof data.createdAt !== 'number') data.createdAt = null;
        if (typeof data.activeElectionId !== 'string') data.activeElectionId = null;
        state = data;
        normaliseState();
        save();
        prefillWizard();
        showMainPage();
        setNav(false);
      } catch (e) { /* not a valid beta save: leave the current data alone */ }
      loadDataFile.value = '';
    };
    reader.readAsText(file);
  });

  /* ---------- Appearance ---------- */

  function applyTheme(mode) {
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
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

  /* ---------- Main page actions ---------- */

  $('manageIslandersCard').addEventListener('click', function () {
    showOnboarding(2);
  });

  $('addElectionBtn').addEventListener('click', function () {
    state.elections.push(createElection(state.candidateCount));
    state.activeElectionId = state.elections[state.elections.length - 1].id;
    save();
    renderMainPage();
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
    state.candidateCount = readCandidateCount();
    updateFinishState();
    goToPage(2);
  });
  islandNameInput.addEventListener('input', function () {
    islandNameError.hidden = true;
  });

  /* Page 2 -> Page 1. */
  document.getElementById('backToIsland').addEventListener('click', function () {
    goToPage(1);
  });

  /* Candidate count changes update how many islanders are needed. */
  Array.prototype.forEach.call(document.querySelectorAll('input[name="candidateCount"]'), function (radio) {
    radio.addEventListener('change', function () {
      state.candidateCount = readCandidateCount();
      updateFinishState();
    });
  });

  /* Add an islander to the list. */
  islanderForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = islanderNameInput.value.trim();
    var type = islanderPersonalitySelect.value;
    var level = parseInt(islanderLevelInput.value, 10);
    if (!name || !type) {
      islanderFormError.textContent = !name ? 'Give the islander a name.' : 'Choose a personality.';
      islanderFormError.hidden = false;
      if (!name) islanderNameInput.focus(); else islanderPersonalitySelect.focus();
      return;
    }
    islanderFormError.hidden = true;
    if (!isFinite(level) || level < 1) level = 1;
    if (level > 20) level = 20;
    state.islanders.push({ name: name, type: type, family: TYPE_TO_FAMILY[type], level: level });
    islanderNameInput.value = '';
    islanderPersonalitySelect.value = '';
    islanderLevelInput.value = '1';
    renderIslanders();
    updateFinishState();
    islanderNameInput.focus();
  });
  islanderNameInput.addEventListener('input', function () {
    islanderFormError.hidden = true;
  });
  islanderPersonalitySelect.addEventListener('change', function () {
    islanderFormError.hidden = true;
  });

  /* Finish: save, then land on the main page. */
  finishBtn.addEventListener('click', function () {
    if (state.islanders.length < state.candidateCount) return;
    normaliseState();
    save();
    showMainPage();
  });

  /* Boot. */
  buildPersonalityOptions();
  initAppearance();
  var forceOnboarding = new URLSearchParams(window.location.search).has('onboarding');
  var saved = loadSaved();
  if (saved) {
    state = saved;
    normaliseState();
    prefillWizard();
    save();
  }
  if (saved && !forceOnboarding) {
    showMainPage();
  } else {
    renderIslanders();
    updateFinishState();
    showOnboarding(1);
  }
})();
