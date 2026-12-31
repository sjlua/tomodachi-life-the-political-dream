/* Beta onboarding (Phase 6). Shown when there is no save or
   the saved island is empty, following main: name the island,
   choose the candidate count, add islanders now or later, and
   finish setup whenever, or try the demo election instead.
   No blocking rule is invented: main finishes with zero
   islanders, so beta does too. The wizard
   draft shares main's tlpl-wizard-draft key, and finishing
   goes through the shared domain transition, so the first
   election is created the same way in both apps. */
(function (root, factory) {
  var deps = root || {};
  if (typeof module !== 'undefined' && module.exports &&
      !deps.TLPLDomain) {
    try {
      deps = {
        TLPLCore: require('../../core.js'),
        TLPLDomain: require('../../domain.js'),
        TLPLIdentity: require('../../identity.js'),
        TLPLBetaDialogs: require('./dialogs.js')
      };
    } catch (e) { deps = root || {}; }
  }
  var api = factory(deps);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.TLPLBetaOnboarding = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  var core = root.TLPLCore || {};
  var domain = root.TLPLDomain || {};
  var identity = root.TLPLIdentity || {};
  var dialogs = root.TLPLBetaDialogs || {};

  var DRAFT_KEY = 'tlpl-wizard-draft';
  var FEATURES = [
    ['ballot', 'Elections and referendums',
      'Run preferential elections and yes or no referendums ' +
      'with results you can inspect.'],
    ['users', 'Parties and officials',
      'Create parties, form a government and appoint ' +
      'officials.'],
    ['chart', 'Polling and history',
      'Poll the island and keep a history of every result.']
  ];

  function clampCandidateCount(value) {
    var count = Math.floor(Number(value));
    if (!isFinite(count)) count = 4;
    return Math.max(2, count);
  }

  function readDraft(storage) {
    try {
      var raw = storage && storage.getItem(DRAFT_KEY);
      var draft = raw ? JSON.parse(raw) : null;
      if (!draft || typeof draft !== 'object') return null;
      return {
        step: draft.step === 2 ? 2 : 1,
        islandName: String(draft.islandName || ''),
        candidateCount: clampCandidateCount(draft.candidateCount)
      };
    } catch (e) { return null; }
  }
  function writeDraft(storage, draft) {
    try {
      if (storage) storage.setItem(DRAFT_KEY,
        JSON.stringify(draft));
    } catch (e) {}
  }
  function clearDraft(storage) {
    try { if (storage) storage.removeItem(DRAFT_KEY); } catch (e) {}
  }

  /* Whether loading the demo would replace an island that is
     already here, following main's hasSavedIsland plus the
     records it does not name. A typed wizard draft alone is
     not an island, so it needs no confirmation. */
  function hasReplaceableIsland(state) {
    return !!(state && (domain.islandHasContent(state) ||
      (state.referendums || []).length ||
      (state.polls || []).length));
  }

  function renderOnboarding(doc, state, options) {
    options = options || {};
    var ui = options.ui || {};
    var storage = options.storage ||
      (typeof window !== 'undefined' ? window.localStorage : null);
    var makeId = options.makeId || function (prefix) {
      return (prefix || 'm') + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 7);
    };
    var h = dialogs.createHelpers(doc, state, options);
    var el = h.el;
    if (!ui.onboarding) {
      var saved = readDraft(storage);
      ui.onboarding = {
        step: saved ? saved.step : 1,
        islandName: (saved && saved.islandName) ||
          state.islandName || '',
        candidateCount: clampCandidateCount(saved
          ? saved.candidateCount : 4),
        name: '', type: '', miiShareUrl: '',
        miiWarningFor: '', error: '', warning: ''
      };
      h.setUi(ui);
    }
    var wizard = ui.onboarding;

    function saveDraft() {
      writeDraft(storage, {
        step: wizard.step,
        islandName: wizard.islandName,
        candidateCount: wizard.candidateCount
      });
    }
    function goStep(step, focusKey) {
      wizard.step = step;
      wizard.error = '';
      saveDraft();
      h.setUi(ui);
      h.rerender(focusKey);
    }
    function finish() {
      state.islandName = String(wizard.islandName || '').trim();
      domain.finishOnboarding(state, wizard.candidateCount,
        makeId);
      clearDraft(storage);
      ui.onboarding = null;
      ui.error = '';
      h.setUi(ui);
      h.persist('home-title');
      if (options.onFinish) options.onFinish();
      else if (typeof window !== 'undefined' && window.location) {
        window.location.hash = '#home';
      }
    }

    /* Load the shared demo island. Boot can take the fresh
       state through options.onDemo and swap its own state,
       store and save in one step; without that callback the
       demo is copied into the current state object, so the
       existing persist callback writes it through the save
       guard exactly as finishing setup does. Either way the
       wizard draft goes, and nothing here runs while writes
       are disabled or over an unloadable save: boot only
       renders onboarding for a loadable, empty island, and
       the button below is disabled with every other write. */
    function loadDemo() {
      var demo;
      try {
        demo = domain.buildDemoState(makeId);
      } catch (e) {
        wizard.error = 'The demo island could not be loaded. ' +
          'Your island has not been changed.';
        h.setUi(ui);
        h.rerender('wizard-demo');
        return;
      }
      clearDraft(storage);
      ui.onboarding = null;
      ui.error = '';
      h.setUi(ui);
      if (options.onDemo) {
        options.onDemo(demo);
        return;
      }
      Object.keys(state).forEach(function (key) {
        delete state[key];
      });
      Object.keys(demo).forEach(function (key) {
        state[key] = demo[key];
      });
      h.persist('home-title');
      if (options.onFinish) options.onFinish();
      else if (typeof window !== 'undefined' && window.location) {
        window.location.hash = '#home';
      }
    }

    var screen = el('section', 'editor-screen onboarding-screen');
    var head = h.head('Welcome',
      wizard.step === 1 ? 'Name your island' : 'Add islanders',
      null);
    head.querySelector('.editor-head-copy').appendChild(
      el('p', 'screen-sub',
        'Step ' + wizard.step + ' of 2 · You can finish now ' +
          'and fill this in later.'));
    screen.appendChild(head);
    var err = h.errorNode();
    if (err) screen.appendChild(err);
    if (wizard.error) {
      screen.appendChild(el('p', 'editor-error', wizard.error));
    }

    if (wizard.step === 1) {
      var card = el('section', 'card editor-card onboarding-card');
      var nameInput = h.textInput('wizardIslandName',
        h.draftValue('wizard-island-name', wizard.islandName),
        'wizard-island-name', function (value) {
          wizard.islandName = value;
          wizard.error = '';
          saveDraft();
          h.setUi(ui);
        }, 60);
      nameInput.placeholder = 'e.g. Atrium Island';
      nameInput.autocomplete = 'off';
      card.appendChild(h.field('Island name', nameInput,
        'You can rename the island later.'));
      var stepper = el('div', 'onboarding-stepper');
      stepper.setAttribute('role', 'group');
      stepper.setAttribute('aria-label',
        'Candidates per election');
      var minus = h.iconButton('Fewer candidates',
        'wizard-count-minus', function () {
          wizard.candidateCount = clampCandidateCount(
            wizard.candidateCount - 1);
          saveDraft();
          h.setUi(ui);
          h.rerender('wizard-count-minus');
        }, 'minus');
      minus.disabled = !h.writes || wizard.candidateCount <= 2;
      stepper.appendChild(minus);
      var count = el('output', 'onboarding-count',
        String(wizard.candidateCount));
      count.setAttribute('aria-live', 'polite');
      count.setAttribute('aria-label',
        wizard.candidateCount + ' candidates per election');
      stepper.appendChild(count);
      var plus = h.iconButton('More candidates',
        'wizard-count-plus', function () {
          wizard.candidateCount = clampCandidateCount(
            wizard.candidateCount + 1);
          saveDraft();
          h.setUi(ui);
          h.rerender('wizard-count-plus');
        }, 'plus');
      stepper.appendChild(plus);
      card.appendChild(h.field('Candidates per election',
        stepper,
        wizard.candidateCount > 8
          ? 'A large field: counting still works, rounds ' +
            'just take longer.'
          : 'How many candidates stand in each new election. ' +
            'You can change the field size on any election ' +
            'later.'));
      var actions = el('div', 'editor-actions');
      actions.appendChild(h.button('Continue',
        'btn btn-primary', 'wizard-continue', function () {
          if (!String(wizard.islandName || '').trim()) {
            wizard.error = 'Give the island a name first.';
            h.setUi(ui);
            h.rerender('wizard-island-name');
            return;
          }
          goStep(2, 'wizard-name');
        }, 'arrow-right'));
      actions.appendChild(h.button('Finish setup',
        'btn btn-outline-primary', 'wizard-finish-early',
        function () {
          if (!String(wizard.islandName || '').trim()) {
            wizard.error = 'Give the island a name first.';
            h.setUi(ui);
            h.rerender('wizard-island-name');
            return;
          }
          finish();
        }));
      actions.appendChild(h.button('Try a demo election',
        'btn btn-outline-primary', 'wizard-demo', function () {
          if (hasReplaceableIsland(state)) {
            h.askConfirm('wizard-demo', 'confirm-wizard-demo');
            return;
          }
          loadDemo();
        }, 'ballot'));
      card.appendChild(actions);
      var demoConfirm = h.confirmBox('wizard-demo',
        'Try a demo election? This will replace your current ' +
          'island. Use Save data first if you want to keep a ' +
          'copy.',
        'Replace island', loadDemo, 'wizard-demo');
      if (demoConfirm) card.appendChild(demoConfirm);
      screen.appendChild(card);

      var features = el('div', 'onboarding-features');
      FEATURES.forEach(function (feature) {
        var featureCard = el('article',
          'card editor-card onboarding-feature');
        featureCard.appendChild(h.icon(feature[0]));
        featureCard.appendChild(el('h2', 'section-title',
          feature[1]));
        featureCard.appendChild(el('p', 'editor-note',
          feature[2]));
        features.appendChild(featureCard);
      });
      screen.appendChild(features);
      return screen;
    }

    /* Step 2: islanders now or later. */
    var addCard = el('section', 'card editor-card onboarding-card');
    addCard.appendChild(el('p', 'people-detail',
      'Add residents now, or finish setup and add them later. ' +
        'You need at least one islander before creating an ' +
        'election.'));
    var residentName = h.textInput('wizardResidentName',
      h.draftValue('wizard-name', wizard.name), 'wizard-name',
      function (value) {
        wizard.name = value;
        wizard.error = '';
        h.setUi(ui);
      }, 60);
    residentName.autocomplete = 'off';
    addCard.appendChild(h.field('Name', residentName));
    var choices = [{ value: '', label: 'Choose a personality' }];
    Object.keys(core.PERSONALITIES || {}).forEach(
      function (family) {
        choices.push({
          group: family,
          options: core.PERSONALITIES[family].map(
            function (type) {
              return { value: type, label: type };
            })
        });
      });
    addCard.appendChild(h.field('Personality',
      h.select('wizardResidentPersonality', 'wizard-personality',
        choices, wizard.type, function (value) {
          wizard.type = value;
          wizard.error = '';
          h.setUi(ui);
          h.rerender('wizard-personality');
        })));
    var miiInput = h.textInput('wizardMiiShareUrl',
      h.draftValue('wizard-mii', wizard.miiShareUrl),
      'wizard-mii', function (value) {
        wizard.miiShareUrl = value;
        wizard.error = '';
        h.setUi(ui);
      }, 300);
    miiInput.type = 'url';
    miiInput.placeholder = 'https://tomodachishare.com/mii/48640';
    addCard.appendChild(h.field(
      'Tomodachi Share Mii URL (optional)', miiInput));
    if (wizard.warning) {
      addCard.appendChild(el('p', 'field-warning',
        wizard.warning));
    }
    var addActions = el('div', 'editor-actions');
    addActions.appendChild(h.button('Add islander',
      'btn btn-primary', 'wizard-add', function () {
        var name = String(wizard.name || '').trim();
        if (!name || !wizard.type) {
          wizard.error = !name
            ? 'Give the islander a name.'
            : 'Choose a personality.';
          h.setUi(ui);
          h.rerender(!name ? 'wizard-name' : 'wizard-personality');
          return;
        }
        var miiValue = String(wizard.miiShareUrl || '').trim();
        var miiShare = miiValue
          ? identity.parseTomodachiShareMiiUrl(miiValue) : null;
        if (miiValue && !miiShare) {
          wizard.error = 'Use a Tomodachi Share Mii page URL ' +
            'or its direct Mii image URL.';
          h.setUi(ui);
          h.rerender('wizard-mii');
          return;
        }
        var miiShareUrl = miiShare ? miiShare.value : '';
        var result = domain.saveIslander(state, {
          name: name, type: wizard.type,
          miiShareUrl: miiShareUrl,
          confirmDuplicateMii:
            wizard.miiWarningFor === miiShareUrl,
          regenerateVotes: false
        }, makeId);
        if (result.error) {
          if (result.duplicateMii) {
            wizard.warning = result.error;
            wizard.miiWarningFor = miiShareUrl;
            h.setUi(ui);
            h.rerender('wizard-mii');
            return;
          }
          wizard.error = result.error;
          h.setUi(ui);
          h.rerender('wizard-add');
          return;
        }
        wizard.name = '';
        wizard.type = '';
        wizard.miiShareUrl = '';
        wizard.miiWarningFor = '';
        wizard.warning = '';
        wizard.error = '';
        ui.drafts = ui.drafts || {};
        delete ui.drafts['wizard-name'];
        delete ui.drafts['wizard-mii'];
        h.setUi(ui);
        h.persist('wizard-name');
      }, 'plus'));
    addCard.appendChild(addActions);
    screen.appendChild(addCard);

    if (state.islanders.length) {
      var listCard = el('section', 'card editor-card');
      listCard.appendChild(el('h2', 'section-title',
        state.islanders.length + ' islander' +
          (state.islanders.length === 1 ? '' : 's') + ' added'));
      var list = el('ul', 'people-list');
      state.islanders.forEach(function (person) {
        var row = el('li', 'people-row');
        row.appendChild(h.avatar(person, 'regular'));
        var copy = el('span', 'people-copy');
        copy.appendChild(el('strong', 'people-name',
          h.displayName(person)));
        copy.appendChild(el('span', 'people-sub',
          person.type + ' · ' + person.family));
        copy.appendChild(h.ideologyBadge(person.ideology));
        row.appendChild(copy);
        var actions2 = el('span', 'people-actions');
        actions2.appendChild(h.iconButton(
          'Remove ' + person.name,
          'wizard-remove-' + person.id, function () {
            var involvement = domain.describeIslanderInvolvement(
              state, person.id);
            if (involvement.length) {
              h.askConfirm('wizard-remove-' + person.id,
                'confirm-wizard-remove-' + person.id);
              return;
            }
            h.act(domain.removeIslander(state, person.id),
              'wizard-name');
          }, 'trash'));
        row.appendChild(actions2);
        list.appendChild(row);
        var involvement2 = domain.describeIslanderInvolvement(
          state, person.id);
        var confirm = h.confirmBox(
          'wizard-remove-' + person.id,
          'Remove ' + person.name + '?' +
            (involvement2.length
              ? ' ' + involvement2.join(' ') : '') +
            ' This cannot be undone.',
          'Remove',
          function () {
            h.act(domain.removeIslander(state, person.id),
              'wizard-name');
          },
          'wizard-remove-' + person.id);
        if (confirm) {
          var confirmRow = el('li', 'people-confirm-row');
          confirmRow.appendChild(confirm);
          list.appendChild(confirmRow);
        }
      });
      listCard.appendChild(list);
      screen.appendChild(listCard);
    }

    var footActions = el('div', 'editor-actions onboarding-foot');
    footActions.appendChild(h.button('Back',
      'btn btn-outline-primary', 'wizard-back', function () {
        goStep(1, 'wizard-island-name');
      }, 'back'));
    footActions.appendChild(h.button('Finish setup',
      'btn btn-primary', 'wizard-finish', finish, 'check'));
    screen.appendChild(footActions);
    return screen;
  }

  return {
    DRAFT_KEY: DRAFT_KEY,
    FEATURES: FEATURES,
    clampCandidateCount: clampCandidateCount,
    readDraft: readDraft,
    writeDraft: writeDraft,
    clearDraft: clearDraft,
    hasReplaceableIsland: hasReplaceableIsland,
    renderOnboarding: renderOnboarding
  };
});
