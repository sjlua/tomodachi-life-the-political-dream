/* Beta Polling screen (Phase 7). Conducting polls lives in
   the tool, as on main: pick an uncounted vote, choose a
   sample from 10 to 70 percent, and the shared domain
   transition appends one snapshot record. The MNN polling
   desk stays read-only over those snapshots. Deleting saved
   polls (one, one vote's worth, or all) also lives here.
   A poll never changes real votes, results or offices. */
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
  if (root) root.TLPLBetaPolling = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  var core = root.TLPLCore || {};
  var domain = root.TLPLDomain || {};
  var dialogs = root.TLPLBetaDialogs || {};

  function renderPolling(doc, state, options) {
    options = options || {};
    var ui = options.ui || {};
    if (typeof ui.percent !== 'number') ui.percent = 30;
    var h = dialogs.createHelpers(doc, state, options);
    var el = h.el;

    var screen = el('section', 'editor-screen polling-screen');
    var head = h.head('Manage', 'Polling', '#home', 'Back');
    var sub = el('p', 'screen-sub',
      'Poll an uncounted vote before it is counted. ' +
      'Results and trends are on the MNN polling desk.');
    head.querySelector('.editor-head-copy').appendChild(sub);
    screen.appendChild(head);
    var err = h.errorNode();
    if (err) screen.appendChild(err);

    var items = domain.pollableItems(state);
    var selected = null;
    items.forEach(function (item) {
      if (ui.selection && item.kind === ui.selection.kind &&
          item.id === ui.selection.id && item.ready) {
        selected = item;
      }
    });
    if (ui.selection && !selected) ui.selection = null;

    var card = el('section', 'card editor-card');
    card.appendChild(el('h2', 'section-title', 'Conduct a poll'));
    if (!items.length) {
      card.appendChild(el('p', 'empty-note',
        'Nothing to poll yet. Add an election or referendum ' +
        'that has not been counted, and MNN can poll it.'));
    }
    var list = el('ul', 'vote-list polling-list');
    items.forEach(function (item) {
      var row = el('li', 'vote-row polling-row');
      var copy = el('span', 'polling-copy');
      copy.appendChild(el('strong', '', item.name));
      copy.appendChild(el('span', 'polling-sub',
        item.ready ? item.sub : item.sub + ' · ' + item.reason));
      row.appendChild(copy);
      var isSelected = !!selected && selected.id === item.id &&
        selected.kind === item.kind;
      var btn = h.button(isSelected ? 'Selected' : 'Poll this',
        'btn ' + (isSelected ? 'btn-primary'
          : 'btn-outline-primary'),
        'poll-select-' + item.kind + '-' + item.id, function () {
          ui.selection = isSelected ? null
            : { kind: item.kind, id: item.id };
          if (isSelected) ui.percent = 30;
          ui.lastPollId = null;
          h.setUi(ui);
          h.rerender('poll-select-' + item.kind + '-' + item.id);
        });
      btn.disabled = !item.ready || !h.writes;
      btn.setAttribute('aria-pressed', String(isSelected));
      row.appendChild(btn);
      list.appendChild(row);
    });
    if (items.length) card.appendChild(list);

    if (selected) {
      var controls = el('div', 'polling-controls');
      var sample = core.pollSampleSize
        ? core.pollSampleSize(state.islanders.length, ui.percent)
        : 0;
      var labelRow = el('div', 'polling-share-row-label');
      var label = el('label', 'polling-share-label',
        'Share of islanders polled');
      label.setAttribute('for', 'betaPollingShare');
      labelRow.appendChild(label);
      labelRow.appendChild(h.infoTooltip(
        'About the polling sample',
        'MNN polls between 10% and 70% of islanders, never ' +
        'everyone, so a poll previews the result without ' +
        'revealing it. A poll is a simulation only: it does ' +
        'not change any votes, results or offices.'));
      controls.appendChild(labelRow);
      var slider = doc.createElement('input');
      slider.type = 'range';
      slider.id = 'betaPollingShare';
      slider.className = 'polling-slider';
      slider.min = '10';
      slider.max = '70';
      slider.step = '10';
      slider.value = String(ui.percent);
      slider.setAttribute('data-focus-key', 'polling-share');
      slider.disabled = !h.writes;
      slider.addEventListener('input', function () {
        ui.percent = Number(slider.value) || 30;
        h.setUi(ui);
        var value = controls.querySelector('.polling-share-value');
        if (value) {
          value.textContent = shareText();
        }
      });
      controls.appendChild(slider);
      function shareText() {
        var count = core.pollSampleSize
          ? core.pollSampleSize(state.islanders.length, ui.percent)
          : sample;
        return ui.percent + '%, about ' + count + ' of ' +
          state.islanders.length +
          (state.islanders.length === 1
            ? ' islander.' : ' islanders.');
      }
      controls.appendChild(el('p', 'polling-share-value',
        shareText()));
      controls.appendChild(el('p', 'editor-note',
        'Smaller samples are less reliable: a 10% poll can ' +
        'point the wrong way, and even a 70% poll is a ' +
        'projection, not the result.'));
      var conduct = h.button('Conduct MNN poll', 'btn btn-primary',
        'poll-conduct', function () {
          var result = domain.conductPoll(state, {
            kind: selected.kind, itemId: selected.id,
            percent: ui.percent
          }, options.makeId);
          if (result.error) {
            ui.error = result.error;
            h.setUi(ui);
            h.rerender('poll-conduct');
            return;
          }
          ui.lastPollId = result.poll.id;
          ui.error = '';
          h.setUi(ui);
          h.persist('poll-again');
        }, 'chart');
      controls.appendChild(conduct);
      card.appendChild(controls);
    }

    var lastPoll = null;
    (state.polls || []).forEach(function (poll) {
      if (poll.id === ui.lastPollId) lastPoll = poll;
    });
    if (lastPoll) {
      var resultCard = el('section', 'polling-result');
      resultCard.setAttribute('aria-live', 'polite');
      resultCard.appendChild(el('h3', 'section-title',
        lastPoll.itemName));
      resultCard.appendChild(el('p', 'polling-outcome',
        lastPoll.outcomeText));
      resultCard.appendChild(el('p', 'editor-note',
        'MNN polled ' + lastPoll.sampleSize + ' of ' +
        lastPoll.electorateSize + ' islanders (' +
        lastPoll.percent + '%). Saved to polling history.'));
      if (lastPoll.kind === 'referendum') {
        resultCard.appendChild(el('p', '',
          'Yes ' + domain.pollingShareLabel(lastPoll.yesShare) +
          ' · No ' + domain.pollingShareLabel(lastPoll.noShare)));
      } else {
        var shares = el('ul', 'polling-shares');
        (lastPoll.partyShares || []).forEach(function (row) {
          var li = el('li', 'polling-share-row');
          var name = el('span', 'polling-share-name',
            domain.pollingPartyDisplayName(state, row, lastPoll));
          li.appendChild(name);
          var track = el('span', 'flow-track polling-track');
          var fill = el('span', 'flow-fill');
          fill.style.width = Math.max(0, Math.min(100, row.share)) + '%';
          if (row.colour) {
            fill.style.setProperty('--party-colour', row.colour);
            fill.style.background = row.colour;
          }
          track.appendChild(fill);
          li.appendChild(track);
          li.appendChild(el('span', 'polling-share-figure',
            domain.pollingShareLabel(row.share)));
          shares.appendChild(li);
        });
        resultCard.appendChild(shares);
      }
      var actions = el('div', 'editor-actions polling-actions');
      actions.appendChild(h.button('Poll again with a new sample',
        'btn btn-outline-primary', 'poll-again', function () {
          var result = domain.conductPoll(state, {
            kind: lastPoll.kind, itemId: lastPoll.itemId,
            percent: ui.percent
          }, options.makeId);
          if (result.error) {
            ui.error = result.error;
            h.setUi(ui);
            h.rerender('poll-again');
            return;
          }
          ui.lastPollId = result.poll.id;
          h.setUi(ui);
          h.persist('poll-again');
        }));
      actions.appendChild(h.link('Open MNN polling desk',
        'mnn/#/polling', 'btn btn-outline-primary',
        'poll-desk-link', 'chart'));
      resultCard.appendChild(actions);
      card.appendChild(resultCard);
    }
    screen.appendChild(card);

    /* Saved polls: delete one, one vote's worth, or all. */
    var saved = (state.polls || []).slice().sort(function (a, b) {
      return (b.conductedAt || 0) - (a.conductedAt || 0);
    });
    var savedCard = el('section', 'card editor-card');
    savedCard.appendChild(el('h2', 'section-title', 'Saved polls'));
    if (!saved.length) {
      savedCard.appendChild(el('p', 'empty-note',
        'No saved polls yet.'));
    } else {
      var groups = {};
      var groupOrder = [];
      saved.forEach(function (poll) {
        var key = poll.kind + ':' + poll.itemId;
        if (!groups[key]) {
          groups[key] = { name: poll.itemName, polls: [] };
          groupOrder.push(key);
        }
        groups[key].polls.push(poll);
      });
      groupOrder.forEach(function (key) {
        var group = groups[key];
        var groupHead = el('div', 'polling-group-head');
        groupHead.appendChild(el('h3', 'polling-group-title',
          group.name));
        groupHead.appendChild(h.button(
          'Delete polling for this vote',
          'btn btn-outline-primary',
          'poll-delete-group-' + key, function () {
            h.askConfirm('poll-delete-group-' + key,
              'confirm-poll-delete-group-' + key);
          }));
        savedCard.appendChild(groupHead);
        var confirmGroup = h.confirmBox(
          'poll-delete-group-' + key,
          'Delete all ' + group.polls.length + ' saved poll' +
            (group.polls.length === 1 ? '' : 's') + ' of ' +
            group.name + '? This cannot be undone.',
          'Delete',
          function () {
            var first = group.polls[0];
            h.act(domain.deletePolls(state, {
              itemId: first.itemId, kind: first.kind
            }), 'poll-clear-all');
          },
          'poll-delete-group-' + key);
        if (confirmGroup) savedCard.appendChild(confirmGroup);
        var rows = el('ul', 'vote-list polling-saved-list');
        group.polls.forEach(function (poll) {
          var row = el('li', 'vote-row polling-row');
          var copy = el('span', 'polling-copy');
          copy.appendChild(el('strong', '',
            h.formatDate(poll.conductedAt) + ' · ' +
            poll.percent + '% polled'));
          copy.appendChild(el('span', 'polling-sub',
            poll.outcomeText || ''));
          row.appendChild(copy);
          row.appendChild(h.iconButton(
            'Delete saved poll of ' + poll.itemName,
            'poll-delete-' + poll.id, function () {
              h.askConfirm('poll-delete-' + poll.id,
                'confirm-poll-delete-' + poll.id);
            }, 'trash'));
          rows.appendChild(row);
          var confirm = h.confirmBox('poll-delete-' + poll.id,
            'Delete this saved poll of ' + poll.itemName +
              '? This cannot be undone.',
            'Delete',
            function () {
              if (ui.lastPollId === poll.id) ui.lastPollId = null;
              h.act(domain.deletePolls(state,
                { pollId: poll.id }), 'poll-clear-all');
            },
            'poll-delete-' + poll.id);
          if (confirm) {
            var confirmRow = el('li', 'people-confirm-row');
            confirmRow.appendChild(confirm);
            rows.appendChild(confirmRow);
          }
        });
        savedCard.appendChild(rows);
      });
      savedCard.appendChild(h.button('Clear polling history',
        'btn btn-outline-primary', 'poll-clear-all', function () {
          h.askConfirm('poll-clear-all', 'confirm-poll-clear-all');
        }));
      var confirmAll = h.confirmBox('poll-clear-all',
        'Delete all ' + saved.length + ' saved polls? ' +
          'This cannot be undone.',
        'Delete all',
        function () {
          ui.lastPollId = null;
          h.act(domain.deletePolls(state, { all: true }),
            'screen-back');
        },
        'poll-clear-all');
      if (confirmAll) savedCard.appendChild(confirmAll);
    }
    screen.appendChild(savedCard);
    return screen;
  }

  return { renderPolling: renderPolling };
});
