/* The Political Dream: Referendum page and resident management.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['referendums'] = 179;
  /* One Yes / Maybe / No stance picker per party. Leaderless
     parties can still take a stance; a party with no members
     simply has no voters. Counted referendums are locked, so the
     pickers are disabled once there is a result. */
  function renderReferendumStances() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var list = $('referendumStanceList');
    list.innerHTML = '';
    var counted = !!ref.result;
    if (state.parties.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'field-hint';
      empty.textContent = 'No parties yet. Add a party on the Manage parties page, then come back to set its stance.';
      list.appendChild(empty);
      return;
    }
    state.parties.forEach(function (party) {
      var row = document.createElement('div');
      row.className = 'ref-stance-row';
      var label = document.createElement('div');
      label.className = 'ref-stance-party';
      label.appendChild(createPartyLogo(partyColour(party), party.logoId, 'small'));
      var name = document.createElement('span');
      name.className = 'ref-stance-name';
      name.textContent = party.name || 'Unnamed party';
      label.appendChild(name);
      var memberCount = (party.memberIds || []).length;
      var count = document.createElement('span');
      count.className = 'ref-stance-count';
      count.textContent = memberCount + (memberCount === 1 ? ' member' : ' members');
      label.appendChild(count);
      row.appendChild(label);
      var segmented = document.createElement('div');
      segmented.className = 'candidate-segmented ref-stance-segmented';
      ['yes', 'maybe', 'no'].forEach(function (value) {
        var segLabel = document.createElement('label');
        segLabel.className = 'candidate-segment';
        var input = document.createElement('input');
        input.type = 'radio';
        input.name = 'refStance-' + party.id;
        input.value = value;
        input.checked = referendumStanceFor(ref, party.id) === value;
        input.disabled = counted;
        input.addEventListener('change', function () {
          ref.stances[party.id] = value;
          /* Stances shape the generated votes, so an auto-mode
             referendum is regenerated to match. */
          if (ref.voteMode === 'auto') setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
          save();
          renderReferendumVoteMode();
          renderReferendumCountArea();
        });
        var span = document.createElement('span');
        span.textContent = value === 'yes' ? 'Yes' : (value === 'no' ? 'No' : 'Maybe');
        segLabel.appendChild(input);
        segLabel.appendChild(span);
        segmented.appendChild(segLabel);
      });
      row.appendChild(segmented);
      list.appendChild(row);
    });
  }

  /* One Yes / Maybe / No stance picker per ideology point, so an
     outlook can sway the undecided voters who hold it. The count
     beside each label is how many islanders hold that outlook.
     Counted referendums are locked, so the pickers are disabled
     once there is a result and the counted stances stay as
     recorded. */
  function renderReferendumIdeologyStances() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var list = $('referendumIdeologyStanceList');
    if (!list) return;
    list.innerHTML = '';
    var counted = !!ref.result;
    if (!ref.ideologyStances || typeof ref.ideologyStances !== 'object') ref.ideologyStances = {};
    IDEOLOGY_LABELS.forEach(function (label, index) {
      var ideology = index - 2;
      var row = document.createElement('div');
      row.className = 'ref-stance-row ref-ideology-stance-row';
      var labelEl = document.createElement('div');
      labelEl.className = 'ref-stance-party';
      labelEl.appendChild(ideologyBadge(ideology));
      var holders = state.islanders.filter(function (isl) {
        return normaliseIdeology(isl.ideology) === ideology;
      }).length;
      var count = document.createElement('span');
      count.className = 'ref-stance-count';
      count.textContent = holders + (holders === 1 ? ' islander' : ' islanders');
      labelEl.appendChild(count);
      row.appendChild(labelEl);
      var segmented = document.createElement('div');
      segmented.className = 'candidate-segmented ref-stance-segmented';
      segmented.setAttribute('role', 'group');
      segmented.setAttribute('aria-label', label + ' stance');
      ['yes', 'maybe', 'no'].forEach(function (value) {
        var segLabel = document.createElement('label');
        segLabel.className = 'candidate-segment';
        var input = document.createElement('input');
        input.type = 'radio';
        input.name = 'refIdeologyStance-' + ideology;
        input.value = value;
        input.checked = referendumIdeologyStanceFor(ref, ideology) === value;
        input.disabled = counted;
        input.setAttribute('aria-label', label + ' stance: ' +
          (value === 'yes' ? 'Yes' : (value === 'no' ? 'No' : 'Maybe')));
        input.addEventListener('change', function () {
          ref.ideologyStances[String(ideology)] = value;
          /* Ideology stances shape the generated votes, so an
             auto-mode referendum is regenerated to match. */
          if (ref.voteMode === 'auto') setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
          save();
          renderReferendumVoteMode();
          renderReferendumCountArea();
        });
        var span = document.createElement('span');
        span.textContent = value === 'yes' ? 'Yes' : (value === 'no' ? 'No' : 'Maybe');
        segLabel.appendChild(input);
        segLabel.appendChild(span);
        segmented.appendChild(segLabel);
      });
      row.appendChild(segmented);
      list.appendChild(row);
    });
  }

  function renderReferendumVoteMode() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var counted = !!ref.result;
    var radio = document.querySelector('input[name="referendumVoteMode"][value="' + ref.voteMode + '"]');
    if (radio) radio.checked = true;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="referendumVoteMode"]'), function (r) { r.disabled = counted; });
    var hint = $('referendumVoteModeHint');
    var summary = $('referendumVoteSummary');
    var manual = $('referendumManualVotes');
    var draftButton = $('generateDraftReferendumVotesBtn');
    var draftLabel = $('generateDraftReferendumVotesLabel');
    var draftConfirmText = $('generateDraftReferendumConfirmText');
    /* Auto mode always has votes: generate them the first time the
       page is shown, so the count can run straight away. */
    if (ref.voteMode === 'auto' && Object.keys(ref.votes).length === 0) {
      setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
      save();
    }
    if (counted) {
      hint.textContent = 'This referendum has been counted. Regenerate the votes to run it again.';
      var countedVotes = Object.keys(referendumVotesForElectorate(ref)).length;
      summary.textContent = countedVotes + ' of ' +
        electorateSizeFor(ref, countedVotes) + ' ballots cast.';
      manual.hidden = true;
      draftButton.hidden = false;
      draftLabel.textContent = 'Regenerate votes';
      draftConfirmText.textContent = 'Replace the counted votes with new generated votes? The result will be cleared.';
      return;
    }
    if (ref.voteMode === 'auto') {
      hint.textContent = 'Votes are generated from party and ideology stances, with a little randomness so results can vary. Party members mostly follow their party, while undecided voters in Maybe parties or with no party lean the way their ideology stands.';
      var votes = Object.keys(referendumVotesForElectorate(ref)).length;
      summary.textContent = votes > 0 ? votes + ' of ' +
        electorateSizeFor(ref, votes) + ' votes generated.' : '';
      manual.hidden = true;
      draftButton.hidden = true;
    } else {
      hint.textContent = 'Set each islander\'s vote below. Islanders without a vote are not counted.';
      summary.textContent = '';
      manual.hidden = false;
      draftButton.hidden = false;
      draftLabel.textContent = 'Generate draft votes';
      draftConfirmText.textContent = 'Replace your current votes with generated draft votes? Your hand-made votes will be lost.';
      ensureManualElectorateSnapshot(ref);
      renderReferendumManualVotes();
    }
  }

  /* One Yes/No control per islander, simpler than election
     rankings: a single vote each. */
  function renderReferendumManualVotes() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var container = $('referendumManualVotes');
    container.innerHTML = '';
    var eligible = eligibleVoterIdSet(ref);
    state.islanders.filter(function (voter) {
      return !!eligible[voter.id];
    }).forEach(function (voter) {
      var row = document.createElement('div');
      row.className = 'ref-manual-row';
      var who = document.createElement('div');
      who.className = 'ref-manual-voter';
      who.appendChild(createTemplateAvatar(voter, 'small'));
      var name = document.createElement('span');
      name.className = 'ref-manual-name';
      name.textContent = displayName(voter);
      who.appendChild(name);
      var party = partyForIslander(voter.id);
      var chip = document.createElement('span');
      chip.className = 'voter-party-chip';
      chip.textContent = party ? (party.name || 'Unnamed party') : 'Independent';
      who.appendChild(chip);
      row.appendChild(who);
      var segmented = document.createElement('div');
      segmented.className = 'candidate-segmented ref-vote-segmented';
      ['yes', 'no'].forEach(function (value) {
        var segLabel = document.createElement('label');
        segLabel.className = 'candidate-segment';
        var input = document.createElement('input');
        input.type = 'radio';
        input.name = 'refVote-' + voter.id;
        input.value = value;
        input.checked = ref.votes[voter.id] === value;
        input.addEventListener('change', function () {
          ensureManualElectorateSnapshot(ref);
          ref.votes[voter.id] = value;
          save();
          renderReferendumCountArea();
        });
        var span = document.createElement('span');
        span.textContent = value === 'yes' ? 'Yes' : 'No';
        segLabel.appendChild(input);
        segLabel.appendChild(span);
        segmented.appendChild(segLabel);
      });
      row.appendChild(segmented);
      container.appendChild(row);
    });
  }

  function renderReferendumCountArea() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var votes = Object.keys(referendumVotesForElectorate(ref)).length;
    var summary = $('referendumCountSummary');
    var countBtn = $('countReferendumBtn');
    if (ref.result) {
      summary.textContent = '';
      countBtn.hidden = true;
      showReferendumResult(ref);
    } else {
      $('referendumCountResult').hidden = true;
      $('referendumCountResult').innerHTML = '';
      countBtn.hidden = false;
      countBtn.disabled = votes === 0;
      summary.textContent = votes > 0
        ? votes + ' of ' + electorateSizeFor(ref, votes) + ' votes recorded. Yes needs more than 50% to pass. Exactly 50% is not enough.'
        : 'No votes yet. Generate or set the votes first.';
    }
  }

  /* Count the votes and store the result. No timed reveal: a
     referendum is a straight Yes/No tally. */
  function countReferendum() {
    var ref = getEditingReferendum();
    if (!ref || ref.result) return;
    var tally = tallyReferendumVotesForElectorate(ref);
    if (tally.yes + tally.no === 0) return;
    ref.result = tally;
    ref.countedAt = Date.now();
    lockElectorateSnapshotForCount(ref, tally.yes + tally.no, ref.countedAt);
    ref.ideologyBreakdown = referendumIdeologyBreakdown(ref);
    ref.partyBreakdown = referendumPartyBreakdown(ref);
    ref.countedVotes = {};
    Object.keys(ref.votes).forEach(function (voterId) {
      if (eligibleVoterIdSet(ref)[voterId] &&
          (ref.votes[voterId] === 'yes' || ref.votes[voterId] === 'no')) {
        ref.countedVotes[voterId] = ref.votes[voterId];
      }
    });
    save();
    renderReferendumPage();
  }

  /* How each ideology group voted, from the recorded votes and
     each voter's current outlook. Counted referendums store this
     as a snapshot, so editing an islander's ideology later does
     not rewrite the counted breakdown. Groups with no votes cast
     are left out. */
  function referendumIdeologyBreakdown(ref) {
    var rows = [];
    IDEOLOGY_LABELS.forEach(function (label, index) {
      var ideology = index - 2;
      var yes = 0, no = 0;
      var eligible = eligibleVoterIdSet(ref);
      state.islanders.forEach(function (isl) {
        if (!eligible[isl.id]) return;
        if (normaliseIdeology(isl.ideology) !== ideology) return;
        if (ref.votes[isl.id] === 'yes') yes++;
        else if (ref.votes[isl.id] === 'no') no++;
      });
      if (yes + no === 0) return;
      rows.push({
        ideology: ideology,
        stance: referendumIdeologyStanceFor(ref, ideology),
        yes: yes,
        no: no
      });
    });
    return rows;
  }

  /* How each party voted, snapshotted when the referendum is
     counted. Party identity, colour, logo, stance and the voters
     assigned to each row are recorded, so later party edits,
     membership moves or party deletion do not rewrite the counted
     breakdown. The generic Independent row stays generic. */
  function referendumPartyBreakdown(ref) {
    var eligible = eligibleVoterIdSet(ref);
    var rows = [];
    state.parties.forEach(function (party) {
      var members = (party.memberIds || []).filter(function (id) {
        return !!eligible[id] && !!islanderById(id);
      });
      if (party.leaderId && eligible[party.leaderId] &&
          islanderById(party.leaderId) &&
          members.indexOf(party.leaderId) === -1) {
        members.unshift(party.leaderId);
      }
      if (members.length === 0) return;
      var row = {
        partyId: party.id,
        name: party.name || 'Unnamed party',
        colour: partyColour(party),
        logoId: typeof party.logoId === 'number' ? party.logoId : null,
        stance: referendumStanceFor(ref, party.id),
        yes: 0,
        no: 0,
        voterIds: []
      };
      members.forEach(function (id) {
        if (ref.votes[id] === 'yes' || ref.votes[id] === 'no') {
          row[ref.votes[id]]++;
          row.voterIds.push(id);
        }
      });
      rows.push(row);
    });
    var independents = state.islanders.filter(function (isl) {
      return !!eligible[isl.id] && !partyForIslander(isl.id);
    });
    if (independents.length > 0) {
      var independentRow = {
        partyId: '',
        name: 'Independent',
        colour: null,
        logoId: null,
        stance: 'maybe',
        yes: 0,
        no: 0,
        voterIds: []
      };
      independents.forEach(function (isl) {
        if (ref.votes[isl.id] === 'yes' || ref.votes[isl.id] === 'no') {
          independentRow[ref.votes[isl.id]]++;
          independentRow.voterIds.push(isl.id);
        }
      });
      rows.push(independentRow);
    }
    return rows;
  }

  /* Clean a counted party breakdown snapshot without letting
     current parties or later resident deletion rewrite it. The
     recorded row counts and voter assignments stand; only a
     partial legacy snapshot is repaired from counted ballots
     that were never assigned to a row. A legacy counted
     referendum with no snapshot derives one from current
     parties once, as the best record still available. */
  function normaliseReferendumPartyBreakdown(ref) {
    var eligible = eligibleVoterIdSet(ref);
    if (!Array.isArray(ref.partyBreakdown)) {
      return referendumPartyBreakdown(ref);
    }
    var rows = [];
    var byPartyId = {};
    var assigned = {};
    ref.partyBreakdown.forEach(function (row) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return;
      var partyId = typeof row.partyId === 'string' ? row.partyId : '';
      var clean = byPartyId[partyId];
      if (!clean) {
        var currentParty = partyId ? partyById(partyId) : null;
        clean = {
          partyId: partyId,
          name: typeof row.name === 'string' && row.name.trim()
            ? row.name.trim()
            : (partyId
              ? (currentParty && currentParty.name) || 'Unnamed party'
              : 'Independent'),
          colour: partyId
            ? (typeof row.colour === 'string' && row.colour
              ? row.colour : partyColour(currentParty))
            : null,
          logoId: partyId && typeof row.logoId === 'number' &&
            isFinite(row.logoId) ? row.logoId : null,
          stance: row.stance === 'yes' || row.stance === 'no'
            ? row.stance : 'maybe',
          yes: isFinite(row.yes) ? Math.max(0, Math.round(row.yes)) : 0,
          no: isFinite(row.no) ? Math.max(0, Math.round(row.no)) : 0,
          voterIds: []
        };
        byPartyId[partyId] = clean;
        rows.push(clean);
      } else {
        if (isFinite(row.yes)) clean.yes += Math.max(0, Math.round(row.yes));
        if (isFinite(row.no)) clean.no += Math.max(0, Math.round(row.no));
      }
      (Array.isArray(row.voterIds) ? row.voterIds : []).forEach(function (id) {
        if (!eligible[id] || assigned[id]) return;
        assigned[id] = true;
        clean.voterIds.push(id);
      });
    });
    /* Votes missing from a partial snapshot are assigned from the
       parties that remain, rather than being dropped or counted
       twice. This only repairs legacy or damaged snapshots; a
       complete snapshot never reaches it. */
    /* A legacy row may carry assignments without counts. Derive
       those counts from the counted ballots; a row whose stored
       counts exceed its surviving ballots keeps the stored
       counts, because the missing ballots are already gone. */
    var snapshotVotes = ref.countedVotes && typeof ref.countedVotes === 'object'
      ? ref.countedVotes : {};
    rows.forEach(function (row) {
      var yes = 0, no = 0;
      row.voterIds.forEach(function (id) {
        if (snapshotVotes[id] === 'yes') yes++;
        else if (snapshotVotes[id] === 'no') no++;
      });
      if (row.yes + row.no < yes + no) { row.yes = yes; row.no = no; }
    });
    var recordedTotal = ref.result
      ? (Number(ref.result.yes) || 0) + (Number(ref.result.no) || 0) : 0;
    var breakdownTotal = rows.reduce(function (sum, row) {
      return sum + row.yes + row.no;
    }, 0);
    var countedVotes = ref.countedVotes && typeof ref.countedVotes === 'object'
      ? ref.countedVotes : ref.votes;
    Object.keys(countedVotes).forEach(function (id) {
      if (breakdownTotal >= recordedTotal) return;
      if (!eligible[id] || assigned[id]) return;
      if (countedVotes[id] !== 'yes' && countedVotes[id] !== 'no') return;
      var party = partyForIslander(id);
      var partyId = party ? party.id : '';
      var row = byPartyId[partyId];
      if (!row) {
        row = {
          partyId: partyId,
          name: party ? party.name || 'Unnamed party' : 'Independent',
          colour: party ? partyColour(party) : null,
          logoId: party && typeof party.logoId === 'number'
            ? party.logoId : null,
          stance: party ? referendumStanceFor(ref, party.id) : 'maybe',
          yes: 0,
          no: 0,
          voterIds: []
        };
        byPartyId[partyId] = row;
        if (partyId && byPartyId['']) {
          rows.splice(rows.indexOf(byPartyId['']), 0, row);
        } else {
          rows.push(row);
        }
      }
      assigned[id] = true;
      row.voterIds.push(id);
      row[countedVotes[id]]++;
      breakdownTotal++;
    });
    return rows;
  }

  /* The result, just for the record: the outcome, a Yes/No bar,
     and how each party's members actually voted, so it is clear
     which parties held together and which split. */
  function showReferendumResult(ref) {
    var area = $('referendumCountResult');
    area.innerHTML = '';
    area.hidden = false;
    var tally = ref.result;
    var outcome = referendumOutcome(tally);
    var total = tally.yes + tally.no;
    var card = document.createElement('div');
    card.className = 'count-winner-card';
    card.appendChild(svgIcon('vote', 'count-winner-icon'));
    var copy = document.createElement('div');
    copy.className = 'count-winner-copy';
    var kicker = document.createElement('p');
    kicker.className = 'count-winner-kicker';
    kicker.textContent = 'Referendum complete';
    copy.appendChild(kicker);
    var questionTitle = document.createElement('h3');
    questionTitle.className = 'count-winner-question';
    questionTitle.textContent = ref.question || 'Referendum';
    copy.appendChild(questionTitle);
    var headline = document.createElement('p');
    headline.className = 'count-winner';
    headline.textContent = referendumOutcomeLabel(outcome);
    copy.appendChild(headline);
    var detail = document.createElement('p');
    detail.className = 'count-detail';
    detail.textContent = (outcome === 'yes'
      ? 'The motion passes.'
      : (outcome === 'no' ? 'The motion does not pass.' : 'Yes needs more than 50% to pass. Exactly 50% is not enough.')) +
      ' ' + tally.yes + ' Yes, ' + tally.no + ' No · ' + total + ' of ' +
      electorateSizeFor(ref, total) + ' ballots cast (' +
      (electorateSizeFor(ref, total) > 0
        ? (total / electorateSizeFor(ref, total) * 100).toFixed(1) : '0.0') +
      '% turnout) · ' + formatShortDate(ref.countedAt);
    copy.appendChild(detail);
    card.appendChild(copy);
    area.appendChild(card);
    var refByline = reporterByline(ref, []);
    if (refByline) area.appendChild(refByline);
    var yesPct = total > 0 ? Math.round((tally.yes / total) * 100) : 0;
    var noPct = total > 0 ? 100 - yesPct : 0;
    var bar = document.createElement('div');
    bar.className = 'ref-bar';
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', tally.yes + ' Yes votes and ' + tally.no + ' No votes');
    var yesSeg = document.createElement('div');
    yesSeg.className = 'ref-bar-yes';
    yesSeg.style.width = yesPct + '%';
    var noSeg = document.createElement('div');
    noSeg.className = 'ref-bar-no';
    noSeg.style.width = noPct + '%';
    bar.appendChild(yesSeg);
    bar.appendChild(noSeg);
    area.appendChild(bar);
    var barLabels = document.createElement('p');
    barLabels.className = 'ref-bar-labels';
    barLabels.textContent = 'Yes ' + yesPct + '% (' + tally.yes + ') · No ' + noPct + '% (' + tally.no + ')';
    area.appendChild(barLabels);
    var refSwing = TLPLCore.referendumSwing(state, ref);
    if (refSwing) {
      var refSwingLine = document.createElement('p');
      refSwingLine.className = 'count-detail referendum-swing';
      refSwingLine.textContent = 'Electoral swing since the previous counted referendum on this question (' +
        formatShortDate(refSwing.previous.countedAt) + '): Yes ' +
        formatSwing(refSwing.yesSwing) + ', No ' + formatSwing(refSwing.noSwing) + '.';
      area.appendChild(refSwingLine);
    }
    var breakdownTitle = document.createElement('h4');
    breakdownTitle.className = 'count-rounds-title';
    breakdownTitle.textContent = 'How each party voted';
    area.appendChild(breakdownTitle);
    var breakdown = document.createElement('div');
    breakdown.className = 'ref-breakdown';
    var partyRows = Array.isArray(ref.partyBreakdown)
      ? ref.partyBreakdown : referendumPartyBreakdown(ref);
    partyRows.forEach(function (row) {
      breakdown.appendChild(refBreakdownRow(
        row.name || (row.partyId ? 'Unnamed party' : 'Independent'),
        row.partyId ? row.colour : null,
        row.logoId, row.yes || 0, row.no || 0));
    });
    area.appendChild(breakdown);
    var ideologyRows = Array.isArray(ref.ideologyBreakdown) && ref.ideologyBreakdown.length > 0
      ? ref.ideologyBreakdown : referendumIdeologyBreakdown(ref);
    if (ideologyRows.length > 0) {
      var ideologyTitle = document.createElement('h4');
      ideologyTitle.className = 'count-rounds-title';
      ideologyTitle.textContent = 'How each ideology voted';
      area.appendChild(ideologyTitle);
      var ideologyBreakdown = document.createElement('div');
      ideologyBreakdown.className = 'ref-breakdown ref-ideology-breakdown';
      ideologyRows.forEach(function (rowData) {
        var stanceLabel = rowData.stance === 'yes' ? 'Yes'
          : (rowData.stance === 'no' ? 'No' : 'Maybe');
        ideologyBreakdown.appendChild(refIdeologyBreakdownRow(
          rowData.ideology, stanceLabel, rowData.yes, rowData.no));
      });
      area.appendChild(ideologyBreakdown);
    }
  }

  /* One breakdown row shape for both sections: label, Yes/No
     proportion bar, then the exact counts in a fixed column
     beside the bar. The bar fills the space between label and
     counts, so at wide widths the counts no longer sit stranded
     at the far edge. The bar is decorative; the counts carry the
     exact figures. */
  function refBreakdownBar(yes, no) {
    var total = yes + no;
    var bar = document.createElement('span');
    bar.className = 'ref-breakdown-bar';
    bar.setAttribute('aria-hidden', 'true');
    var yesSeg = document.createElement('span');
    yesSeg.className = 'ref-bar-yes';
    yesSeg.style.width = (total > 0 ? (yes / total) * 100 : 0) + '%';
    var noSeg = document.createElement('span');
    noSeg.className = 'ref-bar-no';
    noSeg.style.width = (total > 0 ? (no / total) * 100 : 0) + '%';
    bar.appendChild(yesSeg);
    bar.appendChild(noSeg);
    return bar;
  }

  function refBreakdownCounts(yes, no) {
    var counts = document.createElement('span');
    counts.className = 'ref-breakdown-votes';
    counts.textContent = 'Yes ' + yes + ' · No ' + no;
    return counts;
  }

  function refBreakdownRow(name, colour, logoId, yes, no) {
    var row = document.createElement('div');
    row.className = 'ref-breakdown-row';
    var label = document.createElement('span');
    label.className = 'ref-breakdown-party';
    if (colour) {
      label.appendChild(createPartyLogo(colour, logoId, 'small'));
    } else {
      /* The Independent row keeps the same label column as the
         party rows, logo-sized gap included. */
      var gap = document.createElement('span');
      gap.className = 'ref-breakdown-logo-gap';
      gap.setAttribute('aria-hidden', 'true');
      label.appendChild(gap);
    }
    var nameEl = document.createElement('span');
    nameEl.className = 'ref-breakdown-name';
    nameEl.textContent = name;
    label.appendChild(nameEl);
    row.appendChild(label);
    row.appendChild(refBreakdownBar(yes, no));
    row.appendChild(refBreakdownCounts(yes, no));
    return row;
  }

  function refIdeologyBreakdownRow(ideology, stanceLabel, yes, no) {
    var row = document.createElement('div');
    row.className = 'ref-breakdown-row ref-ideology-breakdown-row';
    var label = document.createElement('span');
    label.className = 'ref-breakdown-party';
    label.appendChild(ideologyBadge(ideology));
    var stance = document.createElement('span');
    stance.className = 'ref-breakdown-stance';
    stance.textContent = 'stance ' + stanceLabel;
    label.appendChild(stance);
    row.appendChild(label);
    row.appendChild(refBreakdownBar(yes, no));
    row.appendChild(refBreakdownCounts(yes, no));
    return row;
  }

  /* Deleting a referendum touches nothing else: no election,
     party or resident is involved in one. */
  function deleteReferendum(id) {
    state.referendums = state.referendums.filter(function (r) { return r.id !== id; });
    save();
  }

  /* ---------- Resident management ---------- */

  /* What a resident is involved in, for delete confirmations:
     party leader or member, candidate, winner, office holder. */
  function describeIslanderInvolvement(id) {
    var person = islanderById(id);
    var name = person ? person.name : 'This resident';
    var lines = [];
    state.parties.forEach(function (party) {
      if (partyLeaderId(party) === id) lines.push(name + ' is Leader of the ' + (party.name || 'Unnamed party') + '.');
      else if (partyDeputyLeaderId(party) === id) lines.push(name + ' is Deputy Leader of the ' + (party.name || 'Unnamed party') + '. The next member will become Deputy Leader.');
      else if ((party.memberIds || []).indexOf(id) !== -1) lines.push(name + ' is a member of the ' + (party.name || 'Unnamed party') + '.');
    });
    state.elections.forEach(function (election) {
      var isCandidate = false;
      var isWinner = election.winnerId === id;
      election.parties.forEach(function (slot) {
        if (slot.leaderId === id) isCandidate = true;
      });
      if (isCabinetElection(election)) {
        var formation = election.formation;
        var ministerEntry = null;
        if (formation) {
          (formation.cabinet || []).forEach(function (entry) {
            if (entry.ministerId === id) ministerEntry = entry;
          });
        }
        if (formation && formation.presidentId === id) {
          lines.push(name + ' formed the government from ' + election.name +
            ' as ' + (election.winnerTitle || 'President') +
            '. The result and history will keep ' + name + '\'s name, but ' + name +
            ' will no longer be an islander. The role can then be retired and a replacement appointed.');
        } else if (ministerEntry) {
          lines.push(name + ' is ' + ministerEntry.title + ' in the government from ' +
            election.name + '. The result, ministry and history will keep ' + name +
            '\'s name, but ' + name + ' will no longer be an islander. ' +
            'The portfolio can then be retired and a replacement appointed.');
        } else if (isWinner && election.countedAt) {
          lines.push(name + ' was elected ' + (election.winnerTitle || 'President') +
            ' in ' + election.name + ' and is still to form a government. ' +
            'The result will keep ' + name + '\'s name, but ' + name +
            ' will no longer be an islander.');
        } else if (isCandidate && election.countedAt) {
          lines.push(name + ' was a candidate in ' + election.name +
            '. The result' + (formation ? ', government' : '') +
            ' and history will keep ' + name + '\'s name, but ' + name +
            ' will no longer be an islander.');
        } else if (isCandidate) {
          lines.push(name + ' is standing for ' + (election.winnerTitle || 'President') +
            ' in ' + election.name + '.');
        }
        return;
      }
      if (isWinner) lines.push(name + ' is the winner of ' + election.name + '. The result will keep ' + name + '\'s name, but ' + name + ' will no longer be an islander.');
      else if (isCandidate && election.countResult) lines.push(name + ' was a candidate in ' + election.name + '. The result and history will keep ' + name + '\'s name, but ' + name + ' will no longer be an islander.');
      else if (isCandidate) lines.push(name + ' is a candidate in ' + election.name + '.');
    });
    officesFor().forEach(function (office) {
      if (office.ended) return;
      var holder = office.lastHolder;
      if (holder && holder.winnerId === id && (!holder.election || holder.election.winnerId !== id)) {
        lines.push(name + ' currently holds the ' + office.displayTitle + ' office' +
          (holder.appointed ? ' as an appointed official. The appointment will keep ' + name + '\'s name and party record, but ' + name + ' will no longer be an islander.' : '.'));
      }
    });
    var government = currentGovernment();
    if (government) {
      if (government.president.holder &&
          government.president.holder.holderId === id) {
        lines.push(name + ' is the current ' + government.leaderTitle +
          '. The role will keep ' + name + '\'s name until it is transferred, retired or the government is dissolved.');
      }
      government.cabinet.forEach(function (entry) {
        if (!entry.holder || entry.holder.holderId !== id) return;
        var announced = null;
        ((government.election.formation || {}).cabinet || []).forEach(function (item) {
          if (item.id === entry.portfolioId) announced = item;
        });
        if (announced && announced.ministerId === id) return;
        lines.push(name + ' currently holds the ' + entry.displayTitle +
          ' portfolio. The role will keep ' + name + '\'s name until it is retired or the government is dissolved.');
      });
    }
    var countedVotes = 0;
    state.referendums.forEach(function (ref) {
      if (ref.result && ref.countedVotes &&
          (ref.countedVotes[id] === 'yes' || ref.countedVotes[id] === 'no')) {
        countedVotes++;
      }
    });
    state.elections.forEach(function (election) {
      if (election.countResult && election.votes &&
          Array.isArray(election.votes[id])) countedVotes++;
    });
    if (countedVotes > 0) {
      lines.push(name + ' voted in ' + countedVotes + ' counted ' +
        (countedVotes === 1 ? 'result' : 'results') +
        '. Counted results remain as recorded.');
    }
    return lines;
  }

  function removeIslander(id) {
    /* Elections that lose a candidate need their votes repaired so
       the remaining ballots stay usable. */
    var removedCandidateFrom = [];
    /* Elections where this islander led a party but someone else
       stands for it: removing the leader makes that party
       leaderless, which changes the auto vote model for the
       candidate who stays. */
    var leaderlessAutoElections = [];
    state.elections.forEach(function (election) {
      election.parties.forEach(function (p) {
        if (p.leaderId === id &&
            !(election.countResult || election.countedAt)) {
          removedCandidateFrom.push(election);
        }
        if (p.partyLeaderId === id && p.leaderId !== id &&
            !(election.countResult || election.countedAt) &&
            election.voteMode !== 'manual' &&
            leaderlessAutoElections.indexOf(election) === -1) {
          leaderlessAutoElections.push(election);
        }
      });
    });
    var removedIslander = islanderById(id);
    state.islanders = state.islanders.filter(function (isl) { return isl.id !== id; });
    /* Clean up any party that used them as Leader, Deputy
       Leader or member. Removing the Deputy Leader promotes
       the next ranked member. Removing the Leader leaves the
       Deputy Leader in place and the party leaderless until a
       new Leader is chosen. */
    state.parties.forEach(function (party) {
      var wasDeputyLeader = partyDeputyLeaderId(party) === id;
      if (party.leaderId === id) party.leaderId = '';
      if (party.deputyLeaderId === id) party.deputyLeaderId = '';
      party.memberIds = rankedMemberIds(
        (party.memberIds || []).filter(function (m) { return m !== id; }),
        party.leaderId, party.deputyLeaderId);
      if (wasDeputyLeader && party.leaderId) {
        party.deputyLeaderId = party.memberIds.length > 1
          ? party.memberIds[1] : '';
      }
    });
    /* Let uncounted slots follow a promoted Deputy Leader
       before the deleted candidate is cleared below. That maps
       manual ballots from the old Deputy Leader to the new one
       and rebuilds auto ballots. Counted slots never sync. */
    syncAllElectionsFromManagedParties();
    /* Clean up any election that used them as a leader or a voter.
       A counted election is fully historical: every named
       candidate keeps their slot and recorded name, the member
       list and ballots stay as counted, and the result,
       government and history stand. Regenerating the votes is
       the route to rerun it. An uncounted election stays live:
       the slot clears and the ballot goes. */
    state.elections.forEach(function (election) {
      var counted = !!(election.countResult || election.countedAt);
      election.parties.forEach(function (p) {
        if (p.leaderId === id) {
          if (counted) {
            if (removedIslander) p.candidateName = removedIslander.name;
          } else {
            p.leaderId = '';
            delete p.candidateName;
          }
        }
        /* An uncounted slot whose party leader was removed is
           leaderless from now on, so the old leader likeability
           stops applying straight away. Counted slots keep their
           recorded snapshot. */
        if (p.partyLeaderId === id && !counted) p.partyLeaderId = '';
        if (p.partyDeputyLeaderId === id && !counted) p.partyDeputyLeaderId = '';
        if (!counted) {
          p.memberIds = (p.memberIds || []).filter(function (m) { return m !== id; });
        }
      });
      if (election.votes && !counted) delete election.votes[id];
    });
    /* Clean up any referendum that used them as a voter. An
       uncounted referendum loses the live vote. A counted
       referendum is historical: its result, breakdowns, counted
       ballots and electorate stay exactly as recorded. */
    state.referendums.forEach(function (ref) {
      if (ref.votes) delete ref.votes[id];
    });
    /* Repair the votes of uncounted elections that lost a
       candidate, so the remaining ballots stay usable. Counted
       elections never reach this list: their result stands
       until the votes are regenerated. */
    removedCandidateFrom.forEach(function (election) {
      election.tieBreaks = {};
      if (election.voteMode === 'auto') setElectionVotes(election, generateVotes(election), 'generated');
      else {
        Object.keys(election.votes).forEach(function (voterId) {
          election.votes[voterId] = election.votes[voterId].filter(function (candidateId) { return candidateId !== id; });
        });
      }
    });
    /* Stored auto ballots in those elections were generated with
       the old leader likeability, so rebuild them now that the
       party is leaderless. Manual and counted votes stay as
       recorded. */
    leaderlessAutoElections.forEach(function (election) {
      if (removedCandidateFrom.indexOf(election) !== -1) return;
      if (getCandidateIds(election).length < MIN_CANDIDATE_COUNT) return;
      setElectionVotes(election, generateVotes(election), 'generated');
      election.tieBreaks = {};
    });
    /* Counted election totals are historical too: deleting a
       voter does not decrement formal, informal, first-preference
       or two-candidate-preferred figures as counted. */
    save();
  }

  function renderResidentPage() {
    $('residentCountSub').textContent = state.islanders.length + ' resident' + (state.islanders.length === 1 ? '' : 's') + (state.islandName ? ' on ' + state.islandName : '');
    var groups = $('familyGroups');
    /* Move the add/edit form out of the groups before rebuilding, or
       clearing the groups would destroy the form element. */
    var form = $('residentAddForm');
    if (form.parentNode && form.parentNode !== $('residentPage')) {
      $('residentPage').appendChild(form);
    }
    groups.innerHTML = '';
    Object.keys(PERSONALITIES).forEach(function (family) {
      var members = state.islanders.filter(function (isl) { return isl.family === family; });
      members.sort(function (a, b) {
        var typeOrder = a.type.localeCompare(b.type, 'en-AU', { sensitivity: 'base' });
        return typeOrder || a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
      });
      var section = document.createElement('section');
      section.className = 'family-group';
      section.setAttribute('data-family', family);
      var header = document.createElement('div');
      header.className = 'family-header';
      var name = document.createElement('h3');
      name.className = 'family-name';
      name.textContent = family;
      var count = document.createElement('span');
      count.className = 'family-count';
      count.textContent = members.length + (members.length === 1 ? ' resident' : ' residents');
      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'family-add-btn';
      addBtn.setAttribute('aria-label', 'Add a ' + family + ' islander');
      var addIcon = svgIcon('plus');
      addBtn.appendChild(addIcon);
      addBtn.addEventListener('click', function () { openResidentAddForm(family); });
      header.appendChild(name);
      header.appendChild(count);
      header.appendChild(addBtn);
      section.appendChild(header);
      if (members.length === 0) {
        var empty = document.createElement('p');
        empty.className = 'family-empty';
        empty.textContent = 'No ' + family.toLowerCase() + ' residents yet.';
        section.appendChild(empty);
      } else {
        var list = document.createElement('ul');
        list.className = 'resident-list';
        members.forEach(function (islander) {
          var li = document.createElement('li');
          li.className = 'resident-item';
          li.setAttribute('data-islander-id', islander.id);
          li.setAttribute('data-family', islander.family);
          li.appendChild(createTemplateAvatar(islander, 'regular'));
          var text = document.createElement('div');
          text.className = 'resident-item-text';
          var nm = document.createElement('div');
          nm.className = 'resident-item-name';
          nm.textContent = islander.name;
          var sub = document.createElement('div');
          sub.className = 'resident-item-sub';
          sub.textContent = islander.type + ' · ' + islander.family;
          text.appendChild(nm);
          text.appendChild(sub);
          text.appendChild(ideologyBadge(islander.ideology));
          var editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'resident-edit';
          editBtn.setAttribute('aria-label', 'Edit ' + islander.name);
          var editIcon = svgIcon('edit');
          editBtn.appendChild(editIcon);
          editBtn.addEventListener('click', function () { openResidentEditForm(islander.id); });
          var remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'resident-remove';
          remove.setAttribute('aria-label', 'Remove ' + islander.name);
          var icon = svgIcon('trash');
          remove.appendChild(icon);
          remove.addEventListener('click', function () {
            var involvement = describeIslanderInvolvement(islander.id);
            var confirmBox = document.createElement('div');
            confirmBox.className = 'delete-confirm resident-delete-confirm';
            var confirmText = document.createElement('p');
            confirmText.textContent = 'Remove ' + islander.name + '?' + (involvement.length ? ' ' + involvement.join(' ') : '') + ' This cannot be undone.';
            confirmBox.appendChild(confirmText);
            var actions = document.createElement('div');
            actions.className = 'form-actions';
            var cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'btn btn-secondary';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.addEventListener('click', function () { renderResidentPage(); });
            var confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'btn btn-danger';
            confirmBtn.textContent = 'Remove';
            confirmBtn.addEventListener('click', function () {
              removeIslander(islander.id);
              renderResidentPage();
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
          li.appendChild(editBtn);
          li.appendChild(remove);
          list.appendChild(li);
        });
        section.appendChild(list);
      }
      groups.appendChild(section);
    });
    placeResidentForm();
  }

  /* Put the add/edit form where it belongs: in place of the resident
     being edited (that card hides while the form is open), at the end
     of the family group when adding, or back at the end of the page
     when the form is closed. */
  function placeResidentForm() {
    var form = $('residentAddForm');
    var page = $('residentPage');
    var prev = page.querySelector('.resident-item.is-editing');
    if (prev) prev.classList.remove('is-editing');
    if (form.hidden) {
      if (form.parentNode !== page) page.appendChild(form);
      return;
    }
    if (editingResidentId) {
      var item = page.querySelector('.resident-item[data-islander-id="' + editingResidentId + '"]');
      if (item) {
        item.classList.add('is-editing');
        item.parentNode.insertBefore(form, item);
        return;
      }
    }
    if (addingFamily) {
      var group = page.querySelector('.family-group[data-family="' + addingFamily + '"]');
      if (group) {
        group.appendChild(form);
        return;
      }
    }
    if (form.parentNode !== page) page.appendChild(form);
  }

  function openResidentAddForm(family) {
    miiWarningFor = '';
    $('residentAddMiiWarning').hidden = true;
    addingFamily = family;
    $('residentAddTitle').textContent = 'Add a ' + family + ' islander';
    var select = $('residentAddPersonality');
    select.innerHTML = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a personality';
    select.appendChild(placeholder);
    PERSONALITIES[family].forEach(function (type) {
      var opt = document.createElement('option');
      opt.value = type;
      opt.textContent = type;
      select.appendChild(opt);
    });
    $('residentAddName').value = '';
    $('residentAddMiiShareUrl').value = '';
    /* A new islander's ideology is generated from their
       personality when they are added, so the field only shows
       when editing, where it can be changed. */
    $('residentIdeologyField').hidden = true;
    $('residentAddError').hidden = true;
    $('residentAddForm').hidden = false;
    placeResidentForm();
    $('residentAddName').focus();
  }

  function openResidentEditForm(id) {
    var islander = islanderById(id);
    if (!islander) return;
    editingResidentId = id;
    addingFamily = islander.family;
    $('residentAddTitle').textContent = 'Edit ' + islander.name;
    var select = $('residentAddPersonality');
    select.innerHTML = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a personality';
    select.appendChild(placeholder);
    Object.keys(PERSONALITIES).forEach(function (family) {
      var group = document.createElement('optgroup');
      group.label = family;
      PERSONALITIES[family].forEach(function (type) {
        var opt = document.createElement('option');
        opt.value = type;
        opt.textContent = type;
        if (type === islander.type) opt.selected = true;
        group.appendChild(opt);
      });
      select.appendChild(group);
    });
    $('residentAddName').value = islander.name;
    fillIdeologyOptions($('residentAddIdeology'), islander.ideology, null);
    $('residentIdeologyField').hidden = false;
    miiWarningFor = '';
    $('residentAddMiiWarning').hidden = true;
    $('residentAddMiiShareUrl').value = islander.miiShareUrl || '';
    $('residentAddSubmit').textContent = 'Save';
    $('residentAddError').hidden = true;
    $('residentAddForm').hidden = false;
    placeResidentForm();
    $('residentAddName').focus();
  }

  function closeResidentAddForm(returnFocus) {
    var page = $('residentPage');
    var anchor = editingResidentId
      ? page.querySelector('.resident-item[data-islander-id="' +
          editingResidentId + '"]')
      : (addingFamily
          ? page.querySelector('.family-group[data-family="' +
              addingFamily + '"]')
          : null);
    var focusTarget = returnFocus === false || !anchor ? null
      : anchor.querySelector(editingResidentId
          ? '.resident-edit' : '.family-add-btn');
    keepAnchorInPlace(anchor, function () {
      $('residentAddMiiWarning').hidden = true;
      miiWarningFor = '';
      $('residentAddForm').hidden = true;
      addingFamily = null;
      editingResidentId = null;
      $('residentAddSubmit').textContent = 'Add islander';
      placeResidentForm();
    }, focusTarget);
  }

  $('residentBack').addEventListener('click', function () {
    closeResidentAddForm(false);
    showMainPage();
  });
  $('residentAddCancel').addEventListener('click', function () { closeResidentAddForm(); });
  $('residentAddForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('residentAddName').value.trim();
    var type = $('residentAddPersonality').value;
    var miiShareInput = $('residentAddMiiShareUrl').value.trim();
    if (!name || !type) {
      $('residentAddError').textContent = !name ? 'Give the islander a name.' : 'Choose a personality.';
      $('residentAddError').hidden = false;
      if (!name) $('residentAddName').focus(); else $('residentAddPersonality').focus();
      return;
    }
    var miiShare = miiShareInput ? parseTomodachiShareMiiUrl(miiShareInput) : null;
    if (miiShareInput && !miiShare) {
      $('residentAddError').textContent = 'Use a Tomodachi Share Mii page URL or its direct Mii image URL.';
      $('residentAddError').hidden = false;
      $('residentAddMiiShareUrl').focus();
      return;
    }
    var miiShareUrl = miiShare ? miiShare.value : '';
    /* Two residents sharing one Mii is allowed (twins are a real
       case), but it is usually a mistake, so warn and save only
       once the warning has been seen for this URL. */
    if (miiShareUrl) {
      var otherUser = null;
      state.islanders.forEach(function (other) {
        if (other.id !== editingResidentId && other.miiShareUrl === miiShareUrl) otherUser = other;
      });
      if (otherUser && miiWarningFor !== miiShareUrl) {
        $('residentAddMiiWarning').textContent = otherUser.name + ' already uses this Mii. If they are twins, that is fine. Save again to confirm.';
        $('residentAddMiiWarning').hidden = false;
        miiWarningFor = miiShareUrl;
        $('residentAddMiiShareUrl').focus();
        return;
      }
    }
    $('residentAddError').hidden = true;
    var voteShapingChange = false;
    if (editingResidentId) {
      var existing = islanderById(editingResidentId);
      if (existing) {
        dupesCache = null;
        var editedIdeology = normaliseIdeology(parseInt($('residentAddIdeology').value, 10));
        /* Name, personality and ideology shape generated votes; a
           portrait-only edit must not reshuffle stored ballots. */
        voteShapingChange = existing.name !== name || existing.type !== type ||
          (editedIdeology !== null && existing.ideology !== editedIdeology);
        existing.name = name;
        existing.type = type;
        existing.family = TYPE_TO_FAMILY[type];
        existing.miiShareUrl = miiShareUrl;
        if (editedIdeology !== null) existing.ideology = editedIdeology;
      }
    } else {
      state.islanders.push({ id: uid('m'), name: name, type: type, family: TYPE_TO_FAMILY[type], miiShareUrl: miiShareUrl, ideology: generateIdeology(type) });
      voteShapingChange = true;
    }
    if (voteShapingChange) regenerateUncountedAutoVotes();
    save();
    closeResidentAddForm();
    renderResidentPage();
  });
  $('residentAddName').addEventListener('input', function () { $('residentAddError').hidden = true; });
  $('residentAddPersonality').addEventListener('change', function () { $('residentAddError').hidden = true; });
  $('residentAddMiiShareUrl').addEventListener('input', function () {
    $('residentAddError').hidden = true;
    var value = $('residentAddMiiShareUrl').value.trim();
    var parsed = value ? parseTomodachiShareMiiUrl(value) : null;
    var warning = $('residentAddMiiWarning');
    if (parsed) {
      var other = null;
      state.islanders.forEach(function (resident) {
        if (resident.id !== editingResidentId && resident.miiShareUrl === parsed.value) other = resident;
      });
      if (other) {
        warning.textContent = other.name + ' already uses this Mii. If they are twins, that is fine.';
        warning.hidden = false;
        return;
      }
    }
    warning.hidden = true;
    miiWarningFor = '';
  });

  /* ---------- Party management ---------- */

