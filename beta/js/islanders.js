/* Beta Islanders screen (Phase 6). Residents grouped by
   personality family, add and edit in place, portrait link and
   outlook on the editor, delete warnings that name counted
   history as kept. Every mutation goes through shared domain
   transitions; boot persists through the beta save guard.
   Monochrome surfaces, family and party colour as accents. */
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
  if (root) root.TLPLBetaIslanders = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  var core = root.TLPLCore || {};
  var domain = root.TLPLDomain || {};
  var identity = root.TLPLIdentity || {};
  var dialogs = root.TLPLBetaDialogs || {};

  /* Family groups in main order, residents by type then name. */
  function familyGroups(state) {
    return Object.keys(core.PERSONALITIES || {}).map(
      function (family) {
        var members = ((state && state.islanders) || [])
          .filter(function (person) {
            return person.family === family;
          }).slice().sort(function (a, b) {
            return a.type.localeCompare(b.type, 'en-AU',
              { sensitivity: 'base' }) ||
              a.name.localeCompare(b.name, 'en-AU',
                { sensitivity: 'base' });
          });
        return { family: family, members: members };
      });
  }

  function renderIslanders(doc, state, options) {
    options = options || {};
    var ui = options.ui || {};
    var makeId = options.makeId || function (prefix) {
      return (prefix || 'm') + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 7);
    };
    var h = dialogs.createHelpers(doc, state, options);
    var el = h.el;

    var screen = el('section', 'editor-screen people-screen');
    var head = h.head('Manage', 'Islanders', '#home', 'Back');
    var sub = el('p', 'screen-sub',
      state.islanders.length + ' resident' +
        (state.islanders.length === 1 ? '' : 's') +
        (state.islandName ? ' on ' + state.islandName : ''));
    head.querySelector('.editor-head-copy').appendChild(sub);
    screen.appendChild(head);
    var err = h.errorNode();
    if (err) screen.appendChild(err);

    var tip = el('p', 'people-tip');
    tip.appendChild(el('span', '',
      'Record each resident personality from Island Info.'));
    tip.appendChild(h.infoTooltip('About resident personalities',
      'In Tomodachi Life, press + to add residents, then check ' +
      'Island Info, Resident personalities, and record each ' +
      'type here. Personality and outlook shape generated ' +
      'votes.'));
    screen.appendChild(tip);

    function openForm(family, person) {
      ui.form = {
        family: family,
        id: person ? person.id : null,
        name: person ? person.name : '',
        type: person ? person.type : '',
        ideology: person ? person.ideology : null,
        miiShareUrl: person ? (person.miiShareUrl || '') : '',
        miiWarningFor: '',
        error: '',
        warning: ''
      };
      ui.confirm = '';
      h.setUi(ui);
      h.rerender('islander-name');
    }
    function closeForm(focusKey) {
      ui.form = null;
      h.setUi(ui);
      h.rerender(focusKey);
    }

    function renderForm() {
      var form = ui.form;
      var editing = !!form.id;
      var card = el('section', 'card editor-card people-form');
      card.setAttribute('aria-label',
        editing ? 'Edit islander' : 'Add islander');
      card.appendChild(el('h2', 'section-title',
        editing ? 'Edit ' + form.name
          : 'Add a ' + form.family + ' islander'));

      var nameInput = h.textInput('islanderName',
        h.draftValue('islander-name', form.name),
        'islander-name', function (value) {
          form.name = value;
          form.error = '';
          h.setUi(ui);
        }, 60);
      nameInput.autocomplete = 'off';
      var nameField = h.field('Name', nameInput);
      nameField.querySelector('label').appendChild(
        el('span', 'required-star', ' *'));
      card.appendChild(nameField);

      var choices = [{ value: '', label: 'Choose a personality' }];
      if (editing) {
        Object.keys(core.PERSONALITIES).forEach(function (family) {
          choices.push({
            group: family,
            options: core.PERSONALITIES[family].map(
              function (type) {
                return { value: type, label: type };
              })
          });
        });
      } else {
        core.PERSONALITIES[form.family].forEach(function (type) {
          choices.push({ value: type, label: type });
        });
      }
      var typeSelect = h.select('islanderPersonality',
        'islander-personality', choices, form.type,
        function (value) {
          form.type = value;
          form.error = '';
          h.setUi(ui);
          h.rerender('islander-personality');
        });
      var typeField = h.field('Personality', typeSelect,
        editing
          ? 'Changing family moves this resident to that group.'
          : null);
      typeField.querySelector('label').appendChild(
        el('span', 'required-star', ' *'));
      card.appendChild(typeField);

      if (editing) {
        var ideologyChoices = (core.IDEOLOGY_LABELS || [])
          .map(function (label, index) {
            return { value: String(index - 2), label: label };
          });
        card.appendChild(h.field('Outlook',
          h.select('islanderIdeology', 'islander-ideology',
            ideologyChoices,
            form.ideology === null || form.ideology === undefined
              ? '' : String(form.ideology),
            function (value) {
              form.ideology = value === '' ? null : Number(value);
              h.setUi(ui);
              h.rerender('islander-ideology');
            }),
          'How this resident leans, Progressive to Traditional.',
          'A new islander outlook is generated from their ' +
            'personality. Editing it here changes generated ' +
            'votes, never counted results.'));
      }

      var miiInput = h.textInput('islanderMiiShareUrl',
        h.draftValue('islander-mii', form.miiShareUrl),
        'islander-mii', function (value) {
          form.miiShareUrl = value;
          form.error = '';
          var parsed = value.trim()
            ? identity.parseTomodachiShareMiiUrl(value.trim())
            : null;
          form.warning = '';
          if (parsed) {
            var other = null;
            state.islanders.forEach(function (resident) {
              if (resident.id !== form.id &&
                  resident.miiShareUrl === parsed.value) {
                other = resident;
              }
            });
            if (other) {
              form.warning = other.name +
                ' already uses this Mii. If they are twins, ' +
                'that is fine.';
            }
          }
          if (!form.warning) form.miiWarningFor = '';
          h.setUi(ui);
        }, 300);
      miiInput.type = 'url';
      miiInput.autocomplete = 'url';
      miiInput.placeholder =
        'https://tomodachishare.com/mii/48640';
      card.appendChild(h.field(
        'Tomodachi Share Mii URL (optional)', miiInput,
        'Linked portraits keep their own background, ringed ' +
          'in party or family colour.'));

      if (form.warning) {
        card.appendChild(el('p', 'field-warning', form.warning));
      }
      if (form.error) {
        card.appendChild(el('p', 'editor-error', form.error));
      }

      var actions = el('div', 'editor-actions');
      actions.appendChild(h.button(
        editing ? 'Save' : 'Add islander', 'btn btn-primary',
        'islander-save', function () {
          var name = String(form.name || '').trim();
          var type = form.type || '';
          if (!name || !type) {
            form.error = !name
              ? 'Give the islander a name.'
              : 'Choose a personality.';
            h.setUi(ui);
            h.rerender(!name
              ? 'islander-name' : 'islander-personality');
            return;
          }
          var miiInputValue = String(form.miiShareUrl || '').trim();
          var miiShare = miiInputValue
            ? identity.parseTomodachiShareMiiUrl(miiInputValue)
            : null;
          if (miiInputValue && !miiShare) {
            form.error = 'Use a Tomodachi Share Mii page URL ' +
              'or its direct Mii image URL.';
            h.setUi(ui);
            h.rerender('islander-mii');
            return;
          }
          var miiShareUrl = miiShare ? miiShare.value : '';
          var result = domain.saveIslander(state, {
            id: form.id, name: name, type: type,
            miiShareUrl: miiShareUrl,
            ideology: editing ? form.ideology : undefined,
            confirmDuplicateMii:
              form.miiWarningFor === miiShareUrl
          }, makeId);
          if (result.error) {
            if (result.duplicateMii) {
              form.warning = result.error;
              form.miiWarningFor = miiShareUrl;
              h.setUi(ui);
              h.rerender('islander-mii');
              return;
            }
            form.error = result.error;
            h.setUi(ui);
            h.rerender('islander-save');
            return;
          }
          var savedId = result.islander.id;
          ui.form = null;
          ui.error = '';
          h.setUi(ui);
          h.persist('edit-islander-' + savedId);
        }, editing ? 'edit' : 'plus'));
      actions.appendChild(h.button('Cancel',
        'btn btn-outline-primary', 'islander-cancel',
        function () {
          closeForm(form.id
            ? 'edit-islander-' + form.id
            : 'add-islander-' + form.family);
        }));
      card.appendChild(actions);
      return card;
    }

    familyGroups(state).forEach(function (group) {
      var section = el('section', 'card editor-card family-card');
      section.setAttribute('data-family', group.family);
      var familyHead = el('div', 'family-head');
      var title = el('h2', 'section-title family-title',
        group.family);
      title.style.setProperty('--family-colour',
        'var(--family-' +
          group.family.toLowerCase().replace(/\s+/g, '-') + ')');
      familyHead.appendChild(title);
      familyHead.appendChild(el('span', 'status-chip',
        group.members.length +
          (group.members.length === 1
            ? ' resident' : ' residents')));
      var add = h.iconButton(
        'Add a ' + group.family + ' islander',
        'add-islander-' + group.family,
        function () { openForm(group.family, null); }, 'plus');
      add.classList.add('family-add');
      familyHead.appendChild(add);
      section.appendChild(familyHead);
      /* Add form opens immediately under the family heading,
         anchored to the plus button that opened it. Appending
         it after the whole list put the focused name field far
         below the viewport and broke the scroll position. */
      if (ui.form && !ui.form.id &&
          ui.form.family === group.family) {
        var addForm = renderForm();
        addForm.classList.add('people-add-form');
        addForm.setAttribute('data-family-form', group.family);
        section.appendChild(addForm);
      }

      if (!group.members.length) {
        section.appendChild(h.emptyNote(
          'No ' + group.family.toLowerCase() +
            ' residents yet.'));
      } else {
        var list = el('ul', 'people-list');
        group.members.forEach(function (person) {
          if (ui.form && ui.form.id === person.id) {
            var formRow = el('li', 'people-form-row');
            formRow.appendChild(renderForm());
            list.appendChild(formRow);
            return;
          }
          var row = el('li', 'people-row');
          row.setAttribute('data-islander-id', person.id);
          row.appendChild(h.avatar(person, 'regular'));
          var copy = el('span', 'people-copy');
          copy.appendChild(el('strong', 'people-name',
            h.displayName(person)));
          var party = h.partyFor(person);
          copy.appendChild(el('span', 'people-sub',
            person.type +
              (party ? ' · ' + party.name : '')));
          copy.appendChild(h.ideologyBadge(person.ideology));
          row.appendChild(copy);
          var actions = el('span', 'people-actions');
          actions.appendChild(h.iconButton(
            'Edit ' + person.name,
            'edit-islander-' + person.id,
            function () { openForm(person.family, person); },
            'edit'));
          actions.appendChild(h.iconButton(
            'Remove ' + person.name,
            'remove-islander-' + person.id,
            function () {
              h.askConfirm('remove-islander-' + person.id,
                'confirm-remove-islander-' + person.id);
            }, 'trash'));
          row.appendChild(actions);
          list.appendChild(row);
          var involvement = domain.describeIslanderInvolvement(
            state, person.id);
          var confirm = h.confirmBox(
            'remove-islander-' + person.id,
            'Remove ' + person.name + '?' +
              (involvement.length
                ? ' ' + involvement.join(' ') : '') +
              ' This cannot be undone.',
            'Remove',
            function () {
              if (ui.form && ui.form.id === person.id) {
                ui.form = null;
              }
              h.act(domain.removeIslander(state, person.id),
                'add-islander-' + person.family);
            },
            'remove-islander-' + person.id);
          if (confirm) {
            var confirmRow = el('li', 'people-confirm-row');
            confirmRow.appendChild(confirm);
            list.appendChild(confirmRow);
          }
        });
        section.appendChild(list);
      }
      screen.appendChild(section);
    });

    if (!state.islanders.length && !ui.form) {
      screen.appendChild(el('p', 'empty-note',
        'Add at least one islander before creating an election.'));
    }
    return screen;
  }

  return {
    familyGroups: familyGroups,
    renderIslanders: renderIslanders
  };
});
