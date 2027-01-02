/* Parties screen. Slim party list, prominent
   Add a party, likeability and preference-flow cards, and the
   full party form. All state changes go through shared
   domain.js transitions via boot callbacks, so the tool and MNN
   save parties identically. Monochrome surfaces, party colour
   as strong accent only. No news branding in the tool UI. */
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
  var parties = factory(deps);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = parties;
  }
  if (root) root.TLPLParties = parties;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  /* Open sections in the party form survive in-place
     rerenders. Rebuilding the member picker closed collapsed
     the form height on every selection, which clamped the
     scroll position and made the page jump. A new draft
     (different party, or Add after editing) starts closed. */
  var partyFormUi = { draftKey: null, membersOpen: false,
    logoOpen: false };
  function formUiFor(draft) {
    var key = draft ? (draft.id || 'new') : null;
    if (partyFormUi.draftKey !== key) {
      partyFormUi = { draftKey: key, membersOpen: false,
        logoOpen: false };
    }
    return partyFormUi;
  }

  function formatShare(share) {
    var value = Number(share) || 0;
    return (Math.round(value * 10) / 10).toFixed(1) + '%';
  }

  function formatDateShort(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU',
      { day: 'numeric', month: 'short' });
  }

  function partyListOrder(parties, sortMode) {
    var list = (parties || []).slice();
    if (sortMode === 'alphabetical') {
      list.sort(function (a, b) {
        return (a.name || 'Unnamed party').localeCompare(
          b.name || 'Unnamed party', 'en-AU',
          { sensitivity: 'base' });
      });
    }
    return list;
  }

  /* Inbound flow rows for one party from shared flow data,
     strongest first. Exact counts ride in the accessible
     label; the row itself shows percentage only. */
  function flowRowsFor(flowData, party) {
    if (!flowData || !party) return null;
    var targetKey = null;
    Object.keys(flowData.targets).forEach(function (key) {
      var target = flowData.targets[key];
      if (target.partyId === party.id || key === party.id) {
        targetKey = key;
      }
    });
    if (!targetKey) return null;
    return Object.keys(flowData.sources)
      .filter(function (sourceKey) {
        return sourceKey !== targetKey &&
          flowData.sources[sourceKey].voters > 0;
      })
      .map(function (sourceKey) {
        var source = flowData.sources[sourceKey];
        var flow = source.flowTo[targetKey] || 0;
        return {
          identity: source.identity,
          voters: source.voters,
          flow: flow,
          share: source.voters ? flow / source.voters * 100 : 0
        };
      })
      .sort(function (a, b) {
        return b.share - a.share || b.flow - a.flow ||
          (a.identity.partyName || '').localeCompare(
            b.identity.partyName || '');
      });
  }

  function swingWord(value) {
    if (value <= -2) return 'Strongly against';
    if (value === -1) return 'Against';
    if (value === 1) return 'Favourable';
    if (value >= 2) return 'Strongly favourable';
    return 'Neutral';
  }

  /* Form draft. Ranking is the member list, Leader rank 1 and
     Deputy Leader rank 2, exactly as main. */
  function newDraft(state, party, identity) {
    var domain = root.TLPLDomain;
    identity = identity || root.TLPLIdentity;
    var colours = identity.DEFAULT_PARTY_COLOURS;
    if (!party) {
      return {
        id: null, name: '', leaderId: '', deputyLeaderId: '',
        ranking: [], slogan: '', presidentialPolicy: '',
        mayoralPolicy: '',
        colour: colours[state.parties.length % colours.length],
        logoId: (state.parties.length * 7) %
          identity.PARTY_LOGO_COUNT,
        ideology: null, leaderLikeability: 0,
        deputyLeaderLikeability: 0, swing: {},
        previousLeaderId: '', error: ''
      };
    }
    return {
      id: party.id, name: party.name || '',
      leaderId: domain.partyLeaderId(party),
      deputyLeaderId: domain.partyDeputyLeaderId(party),
      ranking: root.TLPLCore.rankedMemberIds(
        party.memberIds || [], domain.partyLeaderId(party),
        domain.partyDeputyLeaderId(party)),
      slogan: party.slogan || '',
      presidentialPolicy: party.presidentialPolicy || '',
      mayoralPolicy: party.mayoralPolicy || '',
      colour: identity.partyColour(party),
      logoId: party.logoId,
      ideology: party.ideology,
      leaderLikeability: party.leaderLikeability || 0,
      deputyLeaderLikeability: party.deputyLeaderLikeability || 0,
      swing: Object.assign({}, party.swing || {}),
      previousLeaderId: domain.partyLeaderId(party),
      error: ''
    };
  }

  /* Keep ranking, Leader and Deputy Leader in step after a
     form change. Choosing a new Leader removes the ex-Leader
     from the party, matching main. Unticking the Deputy
     Leader promotes the next member. */
  function reconcileDraft(draft) {
    var core = root.TLPLCore;
    if (draft.previousLeaderId &&
        draft.previousLeaderId !== draft.leaderId) {
      draft.ranking = draft.ranking.filter(function (id) {
        return id !== draft.previousLeaderId;
      });
      draft.previousLeaderId = draft.leaderId;
    }
    if (draft.deputyLeaderId === draft.leaderId) {
      draft.deputyLeaderId = '';
    }
    var checked = draft.ranking.slice();
    if (draft.leaderId && checked.indexOf(draft.leaderId) === -1) {
      checked.push(draft.leaderId);
    }
    if (draft.deputyLeaderId &&
        checked.indexOf(draft.deputyLeaderId) === -1) {
      checked.push(draft.deputyLeaderId);
    }
    draft.ranking = core.rankedMemberIds(
      checked, draft.leaderId, draft.deputyLeaderId);
    draft.deputyLeaderId = draft.ranking.length > 1
      ? draft.ranking[1] : '';
    return draft;
  }

  function renderParties(doc, state, options) {
    var core = root.TLPLCore;
    var domain = root.TLPLDomain;
    var identity = root.TLPLIdentity;
    var writesEnabled = options.writesEnabled !== false;
    var sortMode = options.sortMode || 'custom';
    var draft = options.draft || null;
    var confirmDeleteId = options.confirmDeleteId || null;
    var onAdd = options.onAdd || function () {};
    var onEdit = options.onEdit || function () {};
    var onCancelForm = options.onCancelForm || function () {};
    var onDraftChange = options.onDraftChange || function () {};
    var onSaveForm = options.onSaveForm || function () {};
    var onDelete = options.onDelete || function () {};
    var onConfirmDelete = options.onConfirmDelete || function () {};
    var onMove = options.onMove || function () {};
    var onSortChange = options.onSortChange || function () {};
    /* Selective info tooltips only, through the shared dialog
       helper: the Deputy Leader's job and what preference
       flow means. Everything else is a label or a hint. One
       helper per render keeps tooltip ids unique. */
    var tooltipHelpers = null;
    function infoTooltip(label, text) {
      var dialogs = root.TLPLDialogs;
      if (!dialogs || !dialogs.createHelpers) return null;
      if (!tooltipHelpers) {
        tooltipHelpers = dialogs.createHelpers(doc, state, {
          writesEnabled: writesEnabled
        });
      }
      return tooltipHelpers.infoTooltip(label, text);
    }

    function el(tag, className, text) {
      var node = doc.createElement(tag);
      if (className) node.className = className;
      if (typeof text === 'string') node.textContent = text;
      return node;
    }
    function icon(name, className) {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = doc.createElementNS
        ? doc.createElementNS(ns, 'svg') : doc.createElement('svg');
      svg.setAttribute('class', className || 'icon');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      var use = doc.createElementNS
        ? doc.createElementNS(ns, 'use') : doc.createElement('use');
      use.setAttribute('href', '#icon-' + name);
      svg.appendChild(use);
      return svg;
    }
    function islanderById(id) {
      return (state.islanders || []).filter(function (person) {
        return person.id === id;
      })[0] || null;
    }
    function avatar(person, colour) {
      return identity.createTemplateAvatar(doc, person, 'small', colour);
    }
    function partyColour(party) { return identity.partyColour(party); }
    function band(party) {
      var strip = el('span', 'party-band');
      strip.setAttribute('aria-hidden', 'true');
      strip.style.setProperty('--party-colour', partyColour(party));
      return strip;
    }
    function standingLabel(person) {
      return core.ideologyLabel
        ? (core.ideologyLabel(person.ideology) || '') : '';
    }
    function identityMeta(person, partyText) {
      return [person.type, standingLabel(person), partyText]
        .filter(Boolean).join(' · ');
    }
    function pickerLabel(person) {
      var party = domain.partyForIslander(state, person.id);
      return person.name + ' · ' +
        identityMeta(person, party ? party.name : '');
    }

    var fragment = doc.createDocumentFragment();

    /* Header: title, count once, Add prominent at the top. */
    var head = el('div', 'parties-head');
    var headCopy = el('div', 'parties-head-copy');
    var title = el('h1', 'screen-title', 'Parties');
    title.tabIndex = -1;
    title.setAttribute('data-screen-title', '');
    headCopy.appendChild(title);
    headCopy.appendChild(el('p', 'screen-sub',
      state.parties.length + ' part' +
        (state.parties.length === 1 ? 'y' : 'ies') +
        ' on ' + (state.islandName || 'your island')));
    head.appendChild(headCopy);
    var addBtn = el('button', 'btn btn-primary parties-add');
    addBtn.type = 'button';
    addBtn.disabled = !writesEnabled || !!draft;
    addBtn.setAttribute('data-focus-key', 'add-party');
    addBtn.appendChild(icon('plus', 'icon'));
    addBtn.appendChild(el('span', '', 'Add a party'));
    addBtn.addEventListener('click', function () { onAdd(); });
    head.appendChild(addBtn);
    fragment.appendChild(head);

    if (draft) fragment.appendChild(renderForm());

    /* Slim list: identity and actions only. Leader, Deputy,
       likeability, poll share and flow live on the cards
       below, stated once. */
    var toolbar = el('div', 'parties-toolbar');
    var sortLabel = el('label', 'parties-sort');
    sortLabel.appendChild(el('span', '', 'Sort by'));
    var sort = el('select', 'form-select parties-sort-select');
    sort.setAttribute('data-focus-key', 'party-sort');
    [['custom', 'Custom order'], ['alphabetical', 'Alphabetical']]
      .forEach(function (pair) {
        var option = el('option', '', pair[1]);
        option.value = pair[0];
        if (pair[0] === sortMode) option.selected = true;
        sort.appendChild(option);
      });
    sort.value = sortMode;
    sort.addEventListener('change', function () {
      onSortChange(sort.value);
    });
    sortLabel.appendChild(sort);
    toolbar.appendChild(sortLabel);
    fragment.appendChild(toolbar);

    var ordered = partyListOrder(state.parties, sortMode);
    if (!ordered.length && !draft) {
      var empty = el('section', 'card empty-card');
      empty.appendChild(el('h2', 'empty-title', 'No parties yet'));
      empty.appendChild(el('p', 'empty-copy',
        'Create one to reuse it in an election.'));
      fragment.appendChild(empty);
    }
    var list = el('ul', 'party-list');
    ordered.forEach(function (party, index) {
      var item = el('li', 'party-row card');
      item.setAttribute('data-party-id', party.id);
      item.appendChild(band(party));
      var main = el('span', 'party-row-main');
      main.appendChild(identity.createPartyLogo(
        doc, partyColour(party), party.logoId, 'regular'));
      var copy = el('span', 'party-row-copy');
      copy.appendChild(el('strong', 'party-row-name',
        party.name || 'Unnamed party'));
      var members = core.rankedMemberIds(
        party.memberIds || [], domain.partyLeaderId(party),
        domain.partyDeputyLeaderId(party))
        .map(islanderById).filter(Boolean);
      var sub = members.length + ' member' +
        (members.length === 1 ? '' : 's');
      if (party.slogan) sub += ' · "' + party.slogan + '"';
      copy.appendChild(el('span', 'party-row-sub', sub));
      main.appendChild(copy);
      var ideology = core.normaliseIdeology(party.ideology);
      if (ideology !== null) {
        main.appendChild(el('span', 'status-chip party-ideology',
          core.ideologyLabel(ideology)));
      }
      item.appendChild(main);
      var actions = el('span', 'party-row-actions');
      if (sortMode === 'custom') {
        [['up', -1, index === 0], ['down', 1,
          index === ordered.length - 1]].forEach(function (move) {
          var btn = el('button', 'btn btn-outline-primary party-icon-btn');
          btn.type = 'button';
          btn.disabled = !writesEnabled || move[2];
          btn.setAttribute('aria-label',
            'Move ' + (party.name || 'unnamed party') + ' ' + move[0]);
          btn.setAttribute('data-focus-key',
            'move-' + move[0] + '-' + party.id);
          var glyph = icon('back', 'icon icon-' + move[0]);
          btn.appendChild(glyph);
          btn.addEventListener('click', function (event) {
            onMove(party.id, move[1], event);
          });
          actions.appendChild(btn);
        });
      }
      var edit = el('button', 'btn btn-outline-primary party-edit-btn');
      edit.type = 'button';
      edit.disabled = !writesEnabled;
      edit.setAttribute('data-focus-key', 'edit-' + party.id);
      edit.appendChild(icon('edit', 'icon'));
      edit.appendChild(el('span', '', 'Edit'));
      edit.addEventListener('click', function () { onEdit(party.id); });
      actions.appendChild(edit);
      var remove = el('button', 'btn btn-outline-primary party-icon-btn');
      remove.type = 'button';
      remove.disabled = !writesEnabled;
      remove.setAttribute('aria-label',
        'Delete ' + (party.name || 'party'));
      remove.setAttribute('data-focus-key', 'delete-' + party.id);
      remove.appendChild(icon('trash', 'icon'));
      remove.addEventListener('click', function () {
        onConfirmDelete(party.id);
      });
      actions.appendChild(remove);
      item.appendChild(actions);
      list.appendChild(item);
      if (confirmDeleteId === party.id) {
        var confirmRow = el('li', 'party-delete-confirm card');
        confirmRow.appendChild(el('p', 'party-delete-copy',
          'Delete ' + (party.name || 'this party') +
          '? Existing elections keep their saved party details; ' +
          'it will no longer be available for future elections. ' +
          'This cannot be undone.'));
        var confirmActions = el('span', 'party-delete-actions');
        var cancel = el('button', 'btn btn-outline-primary', 'Cancel');
        cancel.type = 'button';
        cancel.setAttribute('data-focus-key', 'delete-cancel');
        cancel.addEventListener('click', function () {
          onConfirmDelete(null);
        });
        var confirm = el('button', 'btn btn-danger', 'Delete');
        confirm.type = 'button';
        confirm.setAttribute('data-focus-key', 'delete-confirm');
        confirm.addEventListener('click', function () {
          onDelete(party.id);
        });
        confirmActions.appendChild(cancel);
        confirmActions.appendChild(confirm);
        confirmRow.appendChild(confirmActions);
        list.appendChild(confirmRow);
      }
    });
    fragment.appendChild(list);

    /* Likeability and preference flow. Basis stated once. */
    if (state.parties.length) {
      var flowData = domain.recentPreferenceFlow(state);
      var section = el('section', 'flow-section');
      section.setAttribute('aria-label',
        'Likeability and preference flow');
      var flowHead = el('div', 'section-head');
      var flowTitleRow = el('div', 'section-title-row');
      flowTitleRow.appendChild(el('h2', 'section-title',
        'Likeability and preference flow'));
      var flowTip = infoTooltip('About preference flow',
        'Preferences from shows the share of another ' +
        'party\'s ' +
        'first-preference voters in recent polls whose ' +
        'next preference was this party. It is association ' +
        'only: polling also moves with ideology, membership, ' +
        'swing and the sample.');
      if (flowTip) flowTitleRow.appendChild(flowTip);
      flowHead.appendChild(flowTitleRow);
      flowHead.appendChild(el('p', 'section-note', flowData
        ? 'Last ' + flowData.polls.length +
          (flowData.polls.length === 1 ? ' poll' : ' polls') +
          ' of ' + flowData.itemName + ' (' +
          formatDateShort(flowData.latestAt) + ', ' +
          flowData.sampledBallots + ' sampled ballots)'
        : 'Preference flow starts with the next poll.'));
      section.appendChild(flowHead);
      var cards = el('div', 'flow-cards');
      state.parties.forEach(function (party) {
        cards.appendChild(flowCard(party, flowData));
      });
      section.appendChild(cards);
      fragment.appendChild(section);
    }

    function flowCard(party, flowData) {
      var card = el('article', 'flow-card card');
      card.setAttribute('data-party-id', party.id);
      card.appendChild(band(party));
      var cardHead = el('div', 'flow-card-head');
      cardHead.appendChild(identity.createPartyLogo(
        doc, partyColour(party), party.logoId, 'regular'));
      cardHead.appendChild(el('strong', 'flow-card-name',
        party.name || 'Unnamed party'));
      card.appendChild(cardHead);

      [['Leader', islanderById(domain.partyLeaderId(party)),
        core.normaliseLikeability(party.leaderLikeability) || 0],
       ['Deputy Leader',
        islanderById(domain.partyDeputyLeaderId(party)),
        core.normaliseLikeability(party.deputyLeaderLikeability) || 0]
      ].forEach(function (role) {
        var row = el('div', 'flow-person');
        if (role[1]) row.appendChild(avatar(role[1], partyColour(party)));
        else row.appendChild(el('span', 'flow-person-empty'));
        var who = el('span', 'flow-person-who');
        who.appendChild(el('span', 'flow-person-name',
          role[1] ? role[1].name : 'No ' + role[0] + ' yet'));
        who.appendChild(el('span', 'flow-person-role', role[0]));
        row.appendChild(who);
        var scale = el('span', 'flow-scale');
        scale.setAttribute('role', 'img');
        scale.setAttribute('aria-label', role[1]
          ? role[1].name + ' is ' + core.likeabilityLabel(role[2])
          : 'No ' + role[0] + ' to rate');
        core.LIKEABILITY_LABELS.forEach(function (label, index) {
          var dot = el('span', 'flow-scale-dot' +
            (role[1] && index - 2 === role[2] ? ' is-active' : ''));
          if (role[1] && index - 2 === role[2]) {
            dot.style.setProperty('--party-colour', partyColour(party));
          }
          scale.appendChild(dot);
        });
        var rating = el('span', 'flow-rating');
        rating.appendChild(scale);
        rating.appendChild(el('span', 'flow-person-value',
          role[1] ? core.likeabilityLabel(role[2]) : 'Not rated'));
        row.appendChild(rating);
        card.appendChild(row);
      });

      var poll = domain.latestPollShareForParty(state, party.id);
      var pollRow = el('div', 'flow-poll');
      if (poll) {
        var track = el('span', 'flow-track');
        track.setAttribute('role', 'img');
        track.setAttribute('aria-label',
          'Latest recorded share ' +
          formatShare(poll.latest.row.share) + ' in ' +
          poll.latest.poll.itemName + ', ' +
          formatDateShort(poll.latest.poll.conductedAt));
        var fill = el('span', 'flow-fill');
        fill.style.width = Math.max(0, Math.min(100,
          poll.latest.row.share)) + '%';
        fill.style.setProperty('--party-colour', partyColour(party));
        track.appendChild(fill);
        pollRow.appendChild(track);
        pollRow.appendChild(el('span', 'flow-poll-value',
          formatShare(poll.latest.row.share)));
        var change = poll.previous
          ? poll.latest.row.share - poll.previous.row.share : null;
        var chipText = change === null ? 'New'
          : Math.abs(change) < 0.05 ? 'Steady'
          : (change > 0 ? '+' : '') +
            (Math.round(change * 10) / 10).toFixed(1) + ' pts';
        pollRow.appendChild(el('span', 'status-chip flow-change',
          chipText));
      } else {
        pollRow.appendChild(el('span', 'flow-empty-note',
          'No polling yet'));
      }
      card.appendChild(pollRow);

      card.appendChild(el('p', 'flow-title', 'Preferences from'));
      var rows = flowRowsFor(flowData, party);
      if (!flowData) {
        card.appendChild(el('p', 'flow-empty-note',
          'No preference flow recorded yet.'));
      } else if (!rows) {
        card.appendChild(el('p', 'flow-empty-note',
          'Not in the recent polls used here.'));
      } else {
        var flowList = el('div', 'flow-list');
        rows.forEach(function (rowData) {
          var row = el('div', 'flow-row' +
            (rowData.flow === 0 ? ' is-zero' : ''));
          var dot = el('span', 'flow-source-dot');
          dot.setAttribute('aria-hidden', 'true');
          dot.style.setProperty('--party-colour',
            rowData.identity.colour || '');
          row.appendChild(dot);
          row.appendChild(el('span', 'flow-source-name',
            rowData.identity.partyName || 'Unnamed party'));
          var track = el('span', 'flow-track');
          track.setAttribute('role', 'img');
          track.setAttribute('aria-label',
            rowData.flow + ' of ' + rowData.voters + ' ' +
            (rowData.identity.partyName || 'Unnamed party') +
            ' first-preference voters put ' +
            (party.name || 'this party') + ' next (' +
            formatShare(rowData.share) + ')');
          var fill = el('span', 'flow-fill');
          fill.style.width = Math.max(0, Math.min(100,
            rowData.share)) + '%';
          fill.style.setProperty('--party-colour',
            rowData.identity.colour || '');
          track.appendChild(fill);
          row.appendChild(track);
          row.appendChild(el('span', 'flow-value',
            formatShare(rowData.share)));
          flowList.appendChild(row);
        });
        card.appendChild(flowList);
      }
      return card;
    }

    function renderForm() {
      var form = el('form', 'party-form card');
      form.setAttribute('data-party-form', '');
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        onSaveForm();
      });
      var formHead = el('div', 'party-form-head');
      formHead.appendChild(identity.createPartyLogo(
        doc, draft.colour, draft.logoId, 'regular'));
      formHead.appendChild(el('h2', 'party-form-title',
        draft.id ? 'Edit party' : 'New party'));
      form.appendChild(formHead);

      function section(titleText, iconName) {
        var wrap = el('section', 'party-form-section');
        var heading = el('h3', 'party-form-section-title');
        heading.appendChild(icon(iconName, 'icon'));
        heading.appendChild(el('span', '', titleText));
        wrap.appendChild(heading);
        form.appendChild(wrap);
        return wrap;
      }
      function field(wrap, labelText, control, hint, tooltip) {
        var box = el('div', 'party-field');
        var label = el('label', 'party-field-label', labelText);
        if (control.id) label.setAttribute('for', control.id);
        if (tooltip) {
          var labelRow = el('div', 'party-field-label-row');
          labelRow.appendChild(label);
          var tip = infoTooltip('About ' + labelText, tooltip);
          if (tip) labelRow.appendChild(tip);
          box.appendChild(labelRow);
        } else {
          box.appendChild(label);
        }
        box.appendChild(control);
        if (hint) box.appendChild(el('p', 'party-field-hint', hint));
        wrap.appendChild(box);
        return box;
      }
      function textInput(id, value, maxLength, placeholder) {
        var input = el('input', 'form-control');
        input.type = 'text';
        input.id = id;
        input.value = value || '';
        if (maxLength) input.maxLength = maxLength;
        if (placeholder) input.placeholder = placeholder;
        input.autocomplete = 'off';
        input.setAttribute('data-focus-key', id);
        return input;
      }
      function autoGrow(input) {
        if (!input || input.tagName !== 'TEXTAREA') return;
        input.style.height = 'auto';
        input.style.height = Math.max(48, input.scrollHeight) + 'px';
      }
      function textArea(id, value, maxLength, placeholder) {
        var input = el('textarea', 'form-control party-textarea');
        input.id = id;
        input.rows = 1;
        input.value = value || '';
        /* Grandfathered longer text stays editable, never cut. */
        if (maxLength) {
          input.maxLength = Math.max(maxLength,
            String(value || '').length);
        }
        if (placeholder) input.placeholder = placeholder;
        input.autocomplete = 'off';
        input.setAttribute('data-focus-key', id);
        input.setAttribute('data-auto-grow', '');
        return input;
      }
      function bindText(input, key) {
        input.addEventListener('input', function () {
          /* Single-line fields: Enter must not add a newline. */
          if (input.tagName === 'TEXTAREA' &&
              /\n/.test(input.value)) {
            var pos = input.selectionStart;
            input.value = input.value.replace(/\s*\n\s*/g, ' ');
            if (pos !== null) {
              input.setSelectionRange(Math.min(pos,
                input.value.length), Math.min(pos,
                input.value.length));
            }
          }
          draft[key] = input.value;
          draft.error = '';
          autoGrow(input);
          onDraftChange(draft, false);
        });
        autoGrow(input);
      }
      function selectInput(id, options, value) {
        var select = el('select', 'form-select');
        select.id = id;
        select.setAttribute('data-focus-key', id);
        options.forEach(function (pair) {
          var option = el('option', '', pair[1]);
          option.value = pair[0];
          if (String(pair[0]) === String(value)) option.selected = true;
          if (pair[2]) option.disabled = true;
          select.appendChild(option);
        });
        select.value = value === null || value === undefined
          ? '' : String(value);
        return select;
      }

      /* Identity */
      var identitySection = section('Identity', 'flag');
      var identityGrid = el('div', 'party-form-grid');
      identitySection.appendChild(identityGrid);
      var nameInput = textArea('appPartyName', draft.name, 60);
      bindText(nameInput, 'name');
      field(identityGrid, 'Party name', nameInput);
      var colourWrap = el('div', 'party-colour-row');
      var colourInput = el('input', 'party-colour-input');
      colourInput.type = 'color';
      colourInput.id = 'appPartyColour';
      colourInput.value = draft.colour;
      colourInput.setAttribute('aria-label', 'Party colour');
      colourInput.setAttribute('data-focus-key', 'appPartyColour');
      colourInput.addEventListener('input', function () {
        draft.colour = colourInput.value;
        onDraftChange(draft, true);
      });
      colourWrap.appendChild(colourInput);
      colourWrap.appendChild(el('span', 'party-colour-value',
        draft.colour));
      var formUi = formUiFor(draft);
      var logoDetails = el('details', 'party-logo-picker');
      logoDetails.open = !!formUi.logoOpen;
      logoDetails.addEventListener('toggle', function () {
        formUi.logoOpen = !!logoDetails.open;
      });
      var logoSummary = el('summary', 'party-logo-summary');
      logoSummary.appendChild(identity.createPartyLogo(
        doc, draft.colour, draft.logoId, 'regular'));
      logoSummary.appendChild(el('span', '', 'Choose emblem'));
      logoDetails.appendChild(logoSummary);
      var logoGrid = el('div', 'party-logo-grid');
      for (var logoIndex = 0;
          logoIndex < identity.PARTY_LOGO_COUNT; logoIndex++) {
        (function (index) {
          var btn = el('button', 'party-logo-option' +
            (index === draft.logoId ? ' is-selected' : ''));
          btn.type = 'button';
          btn.setAttribute('aria-label', 'Emblem ' + (index + 1));
          btn.setAttribute('aria-pressed',
            String(index === draft.logoId));
          btn.setAttribute('data-focus-key', 'logo-' + index);
          btn.appendChild(identity.createPartyLogo(
            doc, draft.colour, index, 'regular'));
          btn.addEventListener('click', function () {
            draft.logoId = index;
            onDraftChange(draft, true);
          });
          logoGrid.appendChild(btn);
        })(logoIndex);
      }
      logoDetails.appendChild(logoGrid);
      colourWrap.appendChild(logoDetails);
      field(identityGrid, 'Colour and emblem', colourWrap);
      var sloganInput = textArea('appPartySlogan', draft.slogan, 48,
        'e.g. Look after each other.');
      bindText(sloganInput, 'slogan');
      field(identityGrid, 'Slogan', sloganInput,
        'A short phrase people remember. Up to 48 characters.');

      /* Leadership */
      var leadership = section('Leadership', 'crown');
      var leaderGrid = el('div', 'party-form-grid');
      leadership.appendChild(leaderGrid);
      var leaderOptions = [['', 'Choose a Leader']].concat(
        state.islanders.map(function (person) {
          return [person.id, pickerLabel(person)];
        }));
      var leaderSelect = selectInput(
        'appPartyLeader', leaderOptions, draft.leaderId);
      leaderSelect.addEventListener('change', function () {
        draft.leaderId = leaderSelect.value;
        reconcileDraft(draft);
        onDraftChange(draft, true);
      });
      field(leaderGrid, 'Leader (Presidential candidate)', leaderSelect);
      var deputyOptions = [['', 'No Deputy Leader yet',
        draft.ranking.length > 1]].concat(
        state.islanders.filter(function (person) {
          return person.id !== draft.leaderId;
        }).map(function (person) {
          return [person.id, pickerLabel(person)];
        }));
      var deputySelect = selectInput(
        'appPartyDeputy', deputyOptions, draft.deputyLeaderId);
      deputySelect.addEventListener('change', function () {
        draft.deputyLeaderId = deputySelect.value;
        if (draft.deputyLeaderId &&
            draft.ranking.indexOf(draft.deputyLeaderId) === -1) {
          draft.ranking.push(draft.deputyLeaderId);
        }
        reconcileDraft(draft);
        onDraftChange(draft, true);
      });
      field(leaderGrid, 'Deputy Leader (Mayoral candidate)',
        deputySelect,
        'Filled in automatically when a mayoral election is made.',
        'The Deputy Leader is this party\'s Mayoral ' +
        'candidate, ' +
        'and the Leader is the Presidential candidate. With ' +
        'no Deputy Leader yet, the Leader stands for Mayor ' +
        'instead. Mayoral elections use the Deputy Leader ' +
        'likeability rating.');
      var likeOptions = core.LIKEABILITY_LABELS.map(
        function (label, index) { return [index - 2, label]; });
      var leaderLike = selectInput('appLeaderLikeability',
        likeOptions, draft.leaderLikeability);
      leaderLike.addEventListener('change', function () {
        draft.leaderLikeability = parseInt(leaderLike.value, 10);
        onDraftChange(draft, false);
      });
      var leaderPerson = islanderById(draft.leaderId);
      field(leaderGrid, 'Leader likeability' +
        (leaderPerson ? ' (' + leaderPerson.name + ')' : ''),
        leaderLike, 'Used in Presidential elections.');
      var deputyLike = selectInput('appDeputyLikeability',
        likeOptions, draft.deputyLeaderLikeability);
      deputyLike.addEventListener('change', function () {
        draft.deputyLeaderLikeability = parseInt(deputyLike.value, 10);
        onDraftChange(draft, false);
      });
      var deputyPerson = islanderById(draft.deputyLeaderId);
      field(leaderGrid, 'Deputy Leader likeability' +
        (deputyPerson ? ' (' + deputyPerson.name + ')' : ''),
        deputyLike, 'Used in mayoral elections.');

      /* Platform */
      var platform = section('Platform', 'book');
      var platformGrid = el('div', 'party-form-grid');
      platform.appendChild(platformGrid);
      var presInput = textArea('appPresidentialPolicy',
        draft.presidentialPolicy, 140,
        'e.g. Build a new library and open it every day.');
      bindText(presInput, 'presidentialPolicy');
      field(platformGrid, 'Presidential Policy', presInput,
        'One island-wide promise. Up to 140 characters.');
      var mayorInput = textArea('appMayoralPolicy',
        draft.mayoralPolicy, 140,
        'e.g. Fix the town paths and keep the hall open late.');
      bindText(mayorInput, 'mayoralPolicy');
      field(platformGrid, 'Mayoral Policy', mayorInput,
        'One local promise for the Mayor. Up to 140 characters.');
      var ideologyOptions = [['', 'Choose an ideology']].concat(
        core.IDEOLOGY_LABELS.map(function (label, index) {
          return [index - 2, label];
        }));
      var ideologySelect = selectInput('appPartyIdeology',
        ideologyOptions, draft.ideology);
      ideologySelect.addEventListener('change', function () {
        draft.ideology = ideologySelect.value === ''
          ? null : parseInt(ideologySelect.value, 10);
        onDraftChange(draft, false);
      });
      field(platformGrid, 'Ideology', ideologySelect,
        'Progressive to Traditional. Shapes how they vote.');

      /* People */
      var people = section('People', 'users');
      var memberDetails = el('details', 'party-members');
      memberDetails.open = !!formUi.membersOpen;
      memberDetails.addEventListener('toggle', function () {
        formUi.membersOpen = !!memberDetails.open;
      });
      var summary = el('summary', 'party-members-summary',
        'Choose residents · ' + draft.ranking.length + ' selected');
      memberDetails.appendChild(summary);
      var families = Object.keys(core.PERSONALITIES);
      var hasResidents = false;
      families.forEach(function (family) {
        var residents = state.islanders.filter(function (person) {
          return person.family === family;
        });
        if (!residents.length) return;
        hasResidents = true;
        var group = el('div', 'party-member-group');
        var groupHead = el('div', 'party-member-group-head');
        var familyTitle = el('strong', 'party-member-family', family);
        var familyToken = family.toLowerCase().replace(/\s+/g, '-');
        familyTitle.style.setProperty('--family-colour',
          'var(--family-' + familyToken + ')');
        familyTitle.style.setProperty('--family-accent',
          'var(--family-' + familyToken + '-accent)');
        groupHead.appendChild(familyTitle);
        groupHead.appendChild(el('span', 'party-member-count',
          residents.length + (residents.length === 1
            ? ' resident' : ' residents')));
        group.appendChild(groupHead);
        var optionsGrid = el('div', 'party-member-options');
        residents.forEach(function (person) {
          var label = el('label', 'party-member-check');
          var box = el('input', 'form-check-input');
          box.type = 'checkbox';
          box.value = person.id;
          box.checked = draft.ranking.indexOf(person.id) !== -1;
          box.disabled = person.id === draft.leaderId;
          box.setAttribute('data-focus-key', 'member-' + person.id);
          box.addEventListener('change', function () {
            if (box.checked) {
              if (draft.ranking.indexOf(person.id) === -1) {
                draft.ranking.push(person.id);
              }
            } else {
              draft.ranking = draft.ranking.filter(function (id) {
                return id !== person.id;
              });
              if (draft.deputyLeaderId === person.id) {
                draft.deputyLeaderId = '';
              }
            }
            reconcileDraft(draft);
            onDraftChange(draft, true);
          });
          label.appendChild(box);
          label.appendChild(avatar(person, draft.colour));
          var text = el('span', 'party-member-copy');
          text.appendChild(el('strong', 'party-member-name',
            person.name));
          text.appendChild(el('span', 'party-member-type',
            identityMeta(person)));
          var memberParty = domain.partyForIslander(state, person.id);
          if (memberParty) {
            text.appendChild(el('span', 'party-member-party',
              memberParty.name));
          }
          label.appendChild(text);
          optionsGrid.appendChild(label);
        });
        group.appendChild(optionsGrid);
        memberDetails.appendChild(group);
      });
      if (!hasResidents) {
        memberDetails.appendChild(el('p', 'party-field-hint',
          'Add islanders first to choose party members.'));
      }
      people.appendChild(memberDetails);

      var rankingWrap = el('div', 'party-ranking');
      rankingWrap.appendChild(el('h4', 'party-ranking-title',
        'Ranking'));
      if (!draft.ranking.length) {
        rankingWrap.appendChild(el('p', 'party-field-hint',
          'Choose a Leader and members to set the ranking.'));
      }
      draft.ranking.forEach(function (id, index) {
        var person = islanderById(id);
        if (!person) return;
        var row = el('div', 'party-ranking-row');
        row.appendChild(el('span', 'party-ranking-rank',
          String(index + 1)));
        row.appendChild(avatar(person, draft.colour));
        var rankCopy = el('span', 'party-ranking-copy');
        rankCopy.appendChild(el('span', 'party-ranking-name',
          person.name + (index === 0 && id === draft.leaderId
            ? ' (Leader)' : index === 1 ? ' (Deputy Leader)' : '')));
        rankCopy.appendChild(el('span', 'party-ranking-meta',
          identityMeta(person)));
        row.appendChild(rankCopy);
        var actions = el('span', 'party-ranking-actions');
        [['up', -1], ['down', 1]].forEach(function (move) {
          var btn = el('button', 'btn btn-outline-primary party-icon-btn');
          btn.type = 'button';
          btn.disabled = (move[1] < 0 && index === 0) ||
            (move[1] > 0 && index >= draft.ranking.length - 1);
          btn.setAttribute('aria-label',
            'Move ' + person.name + ' ' + move[0] + ' in the ranking');
          btn.setAttribute('data-focus-key',
            'rank-' + move[0] + '-' + id);
          btn.appendChild(icon('back', 'icon icon-' + move[0]));
          btn.addEventListener('click', function () {
            var from = draft.ranking.indexOf(id);
            var to = from + move[1];
            if (from < 0 || to < 0 || to >= draft.ranking.length) return;
            draft.ranking.splice(from, 1);
            draft.ranking.splice(to, 0, id);
            var newLeaderId = draft.ranking[0] || '';
            if (newLeaderId && draft.leaderId !== newLeaderId) {
              draft.leaderId = newLeaderId;
              draft.previousLeaderId = newLeaderId;
            }
            draft.deputyLeaderId = draft.ranking.length > 1
              ? draft.ranking[1] : '';
            reconcileDraft(draft);
            onDraftChange(draft, true);
          });
          actions.appendChild(btn);
        });
        row.appendChild(actions);
        rankingWrap.appendChild(row);
      });
      people.appendChild(rankingWrap);

      /* Relationships */
      var relationships = section('Relationships', 'globe');
      var swingList = el('div', 'party-swing-list');
      var others = state.parties.filter(function (party) {
        return !draft.id || party.id !== draft.id;
      });
      function swingRow(targetId, name, colour) {
        var row = el('div', 'party-swing-row');
        var label = el('label', 'party-swing-label');
        var swatch = el('span', 'party-swing-swatch');
        swatch.setAttribute('aria-hidden', 'true');
        if (colour) swatch.style.setProperty('--party-colour', colour);
        label.appendChild(swatch);
        label.appendChild(el('span', '', name));
        row.appendChild(label);
        var slider = el('input', 'form-range party-swing-slider');
        slider.type = 'range';
        slider.min = '-2';
        slider.max = '2';
        slider.step = '1';
        slider.value = String(draft.swing[targetId] || 0);
        slider.setAttribute('aria-label', 'Swing towards ' + name);
        slider.setAttribute('data-focus-key', 'swing-' + targetId);
        var valueLabel = el('span', 'party-swing-value',
          swingWord(draft.swing[targetId] || 0));
        slider.addEventListener('input', function () {
          var value = parseInt(slider.value, 10) || 0;
          if (value) draft.swing[targetId] = value;
          else delete draft.swing[targetId];
          valueLabel.textContent = swingWord(value);
          onDraftChange(draft, false);
        });
        row.appendChild(slider);
        row.appendChild(valueLabel);
        swingList.appendChild(row);
      }
      others.forEach(function (other) {
        swingRow(other.id, other.name, partyColour(other));
      });
      swingRow(core.SWING_INDEPENDENTS_KEY, 'Independents (all)', null);
      if (!others.length) {
        swingList.appendChild(el('p', 'party-field-hint',
          'Add another party to set swing towards it.'));
      }
      relationships.appendChild(swingList);

      if (draft.error) {
        var error = el('p', 'party-form-error', draft.error);
        error.setAttribute('role', 'alert');
        form.appendChild(error);
      }
      var formActions = el('div', 'party-form-actions');
      var cancel = el('button', 'btn btn-outline-primary', 'Cancel');
      cancel.type = 'button';
      cancel.setAttribute('data-focus-key', 'party-cancel');
      cancel.addEventListener('click', function () { onCancelForm(); });
      var save = el('button', 'btn btn-primary',
        draft.id ? 'Save party' : 'Add party');
      save.type = 'submit';
      save.disabled = !writesEnabled;
      save.setAttribute('data-focus-key', 'party-save');
      formActions.appendChild(cancel);
      formActions.appendChild(save);
      form.appendChild(formActions);

      if (draft.id) {
        var danger = el('div', 'party-danger');
        if (confirmDeleteId === draft.id) {
          danger.appendChild(el('p', 'party-delete-copy',
            'Delete this party? Existing elections keep their ' +
            'saved party details. This cannot be undone.'));
          var dangerActions = el('span', 'party-delete-actions');
          var keep = el('button', 'btn btn-outline-primary', 'Cancel');
          keep.type = 'button';
          keep.addEventListener('click', function () {
            onConfirmDelete(null);
          });
          var confirm = el('button', 'btn btn-danger', 'Delete');
          confirm.type = 'button';
          confirm.addEventListener('click', function () {
            onDelete(draft.id);
          });
          dangerActions.appendChild(keep);
          dangerActions.appendChild(confirm);
          danger.appendChild(dangerActions);
        } else {
          var deleteBtn = el('button',
            'btn btn-outline-primary party-delete-btn');
          deleteBtn.type = 'button';
          deleteBtn.disabled = !writesEnabled;
          deleteBtn.appendChild(icon('trash', 'icon'));
          deleteBtn.appendChild(el('span', '', 'Delete party'));
          deleteBtn.addEventListener('click', function () {
            onConfirmDelete(draft.id);
          });
          danger.appendChild(deleteBtn);
        }
        form.appendChild(danger);
      }
      return form;
    }

    /* Textareas measure only once in the document. */
    if (typeof window !== 'undefined' &&
        window.requestAnimationFrame) {
      var growInputs = fragment.querySelectorAll
        ? Array.prototype.slice.call(
            fragment.querySelectorAll('textarea[data-auto-grow]'))
        : [];
      window.requestAnimationFrame(function () {
        growInputs.forEach(function (input) {
              input.style.height = 'auto';
              input.style.height =
                Math.max(48, input.scrollHeight) + 'px';
            });
      });
    }
    return fragment;
  }

  return {
    formatShare: formatShare,
    partyListOrder: partyListOrder,
    flowRowsFor: flowRowsFor,
    swingWord: swingWord,
    newDraft: newDraft,
    reconcileDraft: reconcileDraft,
    renderParties: renderParties
  };
});
