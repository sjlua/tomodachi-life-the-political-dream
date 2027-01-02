/* Officials screen. Current government first,
   then single offices, then appointed positions, matching
   main. Government manage, appointed officials, rename,
   retire, transfer, dissolve and formation all go through
   shared domain transitions. President and Mayor cannot hold
   both sides: vacating actions confirm with the consequence
   stated. Monochrome surfaces, party colour as accent. */
(function (root, factory) {
  var deps = root || {};
  if (typeof module !== 'undefined' && module.exports &&
      !deps.TLPLDomain) {
    try {
      deps = {
        TLPLCore: require('../core.js'),
        TLPLDomain: require('../domain.js'),
        TLPLIdentity: require('../identity.js'),
        TLPLDialogs: require('./dialogs.js')
      };
    } catch (e) { deps = root || {}; }
  }
  var api = factory(deps);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.TLPLOfficials = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  var core = root.TLPLCore || {};
  var domain = root.TLPLDomain || {};
  var identity = root.TLPLIdentity || {};
  var dialogs = root.TLPLDialogs || {};

  function parseRoute(hash) {
    var clean = String(hash || '').replace(/^#/, '');
    var parts = clean.split('/').filter(Boolean);
    if (parts[0] !== 'officials') return null;
    if (parts.length === 3 && parts[1] === 'formation') {
      var id = parts[2];
      try { id = decodeURIComponent(id); } catch (e) {}
      return { name: 'formation', id: id };
    }
    return { name: 'list' };
  }

  /* Counted President and government elections still waiting
     for a government to be formed, newest count first. */
  function pendingFormations(state) {
    return ((state && state.elections) || []).filter(
      function (election) {
        return core.isCabinetElection(election) &&
          election.countedAt && election.winnerId &&
          !election.formation;
      }).slice().sort(function (a, b) {
        return (b.countedAt || 0) - (a.countedAt || 0);
      });
  }

  function renderOfficials(doc, state, options) {
    options = options || {};
    var ui = options.ui || {};
    var route = options.route || { name: 'list' };
    var makeId = options.makeId || function (prefix) {
      return (prefix || 'x') + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 7);
    };
    var h = dialogs.createHelpers(doc, state, options);
    var el = h.el;
    var government = core.currentGovernment(state);
    var offices = core.officesFor(state).filter(function (office) {
      return !office.ended;
    }).sort(function (a, b) {
      if (!!a.appointed !== !!b.appointed) {
        return a.appointed ? 1 : -1;
      }
      return 0;
    });

    function candidatePicker(key, title, candidates, detailFor,
        confirmLabelFor, conflictFor, onPick, cancelFocusKey) {
      var picker = el('div', 'people-picker');
      picker.appendChild(el('p', 'people-picker-title', title));
      if (!candidates.length) {
        picker.appendChild(h.emptyNote('Nobody can take this ' +
          'role right now.'));
      }
      var list = el('div', 'people-picker-list');
      candidates.forEach(function (candidate) {
        var btn = el('button', 'people-candidate' +
          (ui.pickerCandidateId === candidate.id
            ? ' is-selected' : ''));
        btn.type = 'button';
        btn.disabled = !h.writes;
        btn.setAttribute('aria-pressed',
          String(ui.pickerCandidateId === candidate.id));
        btn.setAttribute('data-focus-key',
          'candidate-' + candidate.id);
        btn.appendChild(h.avatar(candidate, 'small'));
        var copy = el('span', 'people-copy');
        copy.appendChild(el('strong', 'people-name',
          h.displayName(candidate)));
        copy.appendChild(el('span', 'people-sub',
          detailFor(candidate)));
        btn.appendChild(copy);
        btn.addEventListener('click', function () {
          ui.pickerCandidateId = candidate.id;
          ui.confirm = '';
          h.setUi(ui);
          h.rerender('candidate-' + candidate.id);
        });
        list.appendChild(btn);
      });
      picker.appendChild(list);
      var selected = ui.pickerCandidateId
        ? h.person(ui.pickerCandidateId) : null;
      var conflict = selected && conflictFor
        ? conflictFor(selected) : '';
      var confirm = selected && conflict
        ? h.confirmBox('vacate-' + key, conflict,
            confirmLabelFor(selected),
            function () { onPick(selected); }, cancelFocusKey)
        : null;
      if (confirm) picker.appendChild(confirm);
      var actions = el('div', 'editor-actions');
      if (selected && !confirm) {
        actions.appendChild(h.button(confirmLabelFor(selected),
          'btn btn-primary', 'picker-confirm-' + key,
          function () {
            if (conflict) {
              h.askConfirm('vacate-' + key,
                'confirm-vacate-' + key);
              return;
            }
            onPick(selected);
          }));
      }
      actions.appendChild(h.button('Cancel',
        'btn btn-outline-primary', 'picker-cancel-' + key,
        function () {
          ui.picker = '';
          ui.pickerCandidateId = '';
          ui.confirm = '';
          h.setUi(ui);
          h.rerender(cancelFocusKey);
        }));
      picker.appendChild(actions);
      return picker;
    }

    function openPicker(key, focusKey) {
      ui.picker = key;
      ui.pickerCandidateId = '';
      ui.confirm = '';
      h.setUi(ui);
      h.rerender(focusKey);
    }
    function closePicker(focusKey) {
      ui.picker = '';
      ui.pickerCandidateId = '';
      h.setUi(ui);
      h.rerender(focusKey);
    }

    /* ---------- Formation ---------- */
    function renderFormation(election) {
      var screen = el('section', 'editor-screen people-screen');
      screen.appendChild(h.head('Officials',
        'Form the government', '#officials', 'Back'));
      var err = h.errorNode();
      if (err) screen.appendChild(err);
      if (!election || !core.isCabinetElection(election) ||
          !election.countedAt || election.formation) {
        screen.appendChild(el('p', 'empty-note',
          election && election.formation
            ? 'This government has already been formed.'
            : 'This election is not waiting for a government.'));
        screen.appendChild(h.link('See results',
          'mnn/index.html#/election/' +
            encodeURIComponent(election ? election.id : ''),
          'btn btn-outline-primary', 'formation-results'));
        return screen;
      }
      if (!ui.formationDraft ||
          ui.formationElectionId !== election.id) {
        ui.formationDraft = domain.newFormationDraft(
          state, election);
        ui.formationElectionId = election.id;
        ui.formationErrors = [];
        h.setUi(ui);
      }
      var draft = ui.formationDraft;
      var presidentKey = domain.presidentPartyKeyOf(election);
      var leaderTitle = domain.leaderTitleOf(election);

      var intro = el('section', 'card editor-card');
      intro.appendChild(el('p', 'people-detail',
        (election.winnerName || 'The winner') + ' is the ' +
          leaderTitle + '-elect. Choose who governs with them ' +
          'and build the cabinet. The current government stays ' +
          'in office until this government is formed.'));
      screen.appendChild(intro);

      var partiesCard = el('section', 'card editor-card');
      partiesCard.appendChild(el('h2', 'section-title',
        'Governing parties'));
      partiesCard.appendChild(el('p', 'editor-note',
        'Tick any parties or independents joining a coalition. ' +
          'Governing alone is fine too.'));
      var partyList = el('div', 'people-check-list');
      domain.coalitionOptionsFor(state, election)
        .forEach(function (option) {
          var label = el('label', 'people-check');
          var input = el('input');
          input.type = 'checkbox';
          input.value = option.key;
          input.checked = draft.partyKeys.indexOf(option.key) !== -1;
          input.disabled = !h.writes ||
            option.key === presidentKey;
          input.setAttribute('data-focus-key',
            'formation-party-' + option.key);
          input.setAttribute('aria-label', option.label +
            (option.key === presidentKey
              ? ' (always in government)' : ''));
          input.addEventListener('change', function () {
            if (input.checked) {
              if (draft.partyKeys.indexOf(option.key) === -1) {
                draft.partyKeys.push(option.key);
              }
            } else {
              draft.partyKeys = draft.partyKeys.filter(
                function (key) { return key !== option.key; });
            }
            ui.confirm = '';
            h.setUi(ui);
            h.rerender('formation-party-' + option.key);
          });
          label.appendChild(input);
          if (!option.isIndependent && option.colour) {
            label.appendChild(identity.createPartyLogo(
              doc, option.colour, option.logoId, 'small'));
          }
          var copy = el('span', 'people-copy');
          copy.appendChild(el('strong', 'people-name',
            option.label +
              (option.key === presidentKey
                ? ' · ' + leaderTitle + "'s party" : '')));
          if (option.slogan) {
            copy.appendChild(el('span', 'people-sub',
              '"' + option.slogan + '"'));
          }
          if (option.presidentialPolicy) {
            copy.appendChild(el('span', 'people-sub',
              'Presidential Policy: ' +
                option.presidentialPolicy));
          }
          label.appendChild(copy);
          partyList.appendChild(label);
        });
      partiesCard.appendChild(partyList);
      screen.appendChild(partiesCard);

      var cabinetCard = el('section', 'card editor-card');
      cabinetCard.appendChild(el('h2', 'section-title', 'Cabinet'));
      cabinetCard.appendChild(el('p', 'editor-note',
        'Name each portfolio and pick a minister. Any islander ' +
          'can be a minister; someone from outside the ' +
          'coalition is flagged, not blocked. Between ' +
          core.CABINET_MIN_PORTFOLIOS + ' and ' +
          core.CABINET_MAX_PORTFOLIOS + ' portfolios.'));
      var datalist = el('datalist');
      datalist.id = 'portfolioSuggestions-' + election.id;
      (core.PORTFOLIO_SUGGESTIONS || []).forEach(
        function (suggestion) {
          var option = el('option');
          option.value = suggestion;
          datalist.appendChild(option);
        });
      cabinetCard.appendChild(datalist);
      var pickerOrder = domain.cabinetPickerOrder(
        state, election, draft.partyKeys);
      draft.cabinet.forEach(function (entry, index) {
        var row = el('div', 'people-cabinet-row');
        var titleInput = h.textInput(
          'cabinetPortfolio-' + index,
          h.draftValue('formation-title-' + index, entry.title),
          'formation-title-' + index,
          function (value) {
            entry.title = value;
            h.setUi(ui);
          }, 60);
        titleInput.placeholder = 'e.g. Minister for Beaches';
        titleInput.setAttribute('list', datalist.id);
        row.appendChild(h.field('Portfolio ' + (index + 1),
          titleInput));
        var chosenElsewhere = {};
        draft.cabinet.forEach(function (other, otherIndex) {
          if (otherIndex !== index && other.ministerId) {
            chosenElsewhere[other.ministerId] = true;
          }
        });
        var choices = [{ value: '', label: 'Choose a minister' }]
          .concat(pickerOrder.map(function (person) {
            return {
              value: person.id,
              label: h.pickerLabel(person),
              disabled: !!chosenElsewhere[person.id]
            };
          }));
        row.appendChild(h.field('Minister',
          h.select('cabinetMinister-' + index,
            'formation-minister-' + index, choices,
            entry.ministerId, function (value) {
              entry.ministerId = value;
              ui.confirm = '';
              h.setUi(ui);
              h.rerender('formation-minister-' + index);
            })));
        var remove = h.button('Remove',
          'btn btn-outline-primary',
          'formation-remove-' + index, function () {
            draft.cabinet.splice(index, 1);
            ui.confirm = '';
            h.setUi(ui);
            h.rerender('formation-add-portfolio');
          });
        remove.disabled = !h.writes ||
          draft.cabinet.length <= core.CABINET_MIN_PORTFOLIOS;
        remove.setAttribute('aria-label',
          'Remove portfolio ' + (index + 1) +
            (entry.title ? ' (' + entry.title + ')' : ''));
        row.appendChild(remove);
        if (entry.ministerId) {
          var ministerKey = domain.ministerPartyKeyFor(
            state, entry.ministerId);
          if (draft.partyKeys.indexOf(ministerKey) === -1) {
            var minister = h.person(entry.ministerId);
            row.appendChild(el('p', 'editor-note',
              (minister ? h.displayName(minister)
                : 'This minister') +
                ' is outside the coalition.'));
          }
        }
        cabinetCard.appendChild(row);
      });
      var addPortfolio = h.button('Add a portfolio',
        'btn btn-outline-primary', 'formation-add-portfolio',
        function () {
          draft.cabinet.push({ title: '', ministerId: '' });
          ui.confirm = '';
          h.setUi(ui);
          h.rerender('formation-title-' +
            (draft.cabinet.length - 1));
        }, 'plus');
      addPortfolio.disabled = !h.writes ||
        draft.cabinet.length >= core.CABINET_MAX_PORTFOLIOS;
      cabinetCard.appendChild(addPortfolio);
      screen.appendChild(cabinetCard);

      (ui.formationErrors || []).forEach(function (message) {
        screen.appendChild(el('p', 'editor-error', message));
      });

      function attemptForm() {
        draft.cabinet.forEach(function (entry) {
          entry.title = String(entry.title || '').trim();
        });
        var result = domain.formGovernment(
          state, election.id, draft, makeId);
        if (!result.ok) {
          ui.formationErrors = result.errors || [result.error];
          h.setUi(ui);
          h.rerender('formation-form');
          return;
        }
        ui.formationDraft = null;
        ui.formationElectionId = '';
        ui.formationErrors = [];
        ui.error = '';
        h.setUi(ui);
        h.persist('officials-government');
        if (typeof window !== 'undefined' && window.location) {
          window.location.hash = '#officials';
        }
      }
      var conflict = domain.formationMayorConflict(
        state, election, draft);
      var confirm = conflict
        ? h.confirmBox('formation-vacate', conflict.text,
            'Form government', attemptForm, 'formation-form')
        : null;
      if (confirm) screen.appendChild(confirm);
      if (!confirm) {
        var actions = el('div', 'editor-actions');
        actions.appendChild(h.button('Form government',
          'btn btn-primary', 'formation-form', function () {
            draft.cabinet.forEach(function (entry) {
              entry.title = String(entry.title || '').trim();
            });
            if (domain.formationMayorConflict(
                state, election, draft)) {
              h.askConfirm('formation-vacate',
                'confirm-formation-vacate');
              return;
            }
            attemptForm();
          }, 'crown'));
        screen.appendChild(actions);
      }
      return screen;
    }

    if (route.name === 'formation') {
      var formationElection = (state.elections || []).filter(
        function (election) { return election.id === route.id; }
      )[0] || null;
      return renderFormation(formationElection);
    }

    /* ---------- Officials list ---------- */
    var screen = el('section', 'editor-screen people-screen');
    var vacantCount = offices.filter(function (office) {
      return office.vacantReason === 'retired';
    }).length;
    var hasPast = core.buildGovernmentHistory(state).length > 0;
    var title = domain.officialsTitle(
      government, !!options.multiLeadership);
    /* No eyebrow above the officials title (Sean, 2 Jan 2027). */
    var head = h.head('', title, '#home', 'Back');
    head.querySelector('.editor-head-copy').appendChild(
      el('p', 'screen-sub', domain.officialsSummary(
        offices.length, vacantCount, government, hasPast)));
    screen.appendChild(head);
    var err = h.errorNode();
    if (err) screen.appendChild(err);

    /* President-elect governments waiting to form. */
    pendingFormations(state).forEach(function (election) {
      var card = el('section', 'card editor-card people-pending');
      card.appendChild(el('h2', 'section-title',
        'Government to be formed'));
      card.appendChild(el('p', 'people-detail',
        (election.winnerName || 'The winner') + ' is the ' +
          domain.leaderTitleOf(election) + '-elect from ' +
          election.name +
          '. The current government stays in office until ' +
          'the new government is formed.'));
      card.appendChild(h.link('Form the government',
        '#officials/formation/' + encodeURIComponent(election.id),
        'btn btn-primary', 'form-government-' + election.id,
        'crown'));
      screen.appendChild(card);
    });

    function govRoleRow(role, entry) {
      var isPresident = role === 'president';
      var record = isPresident ? government.president : entry;
      var holder = record.holder;
      var roleTitle = isPresident
        ? government.leaderTitle : entry.displayTitle;
      var row = el('div', 'people-role' +
        (holder ? '' : ' is-vacant'));
      row.setAttribute('data-role', role);
      if (!isPresident) {
        row.setAttribute('data-portfolio-id', entry.portfolioId);
      }
      var colour = holder && holder.party
        ? identity.partyColour(holder.party) : '';
      if (holder && colour) row.appendChild(h.band(colour));
      var rowHead = el('div', 'people-role-head');
      rowHead.appendChild(el('strong', 'people-role-title',
        roleTitle));
      if (!isPresident && holder) {
        var governing = government.governingPartyKeys
          .indexOf(holder.partyKey) !== -1;
        rowHead.appendChild(el('span', 'status-chip',
          governing ? 'In government'
            : 'Outside the coalition'));
      }
      var noLeader = isPresident && !holder &&
        record.terms.length === 0;
      rowHead.appendChild(el('span', 'status-chip' +
        (holder ? ' is-active' : ' is-vacant'),
        holder ? 'Active'
          : (noLeader ? 'To be appointed' : 'Vacant')));
      row.appendChild(rowHead);

      var profile = el('div', 'people-profile');
      if (holder && holder.islander) {
        profile.appendChild(h.avatar(holder.islander, 'large',
          colour));
      }
      var copy = el('span', 'people-copy');
      copy.appendChild(el('strong', 'people-name',
        holder
          ? (holder.islander ? h.displayName(holder.islander)
              : holder.holderName)
          : (noLeader
              ? government.leaderTitle + ' to be appointed'
              : 'Vacant')));
      if (holder && holder.party) {
        var partyLine = el('span', 'people-sub people-party');
        if (!holder.party.isIndependent) {
          partyLine.appendChild(identity.createPartyLogo(
            doc, colour, holder.party.logoId, 'small'));
        }
        partyLine.appendChild(el('span', '',
          h.partyName(holder.party, holder.holderName)));
        copy.appendChild(partyLine);
      }
      profile.appendChild(copy);
      row.appendChild(profile);

      var detail = '';
      if (holder) {
        detail = (holder.viaAppointment
          ? domain.appointerSentence(
              domain.appointerForTerm(state, holder)) + ' on ' +
            h.formatDate(holder.startedAt) +
            (holder.transferredFrom
              ? ' after ' + holder.transferredFrom + ' retired'
              : '')
          : holder.viaTransfer
            ? 'Transferred from ' + holder.transferredFrom +
              ' on ' + h.formatDate(holder.startedAt)
            : 'In office since ' + h.formatDate(holder.startedAt)) +
          '.';
        if (isPresident) {
          var own = null;
          government.cabinet.forEach(function (item) {
            if (item.holder &&
                item.holder.holderId === holder.holderId) own = item;
          });
          if (own) {
            detail += ' Also holds ' + own.displayTitle + '.';
          }
        } else if (government.president.holder &&
            government.president.holder.holderId ===
              holder.holderId) {
          detail += ' Also the ' + government.leaderTitle + '.';
        }
        if (!holder.islander) detail += ' No longer an islander.';
      } else if (record.retirement) {
        detail = 'Last held by ' +
          (record.retirement.holderName ||
            (record.lastHolder
              ? record.lastHolder.holderName : '')) +
          ' · Vacant since ' +
          h.formatDate(record.retirement.retiredAt) + '. ' +
          (isPresident
            ? 'Appoint a member of a governing party to fill ' +
              'the role. The cabinet stays in place.'
            : 'Appoint a replacement minister to fill the ' +
              'portfolio.');
      } else if (noLeader) {
        detail = 'This government needs a ' +
          government.leaderTitle +
          '. Appoint a member of a governing party. The ' +
          'cabinet stays in place.';
      } else {
        detail = isPresident
          ? 'No holder yet.'
          : 'This portfolio is vacant. Appoint a minister ' +
            'to fill it.';
      }
      row.appendChild(el('p', 'people-detail', detail));

      var key = 'gov-' + role + '-' +
        (isPresident ? 'president' : entry.portfolioId);
      var candidates = core.governmentTransferCandidates(
        state, government, role,
        isPresident ? null : entry.portfolioId);
      var independent = holder && holder.party &&
        holder.party.isIndependent;

      var retireConfirm = holder
        ? h.confirmBox('retire-' + key,
            isPresident
              ? 'Retire ' + holder.holderName + ' as ' +
                government.leaderTitle + '? The role will be ' +
                'vacant until you appoint a member of a ' +
                'governing party. The cabinet stays in place ' +
                'and the government stays in office. This ' +
                'cannot be undone.'
              : 'Retire ' + holder.holderName + ' from ' +
                entry.displayTitle + '? The portfolio will be ' +
                'vacant until you appoint a replacement ' +
                'minister. ' +
                (government.president.holder &&
                    government.president.holder.holderId ===
                      holder.holderId
                  ? holder.holderName + ' will stay on as ' +
                    government.leaderTitle + '. ' : '') +
                'This cannot be undone.',
            'Retire ' + holder.holderName,
            function () {
              h.act(domain.retireGovernmentRole(state, role,
                isPresident ? null : entry.portfolioId, makeId),
                'gov-actions-' + key);
            }, 'retire-btn-' + key)
        : null;
      if (retireConfirm) {
        row.appendChild(retireConfirm);
        return row;
      }

      if (ui.renamePortfolioId &&
          !isPresident &&
          ui.renamePortfolioId === entry.portfolioId) {
        var renameInput = h.textInput(
          'govPortfolioRename-' + entry.portfolioId,
          h.draftValue('rename-portfolio-' + entry.portfolioId,
            entry.displayTitle),
          'rename-portfolio-' + entry.portfolioId,
          function () {}, 60);
        renameInput.placeholder = entry.announcedTitle;
        row.appendChild(h.field('Portfolio name', renameInput,
          'Clear this to use the announced name, ' +
            entry.announcedTitle +
            '. The result report keeps the announced name.'));
        if (ui.renameError) {
          row.appendChild(el('p', 'editor-error', ui.renameError));
        }
        var renameActions = el('div', 'editor-actions');
        renameActions.appendChild(h.button('Save',
          'btn btn-primary', 'rename-portfolio-save', function () {
            var result = domain.savePortfolioRename(state,
              entry.portfolioId,
              h.draftValue('rename-portfolio-' + entry.portfolioId,
                entry.displayTitle));
            if (result.error) {
              ui.renameError = result.error;
              h.setUi(ui);
              h.rerender('rename-portfolio-' + entry.portfolioId);
              return;
            }
            ui.renamePortfolioId = '';
            ui.renameError = '';
            h.setUi(ui);
            h.persist('rename-btn-' + key);
          }));
        renameActions.appendChild(h.button('Cancel',
          'btn btn-outline-primary', 'rename-portfolio-cancel',
          function () {
            ui.renamePortfolioId = '';
            ui.renameError = '';
            h.setUi(ui);
            h.rerender('rename-btn-' + key);
          }));
        row.appendChild(renameActions);
        return row;
      }

      var actions = el('div', 'editor-actions people-actions');
      actions.setAttribute('data-focus-key', 'gov-actions-' + key);
      if (!isPresident) {
        actions.appendChild(h.button('Rename',
          'btn btn-outline-primary', 'rename-btn-' + key,
          function () {
            ui.renamePortfolioId = entry.portfolioId;
            ui.renameError = '';
            ui.picker = '';
            ui.confirm = '';
            h.setUi(ui);
            h.rerender('rename-portfolio-' + entry.portfolioId);
          }));
      }
      if (holder && isPresident) {
        var transferBtn = h.button('Transfer',
          'btn btn-outline-primary', 'transfer-btn-' + key,
          function () {
            openPicker(key, 'picker-cancel-' + key);
          });
        transferBtn.disabled = !h.writes ||
          candidates.length === 0;
        transferBtn.setAttribute('aria-label',
          'Transfer the ' + roleTitle +
            ' role to another party member');
        actions.appendChild(transferBtn);
      }
      if (holder) {
        var retireBtn = h.button('Retire',
          'btn btn-outline-primary', 'retire-btn-' + key,
          function () {
            h.askConfirm('retire-' + key,
              'confirm-retire-' + key);
          });
        retireBtn.setAttribute('aria-label',
          'Retire ' + holder.holderName + ' from the ' +
            roleTitle + ' role');
        actions.appendChild(retireBtn);
      } else {
        var appointBtn = h.button(
          isPresident
            ? 'Appoint a ' + government.leaderTitle
            : 'Appoint a minister',
          'btn btn-primary', 'appoint-btn-' + key,
          function () {
            openPicker(key, 'picker-cancel-' + key);
          });
        appointBtn.disabled = !h.writes ||
          candidates.length === 0;
        actions.appendChild(appointBtn);
      }
      row.appendChild(actions);
      if (holder && isPresident && candidates.length === 0) {
        row.appendChild(el('p', 'editor-note', independent
          ? 'An independent has no party to transfer within.'
          : 'No other members in this party can take this ' +
            'role. Members who already hold a portfolio ' +
            'cannot hold it as well.'));
      }
      if (!holder && candidates.length === 0) {
        row.appendChild(el('p', 'editor-note', isPresident
          ? 'No member of a governing party can be appointed. ' +
            'Dissolve the government or run a new President ' +
            'and government election to fill the role.'
          : 'No islander can be appointed to this portfolio ' +
            'right now.'));
      }
      if (ui.picker === key) {
        row.appendChild(candidatePicker(key,
          holder
            ? 'Transfer the ' + roleTitle + ' role to:'
            : domain.appointerSentence(
                domain.currentAppointer(state)) + '. ' +
              (isPresident
                ? 'Appoint a member of a governing party as ' +
                  government.leaderTitle + ':'
                : 'Appoint a minister for ' +
                  entry.displayTitle + ':'),
          candidates,
          function (candidate) {
            var partyKey = domain.governmentCandidatePartyKey(
              state, government, role,
              isPresident ? null : entry.portfolioId,
              candidate.id);
            var snapshot = null;
            government.governingParties.forEach(function (party) {
              if (party.key === partyKey) snapshot = party;
            });
            if (!snapshot) {
              snapshot = domain.governingSnapshotFor(
                state, partyKey, government.election);
            }
            return h.identityMeta(candidate,
              h.partyName(snapshot, h.displayName(candidate))) +
              (government.governingPartyKeys.indexOf(partyKey) ===
                  -1
                ? ' · Outside the coalition' : '');
          },
          function (candidate) {
            return (holder ? 'Transfer to ' : 'Appoint ') +
              candidate.name;
          },
          function (candidate) {
            return domain.governmentRoleMayorConflict(state,
              candidate.id, candidate.name,
              isPresident
                ? 'the ' + government.leaderTitle + ' role'
                : 'the ' + entry.displayTitle + ' portfolio');
          },
          function (candidate) {
            ui.picker = '';
            ui.pickerCandidateId = '';
            h.setUi(ui);
            h.act(domain.transferGovernmentRole(state, role,
              isPresident ? null : entry.portfolioId,
              candidate.id, makeId), 'gov-actions-' + key);
          },
          holder ? 'transfer-btn-' + key
            : 'appoint-btn-' + key));
      }
      return row;
    }


    /* ---------- Adaptive chamber ---------- */
    var chamber = domain.chamberModel
      ? domain.chamberModel(state) : null;
    function seatKey(kind, id) { return kind + ':' + id; }
    var chamberAnchors = {};
    function storyForTerm(termId) {
      if (!termId || !domain.appointmentStories) return null;
      return domain.appointmentStories(state).filter(
        function (story) { return story.termId === termId; })[0] ||
        null;
    }
    function chamberSeat(config) {
      var btn = el('button', 'chamber-seat' +
        (config.president ? ' is-president' : '') +
        (config.vacant ? ' is-vacant' : '') +
        (ui.chamberSeat === config.key ? ' is-selected' : ''));
      btn.type = 'button';
      btn.setAttribute('data-focus-key', 'chamber-seat-' + config.key);
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-expanded',
        String(ui.chamberSeat === config.key));
      btn.setAttribute('aria-label', config.aria);
      if (config.colour) {
        btn.style.setProperty('--seat-colour', config.colour);
      }
      if (config.pos) {
        chamberAnchors[config.key] = config.pos;
        btn.style.setProperty('--seat-x', config.pos.wide.x + '%');
        btn.style.setProperty('--seat-y', config.pos.wide.y + '%');
        btn.style.setProperty('--seat-x-narrow',
          config.pos.narrow.x + '%');
        btn.style.setProperty('--seat-y-narrow',
          config.pos.narrow.y + '%');
      }
      var face = el('span', 'chamber-face');
      if (config.person) {
        face.appendChild(h.avatar(config.person,
          config.president ? 'large' : 'regular',
          config.colour));
      } else {
        face.appendChild(el('span', 'chamber-vacant-mark',
          config.vacant ? '+' : '?'));
      }
      if (config.party && !config.party.isIndependent &&
          config.party.logoId !== null &&
          config.party.logoId !== undefined) {
        var badge = el('span', 'chamber-party-badge');
        badge.appendChild(identity.createPartyLogo(doc,
          config.colour, config.party.logoId, 'small'));
        face.appendChild(badge);
      }
      btn.appendChild(face);
      var label = el('span', 'chamber-seat-label');
      label.appendChild(el('strong', 'chamber-seat-name',
        config.name));
      label.appendChild(el('span', 'chamber-seat-role',
        config.role));
      if (config.note) {
        label.appendChild(el('span', 'chamber-seat-note',
          config.note));
      }
      btn.appendChild(label);
      btn.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleChamberPopup(config, btn);
      });
      return btn;
    }
    function govSeatConfig(role, entry, pos) {
      var record = role === 'president'
        ? government.president : entry;
      var holder = record.holder;
      var title = role === 'president'
        ? government.leaderTitle : entry.displayTitle;
      var colour = holder && holder.party
        ? identity.partyColour(holder.party) : '';
      return {
        key: seatKey(role, role === 'president'
          ? 'president' : entry.portfolioId),
        president: role === 'president',
        vacant: !holder,
        person: holder ? holder.islander : null,
        party: holder ? holder.party : null,
        colour: colour,
        name: holder ? holder.holderName : 'Vacant',
        role: title, pos: pos,
        aria: holder
          ? holder.holderName + ', ' + title + ', ' +
            h.partyName(holder.party, holder.holderName)
          : 'Vacant ' + title + ' seat. Select to appoint.'
      };
    }
    function officeSeatConfig(office, bench) {
      var holder = office.holder;
      var name = holder ? holder.winnerName : 'Vacant';
      var party = holder
        ? (holder.party || (holder.election
            ? core.winningPartyOf(holder.election) : null)) : null;
      var colour = bench === 'judicial' ? ''
        : (party ? identity.partyColour(party) : '');
      return {
        key: seatKey('office', office.titleKey),
        vacant: !holder,
        person: holder ? holder.islander : null,
        party: party, colour: colour,
        name: name, role: office.displayTitle,
        note: holder && holder.appointed &&
            domain.appointerForTerm
          ? domain.appointerSentence(
              domain.appointerForTerm(state, holder)) : '',
        aria: holder
          ? name + ', ' + office.displayTitle + ', ' +
            h.partyName(party, name)
          : 'Vacant ' + office.displayTitle +
            ' seat. Select to appoint.'
      };
    }
    function chamberDetail() {
      if (!ui.chamberSeat) return null;
      var parts = ui.chamberSeat.split(':');
      var kind = parts[0];
      var id = parts.slice(1).join(':');
      var panel = el('section', 'chamber-detail chamber-popup');
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-live', 'polite');
      var title = '', name = '', meta = '', detail = '';
      var person = null, colour = '', holder = null;
      var story = null;
      var actions = el('div', 'editor-actions people-actions');
      var extra = null;
      function addStoryLink(termId) {
        story = storyForTerm(termId);
        if (story) {
          actions.appendChild(h.link('View appointment story',
            'mnn/index.html#/appointment/' +
              encodeURIComponent(story.id),
            'btn btn-outline-primary', 'chamber-story'));
        }
      }
      if (kind === 'president-elect' && chamber &&
          chamber.presidentElect) {
        var elect = chamber.presidentElect;
        title = domain.leaderTitleOf(elect) + '-elect';
        name = elect.winnerName || 'Winner';
        person = h.person(elect.winnerId);
        var electParty = core.winningPartyOf(elect);
        colour = electParty ? identity.partyColour(electParty) : '';
        meta = h.partyLabel(electParty, name);
        detail = domain.appointerSentence(chamber.appointer) +
          ' until the government is formed.';
        actions.appendChild(h.link('Form the government',
          '#officials/formation/' + encodeURIComponent(elect.id),
          'btn btn-primary', 'chamber-elect-form', 'crown'));
      } else       if ((kind === 'president' || kind === 'portfolio') &&
          government) {
        var entry = null;
        if (kind === 'portfolio') {
          government.cabinet.forEach(function (item) {
            if (item.portfolioId === id) entry = item;
          });
          if (!entry) return null;
        }
        var record = kind === 'president'
          ? government.president : entry;
        holder = record.holder;
        title = kind === 'president'
          ? government.leaderTitle : entry.displayTitle;
        name = holder ? holder.holderName : 'Vacant';
        person = holder ? holder.islander : null;
        colour = holder && holder.party
          ? identity.partyColour(holder.party) : '';
        meta = holder
          ? h.identityMeta(person,
              h.partyName(holder.party, name)) : title;
        if (holder && holder.viaAppointment) {
          detail = domain.appointerSentence(
            domain.appointerForTerm(state, holder)) +
            ' on ' + h.formatDate(holder.startedAt) + '.';
        } else if (holder) {
          detail = 'In office since ' +
            h.formatDate(holder.startedAt) + '.';
        } else {
          detail = 'This seat is vacant. ' +
            domain.appointerSentence(chamber.appointer) +
            ' will make the appointment.';
        }
        var key = 'chamber-gov-' + kind + '-' + id;
        var candidates = core.governmentTransferCandidates(
          state, government, kind,
          kind === 'portfolio' ? id : null);
        var retireConfirm = holder ? h.confirmBox(
          'chamber-retire-' + key,
          'Retire ' + name + ' as ' + title +
            '? This cannot be undone.',
          'Retire ' + name, function () {
            h.act(domain.retireGovernmentRole(state, kind,
              kind === 'portfolio' ? id : null, makeId),
              'chamber-seat-' + ui.chamberSeat);
          }, 'chamber-retire-btn') : null;
        var dissolveConfirm = kind === 'president'
          ? h.confirmBox('chamber-dissolve',
              'Dissolve this government early? The ' +
                government.leaderTitle +
                ' and every minister will leave office. ' +
                'This cannot be undone.',
              'Dissolve government', function () {
                h.act(domain.dissolveGovernment(state, makeId),
                  'officials-government');
              }, 'chamber-dissolve-btn') : null;
        if (retireConfirm) extra = retireConfirm;
        else if (dissolveConfirm) extra = dissolveConfirm;
        else if (ui.chamberRename === ui.chamberSeat &&
            kind === 'portfolio') {
          var renameWrap = el('div', 'chamber-rename');
          var renameInput = h.textInput('chamberPortfolioRename',
            h.draftValue('chamber-rename', entry.displayTitle),
            'chamber-rename', function () {}, 60);
          renameWrap.appendChild(h.field('Portfolio name',
            renameInput));
          var renameActions = el('div', 'editor-actions');
          renameActions.appendChild(h.button('Save',
            'btn btn-primary', 'chamber-rename-save',
            function () {
              var result = domain.savePortfolioRename(state, id,
                h.draftValue('chamber-rename',
                  entry.displayTitle));
              if (result.error) {
                ui.error = result.error; h.setUi(ui);
                h.rerender('chamber-rename'); return;
              }
              ui.chamberRename = ''; ui.error = '';
              h.setUi(ui);
              h.persist('chamber-seat-' + ui.chamberSeat);
            }));
          renameActions.appendChild(h.button('Cancel',
            'btn btn-outline-primary', 'chamber-rename-cancel',
            function () {
              ui.chamberRename = ''; h.setUi(ui);
              h.rerender('chamber-rename-btn');
            }));
          renameWrap.appendChild(renameActions);
          extra = renameWrap;
        } else {
          if (kind === 'portfolio') {
            actions.appendChild(h.button('Rename',
              'btn btn-outline-primary', 'chamber-rename-btn',
              function () {
                ui.chamberRename = ui.chamberSeat;
                h.setUi(ui); h.rerender('chamber-rename');
              }));
          }
          var pickBtn = h.button(holder
            ? 'Transfer' : 'Appoint',
            holder ? 'btn btn-outline-primary' : 'btn btn-primary',
            'chamber-pick-btn', function () {
              openPicker(key, 'picker-cancel-' + key);
            });
          pickBtn.disabled = !h.writes || !candidates.length;
          actions.appendChild(pickBtn);
          if (holder) {
            actions.appendChild(h.button('Retire',
              'btn btn-outline-primary', 'chamber-retire-btn',
              function () {
                h.askConfirm('chamber-retire-' + key,
                  'confirm-chamber-retire-' + key);
              }));
          }
          if (kind === 'president') {
            actions.appendChild(h.button('Dissolve government',
              'btn btn-danger', 'chamber-dissolve-btn',
              function () {
                h.askConfirm('chamber-dissolve',
                  'confirm-chamber-dissolve');
              }));
          }
          addStoryLink(holder ? holder.termId : '');
          if (ui.picker === key) {
            extra = candidatePicker(key,
              (holder ? 'Transfer ' + title + ' to:'
                : domain.appointerSentence(chamber.appointer) +
                  '. Appoint ' + title + ':'),
              candidates,
              function (candidate) { return h.pickerLabel(candidate); },
              function (candidate) {
                return (holder ? 'Transfer to ' : 'Appoint ') +
                  candidate.name;
              },
              function (candidate) {
                return domain.governmentRoleMayorConflict(state,
                  candidate.id, candidate.name,
                  'the ' + title + ' role');
              },
              function (candidate) {
                ui.picker = ''; ui.pickerCandidateId = '';
                h.setUi(ui);
                h.act(domain.transferGovernmentRole(state, kind,
                  kind === 'portfolio' ? id : null,
                  candidate.id, makeId),
                  'chamber-seat-' + ui.chamberSeat);
              }, 'chamber-pick-btn');
          }
        }
      } else if (kind === 'office') {
        var office = offices.filter(function (entry) {
          return entry.titleKey === id;
        })[0];
        if (!office) return null;
        holder = office.holder;
        title = office.displayTitle;
        name = holder ? holder.winnerName : 'Vacant';
        person = holder ? holder.islander : null;
        var party = holder
          ? (holder.party || (holder.election
              ? core.winningPartyOf(holder.election) : null))
          : null;
        colour = domain.officeBenchKind(office) === 'judicial'
          ? '' : (party ? identity.partyColour(party) : '');
        meta = holder
          ? h.identityMeta(person, h.partyName(party, name))
          : title;
        if (holder && holder.appointed) {
          detail = domain.appointerSentence(
            domain.appointerForTerm(state, holder)) +
            ' on ' + h.formatDate(holder.startedAt) + '.';
        } else if (holder) {
          detail = 'In office since ' +
            h.formatDate(holder.startedAt) + '.';
        } else {
          detail = 'This seat is vacant. ' +
            domain.appointerSentence(chamber.appointer) +
            ' will make the appointment.';
        }
        var officeKey = 'chamber-office-' + id;
        var retireOffice = holder ? h.confirmBox(
          'chamber-retire-' + officeKey,
          'Retire ' + name + ' as ' + title +
            '? This cannot be undone.',
          'Retire ' + name, function () {
            h.act(domain.retireOccupier(state, id),
              'chamber-seat-' + ui.chamberSeat);
          }, 'chamber-retire-btn') : null;
        var endOffice = !holder ? h.confirmBox(
          'chamber-end-' + officeKey,
          'End the ' + title + ' role? This permanently ' +
            'deletes this office. History stays. ' +
            'This cannot be undone.',
          'End role', function () {
            ui.chamberSeat = ''; h.setUi(ui);
            h.act(domain.endRole(state, id),
              'officials-government');
          }, 'chamber-end-btn') : null;
        if (retireOffice) extra = retireOffice;
        else if (endOffice) extra = endOffice;
        else if (ui.chamberRename === ui.chamberSeat) {
          var officeRenameWrap = el('div', 'chamber-rename');
          var officeRenameInput = h.textInput('chamberOfficeRename',
            h.draftValue('chamber-rename', office.displayTitle),
            'chamber-rename', function () {}, 60);
          officeRenameWrap.appendChild(h.field('Office name',
            officeRenameInput));
          var officeRenameActions = el('div', 'editor-actions');
          officeRenameActions.appendChild(h.button('Save',
            'btn btn-primary', 'chamber-rename-save',
            function () {
              var result = domain.saveOfficeRename(state, id,
                h.draftValue('chamber-rename',
                  office.displayTitle));
              if (result.error) {
                ui.error = result.error; h.setUi(ui);
                h.rerender('chamber-rename'); return;
              }
              ui.chamberRename = ''; ui.error = '';
              h.setUi(ui);
              h.persist('chamber-seat-' + ui.chamberSeat);
            }));
          officeRenameActions.appendChild(h.button('Cancel',
            'btn btn-outline-primary', 'chamber-rename-cancel',
            function () {
              ui.chamberRename = ''; h.setUi(ui);
              h.rerender('chamber-rename-btn');
            }));
          officeRenameWrap.appendChild(officeRenameActions);
          extra = officeRenameWrap;
        } else {
          actions.appendChild(h.button('Rename',
            'btn btn-outline-primary', 'chamber-rename-btn',
            function () {
              ui.chamberRename = ui.chamberSeat;
              h.setUi(ui); h.rerender('chamber-rename');
            }));
          if (holder) {
            var transferBtn = h.button('Transfer',
              'btn btn-outline-primary', 'chamber-pick-btn',
              function () {
                openPicker(officeKey,
                  'picker-cancel-' + officeKey);
              });
            transferBtn.disabled = !h.writes ||
              !(office.transferCandidates || []).length;
            actions.appendChild(transferBtn);
            actions.appendChild(h.button('Retire',
              'btn btn-outline-primary', 'chamber-retire-btn',
              function () {
                h.askConfirm('chamber-retire-' + officeKey,
                  'confirm-chamber-retire-' + officeKey);
              }));
          } else {
            actions.appendChild(h.button('Appoint',
              'btn btn-primary', 'chamber-appoint-btn',
              function () {
                ui.appointOpen = true;
                ui.appointTitle = office.displayTitle;
                ui.appointError = ''; ui.confirm = '';
                h.setUi(ui); h.rerender('appoint-person');
              }));
            actions.appendChild(h.button('End role',
              'btn btn-danger', 'chamber-end-btn', function () {
                h.askConfirm('chamber-end-' + officeKey,
                  'confirm-chamber-end-' + officeKey);
              }));
          }
          addStoryLink(holder ? holder.termId : '');
          if (ui.picker === officeKey && holder) {
            extra = candidatePicker(officeKey,
              (office.appointed
                ? domain.appointerSentence(chamber.appointer) +
                  '. Transfer ' + title + ' to:'
                : 'Transfer ' + title + ' to:'),
              office.transferCandidates || [],
              function (candidate) { return h.pickerLabel(candidate); },
              function (candidate) {
                return 'Transfer to ' + candidate.name;
              },
              function (candidate) {
                return id === 'mayor'
                  ? domain.mayorWinConsequence(state,
                      candidate.id, candidate.name) : '';
              },
              function (candidate) {
                ui.picker = ''; ui.pickerCandidateId = '';
                h.setUi(ui);
                h.act(domain.transferOffice(state, id,
                  candidate.id, makeId),
                  'chamber-seat-' + ui.chamberSeat);
              }, 'chamber-pick-btn');
          }
        }
      } else {
        return null;
      }
      var head = el('div', 'chamber-detail-head');
      if (person) head.appendChild(h.avatar(person, 'large', colour));
      var copy = el('span', 'people-copy');
      copy.appendChild(el('span', 'eyebrow', title));
      copy.appendChild(el('strong', 'chamber-detail-name', name));
      if (meta) copy.appendChild(el('span', 'people-sub', meta));
      if (detail) {
        copy.appendChild(el('span', 'people-detail', detail));
      }
      head.appendChild(copy);
      var closeKey = ui.chamberSeat;
      head.appendChild(h.actionButton('Close',
        'btn btn-outline-primary chamber-popup-close',
        'chamber-popup-close', function () {
          closeChamberPopup(closeKey);
        }));
      panel.appendChild(head);
      if (extra) panel.appendChild(extra);
      else if (actions.childNodes.length) panel.appendChild(actions);
      return panel;
    }
    function positionChamberPopup(detail, pos) {
      var above = pos.wide.y >= 50;
      detail.classList.add(above ? 'is-above' : 'is-below');
      detail.style.left = 'clamp(152px, ' + pos.wide.x +
        '%, calc(100% - 152px))';
      detail.style.top = 'calc(' + pos.wide.y + '% ' +
        (above ? '- 72px)' : '+ 72px)');
      detail.style.setProperty('--popup-x-narrow',
        'clamp(142px, ' + pos.narrow.x +
        '%, calc(100% - 142px))');
      detail.style.setProperty('--popup-y-narrow',
        'calc(' + pos.narrow.y + '% ' +
        (pos.narrow.y >= 50 ? '- 62px)' : '+ 62px)'));
      if (pos.narrow.y >= 50) {
        detail.classList.add('is-above-narrow');
      }
    }
    function placeChamberPopup(arc) {
      if (!ui.chamberSeat) return;
      var pos = chamberAnchors[ui.chamberSeat];
      if (!pos) return;
      var detail = chamberDetail();
      if (!detail) return;
      positionChamberPopup(detail, pos);
      arc.appendChild(detail);
    }
    /* Opening, switching and closing a seat popup is a local
       DOM toggle only. A full rerender rebuilds the page,
       collapses its height, reloads the chamber photo and
       avatars, then scroll-restores, which reads as a page
       glitch on every profile-pic press. Actions inside the
       popup that change state still rerender, and the popup
       state in ui reopens it in place. */
    function syncChamberSeats(card, openBtn) {
      if (!card) return;
      Array.prototype.forEach.call(
        card.querySelectorAll('.chamber-seat'),
        function (seat) {
          var open = seat === openBtn;
          seat.classList.toggle('is-selected', open);
          seat.setAttribute('aria-expanded', String(open));
        });
      Array.prototype.forEach.call(
        card.querySelectorAll('.chamber-popup'),
        function (popup) { popup.remove(); });
    }
    function closeChamberPopup(focusKey) {
      ui.chamberSeat = '';
      ui.picker = ''; ui.confirm = ''; ui.chamberRename = '';
      h.setUi(ui);
      syncChamberSeats(
        doc.querySelector('.chamber-card'), null);
      if (focusKey) {
        var seat = doc.querySelector(
          '[data-focus-key="chamber-seat-' + focusKey + '"]');
        if (seat) seat.focus({ preventScroll: true });
      }
    }
    function toggleChamberPopup(config, btn) {
      var opening = ui.chamberSeat !== config.key;
      ui.chamberSeat = opening ? config.key : '';
      ui.picker = ''; ui.confirm = ''; ui.chamberRename = '';
      h.setUi(ui);
      var card = btn.closest ? btn.closest('.chamber-card')
        : null;
      syncChamberSeats(card, opening ? btn : null);
      if (!opening) return;
      var detail = chamberDetail();
      if (!detail) return;
      if (config.pos) {
        positionChamberPopup(detail, config.pos);
        var arc = btn.closest
          ? btn.closest('.chamber-arc') : null;
        if (arc) arc.appendChild(detail);
      } else {
        detail.classList.add('is-bench');
        btn.parentNode.appendChild(detail);
      }
    }
    function renderChamber() {
      if (!chamber) return null;
      var section = el('section', 'card editor-card chamber-card');
      section.setAttribute('aria-label', 'Government chamber');
      section.setAttribute('data-focus-key', 'officials-chamber');
      var head = el('div', 'chamber-head');
      head.appendChild(el('h2', 'section-title', 'The chamber'));
      head.appendChild(el('span', 'chamber-context',
        government
          ? chamber.appointer.label + ' \u00b7 Cabinet of ' +
            chamber.cabinet.length +
            (chamber.cabinet.length === 1
              ? ' portfolio' : ' portfolios')
          : chamber.presidentElect
            ? 'Government to be formed'
            : 'No government yet'));
      section.appendChild(head);
      if (government) {
        var arc = el('div', 'chamber-arc is-' +
          chamber.cabinetArc);
        arc.setAttribute('data-cabinet-count',
          String(chamber.cabinet.length));
        var widePos = domain.chamberSeatPositions(
          chamber.cabinet.length, false);
        var narrowPos = domain.chamberSeatPositions(
          chamber.cabinet.length, true);
        chamber.cabinet.forEach(function (entry, index) {
          arc.appendChild(chamberSeat(govSeatConfig(
            'portfolio', entry, {
              wide: widePos.seats[index],
              narrow: narrowPos.seats[index]
            })));
        });
        arc.appendChild(chamberSeat(govSeatConfig(
          'president', null, {
            wide: widePos.president,
            narrow: narrowPos.president
          })));
        placeChamberPopup(arc);
        section.appendChild(arc);
      } else if (chamber.presidentElect) {
        var elect = chamber.presidentElect;
        var electArc = el('div', 'chamber-arc is-elect');
        var electPerson = h.person(elect.winnerId);
        var electParty = core.winningPartyOf(elect);
        electArc.appendChild(chamberSeat({
          key: 'president-elect:' + elect.id,
          president: true, vacant: false,
          person: electPerson, party: electParty,
          colour: electParty ? identity.partyColour(electParty) : '',
          name: elect.winnerName || 'President-elect',
          role: domain.leaderTitleOf(elect) + '-elect',
          pos: { wide: { x: 50, y: 52 },
            narrow: { x: 50, y: 52 } },
          aria: (elect.winnerName || 'Winner') + ', ' +
            domain.leaderTitleOf(elect) + '-elect'
        }));
        placeChamberPopup(electArc);
        section.appendChild(electArc);
        var electActions = el('div', 'editor-actions');
        electActions.appendChild(h.link('Form the government',
          '#officials/formation/' + encodeURIComponent(elect.id),
          'btn btn-primary', 'chamber-form-government', 'crown'));
        section.appendChild(electActions);
      } else {
        section.appendChild(h.emptyNote(
          'No government or President-elect yet. Offices ' +
          'that exist still sit below.'));
      }
      var benchLabels = [
        ['mayor', 'Local government'],
        ['opposition', 'Opposition'],
        ['judicial', 'Judicial'],
        ['elected', 'Other elected offices'],
        ['appointed', 'Appointed offices']
      ];
      var benchesWrap = el('div', 'chamber-benches');
      benchLabels.forEach(function (pair) {
        var bench = chamber.benches[pair[0]] || [];
        if (!bench.length) return;
        var wrap = el('div', 'chamber-bench is-' + pair[0]);
        wrap.appendChild(el('h3', 'people-subtitle', pair[1]));
        var seats = el('div', 'chamber-bench-seats');
        bench.forEach(function (office) {
          var config = officeSeatConfig(office, pair[0]);
          var seatWrap = el('span', 'chamber-bench-seat-wrap');
          seatWrap.appendChild(chamberSeat(config));
          if (ui.chamberSeat === config.key) {
            var benchDetail = chamberDetail();
            if (benchDetail) {
              benchDetail.classList.add('is-bench');
              seatWrap.appendChild(benchDetail);
            }
          }
          seats.appendChild(seatWrap);
        });
        wrap.appendChild(seats);
        benchesWrap.appendChild(wrap);
      });
      if (benchesWrap.childNodes.length) {
        section.appendChild(benchesWrap);
      }
      var credit = el('p', 'chamber-credit');
      credit.appendChild(doc.createTextNode(
        'Chamber photo: Jan van der Wolf on '));
      var creditLink = el('a', '', 'Pexels');
      creditLink.href = 'https://www.pexels.com/photo/' +
        'interior-of-house-of-representatives-of-the-netherlands-14501973/';
      credit.appendChild(creditLink);
      credit.appendChild(doc.createTextNode('.'));
      section.appendChild(credit);
      section.addEventListener('click', function (event) {
        if (!ui.chamberSeat) return;
        /* A popup action that rerendered detaches its target;
           that stale bubble must not close the reopened popup. */
        if (event.target.isConnected === false) return;
        if (event.target.closest &&
            event.target.closest('.chamber-seat, .chamber-popup')) {
          return;
        }
        closeChamberPopup('');
      });
      section.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || !ui.chamberSeat) return;
        closeChamberPopup(ui.chamberSeat);
      });
      return section;
    }


    var chamberNode = renderChamber();
    if (chamberNode) screen.appendChild(chamberNode);

    /* Current government */
    var govSection = el('section', 'card editor-card');
    govSection.setAttribute('aria-label', 'Current government');
    govSection.setAttribute('data-focus-key',
      'officials-government');
    govSection.classList.add('people-government');
    var govTitle = el('h2', 'section-title',
      'Current government');
    if (!government) {
      govSection.appendChild(govTitle);
      var past = core.buildGovernmentHistory(state);
      govSection.appendChild(h.emptyNote(past.length
        ? 'No government is in office. The last government ' +
          'ended on ' + h.formatDate(past[0].endAt) +
          '. Run a President and government election to form ' +
          'a new one.'
        : 'No government yet. Run a President and government ' +
          'election and the government will appear here.'));
    } else {
      var leadParty = government.president.holder
        ? government.president.holder.party
        : government.governingParties[0];
      if (leadParty) {
        var govBand = h.band(identity.partyColour(leadParty));
        govBand.classList.add('people-government-band');
        govSection.appendChild(govBand);
      }
      govSection.appendChild(govTitle);
      var govHead = el('div', 'people-role-head');
      govHead.appendChild(el('strong', 'people-role-title',
        domain.governingPartyNames(state, government)
          .join(', ') +
          (government.isCoalition ? ' coalition' : '')));
      govHead.appendChild(el('span', 'status-chip' +
        (government.president.holder
          ? ' is-active' : ' is-vacant'),
        government.president.holder
          ? 'In office'
          : (government.president.terms.length === 0
              ? 'In office · Leader to be appointed'
              : government.leaderTitle + ' vacant')));
      govSection.appendChild(govHead);
      govSection.appendChild(el('p', 'people-detail',
        'Cabinet of ' + government.cabinet.length +
          (government.cabinet.length === 1
            ? ' portfolio' : ' portfolios') +
          (government.vacantPortfolios > 0
            ? ' · ' + government.vacantPortfolios + ' vacant'
            : '') +
          ' · Formed ' + h.formatDate(government.formedAt) +
          ' · ' + government.electionName));
      govSection.appendChild(govRoleRow('president', null));
      govSection.appendChild(el('h3', 'people-subtitle',
        'Cabinet'));
      var cabinetGrid = el('div', 'people-cabinet-grid');
      government.cabinet.forEach(function (entry) {
        cabinetGrid.appendChild(govRoleRow('portfolio', entry));
      });
      govSection.appendChild(cabinetGrid);
      var dissolveConfirm = h.confirmBox('dissolve-government',
        'Dissolve this government early? The ' +
          government.leaderTitle +
          ' and every minister will leave office, and the ' +
          'government will end. Its history will stay. You can ' +
          'run a new President and government election ' +
          'whenever you like. This cannot be undone.',
        'Dissolve government',
        function () {
          h.act(domain.dissolveGovernment(state, makeId),
            'officials-government');
        }, 'dissolve-btn');
      if (dissolveConfirm) {
        govSection.appendChild(dissolveConfirm);
      } else {
        var dissolveActions = el('div', 'editor-actions');
        dissolveActions.appendChild(h.button(
          'Dissolve government', 'btn btn-danger', 'dissolve-btn',
          function () {
            h.askConfirm('dissolve-government',
              'confirm-dissolve-government');
          }));
        govSection.appendChild(dissolveActions);
      }
    }
    screen.appendChild(govSection);

    /* Single offices */
    if (!offices.length) {
      var emptyOffices = el('section', 'card editor-card');
      emptyOffices.appendChild(el('h2', 'section-title',
        'Offices'));
      emptyOffices.appendChild(h.emptyNote(government
        ? 'No single offices yet. Single offices appear here ' +
          'once a single-office election has a winner title, ' +
          'or once you appoint an official.'
        : 'No single offices yet. Single offices appear here ' +
          'once an election has a winner title, or once you ' +
          'appoint an official.'));
      screen.appendChild(emptyOffices);
    } else {
      var officesSection = el('section', 'people-offices');
      officesSection.appendChild(el('h2', 'section-title',
        'Offices'));
      var grid = el('div', 'people-office-grid');
      offices.forEach(function (office) {
        grid.appendChild(officeCard(office));
      });
      officesSection.appendChild(grid);
      screen.appendChild(officesSection);
    }

    function officeCard(office) {
      var holder = office.holder;
      var lastHolder = office.lastHolder;
      var retirement = office.retirement;
      var vacant = !holder;
      var holderName = holder
        ? (holder.islander ? h.displayName(holder.islander)
            : holder.winnerName) : '';
      var party = holder
        ? (holder.party || core.winningPartyOf(holder.election))
        : null;
      var colour = party ? identity.partyColour(party) : '';
      var candidates = office.transferCandidates || [];
      var card = el('article', 'card editor-card people-office' +
        (vacant ? ' is-vacant' : ''));
      card.setAttribute('data-title-key', office.titleKey);
      if (!vacant && colour) card.appendChild(h.band(colour));
      var cardHead = el('div', 'people-role-head');
      cardHead.appendChild(el('strong', 'people-role-title',
        office.displayTitle));
      cardHead.appendChild(el('span', 'status-chip' +
        (vacant ? ' is-vacant' : ' is-active'),
        vacant ? 'Vacant' : 'Active'));
      if (office.appointed) {
        cardHead.appendChild(el('span',
          'status-chip is-appointed', 'Appointed'));
      }
      card.appendChild(cardHead);
      var profile = el('div', 'people-profile');
      if (holder && holder.islander) {
        profile.appendChild(h.avatar(holder.islander, 'large',
          colour));
      }
      var copy = el('span', 'people-copy');
      copy.appendChild(el('strong', 'people-name',
        holderName || 'Vacant'));
      if (holder && party) {
        var partyLine = el('span', 'people-sub people-party');
        if (party.name && party.name !== 'Independent') {
          partyLine.appendChild(identity.createPartyLogo(
            doc, colour, party.logoId, 'small'));
        }
        partyLine.appendChild(el('span', '',
          domain.slotPartyDisplayName(state, party, holderName)));
        copy.appendChild(partyLine);
      }
      profile.appendChild(copy);
      card.appendChild(profile);
      var detail = '';
      if (holder && holder.transfer) {
        detail = 'Transferred from ' + holder.transfer.fromName +
          ' on ' + h.formatDate(holder.transfer.transferredAt);
      } else if (holder && holder.appointed) {
        detail = domain.appointerSentence(
          domain.appointerForTerm(state, holder)) + ' on ' +
          h.formatDate(holder.startedAt);
      } else if (holder) {
        detail = 'Elected ' +
          h.formatDate(holder.election.countedAt);
      } else if (retirement) {
        detail = 'Last held by ' +
          (retirement.holderName ||
            (lastHolder ? lastHolder.winnerName : '')) +
          ' · Vacant since ' + h.formatDate(retirement.retiredAt);
      } else {
        detail = 'No leader yet';
      }
      card.appendChild(el('p', 'people-detail', detail));

      var key = 'office-' + office.titleKey;
      var retireConfirm = holder
        ? h.confirmBox('retire-' + key,
            'Retire ' + holderName + ' as ' +
              office.displayTitle + '? ' + holderName +
              ' will no longer be shown as the leader, and ' +
              'the office will be vacant until ' +
              (office.appointed
                ? 'someone is appointed or elected to it'
                : 'the next ' + office.displayTitle +
                  ' election') +
              '. The title can still be used for future ' +
              'elections and appointments. This cannot be ' +
              'undone.',
            'Retire ' + holderName,
            function () {
              h.act(domain.retireOccupier(state, office.titleKey),
                'office-actions-' + key);
            }, 'retire-btn-' + key)
        : null;
      if (retireConfirm) {
        card.appendChild(retireConfirm);
        return card;
      }
      var endConfirm = vacant
        ? h.confirmBox('end-' + key,
            retirement
              ? 'End the ' + office.displayTitle + ' role? ' +
                'This permanently deletes this office. ' +
                (retirement.holderName ||
                  (lastHolder ? lastHolder.winnerName : '')) +
                "'s time as " + office.displayTitle +
                ' will stay in the history, but the role will ' +
                'be gone. This cannot be undone. You can ' +
                'create a new election or appointment for the ' +
                office.displayTitle +
                ' office later, but it will start fresh and ' +
                'will not be linked to the past holders.'
              : 'End the ' + office.displayTitle + ' role? ' +
                'This permanently deletes this office. Past ' +
                'history will not change. You can create a ' +
                'new election or appointment for the ' +
                office.displayTitle +
                ' office later, but it will start fresh and ' +
                'will not be linked to past history. This ' +
                'cannot be undone.',
            'End role',
            function () {
              h.act(domain.endRole(state, office.titleKey),
                'officials-government');
            }, 'end-btn-' + key)
        : null;
      if (endConfirm) {
        card.appendChild(endConfirm);
        return card;
      }
      if (ui.renameOfficeKey === office.titleKey) {
        var renameInput = h.textInput(
          'officeRename-' + office.titleKey,
          h.draftValue('rename-office-' + office.titleKey,
            office.displayTitle),
          'rename-office-' + office.titleKey,
          function () {}, 60);
        renameInput.setAttribute('aria-label',
          'New name for the ' + office.displayTitle + ' office');
        card.appendChild(h.field('Office name', renameInput,
          'The original title stays the identity. Result ' +
            'reports keep the original title.'));
        if (ui.renameError) {
          card.appendChild(el('p', 'editor-error',
            ui.renameError));
        }
        var renameActions = el('div', 'editor-actions');
        renameActions.appendChild(h.button('Save',
          'btn btn-primary', 'rename-office-save', function () {
            var result = domain.saveOfficeRename(state,
              office.titleKey,
              h.draftValue('rename-office-' + office.titleKey,
                office.displayTitle));
            if (result.error) {
              ui.renameError = result.error;
              h.setUi(ui);
              h.rerender('rename-office-' + office.titleKey);
              return;
            }
            ui.renameOfficeKey = '';
            ui.renameError = '';
            h.setUi(ui);
            h.persist('rename-btn-' + key);
          }));
        renameActions.appendChild(h.button('Cancel',
          'btn btn-outline-primary', 'rename-office-cancel',
          function () {
            ui.renameOfficeKey = '';
            ui.renameError = '';
            h.setUi(ui);
            h.rerender('rename-btn-' + key);
          }));
        card.appendChild(renameActions);
        return card;
      }

      var actions = el('div', 'editor-actions people-actions');
      actions.setAttribute('data-focus-key',
        'office-actions-' + key);
      var renameBtn = h.button('Rename',
        'btn btn-outline-primary', 'rename-btn-' + key,
        function () {
          ui.renameOfficeKey = office.titleKey;
          ui.renameError = '';
          ui.picker = '';
          ui.confirm = '';
          h.setUi(ui);
          h.rerender('rename-office-' + office.titleKey);
        });
      renameBtn.setAttribute('aria-label',
        'Rename the ' + office.displayTitle + ' office');
      actions.appendChild(renameBtn);
      if (holder) {
        var transferBtn = h.button('Transfer',
          'btn btn-outline-primary', 'transfer-btn-' + key,
          function () {
            openPicker(key, 'picker-cancel-' + key);
          });
        transferBtn.disabled = !h.writes ||
          candidates.length === 0;
        actions.appendChild(transferBtn);
        actions.appendChild(h.button('Retire',
          'btn btn-outline-primary', 'retire-btn-' + key,
          function () {
            h.askConfirm('retire-' + key,
              'confirm-retire-' + key);
          }));
      } else {
        var appointBtn = h.button('Appoint',
          'btn btn-outline-primary', 'appoint-btn-' + key,
          function () {
            ui.appointOpen = true;
            ui.appointTitle = office.displayTitle;
            ui.appointError = '';
            ui.confirm = '';
            h.setUi(ui);
            h.rerender('appoint-person');
          });
        appointBtn.disabled = !h.writes ||
          state.islanders.length === 0;
        actions.appendChild(appointBtn);
        actions.appendChild(h.button('End role',
          'btn btn-danger', 'end-btn-' + key, function () {
            h.askConfirm('end-' + key, 'confirm-end-' + key);
          }));
      }
      card.appendChild(actions);
      if (holder && candidates.length === 0) {
        card.appendChild(el('p', 'editor-note', office.appointed
          ? 'No other islanders to transfer to.'
          : (party
              ? 'No other members in this party to transfer to.'
              : 'This official has no party to transfer ' +
                'within.')));
      }
      if (ui.picker === key && holder) {
        card.appendChild(candidatePicker(key,
          (office.appointed
            ? domain.appointerSentence(
                domain.currentAppointer(state)) + '. ' : '') +
            'Transfer the ' + (office.appointed ? 'appointed ' : '') +
            office.displayTitle + ' office to:',
          candidates,
          function (candidate) {
            return h.pickerLabel(candidate);
          },
          function (candidate) {
            return 'Transfer to ' + candidate.name;
          },
          function (candidate) {
            return office.titleKey === 'mayor'
              ? domain.mayorWinConsequence(state, candidate.id,
                  candidate.name) : '';
          },
          function (candidate) {
            ui.picker = '';
            ui.pickerCandidateId = '';
            h.setUi(ui);
            h.act(domain.transferOffice(state, office.titleKey,
              candidate.id, makeId), 'office-actions-' + key);
          },
          'transfer-btn-' + key));
      }
      return card;
    }

    /* Appointed positions */
    var appointSection = el('section', 'card editor-card');
    appointSection.appendChild(el('h2', 'section-title',
      'Appointed positions'));
    appointSection.appendChild(el('p', 'editor-note',
      'Appoint someone to a position such as Governor or ' +
        'Chief Justice. ' +
        domain.appointerSentence(domain.currentAppointer(state)) +
        '. Appointed officials are shown separately from ' +
        'elected officials.'));
    if (!ui.appointOpen) {
      var openBtn = h.button('Appoint an official',
        'btn btn-primary', 'appoint-open', function () {
          ui.appointOpen = true;
          ui.appointTitle = ui.appointTitle || '';
          ui.appointError = '';
          h.setUi(ui);
          h.rerender('appoint-title');
        }, 'plus');
      openBtn.disabled = !h.writes ||
        state.islanders.length === 0;
      appointSection.appendChild(openBtn);
      if (state.islanders.length === 0) {
        appointSection.appendChild(el('p', 'editor-note',
          'Add a resident before appointing an official.'));
      }
    } else {
      var titleInput = h.textInput('appointTitle',
        h.draftValue('appoint-title', ui.appointTitle || ''),
        'appoint-title', function (value) {
          ui.appointTitle = value;
          ui.confirm = '';
          h.setUi(ui);
        }, 60);
      titleInput.placeholder =
        'For example Governor or Chief Justice';
      appointSection.appendChild(h.field('Position title',
        titleInput));
      var personChoices = state.islanders.map(function (person) {
        return { value: person.id, label: h.pickerLabel(person) };
      });
      var personValue = ui.appointPersonId ||
        (state.islanders[0] ? state.islanders[0].id : '');
      appointSection.appendChild(h.field('Person',
        h.select('appointPerson', 'appoint-person', personChoices,
          personValue, function (value) {
            ui.appointPersonId = value;
            ui.confirm = '';
            h.setUi(ui);
            h.rerender('appoint-person');
          })));
      if (ui.appointError) {
        appointSection.appendChild(el('p', 'editor-error',
          ui.appointError));
      }
      function doAppoint() {
        var result = domain.appointOfficial(state,
          ui.appointTitle || '', personValue, makeId);
        if (result.error) {
          ui.appointError = result.error;
          h.setUi(ui);
          h.rerender('appoint-save');
          return;
        }
        ui.appointOpen = false;
        ui.appointTitle = '';
        ui.appointPersonId = '';
        ui.appointError = '';
        h.setUi(ui);
        h.persist('appoint-open');
      }
      var appointConflict = domain.appointMayorConflict(state,
        ui.appointTitle || '', personValue);
      var appointConfirm = appointConflict
        ? h.confirmBox('appoint-vacate', appointConflict,
            'Appoint anyway', doAppoint, 'appoint-save')
        : null;
      if (appointConfirm) appointSection.appendChild(appointConfirm);
      var appointActions = el('div', 'editor-actions');
      if (!appointConfirm) {
        appointActions.appendChild(h.button('Appoint',
          'btn btn-primary', 'appoint-save', function () {
            if (domain.appointMayorConflict(state,
                ui.appointTitle || '', personValue)) {
              h.askConfirm('appoint-vacate',
                'confirm-appoint-vacate');
              return;
            }
            doAppoint();
          }));
      }
      appointActions.appendChild(h.button('Cancel',
        'btn btn-outline-primary', 'appoint-cancel', function () {
          ui.appointOpen = false;
          ui.appointTitle = '';
          ui.appointPersonId = '';
          ui.appointError = '';
          ui.confirm = '';
          h.setUi(ui);
          h.rerender('appoint-open');
        }));
      appointSection.appendChild(appointActions);
    }
    screen.appendChild(appointSection);
    return screen;
  }

  return {
    parseRoute: parseRoute,
    pendingFormations: pendingFormations,
    renderOfficials: renderOfficials
  };
});
