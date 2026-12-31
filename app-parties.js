/* The Political Dream: Leader cards, party form, ranking and conflicts.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['parties'] = 180;
  /* Likeability and preference flow cards in Manage
     parties. Flow is inbound and recorded: the share of each
     other party's first-preference voters in recent MNN polls
     whose next distinct party preference was this party. Swing
     stays editable in each party's Relationships section; the
     cards show its combined effect in polling instead of the
     raw sliders. Association only, never causation. */
  function latestPollShareForParty(partyId) {
    var entries = [];
    (state.polls || []).forEach(function (poll) {
      (poll.partyShares || []).forEach(function (row) {
        if (row.partyId === partyId || row.partyKey === partyId) {
          entries.push({ poll: poll, row: row });
        }
      });
    });
    entries.sort(function (a, b) {
      return a.poll.conductedAt - b.poll.conductedAt;
    });
    if (!entries.length) return null;
    var latest = entries[entries.length - 1];
    var previous = null;
    for (var i = entries.length - 2; i >= 0; i--) {
      if (entries[i].poll.itemId === latest.poll.itemId &&
          entries[i].poll.kind === latest.poll.kind) {
        previous = entries[i];
        break;
      }
    }
    return { latest: latest, previous: previous };
  }

  function partyVisualiserData() {
    return state.parties.map(function (party) {
      return {
        party: party,
        leader: islanderById(partyLeaderId(party)),
        deputyLeader: islanderById(partyDeputyLeaderId(party)),
        likeability: normaliseLikeability(party.leaderLikeability) || 0,
        deputyLikeability:
          normaliseLikeability(party.deputyLeaderLikeability) || 0,
        poll: latestPollShareForParty(party.id)
      };
    });
  }

  function visualiserHeading(container, title, noteText) {
    var heading = document.createElement('h3');
    heading.className = 'party-visualiser-title';
    heading.textContent = title;
    container.appendChild(heading);
    var note = document.createElement('p');
    note.className = 'field-hint party-visualiser-note';
    note.textContent = noteText;
    container.appendChild(note);
  }

  /* Per-party likeability and preference flow cards, in
     Manage parties below the party list. No scatter graph, and
     no duplicate in the polling section. */
  function renderPartyVisualiser() {
    var container = $('partyVisualiser');
    if (!container) return;
    container.innerHTML = '';
    if (!state.parties.length) return;
    var flowData = recentPreferenceFlow();
    visualiserHeading(container, 'Likeability and preference flow',
      'Leader and Deputy Leader ratings, latest poll share and inbound preferences for each party. Preferences from shows the share of another party\'s first-preference voters whose next preference was this party. Association only: polling also moves with ideology, membership, swing and the sample.');
    if (flowData) {
      var flowBasis = document.createElement('p');
      flowBasis.className = 'field-hint party-visualiser-flow-basis';
      flowBasis.textContent = 'Based on the last ' + flowData.polls.length +
        (flowData.polls.length === 1 ? ' poll' : ' polls') + ' of ' +
        flowData.itemName + ' (' +
        formatPollDateShort(flowData.latestAt) + ', ' +
        flowData.sampledBallots + ' sampled ballots).';
      container.appendChild(flowBasis);
    }
    var partyData = partyVisualiserData();
    var cards = document.createElement('div');
    cards.className = 'party-visualiser-cards';
    partyData.forEach(function (entry) {
      var party = entry.party;
      var card = document.createElement('article');
      card.className = 'party-visualiser-card';
      card.dataset.partyId = party.id;
      setChartColourVars(card, partyColour(party));
      var head = document.createElement('div');
      head.className = 'party-visualiser-head';
      head.appendChild(createPartyLogo(partyColour(party), party.logoId, 'list'));
      var headCopy = document.createElement('div');
      headCopy.className = 'party-visualiser-head-copy';
      var partyName = document.createElement('strong');
      partyName.textContent = party.name || 'Unnamed party';
      headCopy.appendChild(partyName);
      var leaderLine = document.createElement('span');
      leaderLine.className = 'party-visualiser-leader';
      leaderLine.textContent = entry.leader
        ? displayName(entry.leader) + ' · Leader' : 'No Leader';
      if (entry.leader) leaderLine.title = 'Leader and Presidential candidate';
      headCopy.appendChild(leaderLine);
      var deputyLine = document.createElement('span');
      deputyLine.className = 'party-visualiser-deputy';
      deputyLine.textContent = entry.deputyLeader
        ? displayName(entry.deputyLeader) + ' · Deputy Leader'
        : 'No Deputy Leader yet';
      if (entry.deputyLeader) {
        deputyLine.title = 'Deputy Leader and Mayoral candidate';
      }
      headCopy.appendChild(deputyLine);
      head.appendChild(headCopy);
      var roleAvatars = document.createElement('span');
      roleAvatars.className = 'party-visualiser-role-avatars';
      if (entry.leader) {
        var leaderAvatar = createTemplateAvatar(
          entry.leader, 'small', partyColour(party));
        leaderAvatar.title = displayName(entry.leader) + ', Leader';
        roleAvatars.appendChild(leaderAvatar);
      }
      if (entry.deputyLeader) {
        var deputyAvatar = createTemplateAvatar(
          entry.deputyLeader, 'small', partyColour(party));
        deputyAvatar.title = displayName(entry.deputyLeader) + ', Deputy Leader';
        roleAvatars.appendChild(deputyAvatar);
      }
      if (roleAvatars.childNodes.length) head.appendChild(roleAvatars);
      card.appendChild(head);

      /* Both ratings, one compact row each, labelled by role
         so the dots are never mistaken for the other rating. */
      [['Leader', entry.leader, entry.likeability],
       ['Deputy Leader', entry.deputyLeader, entry.deputyLikeability]
      ].forEach(function (role) {
        var likeRow = document.createElement('div');
        likeRow.className = 'party-visualiser-like-row';
        var roleLabel = document.createElement('span');
        roleLabel.className = 'party-visualiser-like-role';
        roleLabel.textContent = role[0];
        likeRow.appendChild(roleLabel);
        var scale = document.createElement('span');
        scale.className = 'party-visualiser-scale';
        scale.setAttribute('role', 'img');
        scale.setAttribute('aria-label', role[1]
          ? displayName(role[1]) + ' is ' + likeabilityLabel(role[2])
          : 'No ' + role[0] + ' to rate');
        scale.title = LIKEABILITY_LABELS.join(' · ');
        LIKEABILITY_LABELS.forEach(function (label, index) {
          var dot = document.createElement('span');
          dot.className = 'party-visualiser-scale-dot' +
            (role[1] && index - 2 === role[2] ? ' is-active' : '');
          dot.title = label;
          scale.appendChild(dot);
        });
        likeRow.appendChild(scale);
        var likeValue = document.createElement('span');
        likeValue.className = 'party-visualiser-row-value';
        likeValue.textContent = role[1]
          ? likeabilityLabel(role[2]) : 'Not rated';
        likeRow.appendChild(likeValue);
        headCopy.appendChild(likeRow);
      });

      var pollRow = document.createElement('div');
      pollRow.className = 'party-visualiser-row';
      pollRow.title = 'Latest recorded poll share';
      if (entry.poll) {
        var bar = document.createElement('span');
        bar.className = 'party-visualiser-bar';
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', 'Latest recorded share ' +
          formatPollShareExact(entry.poll.latest.row.share) + ' in ' +
          entry.poll.latest.poll.itemName + ', ' +
          formatPollDateShort(entry.poll.latest.poll.conductedAt));
        pollRow.title = 'Latest poll: ' +
          entry.poll.latest.poll.itemName + ', ' +
          formatPollDateShort(entry.poll.latest.poll.conductedAt);
        var fill = document.createElement('span');
        fill.className = 'party-visualiser-bar-fill';
        fill.style.width =
          Math.max(0, Math.min(100, entry.poll.latest.row.share)) + '%';
        bar.appendChild(fill);
        pollRow.appendChild(bar);
        var pollValue = document.createElement('span');
        pollValue.className = 'party-visualiser-row-value';
        pollValue.textContent =
          formatPollShare(entry.poll.latest.row.share);
        pollRow.appendChild(pollValue);
        pollRow.appendChild(pollChangeChip(
          entry.poll.latest.row.share,
          entry.poll.previous ? entry.poll.previous.row.share : null));
        card.appendChild(pollRow);
      } else {
        var noPoll = document.createElement('span');
        noPoll.className = 'party-visualiser-row-value';
        noPoll.textContent = 'No polling yet';
        pollRow.appendChild(noPoll);
        card.appendChild(pollRow);
      }

      var flowTitle = document.createElement('p');
      flowTitle.className = 'party-visualiser-flow-title';
      flowTitle.textContent = 'Preferences from';
      flowTitle.title = 'Share of each other party\'s first-preference voters in recent MNN polls whose next party preference was ' + (party.name || 'this party') + '.';
      card.appendChild(flowTitle);
      if (!flowData) {
        var flowEmpty = document.createElement('p');
        flowEmpty.className = 'field-hint party-visualiser-flow-empty';
        flowEmpty.textContent = 'No preference flow recorded yet. It starts with the next MNN poll.';
        card.appendChild(flowEmpty);
      } else {
        var targetKey = null;
        Object.keys(flowData.targets).forEach(function (key) {
          var target = flowData.targets[key];
          if (target.partyId === party.id || key === party.id) {
            targetKey = key;
          }
        });
        if (!targetKey) {
          var flowAbsent = document.createElement('p');
          flowAbsent.className = 'field-hint party-visualiser-flow-empty';
          flowAbsent.textContent = 'Not in the recent polls used here.';
          card.appendChild(flowAbsent);
        } else {
          var flowRows = Object.keys(flowData.sources)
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
          var flowList = document.createElement('div');
          flowList.className = 'party-visualiser-flow-list';
          flowRows.forEach(function (rowData) {
            var row = document.createElement('div');
            row.className = 'party-visualiser-flow-row' +
              (rowData.flow === 0 ? ' is-zero' : '');
            setChartColourVars(row, rowData.identity.colour);
            row.title = rowData.flow + ' of ' + rowData.voters + ' ' +
              (rowData.identity.partyName || 'Unnamed party') +
              ' first-preference voters put ' +
              (party.name || 'this party') + ' next';
            var sourceDot = document.createElement('span');
            sourceDot.className = 'party-visualiser-flow-dot';
            sourceDot.setAttribute('aria-hidden', 'true');
            row.appendChild(sourceDot);
            var sourceName = document.createElement('span');
            sourceName.className = 'party-visualiser-flow-name';
            sourceName.textContent =
              rowData.identity.partyName || 'Unnamed party';
            sourceName.title = sourceName.textContent;
            row.appendChild(sourceName);
            var track = document.createElement('span');
            track.className = 'party-visualiser-flow-track';
            track.setAttribute('role', 'img');
            track.setAttribute('aria-label',
              rowData.flow + ' of ' + rowData.voters + ' ' +
              sourceName.textContent +
              ' first-preference voters put ' +
              (party.name || 'this party') + ' next (' +
              formatPollShare(rowData.share) + ')');
            var flowFill = document.createElement('span');
            flowFill.className = 'party-visualiser-flow-fill';
            flowFill.style.width =
              Math.max(0, Math.min(100, rowData.share)) + '%';
            track.appendChild(flowFill);
            row.appendChild(track);
            var flowValue = document.createElement('span');
            flowValue.className = 'party-visualiser-flow-value';
            flowValue.textContent = formatPollShare(rowData.share);
            row.appendChild(flowValue);
            flowList.appendChild(row);
          });
          card.appendChild(flowList);
        }
      }
      cards.appendChild(card);
    });
    container.appendChild(cards);
  }

  function renderPartyPage() {
    $('partyCountSub').textContent = state.parties.length + ' part' + (state.parties.length === 1 ? 'y' : 'ies');
    var list = $('partyList');
    var sortMode = $('partySortMode').value;
    var parties = state.parties.slice();
    if (sortMode === 'alphabetical') {
      parties.sort(function (a, b) {
        return (a.name || 'Unnamed party').localeCompare(b.name || 'Unnamed party', 'en-AU', { sensitivity: 'base' });
      });
    }
    /* Move the form out of the list before rebuilding, or clearing
       the list would destroy the form element. */
    var form = $('partyForm');
    if (form.parentNode && form.parentNode !== $('partyPage')) {
      $('partyPage').appendChild(form);
    }
    list.innerHTML = '';
    if (state.parties.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'family-empty';
      empty.textContent = 'No parties yet. Create one to reuse it in an election.';
      list.appendChild(empty);
    }
    parties.forEach(function (party, index) {
      var item = document.createElement('div');
      item.className = 'party-item';
      item.setAttribute('data-party-id', party.id);
      item.appendChild(createPartyLogo(partyColour(party), party.logoId, 'list'));
      var text = document.createElement('div');
      text.className = 'party-item-text';
      var name = document.createElement('div');
      name.className = 'party-item-name';
      name.textContent = party.name || 'Unnamed party';
      var sub = document.createElement('div');
      sub.className = 'party-item-sub';
      var leader = islanderById(partyLeaderId(party));
      var deputyLeader = islanderById(partyDeputyLeaderId(party));
      /* Members in ranking order, Leader first and Deputy
         Leader second. */
      var partyMembers = rankedMemberIds(
        party.memberIds || [], partyLeaderId(party), partyDeputyLeaderId(party))
        .map(islanderById).filter(function (islander) {
          return !!islander;
        });
      var memberCount = partyMembers.length;
      sub.textContent = (leader ? displayName(leader) + ' (Leader)' : 'No Leader') +
        ' · ' + (deputyLeader
          ? displayName(deputyLeader) + ' (Deputy Leader)'
          : 'No Deputy Leader yet') +
        ' · ' + memberCount + ' member' + (memberCount === 1 ? '' : 's');
      text.appendChild(name);
      text.appendChild(sub);
      appendPartySloganPolicy(text, party);
      text.appendChild(ideologyBadge(party.ideology));
      if (leader) text.appendChild(likeabilityBadge(party.leaderLikeability));
      if (deputyLeader) {
        text.appendChild(likeabilityBadge(
          party.deputyLeaderLikeability, 'Deputy Leader'));
      }
      if (!leader) {
        var noLeaderBadge = document.createElement('span');
        noLeaderBadge.className = 'party-flag-badge';
        noLeaderBadge.textContent = 'No Leader';
        text.appendChild(noLeaderBadge);
      }
      var memberAvatars = document.createElement('span');
      memberAvatars.className = 'resident-avatar-stack party-member-avatars';
      memberAvatars.hidden = memberCount === 0;
      memberAvatars.setAttribute('role', 'img');
      memberAvatars.setAttribute('aria-label', 'Party members: ' + partyMembers.map(function (member) { return member.name; }).join(', '));
      memberAvatars.title = 'Party members: ' + partyMembers.map(function (member) { return member.name; }).join(', ');
      partyMembers.slice(0, 3).forEach(function (member) {
        memberAvatars.appendChild(createTemplateAvatar(member, 'small'));
      });
      if (memberCount > 3) {
        var memberOverflow = document.createElement('span');
        memberOverflow.className = 'resident-avatar-overflow';
        memberOverflow.textContent = '+' + (memberCount - 3);
        memberAvatars.appendChild(memberOverflow);
      }
      item.appendChild(memberAvatars);
      var actions = document.createElement('span');
      actions.className = 'party-item-actions';
      if (sortMode === 'custom') {
        var orderActions = document.createElement('span');
        orderActions.className = 'party-order-actions';
        var moveUp = document.createElement('button');
        moveUp.type = 'button';
        moveUp.className = 'party-move-btn party-move-up';
        moveUp.disabled = index === 0;
        moveUp.setAttribute('aria-label', 'Move ' + (party.name || 'unnamed party') + ' up');
        moveUp.appendChild(svgIcon('back', 'icon-up'));
        moveUp.addEventListener('click', function () { moveParty(party.id, -1); });
        var moveDown = document.createElement('button');
        moveDown.type = 'button';
        moveDown.className = 'party-move-btn party-move-down';
        moveDown.disabled = index === parties.length - 1;
        moveDown.setAttribute('aria-label', 'Move ' + (party.name || 'unnamed party') + ' down');
        moveDown.appendChild(svgIcon('back', 'icon-down'));
        moveDown.addEventListener('click', function () { moveParty(party.id, 1); });
        orderActions.appendChild(moveUp);
        orderActions.appendChild(moveDown);
        actions.appendChild(orderActions);
      }
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'party-edit-btn';
      var editIcon = svgIcon('edit');
      edit.appendChild(editIcon);
      edit.appendChild(document.createTextNode('Edit'));
      edit.addEventListener('click', function () { openPartyForm(party.id); });
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'party-remove';
      remove.setAttribute('aria-label', 'Delete ' + (party.name || 'party'));
      var removeIcon = svgIcon('trash');
      remove.appendChild(removeIcon);
      remove.addEventListener('click', function () {
        var confirmBox = document.createElement('div');
        confirmBox.className = 'delete-confirm party-delete-confirm';
        var confirmText = document.createElement('p');
        confirmText.textContent = 'Delete ' + (party.name || 'this party') + '? Existing elections keep their saved party details; it will no longer be available for future elections. This cannot be undone.';
        confirmBox.appendChild(confirmText);
        var actions = document.createElement('div');
        actions.className = 'form-actions';
        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', function () { renderPartyPage(); });
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-danger';
        confirmBtn.textContent = 'Delete';
        confirmBtn.addEventListener('click', function () {
          removeParty(party.id);
          renderPartyPage();
        });
        actions.appendChild(cancelBtn);
        actions.appendChild(confirmBtn);
        confirmBox.appendChild(actions);
        item.parentNode.insertBefore(confirmBox, item.nextSibling);
        remove.disabled = true;
        confirmBtn.focus();
      });
      actions.appendChild(edit);
      actions.appendChild(remove);
      item.appendChild(text);
      item.appendChild(actions);
      list.appendChild(item);
    });
    renderPartyVisualiser();
    placePartyForm();
  }

  function moveParty(id, offset) {
    var from = state.parties.findIndex(function (party) { return party.id === id; });
    var to = from + offset;
    if (from < 0 || to < 0 || to >= state.parties.length) return;
    var moved = state.parties.splice(from, 1)[0];
    state.parties.splice(to, 0, moved);
    save();
    renderPartyPage();
    var items = $('partyList').querySelectorAll('.party-item');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-party-id') !== id) continue;
      var preferred = offset < 0 ? '.party-move-up:not(:disabled)' : '.party-move-down:not(:disabled)';
      var alternate = offset < 0 ? '.party-move-down:not(:disabled)' : '.party-move-up:not(:disabled)';
      var focusTarget = items[i].querySelector(preferred) || items[i].querySelector(alternate);
      if (focusTarget) focusWithoutScroll(focusTarget);
      break;
    }
  }

  /* Put the party form where it belongs: in place of the party being
     edited (that card hides while the form is open), or back at the
     end of the page when the form is closed or adding a new party. */
  function placePartyForm() {
    var form = $('partyForm');
    var page = $('partyPage');
    var prev = page.querySelector('.party-item.is-editing');
    if (prev) prev.classList.remove('is-editing');
    if (form.hidden) {
      if (form.parentNode !== page) page.appendChild(form);
      return;
    }
    if (editingPartyId) {
      var item = page.querySelector('.party-item[data-party-id="' + editingPartyId + '"]');
      if (item) {
        item.classList.add('is-editing');
        item.parentNode.insertBefore(form, item);
        return;
      }
    }
    if (form.parentNode !== page) page.appendChild(form);
  }

  function removeParty(id) {
    var removedParty = partyById(id);
    state.parties = state.parties.filter(function (p) { return p.id !== id; });
    /* Elections keep their own copy of the party details, so they are
       unaffected; only the link back to the party is cleared. */
    state.elections.forEach(function (election) {
      /* Counted elections keep their snapshot exactly, link
         included. An uncounted slot keeps its last party details
         and is marked party deleted, so it still stands as that
         party's candidate without pretending to be live. */
      if (electionIsCounted(election)) return;
      election.parties.forEach(function (slot) {
        if (slot.partyId === id) {
          if (removedParty) {
            slot.partyLeaderId = partyLeaderId(removedParty);
            slot.partyDeputyLeaderId = partyDeputyLeaderId(removedParty);
          }
          slot.deletedPartyId = id;
          slot.partyId = '';
          slot.partyDeleted = true;
          slot.candidateExplicit = true;
        }
      });
    });
    /* Referendums only store the party's stance, so the stance goes
       with the party. Its members' votes stay as they were cast. */
    state.referendums.forEach(function (ref) {
      if (!ref.countedAt && !ref.result && ref.stances) delete ref.stances[id];
    });
    regenerateUncountedAutoReferendumVotes();
    save();
  }

  /* The Leader and Deputy Leader are always members. The
     Leader box is checked and locked at rank 1. The Deputy
     Leader box is checked at rank 2 but can be unticked, which
     removes them and promotes the next member. When the Leader
     changes, the ex-Leader box is unchecked (see the Leader
     change handler), so they leave unless ticked again. */
  function fillDeputyLeaderOptions(selectedId) {
    var select = $('partyDeputyLeader');
    if (!select) return;
    var leaderId = $('partyLeader').value;
    select.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = 'No Deputy Leader yet';
    none.disabled = partyFormRanking.length > 1;
    if (!selectedId) none.selected = true;
    select.appendChild(none);
    state.islanders.forEach(function (isl) {
      if (isl.id === leaderId) return;
      var opt = document.createElement('option');
      opt.value = isl.id;
      opt.textContent = islanderPickerLabel(isl, true);
      if (isl.id === selectedId) opt.selected = true;
      select.appendChild(opt);
    });
    select.value = selectedId && selectedId !== leaderId ? selectedId : '';
  }
  function syncLeaderMember() {
    var leaderId = $('partyLeader').value;
    var deputyLeaderId = $('partyDeputyLeader') ? $('partyDeputyLeader').value : '';
    Array.prototype.forEach.call(
      document.querySelectorAll('#partyMembers input[type="checkbox"]'),
      function (box) {
        if (leaderId && box.value === leaderId) {
          box.checked = true;
          box.disabled = true;
        } else {
          if (deputyLeaderId && box.value === deputyLeaderId) box.checked = true;
          box.disabled = false;
        }
      }
    );
  }

  function updatePartyMemberSummary() {
    var boxes = Array.prototype.slice.call(document.querySelectorAll('#partyMembers input[type="checkbox"]'));
    var selectedCount = boxes.filter(function (box) { return box.checked; }).length;
    $('partyMemberSummary').querySelector('span').textContent = boxes.length
      ? 'Choose residents · ' + selectedCount + ' selected'
      : 'No residents to select';
  }

  /* Keep the ranking in step with the member checkboxes and
     the two roles: members who stay keep their ranked place, a
     newly ticked member joins at the end, an unticked member
     leaves, the Leader is rank 1 and the Deputy Leader rank 2.
     Choosing a Deputy Leader moves them to rank 2. Unticking
     the Deputy Leader or moving rank 2 down promotes the next
     member. A leader-only party has no Deputy Leader yet. */
  function reconcilePartyFormRanking() {
    var leaderId = $('partyLeader').value;
    var deputySelect = $('partyDeputyLeader');
    var desiredDeputyId = deputySelect ? deputySelect.value : '';
    var checkedIds = Array.prototype.map.call(
      document.querySelectorAll('#partyMembers input[type="checkbox"]:checked'),
      function (box) { return box.value; }
    );
    if (leaderId && checkedIds.indexOf(leaderId) === -1) checkedIds.push(leaderId);
    if (desiredDeputyId && desiredDeputyId !== leaderId &&
        checkedIds.indexOf(desiredDeputyId) === -1) {
      desiredDeputyId = '';
    }
    var next = partyFormRanking.filter(function (id) {
      return checkedIds.indexOf(id) !== -1;
    });
    checkedIds.forEach(function (id) {
      if (next.indexOf(id) === -1) next.push(id);
    });
    partyFormRanking = rankedMemberIds(next, leaderId, desiredDeputyId);
    var deputyLeaderId = partyFormRanking.length > 1 ? partyFormRanking[1] : '';
    partyFormPreviousDeputyLeaderId = deputyLeaderId;
    if (deputySelect) {
      fillDeputyLeaderOptions(deputyLeaderId);
    }
    updateLeaderLikeabilityLabel();
    syncLeaderMember();
    renderPartyRanking();
  }

  /* The ranking list in the party form: rank number, portrait,
     name, ideology, and up/down buttons. Rank 1 is the Leader
     and rank 2 is the Deputy Leader. Moving a member into
     rank 1 makes them Leader and the old Leader becomes Deputy
     Leader at rank 2. Moving rank 2 down promotes the next
     member to Deputy Leader. */
  function updateLeaderLikeabilityLabel() {
    var leader = islanderById($('partyLeader').value);
    var label = document.querySelector('label[for="partyLeaderLikeability"]');
    if (label) label.textContent = leader
      ? 'Leader likeability (' + leader.name + ')' : 'Leader likeability';
    var deputy = islanderById($('partyDeputyLeader').value);
    var deputyLabel = document.querySelector(
      'label[for="partyDeputyLeaderLikeability"]');
    if (deputyLabel) deputyLabel.textContent = deputy
      ? 'Deputy Leader likeability (' + deputy.name + ')'
      : 'Deputy Leader likeability';
  }
  function renderPartyRanking() {
    var wrap = $('partyRanking');
    wrap.innerHTML = '';
    if (partyFormRanking.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'field-hint party-ranking-empty';
      empty.textContent = 'Choose a Leader and members to set the ranking.';
      wrap.appendChild(empty);
      return;
    }
    partyFormRanking.forEach(function (id, index) {
      var person = islanderById(id);
      if (!person) return;
      var row = document.createElement('div');
      row.className = 'party-ranking-row';
      row.setAttribute('data-islander-id', id);
      var rank = document.createElement('span');
      rank.className = 'party-ranking-rank';
      rank.textContent = String(index + 1);
      row.appendChild(rank);
      row.appendChild(createTemplateAvatar(person, 'small'));
      var name = document.createElement('span');
      name.className = 'party-ranking-name';
      name.textContent = displayName(person) + (index === 0 && id === $('partyLeader').value ? ' (Leader)' : index === 1 ? ' (Deputy Leader)' : '');
      row.appendChild(name);
      row.appendChild(ideologyBadge(person.ideology));
      var actions = document.createElement('span');
      actions.className = 'party-ranking-actions';
      [['up', -1], ['down', 1]].forEach(function (direction) {
        var moveBtn = document.createElement('button');
        moveBtn.type = 'button';
        moveBtn.className = 'party-ranking-move party-ranking-' + direction[0];
        moveBtn.disabled = (direction[1] < 0 && index === 0) ||
          (direction[1] > 0 && index >= partyFormRanking.length - 1);
        moveBtn.setAttribute('aria-label', 'Move ' + person.name + ' ' + direction[0] + ' in the ranking');
        moveBtn.appendChild(svgIcon('back', direction[1] < 0 ? 'icon-up' : 'icon-down'));
        moveBtn.addEventListener('click', function () {
          var from = partyFormRanking.indexOf(id);
          var to = from + direction[1];
          if (from < 0 || to < 0 || to >= partyFormRanking.length) return;
          partyFormRanking.splice(from, 1);
          partyFormRanking.splice(to, 0, id);
          var newLeaderId = partyFormRanking[0] || '';
          if (newLeaderId && $('partyLeader').value !== newLeaderId) {
            $('partyLeader').value = newLeaderId;
            partyFormPreviousLeaderId = newLeaderId;
            updateLeaderLikeabilityLabel();
          }
          var newDeputyLeaderId = partyFormRanking.length > 1
            ? partyFormRanking[1] : '';
          partyFormPreviousDeputyLeaderId = newDeputyLeaderId;
          fillDeputyLeaderOptions(newDeputyLeaderId);
          syncLeaderMember();
          updatePartyMemberSummary();
          renderPartyRanking();
          var movedRow = wrap.querySelector('.party-ranking-row[data-islander-id="' + id + '"]');
          if (movedRow) {
            var preferred = movedRow.querySelector('.party-ranking-' + direction[0] + ':not(:disabled)');
            var alternate = movedRow.querySelector('.party-ranking-move:not(:disabled)');
            var target = preferred || alternate;
            if (target) focusWithoutScroll(target);
          }
        });
        actions.appendChild(moveBtn);
      });
      row.appendChild(actions);
      wrap.appendChild(row);
    });
  }

  function openPartyForm(partyId) {
    editingPartyId = partyId || null;
    var party = partyId ? partyById(partyId) : null;
    partyFormPreviousLeaderId = party ? partyLeaderId(party) : '';
    partyFormPreviousDeputyLeaderId = party ? partyDeputyLeaderId(party) : '';
    $('partyMemberSelection').open = false;
    $('partyFormTitle').textContent = party ? 'Edit party' : 'New party';
    $('partyName').value = party ? party.name : '';
    var colour = party ? partyColour(party) : DEFAULT_PARTY_COLOURS[state.parties.length % DEFAULT_PARTY_COLOURS.length];
    $('partyColour').value = colour;
    $('partyColourValue').textContent = colour;
    editingPartyLogoId = party ? party.logoId : (state.parties.length * 7) % PARTY_LOGO_COUNT;
    renderPartyLogoPreview();
    var leaderSelect = $('partyLeader');
    leaderSelect.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = 'Choose a Leader';
    leaderSelect.appendChild(none);
    state.islanders.forEach(function (isl) {
      var opt = document.createElement('option');
      opt.value = isl.id;
      /* Show the party an islander already belongs to, so it is
         clear before saving. Islanders are not hidden: the save
         check still blocks picking someone from another party. */
      opt.textContent = islanderPickerLabel(isl, true);
      if (party && isl.id === party.leaderId) opt.selected = true;
      leaderSelect.appendChild(opt);
    });
    partyFormRanking = party
      ? rankedMemberIds(party.memberIds || [], partyLeaderId(party), partyDeputyLeaderId(party))
      : [];
    fillDeputyLeaderOptions(party ? partyDeputyLeaderId(party) : '');
    $('partySlogan').value = party ? party.slogan : '';
    $('partyPresidentialPolicy').value = party ? (party.presidentialPolicy || '') : '';
    $('partyMayoralPolicy').value = party ? (party.mayoralPolicy || '') : '';
    /* Ideology must be chosen for a new party. An existing party
       shows the ideology already saved for it. */
    fillIdeologyOptions($('partyIdeology'), party ? party.ideology : null, 'Choose an ideology');
    /* Both likeability ratings default to Neutral for a new
       party. */
    fillLikeabilityOptions($('partyLeaderLikeability'), party ? party.leaderLikeability : 0);
    fillLikeabilityOptions($('partyDeputyLeaderLikeability'),
      party ? party.deputyLeaderLikeability : 0);
    updateLeaderLikeabilityLabel();
    var members = $('partyMembers');
    members.innerHTML = '';
    var hasResidents = false;
    Object.keys(PERSONALITIES).forEach(function (family) {
      var residents = state.islanders.filter(function (islander) { return islander.family === family; });
      if (residents.length === 0) return;
      hasResidents = true;
      var group = document.createElement('section');
      group.className = 'member-family-group';
      group.dataset.family = family;
      var heading = document.createElement('div');
      heading.className = 'member-family-heading';
      var familyName = document.createElement('h4');
      familyName.className = 'member-family-title';
      familyName.textContent = family;
      var count = document.createElement('span');
      count.textContent = residents.length + (residents.length === 1 ? ' resident' : ' residents');
      heading.appendChild(familyName);
      heading.appendChild(count);
      group.appendChild(heading);
      var options = document.createElement('div');
      options.className = 'member-family-options';
      residents.forEach(function (islander) {
        var label = document.createElement('label');
        label.className = 'member-check';
        var box = document.createElement('input');
        box.type = 'checkbox';
        box.value = islander.id;
        if (party && (party.memberIds || []).indexOf(islander.id) !== -1) box.checked = true;
        var text = document.createElement('span');
        text.className = 'member-check-copy';
        var residentName = document.createElement('strong');
        residentName.className = 'member-check-name';
        residentName.textContent = islander.name;
        residentName.title = islander.name;
        var personality = document.createElement('span');
        personality.className = 'member-check-personality';
        personality.textContent = islander.type;
        text.appendChild(residentName);
        text.appendChild(personality);
        /* Show the party an islander already belongs to, so it is
           clear before saving. Islanders are not hidden. */
        /* Affiliation line only for party members. An unaffiliated
           islander shows name and personality, two lines, with no
           Independent text and no blank third line. */
        var memberParty = partyForIslander(islander.id);
        if (memberParty) {
          var partyName = document.createElement('span');
          partyName.className = 'member-check-party';
          partyName.textContent = memberParty.name;
          text.appendChild(partyName);
        }
        label.appendChild(box);
        label.appendChild(createTemplateAvatar(islander, 'small'));
        label.appendChild(text);
        options.appendChild(label);
      });
      group.appendChild(options);
      members.appendChild(group);
    });
    if (!hasResidents) members.textContent = 'Add islanders first to choose party members.';
    syncLeaderMember();
    updatePartyMemberSummary();
    reconcilePartyFormRanking();

    /* Swing: one slider per other party, plus one general slider
       for all independents, -2 to +2, default neutral. Only
       non-zero values are stored; a missing key reads as 0. */
    var swingWrap = $('partySwing');
    swingWrap.innerHTML = '';
    var others = state.parties.filter(function (p) { return !party || p.id !== party.id; });
    function swingRow(targetId, name, colour) {
      var row = document.createElement('div');
      row.className = 'swing-row';
      var label = document.createElement('label');
      var swatch = document.createElement('span');
      swatch.className = colour ? 'party-swatch' : 'party-swatch swing-independent-swatch';
      if (colour) setChartColourVars(swatch, colour);
      swatch.setAttribute('aria-hidden', 'true');
      label.appendChild(swatch);
      var labelText = document.createElement('span');
      labelText.textContent = name;
      label.appendChild(labelText);
      var slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '-2';
      slider.max = '2';
      slider.step = '1';
      slider.setAttribute('aria-label', 'Swing towards ' + name);
      slider.dataset.targetId = targetId;
      var current = (party && party.swing && typeof party.swing[targetId] === 'number') ? party.swing[targetId] : 0;
      slider.value = String(current);
      var valueLabel = document.createElement('span');
      valueLabel.className = 'swing-value';
      valueLabel.textContent = swingWord(current);
      function paintSwingFill() {
        var value = parseInt(slider.value, 10) || 0;
        var thumb = (value + 2) / 4 * 100;
        slider.style.setProperty('--range-fill-from',
          Math.min(50, thumb) + '%');
        slider.style.setProperty('--range-fill-to',
          Math.max(50, thumb) + '%');
      }
      paintSwingFill();
      slider.addEventListener('input', function () {
        valueLabel.textContent = swingWord(parseInt(slider.value, 10));
        paintSwingFill();
      });
      row.appendChild(label);
      row.appendChild(slider);
      row.appendChild(valueLabel);
      swingWrap.appendChild(row);
    }
    others.forEach(function (other) {
      swingRow(other.id, other.name, partyColour(other));
    });
    swingRow(SWING_INDEPENDENTS_KEY, 'Independents (all)', null);
    if (others.length === 0) {
      var swingNote = document.createElement('p');
      swingNote.className = 'field-hint';
      swingNote.textContent = 'Add another party to set swing towards it.';
      swingWrap.appendChild(swingNote);
    }
    $('partyFormError').hidden = true;
    $('deletePartyConfirm').hidden = true;
    $('partyDeleteZone').hidden = !party;
    $('partyForm').hidden = false;
    placePartyForm();
    $('partyName').focus();
  }

  function closePartyForm(returnFocus) {
    var anchor = editingPartyId
      ? $('partyPage').querySelector('.party-item[data-party-id="' +
          editingPartyId + '"]')
      : $('addPartyBtn');
    var focusTarget = returnFocus === false || !anchor ? null
      : (editingPartyId ? anchor.querySelector('.party-edit-btn') : anchor);
    keepAnchorInPlace(anchor, function () {
      $('partyForm').hidden = true;
      $('partyDeleteZone').hidden = true;
      $('deletePartyConfirm').hidden = true;
      $('deletePartyBtn').hidden = false;
      editingPartyId = null;
      partyFormRanking = [];
      placePartyForm();
    }, focusTarget);
  }

  /* Delete the party being edited, from the button at the bottom
     of the party form. */
  $('deletePartyBtn').addEventListener('click', function () {
    $('deletePartyConfirm').hidden = false;
    $('deletePartyBtn').hidden = true;
  });
  $('deletePartyCancelBtn').addEventListener('click', function () {
    $('deletePartyConfirm').hidden = true;
    $('deletePartyBtn').hidden = false;
  });
  $('deletePartyConfirmBtn').addEventListener('click', function () {
    if (editingPartyId) removeParty(editingPartyId);
    closePartyForm(false);
    renderPartyPage();
  });

  $('partyBack').addEventListener('click', function () {
    closePartyForm(false);
    if (returnToElectionAfterPartyPage && getEditingElection()) {
      returnToElectionAfterPartyPage = false;
      syncAllElectionsFromManagedParties();
      showElectionPage(editingElectionId);
    } else {
      returnToElectionAfterPartyPage = false;
      showMainPage();
    }
  });
  $('managePartiesCard').addEventListener('click', function () {
    returnToElectionAfterPartyPage = false;
    showPartyPage();
  });
  $('managePartiesFromElection').addEventListener('click', function () {
    returnToElectionAfterPartyPage = true;
    showPartyPage();
  });
  $('addPartyBtn').addEventListener('click', function () { openPartyForm(null); });
  /* Called by name, not captured directly, so the scroll
     preserving wrapper applied in the boot file is used. */
  $('partySortMode').addEventListener('change', function () { renderPartyPage(); });
  $('partyFormCancel').addEventListener('click', function () { closePartyForm(); });
  $('partyLogoPreview').addEventListener('click', function () {
    renderPartyLogoOptions();
    $('partyLogoDialog').showModal();
  });
  $('closePartyLogoDialog').addEventListener('click', function () {
    $('partyLogoDialog').close();
  });
  /* Clicking the backdrop (the dialog element itself, not its
     content) closes the picker. */
  $('partyLogoDialog').addEventListener('click', function (e) {
    if (e.target === $('partyLogoDialog')) $('partyLogoDialog').close();
  });
  /* One person, one party. Returns the first person in this party
     (leader or member) who already belongs to a different party, or
     null when everyone is free. The party being edited is excluded,
     so its own leader and members never conflict with themselves. */
  function findPartyConflict(leaderId, memberIds, excludePartyId) {
    var people = {};
    if (leaderId) people[leaderId] = true;
    memberIds.forEach(function (id) { people[id] = true; });
    for (var i = 0; i < state.parties.length; i++) {
      var other = state.parties[i];
      if (other.id === excludePartyId) continue;
      if (other.leaderId && people[other.leaderId]) {
        return { personId: other.leaderId, otherPartyName: other.name };
      }
      for (var j = 0; j < (other.memberIds || []).length; j++) {
        if (people[other.memberIds[j]]) {
          return { personId: other.memberIds[j], otherPartyName: other.name };
        }
      }
    }
    return null;
  }

  /* The party an islander already belongs to (as leader or member),
     or null when they are in no party. The party being edited is
     skipped, so its own leader and members never show as belonging
     elsewhere. Same membership check as findPartyConflict. */
  function partyForIslander(islanderId, excludePartyId) {
    if (!islanderId) return null;
    for (var i = 0; i < state.parties.length; i++) {
      var other = state.parties[i];
      if (other.id === excludePartyId) continue;
      if (other.leaderId === islanderId) return other;
      if ((other.memberIds || []).indexOf(islanderId) !== -1) return other;
    }
    return null;
  }

  $('partyForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('partyName').value.trim();
    var leaderId = $('partyLeader').value;
    var slogan = $('partySlogan').value.trim();
    var presidentialPolicy = $('partyPresidentialPolicy').value.trim();
    var mayoralPolicy = $('partyMayoralPolicy').value.trim();
    var colour = $('partyColour').value || DEFAULT_PARTY_COLOURS[0];
    var logoId = editingPartyLogoId;
    var ideology = normaliseIdeology(parseInt($('partyIdeology').value, 10));
    var leaderLikeability = normaliseLikeability(parseInt($('partyLeaderLikeability').value, 10));
    if (leaderLikeability === null) leaderLikeability = 0;
    var deputyLeaderLikeability = normaliseLikeability(
      parseInt($('partyDeputyLeaderLikeability').value, 10));
    if (deputyLeaderLikeability === null) deputyLeaderLikeability = 0;
    /* The ranking is the member list, leader first. Reconcile
       first so it matches the checkboxes exactly. */
    reconcilePartyFormRanking();
    var deputyLeaderId = partyFormRanking.length > 1 ? partyFormRanking[1] : '';
    var memberIds = rankedMemberIds(partyFormRanking, leaderId, deputyLeaderId);
    var swing = {};
    Array.prototype.forEach.call(
      document.querySelectorAll('#partySwing input[type="range"]'),
      function (slider) {
        var v = parseInt(slider.value, 10);
        if (v) swing[slider.dataset.targetId] = v;
      }
    );
    if (!name || !leaderId) {
      $('partyFormError').textContent = !name ? 'Give the party a name.' : 'Choose a Leader.';
      $('partyFormError').hidden = false;
      if (!name) $('partyName').focus(); else $('partyLeader').focus();
      return;
    }
    if (!partyColourPasses(colour)) {
      $('partyFormError').textContent = 'Choose a darker or lighter colour. This one does not have enough contrast for its text.';
      $('partyFormError').hidden = false;
      $('partyColour').focus();
      return;
    }
    if (ideology === null) {
      $('partyFormError').textContent = 'Choose the party ideology.';
      $('partyFormError').hidden = false;
      $('partyIdeology').focus();
      return;
    }
    var conflict = findPartyConflict(leaderId, memberIds, editingPartyId);
    if (conflict) {
      var person = islanderById(conflict.personId);
      $('partyFormError').textContent = (person ? person.name : 'That person') + ' is already in ' + conflict.otherPartyName + '. A person can only be in one party.';
      $('partyFormError').hidden = false;
      return;
    }
    $('partyFormError').hidden = true;
    var savedParty = editingPartyId ? partyById(editingPartyId) : null;
    if (savedParty && savedParty.swing && typeof savedParty.swing === 'object') {
      /* Swing toward a deleted party still standing in an election
         has no slider here, because that party is gone from Manage
         parties. Keep the recorded swing so saving this party for
         any other reason does not silently change the vote model. */
      Object.keys(savedParty.swing).forEach(function (targetId) {
        if (swing[targetId] !== undefined || partyById(targetId)) return;
        var stillStanding = state.elections.some(function (election) {
          return (election.parties || []).some(function (slot) {
            return slot.deletedPartyId === targetId ||
              ((election.countResult || election.countedAt) &&
                slot.partyId === targetId);
          });
        });
        if (stillStanding) swing[targetId] = savedParty.swing[targetId];
      });
    }
    var previousLeaderId = savedParty ? partyLeaderId(savedParty) : '';
    var previousDeputyLeaderId = savedParty ? partyDeputyLeaderId(savedParty) : '';
    var previousMemberIds = savedParty ? (savedParty.memberIds || []).slice() : [];
    if (savedParty) {
      savedParty.name = name;
      savedParty.leaderId = leaderId;
      savedParty.deputyLeaderId = deputyLeaderId;
      savedParty.slogan = slogan;
      savedParty.presidentialPolicy = presidentialPolicy;
      savedParty.mayoralPolicy = mayoralPolicy;
      delete savedParty.policy;
      savedParty.colour = colour;
      savedParty.logoId = logoId;
      savedParty.memberIds = memberIds;
      savedParty.swing = swing;
      savedParty.ideology = ideology;
      savedParty.leaderLikeability = leaderLikeability;
      savedParty.deputyLeaderLikeability = deputyLeaderLikeability;
    } else {
      savedParty = { id: uid('p'), name: name, leaderId: leaderId, deputyLeaderId: deputyLeaderId, slogan: slogan, presidentialPolicy: presidentialPolicy, mayoralPolicy: mayoralPolicy, colour: colour, logoId: logoId, memberIds: memberIds, swing: swing, ideology: ideology, leaderLikeability: leaderLikeability, deputyLeaderLikeability: deputyLeaderLikeability };
      state.parties.push(savedParty);
    }
    var previousLeaders = {}; previousLeaders[savedParty.id] = { leaderId: previousLeaderId, deputyLeaderId: previousDeputyLeaderId };
    syncAllElectionsFromManagedParties(previousLeaders);
    if (!sameMemberSet(previousMemberIds, memberIds)) {
      regenerateUncountedAutoReferendumVotes();
    }
    save();
    closePartyForm();
    renderPartyPage();
  });
  $('partyName').addEventListener('input', function () { $('partyFormError').hidden = true; });
  $('partyLeader').addEventListener('change', function () {
    $('partyFormError').hidden = true;
    /* The previous leader leaves the party when a new leader is
       chosen: their member box is unchecked, so a later conflict
       error names the person just picked, not the ex-leader. */
    var nextLeaderId = $('partyLeader').value;
    if (partyFormPreviousLeaderId && partyFormPreviousLeaderId !== nextLeaderId) {
      var exBox = document.querySelector('#partyMembers input[type="checkbox"][value="' + partyFormPreviousLeaderId + '"]');
      if (exBox) exBox.checked = false;
    }
    partyFormPreviousLeaderId = nextLeaderId;
    if ($('partyDeputyLeader').value === nextLeaderId) {
      $('partyDeputyLeader').value = '';
    }
    syncLeaderMember();
    updatePartyMemberSummary();
    updateLeaderLikeabilityLabel();
    reconcilePartyFormRanking();
  });
  $('partyDeputyLeader').addEventListener('change', function () {
    $('partyFormError').hidden = true;
    var deputyLeaderId = $('partyDeputyLeader').value;
    if (deputyLeaderId) {
      var box = document.querySelector('#partyMembers input[type="checkbox"][value="' + deputyLeaderId + '"]');
      if (box) box.checked = true;
    }
    syncLeaderMember();
    updatePartyMemberSummary();
    reconcilePartyFormRanking();
  });
  $('partyMembers').addEventListener('change', function () {
    updatePartyMemberSummary();
    reconcilePartyFormRanking();
  });
  $('partyIdeology').addEventListener('change', function () { $('partyFormError').hidden = true; });
  $('partyColour').addEventListener('input', function () {
    $('partyColourValue').textContent = $('partyColour').value;
    renderPartyLogoPreview();
  });

  /* ---------- President and government elections ----------

     One preferential vote elects the President, then the user
     forms the government: coalition choice plus a cabinet of
     named portfolios. Candidates, votes and the count are the
     single-office machinery; formation and the ministry live
     with the results page code above. */

  /* Removing or rerunning a government election takes its
     lifecycle records and their official notes with it. */
  /* One label shape for islander pickers: name, personality and
     party affiliation, including members of the party being
     edited. Specific independents are Independent (Name), except
     in the party form, where an unaffiliated person has no
     affiliation line at all. Nobody is excluded from a picker. */
  function islanderPickerLabel(person, blankUnaffiliated) {
    var party = partyForIslander(person.id);
    if (!party && blankUnaffiliated) return person.name + ' \u00b7 ' + person.type;
    return person.name + ' \u00b7 ' + person.type + ' \u00b7 ' +
      (party ? party.name : independentDisplayName(person.name));
  }

  function purgeGovernmentLifecycle(electionId) {
    var removedTransferIds = {};
    (state.governmentTransfers || []).forEach(function (transfer) {
      if (transfer.electionId === electionId) removedTransferIds[transfer.id] = true;
    });
    state.governmentTransfers = (state.governmentTransfers || []).filter(function (transfer) {
      return transfer.electionId !== electionId;
    });
    state.governmentRetirements = (state.governmentRetirements || []).filter(function (retirement) {
      return retirement.electionId !== electionId;
    });
    state.dissolvedGovernments = (state.dissolvedGovernments || []).filter(function (entry) {
      return entry.electionId !== electionId;
    });
    if (state.officialNotes) {
      Object.keys(state.officialNotes).forEach(function (key) {
        if (key.indexOf('government-president:' + electionId + ':') === 0 ||
            key.indexOf('government-portfolio:' + electionId + ':') === 0 ||
            (key.indexOf('government-transfer:') === 0 &&
              removedTransferIds[key.slice('government-transfer:'.length)])) {
          delete state.officialNotes[key];
        }
      });
    }
  }

  /* Clearing a cabinet result clears the government with it:
     formation, lifecycle records, conversion marks and any
     formation draft on screen. */
  function clearGovernmentResult(election) {
    var presidentBefore = sittingPresidentId();
    purgeGovernmentLifecycle(election.id);
    election.formation = null;
    delete election.convertedFromSeats;
    delete election.convertedSeatResults;
    delete formationDrafts[election.id];
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
  }

  function governmentWinnerColour(election) {
    var record = election.formation ? governmentRecordFor(election) : null;
    if (record && record.president.holder) {
      return partyColour(record.president.holder.party);
    }
    if (election.formation) {
      var colour = null;
      (election.formation.governingParties || []).forEach(function (party) {
        if (party.key === election.formation.presidentPartyKey) {
          colour = partyColour(party);
        }
      });
      if (colour) return colour;
    }
    var slot = presidentSlotOf(election);
    return slot ? partyColour(slot) : DEFAULT_PARTY_COLOURS[0];
  }

  /* ---------- Election management ---------- */

