/* Phase 5 beta editors: elections and referendums. Rendering
   only; every mutation goes through shared domain transitions
   and boot persists through the beta save guard. */
(function (root, factory) {
  var deps = root || {};
  if (typeof module !== 'undefined' && module.exports && !deps.TLPLDomain) {
    try { deps = { TLPLCore: require('../../core.js'),
      TLPLDomain: require('../../domain.js'),
      TLPLIdentity: require('../../identity.js'),
      TLPLBetaDialogs: require('./dialogs.js') }; }
    catch (e) { deps = root || {}; }
  }
  var api = factory(deps);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TLPLBetaEditors = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  var core = root.TLPLCore || {};
  var domain = root.TLPLDomain || {};
  var identity = root.TLPLIdentity || {};

  function parseRoute(hash) {
    var clean = String(hash || '').replace(/^#/, '');
    var parts = clean.split('/').filter(Boolean);
    if (parts[0] !== 'elections' && parts[0] !== 'referendums') {
      return null;
    }
    var section = parts[0];
    if (parts.length === 1) {
      return { name: 'list', section: section };
    }
    if (parts.length === 3 && (parts[1] === 'election' ||
        parts[1] === 'referendum')) {
      var id = parts[2];
      try { id = decodeURIComponent(id); } catch (e) {}
      return { name: parts[1], id: id,
        section: parts[1] === 'referendum'
          ? 'referendums' : 'elections' };
    }
    return { name: 'list', section: section };
  }

  function renderEditors(doc, state, options) {
    options = options || {};
    var route = options.route || { name: 'list' };
    var writes = options.writesEnabled !== false;
    var ui = options.ui || {};
    var persist = options.onPersist || function () {};
    var rerender = options.onRerender || function () {};
    var setUi = options.onUi || function () {};
    /* Selective info tooltips only, through the shared dialog
       helper: the Mayor beside the President and government,
       and the ideology stance percentages. One helper per
       render keeps tooltip ids unique. */
    var tooltipHelpers = null;
    function infoTooltip(label, text) {
      var dialogs = root.TLPLBetaDialogs;
      if (!dialogs || !dialogs.createHelpers) return null;
      if (!tooltipHelpers) {
        tooltipHelpers = dialogs.createHelpers(doc, state, {
          writesEnabled: writes
        });
      }
      return tooltipHelpers.infoTooltip(label, text);
    }
    function titleRow(tag, text, tipLabel, tipText) {
      var row = el('div', 'section-title-row');
      row.appendChild(el(tag, 'section-title', text));
      var tip = infoTooltip(tipLabel, tipText);
      if (tip) row.appendChild(tip);
      return row;
    }
    function el(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = text;
      return node;
    }
    function icon(name) {
      var svg = doc.createElementNS ?
        doc.createElementNS('http://www.w3.org/2000/svg', 'svg') :
        doc.createElement('svg');
      svg.setAttribute('class', 'icon');
      svg.setAttribute('aria-hidden', 'true');
      var use = doc.createElementNS ?
        doc.createElementNS('http://www.w3.org/2000/svg', 'use') :
        doc.createElement('use');
      use.setAttribute('href', '#icon-' + name);
      svg.appendChild(use);
      return svg;
    }
    function button(label, cls, focusKey, handler, iconName) {
      var btn = el('button', cls || 'btn btn-outline-primary');
      btn.type = 'button';
      if (iconName) btn.appendChild(icon(iconName));
      btn.appendChild(el('span', '', label));
      if (focusKey) btn.setAttribute('data-focus-key', focusKey);
      btn.disabled = !writes;
      btn.addEventListener('click', handler);
      return btn;
    }
    function link(label, href, cls, focusKey, iconName) {
      var a = el('a', cls || 'btn btn-outline-primary');
      a.href = href;
      if (iconName) a.appendChild(icon(iconName));
      a.appendChild(el('span', '', label));
      if (focusKey) a.setAttribute('data-focus-key', focusKey);
      return a;
    }
    function person(id) {
      return (state.islanders || []).filter(function (p) {
        return p.id === id;
      })[0] || null;
    }
    function party(id) {
      return (state.parties || []).filter(function (p) {
        return p.id === id;
      })[0] || null;
    }
    function act(result, focusKey) {
      if (result && result.error) {
        ui.error = result.error;
        setUi(ui);
        rerender(focusKey);
        return false;
      }
      ui.error = '';
      setUi(ui);
      persist(focusKey);
      return true;
    }
    function field(labelText, control, hint) {
      var wrap = el('div', 'editor-field');
      var label = el('label', '', labelText);
      if (control.id) label.setAttribute('for', control.id);
      wrap.appendChild(label);
      wrap.appendChild(control);
      if (hint) wrap.appendChild(el('small', 'editor-note', hint));
      return wrap;
    }
    function textInput(id, value, focusKey, onChange, maxLength, rows) {
      var input = el(rows ? 'textarea' : 'input', 'form-control');
      input.id = id;
      if (!rows) input.type = 'text';
      if (rows) input.rows = rows;
      input.value = value || '';
      if (maxLength) input.maxLength = maxLength;
      input.disabled = !writes;
      input.setAttribute('data-focus-key', focusKey);
      input.addEventListener('input', function () {
        ui.drafts = ui.drafts || {};
        ui.drafts[focusKey] = input.value;
        setUi(ui);
        if (rows) {
          input.style.height = 'auto';
          input.style.height = input.scrollHeight + 'px';
        }
      });
      input.addEventListener('change', function () {
        onChange(input.value);
      });
      return input;
    }
    function draftValue(key, fallback) {
      return ui.drafts && Object.prototype.hasOwnProperty.call(
        ui.drafts, key) ? ui.drafts[key] : fallback;
    }
    function select(id, focusKey, choices, value, onChange) {
      var node = el('select', 'form-select');
      node.id = id;
      node.disabled = !writes;
      node.setAttribute('data-focus-key', focusKey);
      choices.forEach(function (choice) {
        var opt = el('option', '', choice.label);
        opt.value = choice.value;
        opt.selected = String(choice.value) === String(value);
        if (choice.disabled) opt.disabled = true;
        node.appendChild(opt);
      });
      node.addEventListener('change', function () {
        onChange(node.value);
      });
      return node;
    }
    function segmented(label, choices, value, focusPrefix, onChange) {
      var wrap = el('div', 'segmented');
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', label);
      choices.forEach(function (choice) {
        var btn = button(choice.label, 'segmented-btn', focusPrefix + '-' +
          choice.value, function () { onChange(choice.value); });
        btn.setAttribute('aria-pressed',
          String(String(value) === String(choice.value)));
        wrap.appendChild(btn);
      });
      return wrap;
    }
    function confirmBox(key, text, confirmLabel, onConfirm) {
      if (ui.confirm !== key) return null;
      var box = el('div', 'confirm-box');
      box.setAttribute('role', 'alertdialog');
      box.appendChild(el('p', '', text));
      var actions = el('div', 'editor-actions');
      actions.appendChild(button(confirmLabel, 'btn btn-primary',
        'confirm-' + key, function () {
          ui.confirm = '';
          setUi(ui);
          onConfirm();
        }));
      actions.appendChild(button('Cancel', 'btn btn-outline-primary',
        'cancel-' + key, function () {
          ui.confirm = '';
          setUi(ui);
          rerender('cancel-' + key);
        }));
      box.appendChild(actions);
      return box;
    }
    function head(kicker, title, backHref) {
      var wrap = el('div', 'editor-head');
      var copy = el('div', 'editor-head-copy');
      if (kicker) copy.appendChild(el('p', 'editor-kicker', kicker));
      var h = el('h1', 'screen-title', title);
      h.setAttribute('tabindex', '-1');
      h.setAttribute('data-screen-title', '');
      copy.appendChild(h);
      wrap.appendChild(copy);
      if (backHref) wrap.appendChild(link(
        backHref === '#referendums'
          ? 'Back to referendums' : 'Back to elections',
        backHref, 'back-btn', 'editor-back', 'back'));
      return wrap;
    }
    function errorNode() {
      return ui.error ? el('p', 'editor-error', ui.error) : null;
    }
    function countedElection(election) {
      return !!(election && (election.countResult ||
        election.countedAt));
    }
    function candidateName(slot) {
      var p = person(slot.leaderId);
      return p ? p.name : (slot.candidateName || 'Choose a candidate');
    }
    function slotPartyName(slot) {
      if (core.isIndependentSlot && core.isIndependentSlot(slot)) {
        return 'Independent (' + candidateName(slot) + ')';
      }
      return slot.name || 'New party';
    }

    function renderList() {
      var sectionName = route.section === 'referendums'
        ? 'referendums' : 'elections';
      var isReferendums = sectionName === 'referendums';
      var screen = el('section', 'editor-screen');
      /* No eyebrow here: it only repeated the page title. */
      screen.appendChild(head('',
        isReferendums ? 'Referendums' : 'Elections'));
      var err = errorNode(); if (err) screen.appendChild(err);

      if (!isReferendums) {
        var creator = el('section', 'card editor-card');
        creator.appendChild(titleRow('h2', 'New election',
          'About the Mayor and dual office',
          'The Mayor is the elected local office beside the ' +
          'island-wide President and government, and Deputy ' +
          'Leaders stand for it. One person cannot hold the ' +
          'mayoralty and a government role at once: winning or ' +
          'taking the new role vacates the old one.'));
        var kind = ui.createKind || 'office';
        var choices = el('div', 'editor-choice-grid');
        [
          ['office', 'Single office', 'One winner for an office you name.'],
          ['mayoral', 'Mayoral', 'Deputy Leaders stand for Mayor.'],
          ['cabinet', 'President and government',
            'Elect a President, then form a government.']
        ].forEach(function (choice) {
          var btn = el('button', 'editor-choice');
          btn.type = 'button';
          btn.disabled = !writes;
          btn.setAttribute('aria-pressed', String(kind === choice[0]));
          btn.setAttribute('data-focus-key', 'create-kind-' + choice[0]);
          btn.appendChild(el('strong', '', choice[1]));
          btn.appendChild(el('small', '', choice[2]));
          btn.addEventListener('click', function () {
            ui.createKind = choice[0];
            if (!ui.createNameTouched) delete ui.drafts;
            setUi(ui);
            rerender('create-kind-' + choice[0]);
          });
          choices.appendChild(btn);
        });
        creator.appendChild(choices);
        var defaultName = domain.defaultElectionName ?
          domain.defaultElectionName(state, kind) : '';
        var nameInput = textInput('newElectionName',
          draftValue('new-election-name', defaultName),
          'new-election-name', function (value) {
            ui.createNameTouched = true;
            ui.drafts = ui.drafts || {};
            ui.drafts['new-election-name'] = value;
            setUi(ui);
          }, 120, 2);
        creator.appendChild(field('Election name', nameInput,
          'The full name stays visible as you type.'));
        var createActions = el('div', 'editor-actions');
        createActions.appendChild(button('Create election',
          'btn btn-primary', 'create-election', function () {
            var result = domain.createElection(state, {
              kind: kind,
              name: nameInput.value.trim() || defaultName,
              candidateCount: 4
            }, options.makeId);
            if (act(result, 'create-election') && result.election) {
              ui.drafts = {};
              ui.createNameTouched = false;
              setUi(ui);
              window.location.hash = '#elections/election/' +
                encodeURIComponent(result.election.id);
            }
          }, 'plus'));
        creator.appendChild(createActions);
        screen.appendChild(creator);
      } else {
        var refCreator = el('section', 'card editor-card');
        refCreator.appendChild(el('h2', 'section-title',
          'New referendum'));
        var question = textInput('newReferendumQuestion',
          draftValue('new-referendum-question', ''),
          'new-referendum-question', function (value) {
            ui.drafts = ui.drafts || {};
            ui.drafts['new-referendum-question'] = value;
            setUi(ui);
          }, 120, 2);
        question.placeholder = 'Should the island...?';
        refCreator.appendChild(field('Question', question,
          'Yes needs more than 50% to pass.'));
        var refActions = el('div', 'editor-actions');
        refActions.appendChild(button('Create referendum',
          'btn btn-primary', 'create-referendum', function () {
            var result = domain.createReferendum(state, {
              question: question.value.trim()
            }, options.makeId);
            if (act(result, 'create-referendum') && result.referendum) {
              ui.drafts = {};
              setUi(ui);
              window.location.hash = '#referendums/referendum/' +
                encodeURIComponent(result.referendum.id);
            }
          }, 'plus'));
        refCreator.appendChild(refActions);
        screen.appendChild(refCreator);
      }

      function listSection(title, items, hrefFor, subFor, countedFor) {
        var section = el('section', 'card editor-card');
        section.appendChild(el('h2', 'section-title', title));
        if (!items.length) {
          section.appendChild(el('p', 'empty-note',
            isReferendums
              ? 'No referendums yet. Ask your island a question above.'
              : 'No elections yet. Create your first vote above.'));
          return section;
        }
        var list = el('ul', 'editor-list');
        items.slice().sort(function (a, b) {
          return ((b.countedAt || b.createdAt || 0) -
            (a.countedAt || a.createdAt || 0)) ||
            ((b.createdAt || 0) - (a.createdAt || 0));
        }).forEach(function (item) {
          var row = el('li', 'editor-list-row');
          var main = el('span', 'editor-list-main');
          main.appendChild(el('strong', '',
            item.name || item.question || 'Untitled'));
          main.appendChild(el('span', '', subFor(item)));
          row.appendChild(main);
          row.appendChild(el('span', 'status-chip',
            countedFor(item) ? 'Counted' : 'Not run yet'));
          row.appendChild(link(countedFor(item) ? 'View' : 'Edit',
            hrefFor(item), 'btn btn-outline-primary',
            'open-' + item.id, 'edit'));
          list.appendChild(row);
        });
        section.appendChild(list);
        return section;
      }
      if (isReferendums) {
        screen.appendChild(listSection('Referendums',
          state.referendums || [],
          function (r) {
            return '#referendums/referendum/' +
              encodeURIComponent(r.id);
          },
          function () { return 'Yes needs more than 50% to pass.'; },
          function (r) { return !!r.result; }));
      } else {
        screen.appendChild(listSection('Elections',
          state.elections || [],
          function (e) {
            return '#elections/election/' + encodeURIComponent(e.id);
          },
          function (e) {
            return (core.isCabinetElection(e)
              ? 'President and government'
              : (e.winnerTitle || 'Single office')) + ' · ' +
              (e.parties || []).length + ' candidates';
          }, countedElection));
      }
      return screen;
    }

    function candidateCard(election, slot, index, locked) {
      var card = el('section', 'card editor-card candidate-card');
      var band = el('div', 'party-band');
      band.style.setProperty('--party-colour',
        identity.partyColour ? identity.partyColour(slot) : '');
      card.appendChild(band);
      var header = el('div', 'candidate-head');
      if (identity.createPartyLogo) {
        header.appendChild(identity.createPartyLogo(doc,
          identity.partyColour(slot), slot.logoId, 'regular'));
      }
      var candidate = person(slot.leaderId);
      if (candidate && identity.createTemplateAvatar) {
        header.appendChild(identity.createTemplateAvatar(doc,
          candidate, 'regular', identity.partyColour(slot)));
      }
      var copy = el('div', 'candidate-head-copy');
      copy.appendChild(el('strong', '', candidateName(slot)));
      copy.appendChild(el('span', '', slotPartyName(slot)));
      header.appendChild(copy);
      var remove = button('Remove', 'btn btn-outline-primary',
        'remove-slot-' + index, function () {
          act(domain.removeCandidateSlot(state, election.id, index),
            'add-candidate');
        }, 'trash');
      remove.disabled = !writes || locked ||
        election.parties.length <= 2;
      header.appendChild(remove);
      card.appendChild(header);
      if (locked) {
        card.appendChild(el('p', 'editor-note',
          'Counted lineup, locked as recorded.'));
        return card;
      }
      var grid = el('div', 'editor-grid');
      var choiceValue = slot.partyId ||
        (core.isIndependentSlot(slot) ? '__independent__' :
          (slot.isDraft || slot.name || slot.leaderId
            ? '__new__' : ''));
      var choices = [{ value: '', label: 'Choose a party or independent' }];
      (state.parties || []).forEach(function (p) {
        var used = election.parties.some(function (other, j) {
          return j !== index && other.partyId === p.id;
        });
        if (!used || p.id === slot.partyId) {
          choices.push({ value: p.id, label: p.name });
        }
      });
      choices.push({ value: '__new__', label: 'Create a new party' });
      choices.push({ value: '__independent__',
        label: 'Add an independent' });
      grid.appendChild(field('Party or independent',
        select('slotChoice' + index, 'slot-choice-' + index,
          choices, choiceValue, function (value) {
            act(domain.setCandidateSlot(state, election.id, index,
              value), 'slot-choice-' + index);
          })));
      var people = [{ value: '', label: 'Choose a candidate' }]
        .concat((state.islanders || []).map(function (p) {
          var owner = domain.partyForIslander ?
            domain.partyForIslander(state, p.id) : null;
          var standing = core.ideologyLabel
            ? core.ideologyLabel(p.ideology) : '';
          return { value: p.id, label: p.name + ' · ' + p.type +
            (standing ? ' · ' + standing : '') +
            (owner ? ' · ' + owner.name : ' · Independent') };
        }));
      grid.appendChild(field('Candidate',
        select('slotCandidate' + index, 'slot-candidate-' + index,
          people, slot.leaderId || '', function (value) {
            act(domain.updateCandidateSlot(state, election.id, index,
              { leaderId: value }), 'slot-candidate-' + index);
          }),
        domain.electionPolicyKind(election) === 'mayoral' &&
          slot.partyId
          ? 'Deputy Leader is the Mayoral candidate by default.'
          : 'Leader is the Presidential candidate by default.'));
      if (!core.isIndependentSlot(slot)) {
        grid.appendChild(field('Party name',
          textInput('slotName' + index,
            draftValue('slot-name-' + index, slot.name || ''),
            'slot-name-' + index, function (value) {
              act(domain.updateCandidateSlot(state, election.id,
                index, { name: value.trim() }),
                'slot-name-' + index);
            }, 60, 2)));
        grid.appendChild(field('Slogan',
          textInput('slotSlogan' + index,
            draftValue('slot-slogan-' + index, slot.slogan || ''),
            'slot-slogan-' + index, function (value) {
              act(domain.updateCandidateSlot(state, election.id,
                index, { slogan: value.trim() }),
                'slot-slogan-' + index);
            }, 48, 2), 'A short tagline.'));
        var policyKind = domain.electionPolicyKind(election);
        var policyField = policyKind === 'mayoral'
          ? 'mayoralPolicy' : 'presidentialPolicy';
        grid.appendChild(field(policyKind === 'mayoral'
          ? 'Mayoral Policy' : 'Presidential Policy',
          textInput('slotPolicy' + index,
            draftValue('slot-policy-' + index,
              slot[policyField] || slot.policy || ''),
            'slot-policy-' + index, function (value) {
              var patch = {};
              patch[policyField] = value.trim();
              act(domain.updateCandidateSlot(state, election.id,
                index, patch), 'slot-policy-' + index);
            }, 140, 3), 'One specific commitment.'));
        var ideologyChoices = [{ value: '', label: 'Choose ideology' }]
          .concat((core.IDEOLOGY_LABELS || []).map(function (label, i) {
            return { value: String(i - 2), label: label };
          }));
        grid.appendChild(field('Ideology',
          select('slotIdeology' + index, 'slot-ideology-' + index,
            ideologyChoices,
            slot.ideology === null || slot.ideology === undefined
              ? '' : String(slot.ideology), function (value) {
              act(domain.updateCandidateSlot(state, election.id,
                index, { ideology: value === '' ? null :
                  Number(value) }), 'slot-ideology-' + index);
            })));
        var likeInfo = domain.slotLikeabilityInfo ?
          domain.slotLikeabilityInfo(slot, election) : {};
        var likeField = likeInfo.field || 'leaderLikeability';
        var likeChoices = (core.LIKEABILITY_LABELS || [])
          .map(function (label, i) {
            return { value: String(i - 2), label: label };
          });
        grid.appendChild(field((likeInfo.roleLabel || 'Leader') +
          ' likeability',
          select('slotLikeability' + index,
            'slot-likeability-' + index, likeChoices,
            String(slot[likeField] || 0), function (value) {
              var patch = {};
              patch[likeField] = Number(value);
              act(domain.updateCandidateSlot(state, election.id,
                index, patch), 'slot-likeability-' + index);
            }), 'Only this role rating counts in this election.'));
        var colour = el('input', 'form-control');
        colour.type = 'color';
        colour.id = 'slotColour' + index;
        colour.value = identity.partyColour(slot);
        colour.disabled = !writes;
        colour.setAttribute('data-focus-key', 'slot-colour-' + index);
        colour.addEventListener('change', function () {
          act(domain.updateCandidateSlot(state, election.id, index,
            { colour: colour.value }), 'slot-colour-' + index);
        });
        grid.appendChild(field('Colour', colour));
        if (!slot.partyId) {
          grid.appendChild(button('Save party to Manage parties',
            'btn btn-outline-primary', 'save-slot-party-' + index,
            function () {
              act(domain.saveCandidateSlotToParties ?
                domain.saveCandidateSlotToParties(state, election.id,
                  index, options.makeId) :
                { error: 'Party saving is unavailable.' },
                'slot-choice-' + index);
            }, 'flag'));
        }
      }
      card.appendChild(grid);
      return card;
    }

    /* Manual rankings: drag a ranked row by its handle, use
       the up and down buttons, or focus the handle and press
       ArrowUp and ArrowDown. Every path lands in the same
       setManualRanking transition and persists in place, so
       scroll and the open voter stay put. Dragging only marks
       the drop position until the drop, so nothing reflows or
       jumps mid-drag. */
    function manualVotes(election, locked) {
      var section = el('section', 'card editor-card');
      section.appendChild(el('h2', 'section-title', 'Manual votes'));
      var instructions = el('p', 'editor-note',
        'Rank every candidate for a ballot to count. ' +
        'Incomplete ballots are informal. Drag a ranked ' +
        'candidate by its handle to reorder, use the up and ' +
        'down buttons, or focus the handle and press ArrowUp ' +
        'and ArrowDown.');
      instructions.id = 'manual-rank-instructions';
      section.appendChild(instructions);
      var candidateIds = election.parties.map(function (slot) {
        return slot.leaderId;
      }).filter(Boolean);
      var eligible = election.electorateSnapshot &&
        election.electorateSnapshot.voterIds;
      var voters = (state.islanders || []).filter(function (p) {
        return !eligible || eligible.indexOf(p.id) !== -1;
      }).slice().sort(function (a, b) {
        return a.name.localeCompare(b.name, 'en-AU',
          { sensitivity: 'base' });
      });
      var grid = el('div', 'manual-grid');
      voters.forEach(function (voter) {
        var details = el('details', 'manual-voter');
        if (ui.openVoter === voter.id) details.open = true;
        var summary = el('summary', '');
        if (identity.createTemplateAvatar) {
          summary.appendChild(identity.createTemplateAvatar(doc,
            voter, 'small'));
        }
        var ranking = (election.votes[voter.id] || []).filter(
          function (id) { return candidateIds.indexOf(id) !== -1; });
        summary.appendChild(el('span', '', voter.name + ' · ' +
          ranking.length + ' of ' + candidateIds.length + ' ranked'));
        summary.setAttribute('data-focus-key',
          'manual-voter-' + voter.id);
        summary.addEventListener('click', function () {
          ui.openVoter = details.open ? '' : voter.id;
          setUi(ui);
        });
        details.appendChild(summary);
        var live = el('p', 'manual-rank-live');
        live.id = 'manual-rank-live-' + voter.id;
        live.setAttribute('aria-live', 'polite');
        details.appendChild(live);
        var list = el('ol', 'manual-rank-list');
        list.setAttribute('aria-label',
          voter.name + ' ranking');
        var drag = null;

        function slotFor(candidateId) {
          return election.parties.filter(function (entry) {
            return entry.leaderId === candidateId;
          })[0] || {};
        }
        function announce(text) { live.textContent = text; }
        function moveTo(candidateId, targetRank, focusKey) {
          var from = ranking.indexOf(candidateId);
          var to = Math.max(0, Math.min(
            ranking.length - 1, targetRank));
          if (from === -1 || from === to) return false;
          var next = ranking.slice();
          next.splice(from, 1);
          next.splice(to, 0, candidateId);
          announce(candidateName(slotFor(candidateId)) +
            ' moved to rank ' + (to + 1) + ' of ' +
            ranking.length + ' for ' + voter.name + '.');
          return act(domain.setManualRanking(state, election.id,
            voter.id, next), focusKey);
        }
        function clearDropMarks() {
          Array.prototype.forEach.call(
            list.querySelectorAll('.manual-rank-row'),
            function (rowEl) {
              rowEl.classList.remove('is-drop-before');
              rowEl.classList.remove('is-drop-after');
            });
        }
        function endDrag() {
          if (drag && drag.handle) {
            drag.handle.setAttribute('aria-grabbed', 'false');
          }
          if (drag && drag.item) {
            drag.item.classList.remove('is-dragging');
          }
          drag = null;
          clearDropMarks();
        }
        function startDrag(candidateId, rank, item, handle) {
          drag = { candidateId: candidateId, fromRank: rank,
            item: item, handle: handle, targetRank: rank };
          handle.setAttribute('aria-grabbed', 'true');
          item.classList.add('is-dragging');
          announce('Picked up ' +
            candidateName(slotFor(candidateId)) + ', rank ' +
            (rank + 1) + ' of ' + ranking.length + ' for ' +
            voter.name + '. Drop it on another rank, or press ' +
            'Escape to cancel.');
        }
        /* The rank a drop at this point would land on. */
        function targetRankAt(rowEl, clientY) {
          var rank = Number(rowEl.getAttribute('data-rank'));
          var rect = rowEl.getBoundingClientRect();
          var insert = rank +
            (clientY > rect.top + rect.height / 2 ? 1 : 0);
          if (drag && drag.fromRank < insert) insert--;
          return Math.max(0, Math.min(
            ranking.length - 1, insert));
        }
        function markDrop(rowEl, clientY) {
          if (!drag || !rowEl) return;
          clearDropMarks();
          var rect = rowEl.getBoundingClientRect();
          rowEl.classList.add(clientY > rect.top + rect.height / 2
            ? 'is-drop-after' : 'is-drop-before');
          drag.targetRank = targetRankAt(rowEl, clientY);
        }
        function dropDrag() {
          if (!drag) return;
          var candidateId = drag.candidateId;
          var target = drag.targetRank;
          var focusKey = 'rank-drag-' + voter.id + '-' +
            candidateId;
          endDrag();
          if (!moveTo(candidateId, target, focusKey)) {
            announce(candidateName(slotFor(candidateId)) +
              ' stayed at rank ' +
              (ranking.indexOf(candidateId) + 1) + ' of ' +
              ranking.length + ' for ' + voter.name + '.');
          }
        }
        function rowAtPoint(clientX, clientY) {
          var node = doc.elementFromPoint
            ? doc.elementFromPoint(clientX, clientY) : null;
          while (node && node !== list) {
            if (node.classList &&
                node.classList.contains('manual-rank-row') &&
                node.getAttribute('data-rank') !== null) {
              return node;
            }
            node = node.parentNode;
          }
          return null;
        }

        function row(candidateId, rank) {
          var slot = slotFor(candidateId);
          var item = el('li', 'manual-rank-row');
          if (rank !== null) {
            item.setAttribute('data-rank', String(rank));
            item.setAttribute('data-candidate-id', candidateId);
          }
          item.appendChild(el('strong', '',
            rank === null ? 'Not ranked' : String(rank + 1)));
          item.appendChild(el('span', 'manual-rank-main',
            candidateName(slot) + ' · ' + slotPartyName(slot)));
          var actions = el('span', 'manual-rank-actions');
          if (rank === null) {
            var add = button('Rank', 'btn btn-outline-primary',
              'rank-add-' + voter.id + '-' + candidateId,
              function () {
                act(domain.setManualRanking(state, election.id,
                  voter.id, ranking.concat([candidateId])),
                  'manual-voter-' + voter.id);
              }, 'plus');
            add.disabled = !writes || locked;
            actions.appendChild(add);
          } else {
            var handle = el('button',
              'icon-btn manual-rank-handle');
            handle.type = 'button';
            handle.disabled = !writes || locked;
            handle.draggable = writes && !locked;
            handle.setAttribute('aria-label',
              'Drag to reorder ' + candidateName(slot) +
              ' for ' + voter.name + ', rank ' + (rank + 1) +
              ' of ' + ranking.length);
            handle.setAttribute('aria-grabbed', 'false');
            handle.setAttribute('aria-describedby',
              'manual-rank-instructions ' + live.id);
            handle.setAttribute('aria-keyshortcuts',
              'ArrowUp ArrowDown');
            handle.setAttribute('data-focus-key',
              'rank-drag-' + voter.id + '-' + candidateId);
            var grip = el('span', 'manual-rank-grip');
            grip.setAttribute('aria-hidden', 'true');
            handle.appendChild(grip);
            handle.addEventListener('keydown', function (event) {
              if (locked || !writes) return;
              var target = null;
              if (event.key === 'ArrowUp') target = rank - 1;
              else if (event.key === 'ArrowDown') {
                target = rank + 1;
              } else if (event.key === 'Home') target = 0;
              else if (event.key === 'End') {
                target = ranking.length - 1;
              } else if (event.key === 'Escape' && drag) {
                endDrag();
                announce('Reordering cancelled.');
                event.preventDefault();
                return;
              } else return;
              event.preventDefault();
              moveTo(candidateId, target,
                'rank-drag-' + voter.id + '-' + candidateId);
            });
            /* HTML5 drag for mouse. */
            handle.addEventListener('dragstart', function (event) {
              if (locked || !writes || drag) {
                event.preventDefault();
                return;
              }
              startDrag(candidateId, rank, item, handle);
              if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                try {
                  event.dataTransfer.setData('text/plain',
                    candidateId);
                } catch (e) { /* the drag state still holds */ }
                if (event.dataTransfer.setDragImage) {
                  event.dataTransfer.setDragImage(item, 24, 24);
                }
              }
            });
            handle.addEventListener('dragend', function () {
              if (drag && drag.candidateId === candidateId) {
                endDrag();
              }
            });
            /* Pointer drag for touch and pen, where HTML5 drag
               does not run. The handle alone opts out of
               scrolling, so the rest of the row still scrolls
               the page. */
            handle.addEventListener('pointerdown',
              function (event) {
                if (locked || !writes || drag ||
                    event.pointerType === 'mouse') return;
                event.preventDefault();
                startDrag(candidateId, rank, item, handle);
                drag.pointerId = event.pointerId;
                if (handle.setPointerCapture) {
                  try {
                    handle.setPointerCapture(event.pointerId);
                  } catch (e) { /* capture is a nicety */ }
                }
              });
            handle.addEventListener('pointermove',
              function (event) {
                if (!drag || drag.pointerId !== event.pointerId) {
                  return;
                }
                event.preventDefault();
                markDrop(rowAtPoint(event.clientX, event.clientY),
                  event.clientY);
              });
            function pointerDrop(event) {
              if (!drag || drag.pointerId !== event.pointerId) {
                return;
              }
              event.preventDefault();
              dropDrag();
            }
            handle.addEventListener('pointerup', pointerDrop);
            handle.addEventListener('pointercancel', function (event) {
              if (!drag || drag.pointerId !== event.pointerId) {
                return;
              }
              endDrag();
              announce('Reordering cancelled.');
            });
            item.addEventListener('dragover', function (event) {
              if (!drag) return;
              event.preventDefault();
              if (event.dataTransfer) {
                event.dataTransfer.dropEffect = 'move';
              }
              markDrop(item, event.clientY);
            });
            item.addEventListener('dragleave', function () {
              item.classList.remove('is-drop-before');
              item.classList.remove('is-drop-after');
            });
            item.addEventListener('drop', function (event) {
              if (!drag) return;
              event.preventDefault();
              markDrop(item, event.clientY);
              dropDrag();
            });
            actions.appendChild(handle);
            [['up', -1], ['down', 1]].forEach(function (move) {
              var btn = el('button', 'icon-btn',
                move[0] === 'up' ? '↑' : '↓');
              btn.type = 'button';
              btn.disabled = !writes || locked ||
                rank + move[1] < 0 ||
                rank + move[1] >= ranking.length;
              btn.setAttribute('aria-label', 'Move ' +
                candidateName(slot) + ' ' + move[0] +
                ' for ' + voter.name);
              btn.setAttribute('data-focus-key', 'rank-' + move[0] +
                '-' + voter.id + '-' + candidateId);
              btn.addEventListener('click', function () {
                moveTo(candidateId, rank + move[1],
                  'rank-' + move[0] + '-' + voter.id + '-' +
                  candidateId);
              });
              actions.appendChild(btn);
            });
            var clear = button('Clear', 'btn btn-outline-primary',
              'rank-clear-' + voter.id + '-' + candidateId,
              function () {
                act(domain.setManualRanking(state, election.id,
                  voter.id, ranking.filter(function (id) {
                    return id !== candidateId;
                  })), 'manual-voter-' + voter.id);
              });
            clear.disabled = !writes || locked;
            actions.appendChild(clear);
          }
          item.appendChild(actions);
          return item;
        }
        ranking.forEach(function (id, rank) {
          list.appendChild(row(id, rank));
        });
        candidateIds.filter(function (id) {
          return ranking.indexOf(id) === -1;
        }).forEach(function (id) { list.appendChild(row(id, null)); });
        details.appendChild(list);
        grid.appendChild(details);
      });
      section.appendChild(grid);
      return section;
    }

    function renderElection(election) {
      var screen = el('section', 'editor-screen');
      var locked = countedElection(election);
      screen.appendChild(head(core.isCabinetElection(election)
        ? 'President and government' : 'Election',
        election.name, '#elections'));
      var err = errorNode(); if (err) screen.appendChild(err);
      if (locked) {
        var lock = el('section', 'card editor-card');
        lock.appendChild(el('h2', 'section-title', 'Counted and locked'));
        lock.appendChild(el('p', '',
          (election.winnerName || 'The winner') + ' won. ' +
          'Regenerate votes to run it again.'));
        var lockActions = el('div', 'editor-actions');
        lockActions.appendChild(link('See results',
          'mnn/index.html#/election/' + encodeURIComponent(election.id),
          'btn btn-primary', 'see-results', 'news'));
        lockActions.appendChild(button('Regenerate votes',
          'btn btn-outline-primary', 'regenerate-election',
          function () {
            ui.confirm = 'regenerate-election';
            setUi(ui); rerender('regenerate-election');
          }));
        lock.appendChild(lockActions);
        var confirm = confirmBox('regenerate-election',
          'Replace the counted votes and clear the result' +
          (core.isCabinetElection(election)
            ? ', government and lifecycle records' : '') + '?',
          'Regenerate votes', function () {
            act(domain.regenerateElectionVotes(state, election.id),
              'regenerate-election');
          });
        if (confirm) lock.appendChild(confirm);
        screen.appendChild(lock);
      }
      var basics = el('section', 'card editor-card');
      basics.appendChild(el('h2', 'section-title', 'Election details'));
      var grid = el('div', 'editor-grid two');
      var name = textInput('electionName',
        draftValue('election-name', election.name),
        'election-name', function (value) {
          if (!locked) act(domain.updateElection(state, election.id,
            { name: value.trim() }), 'election-name');
        }, 120, 2);
      name.disabled = !writes || locked;
      grid.appendChild(field('Election name', name));
      var title = textInput('electionTitle',
        draftValue('election-title', election.winnerTitle || ''),
        'election-title', function (value) {
          if (!locked) act(domain.updateElection(state, election.id,
            { winnerTitle: value.trim() }), 'election-title');
        }, 60, 2);
      title.disabled = !writes || locked;
      grid.appendChild(field(core.isCabinetElection(election)
        ? 'Leader title' : 'Winner title', title,
        'Mayor uses Deputy Leaders and Mayoral Policy.'));
      basics.appendChild(grid);
      basics.appendChild(link('Manage parties', '#parties',
        'btn btn-outline-primary', 'manage-parties', 'flag'));
      screen.appendChild(basics);

      var candidates = el('section', 'editor-screen');
      var candHead = el('div', 'editor-head');
      candHead.appendChild(el('h2', 'section-title', 'Candidates'));
      var add = button('Add a candidate', 'btn btn-primary',
        'add-candidate', function () {
          act(domain.addCandidateSlot(state, election.id),
            'add-candidate');
        }, 'plus');
      add.disabled = !writes || locked;
      candHead.appendChild(add);
      candidates.appendChild(candHead);
      if (election.parties.length > 8) {
        candidates.appendChild(el('p', 'editor-note',
          'Large field: manual ranking will take a while.'));
      }
      var candGrid = el('div', 'candidate-grid');
      election.parties.forEach(function (slot, index) {
        candGrid.appendChild(candidateCard(election, slot, index,
          locked));
      });
      candidates.appendChild(candGrid);
      screen.appendChild(candidates);

      var votes = el('section', 'card editor-card');
      votes.appendChild(el('h2', 'section-title', 'Votes'));
      votes.appendChild(segmented('Vote mode', [
        { value: 'auto', label: 'Generate votes' },
        { value: 'manual', label: 'Manual votes' }
      ], election.voteMode, 'vote-mode', function (mode) {
        if (locked || mode === election.voteMode) return;
        if (mode === 'auto' && election.voteMode === 'manual' &&
            Object.keys(election.votes || {}).length) {
          ui.confirm = 'generate-switch';
          setUi(ui); rerender('vote-mode-auto');
          return;
        }
        act(domain.setElectionVoteMode(state, election.id, mode),
          'vote-mode-' + mode);
      }));
      var generateConfirm = confirmBox('generate-switch',
        'Replace hand-made rankings with generated votes?',
        'Generate votes', function () {
          act(domain.setElectionVoteMode(state, election.id, 'auto'),
            'vote-mode-auto');
        });
      if (generateConfirm) votes.appendChild(generateConfirm);
      var candidateIdSet = {};
      election.parties.forEach(function (slot) {
        if (slot.leaderId) candidateIdSet[slot.leaderId] = true;
      });
      var formal = Object.keys(election.votes || {}).filter(
        function (voterId) {
          var ballot = election.votes[voterId] || [];
          var seen = {};
          return ballot.length === election.parties.length &&
            ballot.every(function (id) {
              if (!candidateIdSet[id] || seen[id]) return false;
              seen[id] = true;
              return true;
            });
        }).length;
      votes.appendChild(el('p', 'editor-note',
        formal + ' formal votes ready.'));
      if (!locked && election.voteMode === 'manual') {
        votes.appendChild(button('Generate draft votes',
          'btn btn-outline-primary', 'generate-draft', function () {
            ui.confirm = 'generate-draft';
            setUi(ui); rerender('generate-draft');
          }));
        var draftConfirm = confirmBox('generate-draft',
          'Replace hand-made rankings with generated draft votes?',
          'Generate draft votes', function () {
            act(domain.regenerateElectionVotes(state, election.id),
              'generate-draft');
          });
        if (draftConfirm) votes.appendChild(draftConfirm);
      }
      screen.appendChild(votes);
      if (election.voteMode === 'manual') {
        screen.appendChild(manualVotes(election, locked));
      }

      /* Pre-count candidate lineup download, as on main: an
         uncounted race can be shared before it is counted. */
      if (!locked && !election.convertedFromSeats &&
          (election.parties || []).filter(function (slot) {
            return !!slot.leaderId;
          }).length >= 2) {
        var lineupCard = el('section', 'card editor-card');
        lineupCard.appendChild(el('h2', 'section-title',
          'Candidate lineup'));
        lineupCard.appendChild(el('p', 'editor-note',
          'Share who is standing before the count.'));
        lineupCard.appendChild(button('Download candidate lineup',
          'btn btn-outline-primary', 'download-lineup', function () {
            function esc(value) {
              return String(value || '')
                .replace(/&/g, '&amp;').replace(/</g, '&lt;')
                .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            }
            var rows = (election.parties || []).filter(
              function (slot) { return !!slot.leaderId; });
            var height = 180 + rows.length * 92;
            var parts = ['<svg xmlns="http://www.w3.org/2000/svg" ' +
              'width="1200" height="' + height + '" ' +
              'viewBox="0 0 1200 ' + height + '">',
              '<rect width="1200" height="' + height +
              '" fill="#ffffff"/>',
              '<text x="64" y="84" font-family="Georgia,serif" ' +
              'font-size="52" font-weight="700" fill="#171717">' +
              esc(election.name) + '</text>',
              '<text x="64" y="128" font-family="Arial,sans-serif" ' +
              'font-size="26" fill="#525252">Candidate lineup' +
              (state.islandName ? ' · ' + esc(state.islandName)
                : '') + '</text>'];
            rows.forEach(function (slot, index) {
              var person = person(slot.leaderId);
              var name = person ? domain.historyDisplayName(state, person)
                : (slot.candidateName || 'Candidate');
              var party = core.isIndependentSlot(slot)
                ? 'Independent (' + name + ')'
                : (slot.name || 'Party');
              var y = 180 + index * 92;
              var colour = /^#[0-9a-f]{6}$/i.test(slot.colour || '')
                ? slot.colour : '#0f766e';
              parts.push('<rect x="64" y="' + y + '" width="14" ' +
                'height="64" rx="7" fill="' + colour + '"/>');
              parts.push('<text x="104" y="' + (y + 30) +
                '" font-family="Georgia,serif" font-size="34" ' +
                'font-weight="700" fill="#171717">' +
                esc(name) + '</text>');
              parts.push('<text x="104" y="' + (y + 62) +
                '" font-family="Arial,sans-serif" font-size="24" ' +
                'fill="#525252">' + esc(party) + '</text>');
            });
            parts.push('</svg>');
            var blob = new Blob([parts.join('')],
              { type: 'image/svg+xml;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var linkNode = doc.createElement('a');
            linkNode.href = url;
            linkNode.download = String(election.name || 'election')
              .toLowerCase().replace(/[^a-z0-9]+/g, '-') +
              '-candidate-lineup.svg';
            doc.body.appendChild(linkNode);
            linkNode.click();
            linkNode.remove();
            setTimeout(function () { URL.revokeObjectURL(url); },
              30000);
          }, 'list'));
        screen.appendChild(lineupCard);
      }

      var count = el('section', 'card editor-card');
      count.appendChild(el('h2', 'section-title', 'Count'));
      if (locked) {
        count.appendChild(el('p', 'editor-note',
          'This count is locked.'));
      } else {
        count.appendChild(el('p', '',
          'MNN will reveal the count round by round. ' +
          'Nothing is committed until the reveal finishes.'));
        var conflicts = domain.mayoralCountConflicts ?
          domain.mayoralCountConflicts(state, election) : [];
        if (conflicts.length && ui.dualOfficeConfirmed !== election.id) {
          count.appendChild(el('p', 'editor-error',
            conflicts.map(function (entry) {
              return entry.text || entry;
            }).join(' ')));
          count.appendChild(button('I understand, continue',
            'btn btn-outline-primary', 'dual-office-confirm',
            function () {
              ui.dualOfficeConfirmed = election.id;
              setUi(ui); rerender('run-count');
            }));
        } else {
          count.appendChild(link('Run count on MNN live',
            'mnn/index.html#/live/' + encodeURIComponent(election.id),
            'btn btn-primary', 'run-count', 'news'));
        }
      }
      screen.appendChild(count);

      var danger = el('section', 'card editor-card');
      danger.appendChild(el('h2', 'section-title', 'Delete election'));
      danger.appendChild(button('Delete election',
        'btn btn-danger', 'delete-election', function () {
          ui.confirm = 'delete-election';
          setUi(ui); rerender('delete-election');
        }, 'trash'));
      var deleteConfirm = confirmBox('delete-election',
        'Delete this election? This cannot be undone' +
        (locked ? ', and its results and history will disappear' : '') +
        '.', 'Delete election', function () {
          if (act(domain.deleteElection(state, election.id),
              'delete-election')) {
            window.location.hash = '#elections';
          }
        });
      if (deleteConfirm) danger.appendChild(deleteConfirm);
      screen.appendChild(danger);
      return screen;
    }

    function stanceSegmented(label, value, focusPrefix, onChange, locked) {
      var node = segmented(label, [
        { value: 'yes', label: 'Yes' },
        { value: 'maybe', label: 'Maybe' },
        { value: 'no', label: 'No' }
      ], value || 'maybe', focusPrefix, onChange);
      if (locked) {
        Array.prototype.forEach.call(node.querySelectorAll('button'),
          function (btn) { btn.disabled = true; });
      }
      return node;
    }

    function renderReferendum(ref) {
      var screen = el('section', 'editor-screen');
      var locked = !!ref.result;
      screen.appendChild(head('Referendum', ref.question, '#referendums'));
      var err = errorNode(); if (err) screen.appendChild(err);
      var basics = el('section', 'card editor-card');
      basics.appendChild(el('h2', 'section-title', 'Question'));
      var question = textInput('referendumQuestion',
        draftValue('referendum-question', ref.question),
        'referendum-question', function (value) {
          if (!locked) act(domain.updateReferendum(state, ref.id,
            { question: value.trim() }), 'referendum-question');
        }, 120, 3);
      question.disabled = !writes || locked;
      basics.appendChild(field('Referendum question', question,
        'Yes needs more than 50% to pass. Exactly 50% is not enough.'));
      if (locked) {
        basics.appendChild(el('p', '',
          ref.result.yes + ' Yes · ' + ref.result.no +
          ' No. Counted and locked.'));
        var actions = el('div', 'editor-actions');
        actions.appendChild(link('See result',
          'mnn/index.html#/referendum/' + encodeURIComponent(ref.id),
          'btn btn-primary', 'see-ref-result', 'news'));
        actions.appendChild(button('Regenerate votes',
          'btn btn-outline-primary', 'regenerate-referendum',
          function () {
            ui.confirm = 'regenerate-referendum';
            setUi(ui); rerender('regenerate-referendum');
          }));
        basics.appendChild(actions);
        var confirm = confirmBox('regenerate-referendum',
          'Replace the counted votes and clear the result?',
          'Regenerate votes', function () {
            act(domain.regenerateReferendumVotes(state, ref.id),
              'regenerate-referendum');
          });
        if (confirm) basics.appendChild(confirm);
      }
      screen.appendChild(basics);

      var stances = el('section', 'card editor-card');
      stances.appendChild(el('h2', 'section-title', 'Party stances'));
      var stanceGrid = el('div', 'stance-grid');
      (state.parties || []).forEach(function (p) {
        var row = el('div', 'stance-row');
        var label = el('div', 'stance-label');
        if (identity.createPartyLogo) {
          label.appendChild(identity.createPartyLogo(doc,
            identity.partyColour(p), p.logoId, 'small'));
        }
        label.appendChild(el('strong', '', p.name));
        row.appendChild(label);
        row.appendChild(stanceSegmented(p.name + ' stance',
          ref.stances && ref.stances[p.id],
          'stance-' + p.id, function (value) {
            act(domain.setReferendumStance(state, ref.id, p.id,
              value), 'stance-' + p.id + '-' + value);
          }, locked));
        stanceGrid.appendChild(row);
      });
      if (!(state.parties || []).length) {
        stanceGrid.appendChild(el('p', 'empty-note',
          'No parties yet.'));
      }
      stances.appendChild(stanceGrid);
      stances.appendChild(titleRow('h3', 'Ideology stances',
        'About ideology stances',
        'Ideology stances sway voters whose party is Maybe ' +
        'or who have no party: they vote Yes about 70% of ' +
        'the time when their outlook stands for Yes, about ' +
        '30% when it stands for No, and about evenly when ' +
        'it is Maybe. Party members mostly stay loyal: a ' +
        'Yes party member votes Yes 90% of the time when ' +
        'their outlook also stands for Yes, 80% when it is ' +
        'Maybe, and 70% when it stands for No. A No party ' +
        'mirrors that.'));
      var ideologyGrid = el('div', 'stance-grid');
      (core.IDEOLOGY_LABELS || []).forEach(function (label, i) {
        var ideology = i - 2;
        var row = el('div', 'stance-row');
        var stanceLabel = el('div', 'stance-label');
        stanceLabel.appendChild(el('strong', '', label));
        row.appendChild(stanceLabel);
        row.appendChild(stanceSegmented(label + ' stance',
          ref.ideologyStances &&
            ref.ideologyStances[String(ideology)],
          'ideology-stance-' + ideology, function (value) {
            act(domain.setReferendumIdeologyStance(state, ref.id,
              ideology, value),
              'ideology-stance-' + ideology + '-' + value);
          }, locked));
        ideologyGrid.appendChild(row);
      });
      stances.appendChild(ideologyGrid);
      screen.appendChild(stances);

      var votes = el('section', 'card editor-card');
      votes.appendChild(el('h2', 'section-title', 'Votes'));
      votes.appendChild(segmented('Referendum vote mode', [
        { value: 'auto', label: 'Generate votes' },
        { value: 'manual', label: 'Manual votes' }
      ], ref.voteMode, 'ref-vote-mode', function (mode) {
        if (locked || mode === ref.voteMode) return;
        if (mode === 'auto' && ref.voteMode === 'manual' &&
            Object.keys(ref.votes || {}).length) {
          ui.confirm = 'ref-generate-switch';
          setUi(ui); rerender('ref-vote-mode-auto');
          return;
        }
        act(domain.setReferendumVoteMode(state, ref.id, mode),
          'ref-vote-mode-' + mode);
      }));
      var switchConfirm = confirmBox('ref-generate-switch',
        'Replace hand-made votes with generated votes?',
        'Generate votes', function () {
          act(domain.setReferendumVoteMode(state, ref.id, 'auto'),
            'ref-vote-mode-auto');
        });
      if (switchConfirm) votes.appendChild(switchConfirm);
      var cast = Object.keys(ref.votes || {}).length;
      votes.appendChild(el('p', 'editor-note',
        cast + ' votes recorded.'));
      if (!locked && ref.voteMode === 'manual') {
        votes.appendChild(button('Generate draft votes',
          'btn btn-outline-primary', 'ref-generate-draft',
          function () {
            ui.confirm = 'ref-generate-draft';
            setUi(ui); rerender('ref-generate-draft');
          }));
        var draftConfirm = confirmBox('ref-generate-draft',
          'Replace hand-made votes with generated draft votes?',
          'Generate draft votes', function () {
            act(domain.regenerateReferendumVotes(state, ref.id),
              'ref-generate-draft');
          });
        if (draftConfirm) votes.appendChild(draftConfirm);
        var manualGrid = el('div', 'manual-grid');
        var eligible = ref.electorateSnapshot &&
          ref.electorateSnapshot.voterIds;
        (state.islanders || []).filter(function (p) {
          return !eligible || eligible.indexOf(p.id) !== -1;
        }).forEach(function (voter) {
          var row = el('div', 'stance-row');
          var voterLabel = el('div', 'stance-label');
          if (identity.createTemplateAvatar) {
            voterLabel.appendChild(identity.createTemplateAvatar(doc,
              voter, 'small'));
          }
          voterLabel.appendChild(el('strong', '', voter.name));
          row.appendChild(voterLabel);
          row.appendChild(segmented(voter.name + ' vote', [
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' }
          ], ref.votes[voter.id] || '', 'ref-manual-' + voter.id,
          function (value) {
            act(domain.setReferendumManualVote(state, ref.id,
              voter.id, value),
              'ref-manual-' + voter.id + '-' + value);
          }));
          manualGrid.appendChild(row);
        });
        votes.appendChild(manualGrid);
      }
      screen.appendChild(votes);

      var count = el('section', 'card editor-card');
      count.appendChild(el('h2', 'section-title', 'Count'));
      if (locked) {
        count.appendChild(el('p', 'editor-note',
          'This referendum is counted and locked.'));
      } else {
        var countButton = button('Count referendum',
          'btn btn-primary', 'count-referendum', function () {
            act(domain.countReferendum(state, ref.id),
              'see-ref-result');
          }, 'scale');
        countButton.disabled = !writes || cast === 0;
        count.appendChild(countButton);
      }
      screen.appendChild(count);

      var danger = el('section', 'card editor-card');
      danger.appendChild(el('h2', 'section-title',
        'Delete referendum'));
      danger.appendChild(button('Delete referendum',
        'btn btn-danger', 'delete-referendum', function () {
          ui.confirm = 'delete-referendum';
          setUi(ui); rerender('delete-referendum');
        }, 'trash'));
      var deleteConfirm = confirmBox('delete-referendum',
        'Delete this referendum? This cannot be undone.',
        'Delete referendum', function () {
          if (act(domain.deleteReferendum(state, ref.id),
              'delete-referendum')) {
            window.location.hash = '#referendums';
          }
        });
      if (deleteConfirm) danger.appendChild(deleteConfirm);
      screen.appendChild(danger);
      return screen;
    }

    if (route.name === 'election') {
      var election = (state.elections || []).filter(function (entry) {
        return entry.id === route.id;
      })[0];
      if (election) return renderElection(election);
    }
    if (route.name === 'referendum') {
      var ref = (state.referendums || []).filter(function (entry) {
        return entry.id === route.id;
      })[0];
      if (ref) return renderReferendum(ref);
    }
    return renderList();
  }

  return { parseRoute: parseRoute, renderEditors: renderEditors };
});
