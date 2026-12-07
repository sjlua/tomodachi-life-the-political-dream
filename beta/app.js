/* Beta redesign: paginated onboarding wizard.
   First launch (no beta save in storage) walks the user through island
   details, then adding islanders, then lands on a blank page where the
   final electoral page will be built. Saves to its own key
   (tlpl-beta-v1) so it never touches the main site's save (tlpl-v1).
   Add ?onboarding to the URL to force the wizard open again for testing. */
(function () {
  'use strict';

  var STORAGE_KEY = 'tlpl-beta-v1';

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

  var state = { islandName: '', candidateCount: 4, islanders: [] };

  var onboardingEl = document.getElementById('onboarding');
  var blankEl = document.getElementById('blankPage');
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

  function loadSaved() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      if (typeof data.islandName !== 'string') data.islandName = '';
      if ([2, 3, 4].indexOf(data.candidateCount) === -1) data.candidateCount = 4;
      if (!Array.isArray(data.islanders)) data.islanders = [];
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

  function showBlank() {
    onboardingEl.hidden = true;
    blankEl.hidden = false;
  }

  function showOnboarding() {
    blankEl.hidden = true;
    onboardingEl.hidden = false;
    goToPage(1);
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

  /* Finish: save, then land on the blank page. */
  finishBtn.addEventListener('click', function () {
    if (state.islanders.length < state.candidateCount) return;
    save();
    showBlank();
  });

  /* Boot. */
  buildPersonalityOptions();
  var forceOnboarding = new URLSearchParams(window.location.search).has('onboarding');
  var saved = loadSaved();
  if (saved) {
    state = saved;
    islandNameInput.value = state.islandName || '';
    var radio = document.querySelector('input[name="candidateCount"][value="' + state.candidateCount + '"]');
    if (radio) radio.checked = true;
    renderIslanders();
    updateFinishState();
  }
  if (saved && !forceOnboarding) {
    showBlank();
  } else {
    renderIslanders();
    updateFinishState();
    showOnboarding();
  }
})();
