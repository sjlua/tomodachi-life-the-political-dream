/* The Political Dream: Main page lists and conducting MNN polls.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['main-polling'] = 182;
  function goToPage(n) {
    var isPage1 = n === 1;
    pageIslandEl.hidden = !isPage1;
    pageIslandersEl.hidden = isPage1;
    progressFill.style.width = isPage1 ? '50%' : '100%';
    progressText.textContent = isPage1 ? 'Step 1 of 2' : 'Step 2 of 2';
    var heading = document.getElementById(isPage1 ? 'pageIslandHeading' : 'pageIslandersHeading');
    focusWithoutScroll(heading);
    scrollToPageTop();
  }

  function prefillWizard() {
    islandNameInput.value = state.islandName || '';
    renderIslanders();
    updateFinishState();
  }

  /* ---------- Main page ---------- */

  function renderMainPage() {
    var statsNameEl = $('statsIslandName');
    if (statsNameEl) statsNameEl.textContent = state.islandName || 'Your island';
    var islandFlag = $('islandFlag');
    while (islandFlag.firstChild) islandFlag.removeChild(islandFlag.firstChild);
    islandFlag.appendChild(createIslandFlag(getIslandFlagIndex()));
    $('statsResidents').textContent = String(state.islanders.length);
    $('statsResidentsLabel').textContent = state.islanders.length === 1 ? 'Resident' : 'Residents';
    $('statsElections').textContent = String(state.elections.length);
    $('statsElectionsLabel').textContent = state.elections.length === 1 ? 'Election' : 'Elections';
    $('statsReferendums').textContent = String(state.referendums.length);
    $('statsReferendumsLabel').textContent = state.referendums.length === 1 ? 'Referendum' : 'Referendums';
    $('statsFirstUsed').textContent = state.createdAt ? formatMonthYear(state.createdAt) : '-';
    $('manageIslandersSub').textContent = state.islanders.length + ' resident' + (state.islanders.length === 1 ? '' : 's') + (state.islandName ? ' on ' + state.islandName : '');
    var residentAvatarStack = $('manageIslandersAvatars');
    while (residentAvatarStack.firstChild) residentAvatarStack.removeChild(residentAvatarStack.firstChild);
    residentAvatarStack.hidden = state.islanders.length === 0;
    state.islanders.slice(0, 3).forEach(function (islander) {
      residentAvatarStack.appendChild(createTemplateAvatar(islander, 'small'));
    });
    if (state.islanders.length > 3) {
      var overflow = document.createElement('span');
      overflow.className = 'resident-avatar-overflow';
      overflow.textContent = '+' + (state.islanders.length - 3);
      residentAvatarStack.appendChild(overflow);
    }
    var partyLogoStack = $('managePartiesLogos');
    while (partyLogoStack.firstChild) partyLogoStack.removeChild(partyLogoStack.firstChild);
    partyLogoStack.hidden = state.parties.length === 0;
    state.parties.slice(0, 3).forEach(function (party) {
      partyLogoStack.appendChild(createPartyLogo(partyColour(party), party.logoId, 'nav'));
    });
    if (state.parties.length > 3) {
      var partyOverflow = document.createElement('span');
      partyOverflow.className = 'party-logo-overflow';
      partyOverflow.textContent = '+' + (state.parties.length - 3);
      partyLogoStack.appendChild(partyOverflow);
    }
    $('managePartiesSub').textContent = state.parties.length + ' part' + (state.parties.length === 1 ? 'y' : 'ies');
    var officeRecords = officesFor().filter(function (office) { return !office.ended; });
    var officeCount = officeRecords.length;
    var vacantCount = officeRecords.filter(function (office) { return office.vacantReason === 'retired'; }).length;
    var currentGov = currentGovernment();
    $('manageOfficialsTitle').textContent = officialsTitle(currentGov);
    $('manageOfficialsSub').textContent = officialsSummary(
      officeCount, vacantCount, currentGov,
      buildGovernmentHistory().length > 0);
    var canCreateElection = state.islanders.length > 0;
    $('addElectionBtn').disabled = !canCreateElection;
    $('electionCreateHint').hidden = canCreateElection;
    $('addReferendumBtn').disabled = !canCreateElection;
    $('referendumCreateHint').hidden = canCreateElection;

    var leaderCard = $('leaderCard');
    var leadersMulti = $('leadersMulti');
    var currentLeaders = getCurrentLeaders();
    leaderCard.hidden = true;
    leadersMulti.hidden = true;
    leadersMulti.innerHTML = '';
    if (multiLeadershipMode) {
      if (currentLeaders.length) {
        leadersMulti.hidden = false;
        leadersMulti.style.setProperty('--office-count', String(currentLeaders.length));
        currentLeaders.forEach(function (leader) {
          var winner = leader.islander;
          var winnerName = winner ? displayName(winner) : (leader.winnerName || (leader.election ? leader.election.winnerName : ''));
          var winParty = leader.party || winningPartyOf(leader.election);
          var leaderColour = partyColour(winParty);
          var partyName = slotPartyDisplayName(winParty, winnerName);
          var card = document.createElement('button');
          card.type = 'button';
          card.className = 'leader-mini-card';
          setChartColourVars(card, leaderColour);
          card.setAttribute('aria-label', leader.appointed ? 'Manage appointed ' + leader.displayTitle + ': ' + winnerName : 'See results for ' + leader.displayTitle + ': ' + leader.election.name);
          var visuals = document.createElement('span');
          visuals.className = 'leader-mini-visuals';
          visuals.setAttribute('aria-hidden', 'true');
          if (winner) visuals.appendChild(createTemplateAvatar(winner, 'small', leaderColour));
          if (winParty) visuals.appendChild(createPartyLogo(leaderColour, winParty.logoId, 'small'));
          var copy = document.createElement('span');
          copy.className = 'leader-mini-copy';
          var office = document.createElement('span');
          office.className = 'leader-mini-office';
          office.textContent = leader.displayTitle + (leader.appointed ? ' · Appointed' : '');
          var official = document.createElement('strong');
          official.className = 'leader-mini-name';
          official.textContent = winnerName;
          var party = document.createElement('span');
          party.className = 'leader-mini-party';
          party.textContent = partyName;
          copy.appendChild(office);
          copy.appendChild(official);
          copy.appendChild(party);
          card.appendChild(visuals);
          card.appendChild(copy);
          card.style.removeProperty('background');
          card.style.removeProperty('color');
          card.addEventListener('click', function () { if (leader.appointed) showOfficialsPage(); else showResultsPage(leader.election.id); });
          leadersMulti.appendChild(card);
        });
      }
    } else {
      var leader = currentLeaders[0] || null;
      if (leader) {
        leaderCard.hidden = false;
        var winner = leader.islander;
        var winnerName = winner ? displayName(winner) : (leader.winnerName || (leader.election ? leader.election.winnerName : ''));
        $('leaderName').textContent = leader.displayTitle + ' ' + winnerName;
        var winParty = leader.party || winningPartyOf(leader.election);
        var partyName = slotPartyDisplayName(winParty, winnerName);
        /* Party only: forming government is the government card's
           job, and a President beside a Prime Minister must not
           claim their party governs. */
        $('leaderDetail').textContent = (leader.appointed ? 'Appointed · ' : '') + partyName;
        var leaderColour = partyColour(winParty);
        leaderCard.style.removeProperty('background');
        leaderCard.style.removeProperty('color');
        setChartColourVars(leaderCard, leaderColour);
        leaderCard.classList.add('has-colour');
        var leaderVisuals = $('leaderVisuals');
        leaderVisuals.innerHTML = '';
        if (winner) leaderVisuals.appendChild(createTemplateAvatar(winner, 'regular', leaderColour));
        if (winParty) leaderVisuals.appendChild(createPartyLogo(leaderColour, winParty.logoId, 'small'));
        leaderVisuals.hidden = !winner && !winParty;
        leaderCard.setAttribute('aria-label', leader.appointed ? 'Manage appointed ' + leader.displayTitle + ': ' + winnerName : 'See results for ' + leader.election.name);
        leaderCard.onclick = function () { if (leader.appointed) showOfficialsPage(); else showResultsPage(leader.election.id); };
      } else {
        $('leaderVisuals').innerHTML = '';
        leaderCard.onclick = null;
      }
    }

    /* The current government, alongside the single-office
       leaders. No government in office means no card. */
    var govCard = $('governmentCardMain');
    if (govCard) {
      var government = currentGovernment();
      govCard.hidden = !government;
      if (government) {
        var pm = government.president.holder;
        var govColour = pm ? partyColour(pm.party)
          : partyColour(government.governingParties[0]);
        govCard.style.removeProperty('background');
        govCard.style.removeProperty('color');
        setChartColourVars(govCard, govColour);
        var govNames = governingPartyNames(government);
        var leaderToAppoint = !pm && government.president.terms.length === 0;
        /* A government formed before a leader was required leads
           with its parties, not a large No leader headline. The
           appoint prompt sits in the detail line, and the card
           opens Manage officials where the leader is appointed. */
        $('governmentMainName').textContent = pm
          ? government.leaderTitle + ' ' +
            (pm.islander ? displayName(pm.islander) : pm.holderName)
          : (leaderToAppoint
            ? joinNames(govNames) + (government.isCoalition ? ' coalition' : ' government')
            : government.leaderTitle + ' vacant');
        $('governmentMainDetail').textContent = leaderToAppoint
          ? 'Leader to be appointed · Cabinet of ' + government.cabinet.length +
            (government.cabinet.length === 1 ? ' portfolio' : ' portfolios') +
            ' · Appoint a ' + government.leaderTitle + ' in Manage officials'
          : joinNames(govNames) +
            (govNames.length === 1 ? ' forms' : ' form') + ' government · ' +
            'Cabinet of ' + government.cabinet.length +
            (government.cabinet.length === 1 ? ' portfolio' : ' portfolios') +
            (government.vacantPortfolios > 0
              ? ' · ' + government.vacantPortfolios + ' vacant' : '');
        var govVisuals = $('governmentMainVisuals');
        govVisuals.innerHTML = '';
        if (pm && pm.islander) govVisuals.appendChild(createTemplateAvatar(pm.islander, 'regular', govColour));
        var leadParty = pm ? pm.party : government.governingParties[0];
        if (leadParty && !leadParty.isIndependent) {
          govVisuals.appendChild(createPartyLogo(govColour, leadParty.logoId, 'small'));
        }
        govVisuals.hidden = govVisuals.childNodes.length === 0;
        govCard.setAttribute('aria-label',
          'Manage the current government: ' + $('governmentMainName').textContent +
          ', ' + $('governmentMainDetail').textContent);
      }
    }

    renderElections();
    renderReferendums();
    renderPolling();
  }

  /* The divider button between the newest main-page votes
     and the older ones. It stays in place when opened, so the
     older votes appear below the button the user just pressed
     and scroll and focus do not jump. */
  function mainListOlderToggle(kind, olderCount, expanded, controls, onToggle) {
    var row = document.createElement('li');
    row.className = 'election-see-more-row';
    var button = document.createElement('button');
    button.type = 'button';
    button.id = kind === 'elections'
      ? 'olderElectionsToggle' : 'olderReferendumsToggle';
    button.className = 'election-see-more-btn';
    button.dataset.mainListToggle = kind;
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-controls', controls.join(' '));
    var noun = kind === 'elections'
      ? (olderCount === 1 ? 'election' : 'elections')
      : (olderCount === 1 ? 'referendum' : 'referendums');
    button.setAttribute('aria-label', expanded
      ? 'See fewer ' + (kind === 'elections' ? 'elections' : 'referendums')
      : 'See ' + olderCount + ' older ' + noun);
    var label = document.createElement('span');
    label.className = 'election-see-more-label';
    label.textContent = expanded
      ? 'SEE LESS'
      : 'SEE MORE (' + olderCount + ' older)';
    button.appendChild(label);
    var chevron = document.createElement('span');
    chevron.className = 'election-see-more-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.appendChild(svgIcon('back', expanded ? 'icon-up' : 'icon-down'));
    button.appendChild(chevron);
    button.addEventListener('click', onToggle);
    row.appendChild(button);
    return row;
  }


  /* Main-page vote lists order by most recent occurrence: a
     counted vote by its voted date, an uncounted vote by its
     created date. An election created earlier but counted
     later therefore moves to the top when it runs, ahead of a
     vote created after it but counted before it. Regenerating
     votes clears countedAt, so the vote falls back to its
     created date until it is counted again, and a recount
     stamps a fresh countedAt. Ties keep the newer created
     date first, then the saved order, so the list is stable
     across rerenders. No new timestamp is stored: countedAt
     and createdAt already carry both dates, and normalisation
     fills either when an older save is missing it. */
  function mainListOccurrenceAt(item) {
    return (item && (item.countedAt || item.createdAt)) || 0;
  }
  function sortMainListItems(items) {
    return (items || []).map(function (item, index) {
      return { item: item, index: index };
    }).sort(function (a, b) {
      return mainListOccurrenceAt(b.item) - mainListOccurrenceAt(a.item) ||
        ((b.item.createdAt || 0) - (a.item.createdAt || 0)) ||
        (a.index - b.index);
    }).map(function (entry) { return entry.item; });
  }

  function renderElections() {
    var list = $('electionList');
    var editButton = $('editElectionsBtn');
    editButton.setAttribute('aria-pressed', String(electionEditMode));
    var editButtonLabel = electionEditMode ? 'Done managing elections' : 'Manage elections';
    editButton.setAttribute('aria-label', editButtonLabel);
    editButton.title = editButtonLabel;
    list.innerHTML = '';
    var sorted = sortMainListItems(state.elections);
    if (sorted.length <= MAIN_LIST_VISIBLE_COUNT) showOlderElections = false;
    var olderElectionCount = Math.max(0, sorted.length - MAIN_LIST_VISIBLE_COUNT);
    var olderElectionControls = [];
    for (var olderIndex = 0; olderIndex < olderElectionCount; olderIndex++) {
      olderElectionControls.push('olderElectionItem' + olderIndex);
    }
    if (sorted.length === 0 && state.islanders.length > 0) {
      var empty = document.createElement('li');
      empty.className = 'election-empty';
      empty.textContent = 'No elections yet. Add one to run your first vote.';
      list.appendChild(empty);
    }
    sorted.forEach(function (election, electionIndex) {
      if (electionIndex === MAIN_LIST_VISIBLE_COUNT && olderElectionCount > 0) {
        list.appendChild(mainListOlderToggle(
          'elections', olderElectionCount, showOlderElections,
          olderElectionControls, function () {
            showOlderElections = !showOlderElections;
            if (!showOlderElections) pendingDeleteElectionId = null;
            renderElections();
          }));
      }
      var government = isCabinetElection(election);
      var li = document.createElement('li');
      li.className = 'election-item' + (electionEditMode ? ' is-managing' : '') +
        ((election.winnerName || (government && election.formation)) ? ' has-winner' : '') +
        (government ? ' is-government' : '');
      if (electionIndex >= MAIN_LIST_VISIBLE_COUNT) {
        li.id = 'olderElectionItem' + (electionIndex - MAIN_LIST_VISIBLE_COUNT);
        li.classList.add('is-older-main-item');
        li.hidden = !showOlderElections;
      }
      var winningParty = winningPartyOf(election);
      if (government && election.formation) {
        setChartColourVars(li, governmentWinnerColour(election));
      } else if (election.winnerName && winningParty) {
        setChartColourVars(li, partyColour(winningParty));
      }
      li.addEventListener('click', function (event) {
        if (electionEditMode || event.target.closest('button, input, form')) return;
        if (election.winnerName || (government && election.formation)) showResultsPage(election.id);
        else showElectionPage(election.id);
      });
      var text = document.createElement('div');
      text.className = 'election-item-text';
      var nameInput = null;
      if (electionEditMode) {
        nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'election-home-name-input';
        nameInput.value = typeof electionRenameDrafts[election.id] === 'string'
          ? electionRenameDrafts[election.id] : election.name;
        nameInput.maxLength = 60;
        nameInput.required = true;
        nameInput.disabled = electionIsCounted(election);
        nameInput.setAttribute('aria-label', 'Rename ' + election.name);
      } else {
        var name = document.createElement('div');
        name.className = 'election-item-name';
        name.textContent = election.name;
      }
      var sub = document.createElement('div');
      sub.className = 'election-item-sub';
      var electionDateLabel = election.countedAt
        ? 'Voted ' + formatShortDate(election.countedAt)
        : 'Created ' + formatShortDate(election.createdAt);
      var govRecord = null;
      if (government && election.formation) {
        buildGovernmentHistory().forEach(function (entry) {
          if (entry.electionId === election.id) govRecord = entry;
        });
      }
      sub.textContent = government
        ? 'President and government · ' +
          (isConvertedCountedElection(election)
            ? convertedElectionContext(election)
            : (election.convertedFromSeats
              ? 'converted from seat election · '
              : '') + election.candidateCount +
              (election.candidateCount === 1 ? ' candidate' : ' candidates')) +
          ' · ' + electionDateLabel +
          (govRecord ? ' · ' + joinNames(governingPartyNames(govRecord)) : '') +
          (govRecord && govRecord.endAt
            ? ' · ' + governmentEndLabel(govRecord) : '') +
          (govRecord && govRecord.isCurrent && !govRecord.president.holder
            ? (govRecord.president.terms.length === 0
              ? ' · Leader to be appointed'
              : ' · ' + govRecord.leaderTitle + ' vacant')
            : '') +
          (election.countedAt && !election.formation
            ? ' · Cabinet to be announced' : '')
        : election.candidateCount + ' candidates · ' + electionDateLabel;
      text.appendChild(electionEditMode ? nameInput : name);
      text.appendChild(sub);

      var actions = document.createElement('span');
      actions.className = 'election-item-actions';
      if (electionEditMode) {
        if (pendingDeleteElectionId === election.id) {
          /* Inline confirm in place of the rename controls: deleting
             a counted election also removes its history entries. */
          sub.textContent = 'Delete "' + election.name + '"?' + (government && election.countedAt ? ' Its results, any government formed and its history entries will disappear too.' : (election.winnerName ? ' Its results and history entries will disappear too.' : '')) + ' This cannot be undone.';
          var cancelDelete = document.createElement('button');
          cancelDelete.type = 'button';
          cancelDelete.className = 'btn btn-secondary';
          cancelDelete.textContent = 'Cancel';
          cancelDelete.addEventListener('click', function () {
            pendingDeleteElectionId = null;
            renderElections();
          });
          var confirmDelete = document.createElement('button');
          confirmDelete.type = 'button';
          confirmDelete.className = 'btn btn-danger';
          confirmDelete.appendChild(svgIcon('trash', 'icon-small'));
          confirmDelete.appendChild(document.createTextNode('Delete'));
          confirmDelete.addEventListener('click', function () {
            pendingDeleteElectionId = null;
            delete electionRenameDrafts[election.id];
            deleteElection(election.id);
            renderMainPage();
          });
          actions.appendChild(cancelDelete);
          actions.appendChild(confirmDelete);
        } else {
          var saveName = document.createElement('button');
          saveName.type = 'button';
          saveName.className = 'btn btn-secondary';
          saveName.appendChild(svgIcon('check', 'icon-small'));
          saveName.appendChild(document.createTextNode('Save'));
          saveName.disabled = electionIsCounted(election);
          var commitElectionName = function () {
            var newName = nameInput.value.trim();
            if (!newName) {
              nameInput.setCustomValidity('Enter an election name.');
              nameInput.reportValidity();
              return;
            }
            nameInput.setCustomValidity('');
            election.name = newName;
            delete electionRenameDrafts[election.id];
            electionEditMode = false;
            save();
            renderElections();
          };
          nameInput.addEventListener('input', function () {
            nameInput.setCustomValidity('');
            electionRenameDrafts[election.id] = nameInput.value;
          });
          nameInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitElectionName();
            }
          });
          saveName.addEventListener('click', commitElectionName);
          var remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'btn btn-danger';
          remove.appendChild(svgIcon('trash', 'icon-small'));
          remove.appendChild(document.createTextNode('Delete'));
          remove.addEventListener('click', function () {
            pendingDeleteElectionId = election.id;
            renderElections();
          });
          actions.appendChild(saveName);
          actions.appendChild(remove);
        }
      } else if (government && election.countedAt && !election.formation) {
        var pendingStatus = document.createElement('span');
        pendingStatus.className = 'election-item-status is-winner';
        var presidentElect = election.winnerId ? islanderById(election.winnerId) : null;
        if (presidentElect) {
          pendingStatus.appendChild(createTemplateAvatar(presidentElect, 'small',
            winningParty ? partyColour(winningParty) : undefined));
        }
        var presidentElectName = document.createElement('span');
        presidentElectName.className = 'election-item-winner-name';
        presidentElectName.textContent = (presidentElect
          ? displayName(presidentElect) : (election.winnerName || '')) +
          ' · ' + (election.winnerTitle || 'President') + '-elect';
        pendingStatus.appendChild(presidentElectName);
        actions.appendChild(pendingStatus);
        var formBtn = document.createElement('button');
        formBtn.type = 'button';
        formBtn.className = 'election-results-btn';
        formBtn.textContent = 'Form the government';
        formBtn.addEventListener('click', function () { showResultsPage(election.id); });
        actions.appendChild(formBtn);
      } else if (election.winnerName || (government && election.formation)) {
        var status = document.createElement('span');
        status.className = 'election-item-status is-winner';
        var winner = election.winnerId ? islanderById(election.winnerId) : null;
        /* A sitting government shows its current President, who
           may have taken over by transfer or appointment. The
           result report keeps the original formation. */
        var currentPm = govRecord && govRecord.isCurrent
          ? govRecord.president.holder : null;
        if (government && govRecord && govRecord.isCurrent) {
          winner = currentPm ? currentPm.islander : null;
        }
        if (winner) status.appendChild(createTemplateAvatar(winner, 'small',
          government ? governmentWinnerColour(election)
            : (winningParty ? partyColour(winningParty) : undefined)));
        var winnerName = document.createElement('span');
        winnerName.className = 'election-item-winner-name';
        winnerName.textContent = government && govRecord && govRecord.isCurrent
          ? (currentPm
              ? (currentPm.islander ? displayName(currentPm.islander) : currentPm.holderName)
              : (govRecord.president.terms.length === 0
                ? 'Leader to be appointed' : 'Vacant'))
          : (winner ? displayName(winner)
            : (election.winnerName ||
              (government ? 'Leader to be appointed' : '')));
        status.appendChild(winnerName);
        actions.appendChild(status);
        var results = document.createElement('button');
        results.type = 'button';
        results.className = 'election-results-btn';
        results.textContent = 'See results';
        results.addEventListener('click', function () { showResultsPage(election.id); });
        actions.appendChild(results);
      } else {
        var status2 = document.createElement('span');
        status2.className = 'election-item-status';
        status2.textContent = 'Not run yet';
        actions.appendChild(status2);
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'election-edit-btn';
        var icon = svgIcon('edit');
        edit.appendChild(icon);
        edit.appendChild(document.createTextNode('Edit'));
        edit.addEventListener('click', function () { showElectionPage(election.id); });
        actions.appendChild(edit);
      }
      li.appendChild(text);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  /* ---------- Referendums ---------- */

  /* Referendums on the main page, most recent occurrence first. A counted
     referendum is locked: no Edit button, just the result and a
     "See result" button. Clicking a row opens the referendum page. */
  function renderReferendums() {
    var list = $('referendumList');
    list.innerHTML = '';
    var sorted = sortMainListItems(state.referendums);
    if (sorted.length <= MAIN_LIST_VISIBLE_COUNT) showOlderReferendums = false;
    var olderReferendumCount = Math.max(0, sorted.length - MAIN_LIST_VISIBLE_COUNT);
    var olderReferendumControls = [];
    for (var olderRefIndex = 0; olderRefIndex < olderReferendumCount; olderRefIndex++) {
      olderReferendumControls.push('olderReferendumItem' + olderRefIndex);
    }
    if (sorted.length === 0 && state.islanders.length > 0) {
      var empty = document.createElement('li');
      empty.className = 'election-empty';
      empty.textContent = 'No referendums yet. Add one to ask your island a question.';
      list.appendChild(empty);
    }
    sorted.forEach(function (ref, referendumIndex) {
      if (referendumIndex === MAIN_LIST_VISIBLE_COUNT && olderReferendumCount > 0) {
        list.appendChild(mainListOlderToggle(
          'referendums', olderReferendumCount, showOlderReferendums,
          olderReferendumControls, function () {
            showOlderReferendums = !showOlderReferendums;
            renderReferendums();
          }));
      }
      var li = document.createElement('li');
      li.className = 'election-item';
      if (referendumIndex >= MAIN_LIST_VISIBLE_COUNT) {
        li.id = 'olderReferendumItem' + (referendumIndex - MAIN_LIST_VISIBLE_COUNT);
        li.classList.add('is-older-main-item');
        li.hidden = !showOlderReferendums;
      }
      li.addEventListener('click', function (event) {
        if (event.target.closest('button, input, form')) return;
        showReferendumPage(ref.id);
      });
      var text = document.createElement('div');
      text.className = 'election-item-text';
      var name = document.createElement('div');
      name.className = 'election-item-name';
      name.textContent = ref.question;
      var sub = document.createElement('div');
      sub.className = 'election-item-sub';
      var dateLabel = ref.countedAt
        ? 'Voted ' + formatShortDate(ref.countedAt)
        : 'Created ' + formatShortDate(ref.createdAt);
      if (ref.result) {
        sub.textContent = referendumOutcomeLabel(referendumOutcome(ref.result)) +
          ' · ' + ref.result.yes + ' Yes, ' + ref.result.no + ' No · ' + dateLabel;
      } else {
        sub.textContent = 'Not run yet · ' + dateLabel;
      }
      text.appendChild(name);
      text.appendChild(sub);
      var actions = document.createElement('span');
      actions.className = 'election-item-actions';
      if (ref.result) {
        var outcome = referendumOutcome(ref.result);
        var status = document.createElement('span');
        status.className = 'election-item-status referendum-status--' + outcome;
        status.textContent = referendumOutcomeLabel(outcome);
        actions.appendChild(status);
        var seeResult = document.createElement('button');
        seeResult.type = 'button';
        seeResult.className = 'election-results-btn';
        seeResult.textContent = 'See result';
        seeResult.addEventListener('click', function () { showReferendumPage(ref.id); });
        actions.appendChild(seeResult);
      } else {
        var status2 = document.createElement('span');
        status2.className = 'election-item-status';
        status2.textContent = 'Not run yet';
        actions.appendChild(status2);
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'election-edit-btn';
        edit.appendChild(svgIcon('edit'));
        edit.appendChild(document.createTextNode('Edit'));
        edit.addEventListener('click', function () { showReferendumPage(ref.id); });
        actions.appendChild(edit);
      }
      li.appendChild(text);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  /* ---------- MNN Polling ---------- */

  /* MNN polls a share of the electorate before anything is
     counted, to preview how a result could look. The slider
     runs from 10% to 70%: polling more than 70% would give away
     the result. A poll samples islanders at random and runs the
     usual vote model for them only. Each poll is saved as a
     snapshot in polling history so sentiment can be followed
     over time, but a poll never generates, overwrites or changes
     the real votes, results, offices or history. Counted items
     cannot be polled,
     because their result is already known. */

  function pollableItems() {
    if (syncAllElectionsFromManagedParties()) save();
    var items = [];
    state.elections.slice().sort(function (a, b) { return b.createdAt - a.createdAt; })
      .forEach(function (election) {
        if (election.countedAt || election.winnerName || election.formation) return;
        var candidateIds = getCandidateIds(election);
        var ready = candidateIds.length >= 2 && state.islanders.length > 0;
        items.push({
          kind: isCabinetElection(election) ? 'cabinet' : 'office',
          id: election.id, name: election.name,
          sub: (isCabinetElection(election)
            ? 'President and government' : 'Single office') + ' · ' +
            candidateIds.length +
            (candidateIds.length === 1 ? ' candidate' : ' candidates'),
          ready: ready,
          reason: ready ? '' : (state.islanders.length === 0
            ? 'Add at least one islander before polling.'
            : 'Add at least two candidates before polling.'),
          election: election
        });
      });
    state.referendums.slice().sort(function (a, b) { return b.createdAt - a.createdAt; })
      .forEach(function (ref) {
        if (ref.countedAt || ref.result) return;
        items.push({
          kind: 'referendum', id: ref.id, name: ref.question,
          sub: 'Referendum',
          ready: state.islanders.length > 0,
          reason: state.islanders.length > 0 ? '' : 'Add at least one islander before polling.',
          referendum: ref
        });
      });
    return items;
  }

  function selectedPollItem() {
    if (!pollSelection) return null;
    var found = null;
    pollableItems().forEach(function (item) {
      if (item.kind === pollSelection.kind && item.id === pollSelection.id && item.ready) found = item;
    });
    return found;
  }

  /* About how many islanders the chosen share asks for this item.
     Every election polls the whole island electorate, President
     and government included. */
  function pollSampleCount(item, percent) {
    if (!item) return 0;
    return pollSampleSize(state.islanders.length, percent);
  }

  function updatePollingShareText() {
    var sliderEl = $('pollingShare');
    if (sliderEl) {
      var fill = (pollPercent - POLL_MIN_PERCENT) /
        (POLL_MAX_PERCENT - POLL_MIN_PERCENT) * 100;
      sliderEl.style.setProperty('--poll-fill', fill + '%');
      sliderEl.style.setProperty('--range-fill-from', '0%');
      sliderEl.style.setProperty('--range-fill-to', fill + '%');
    }
    var valueEl = $('pollingShareValue');
    if (!valueEl) return;
    var item = selectedPollItem();
    if (!item) { valueEl.textContent = ''; return; }
    var count = pollSampleCount(item, pollPercent);
    valueEl.textContent = pollPercent + '%, about ' + count + ' of ' +
      state.islanders.length + (state.islanders.length === 1 ? ' islander.' : ' islanders.');
  }

  function renderPolling() {
    var list = $('pollingList');
    if (!list) return;
    var items = pollableItems();
    if (pollSelection && !selectedPollItem()) {
      pollSelection = null;
      lastPoll = null;
    }
    list.innerHTML = '';
    if (items.length === 0) {
      var empty = document.createElement('li');
      empty.className = 'election-empty';
      empty.textContent = 'Nothing to poll yet. Add an election or referendum that has not been counted, and MNN can poll it.';
      list.appendChild(empty);
    }
    items.forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'election-item polling-item';
      var text = document.createElement('div');
      text.className = 'election-item-text';
      var name = document.createElement('div');
      name.className = 'election-item-name';
      name.textContent = item.name;
      var sub = document.createElement('div');
      sub.className = 'election-item-sub';
      sub.textContent = item.ready ? item.sub : item.sub + ' · ' + item.reason;
      text.appendChild(name);
      text.appendChild(sub);
      var actions = document.createElement('span');
      actions.className = 'election-item-actions';
      var select = document.createElement('button');
      select.type = 'button';
      select.className = 'btn btn-secondary polling-select-btn';
      var isSelected = !!pollSelection && pollSelection.kind === item.kind && pollSelection.id === item.id;
      select.textContent = isSelected ? 'Selected' : 'Poll this';
      select.setAttribute('aria-pressed', String(isSelected));
      select.setAttribute('aria-expanded', String(isSelected));
      select.setAttribute('aria-controls', 'pollingControls pollingResult');
      select.setAttribute('aria-label', isSelected
        ? 'Collapse polling for ' + item.name
        : 'Poll ' + item.name);
      select.dataset.pollKind = item.kind;
      select.dataset.pollId = item.id;
      select.disabled = !item.ready;
      select.addEventListener('click', function () {
        if (isSelected) {
          /* Clicking Selected collapses back to the page-launch
             state: no item selected, no result panel, and the
             share slider reset to its default. */
          pollSelection = null;
          pollPercent = POLL_DEFAULT_PERCENT;
        } else {
          pollSelection = { kind: item.kind, id: item.id };
        }
        lastPoll = null;
        renderPolling();
        list.querySelectorAll('.polling-select-btn').forEach(function (button) {
          if (button.dataset.pollKind === item.kind &&
              button.dataset.pollId === item.id) focusWithoutScroll(button);
        });
      });
      actions.appendChild(select);
      li.appendChild(text);
      li.appendChild(actions);
      list.appendChild(li);
    });
    var controls = $('pollingControls');
    if (controls) controls.hidden = !selectedPollItem();
    var slider = $('pollingShare');
    if (slider) {
      slider.min = String(POLL_MIN_PERCENT);
      slider.max = String(POLL_MAX_PERCENT);
      slider.step = String(POLL_STEP_PERCENT);
      slider.value = String(pollPercent);
    }
    updatePollingShareText();
    renderPollResult();
    renderPollingHistoryEntry();
    renderPollingHistory();
  }

  /* The main page carries one Polling history entry, styled
     like an election or referendum item. The full history,
     latest lean and sentiment live on their own page. */
  function renderPollingHistoryEntry() {
    var sub = $('pollingHistoryEntrySub');
    if (!sub) return;
    var polls = sortedPollsNewestFirst();
    if (polls.length === 0) {
      sub.textContent = 'No saved polls yet';
      return;
    }
    var latest = polls[0];
    sub.textContent = polls.length + (polls.length === 1 ? ' saved poll' : ' saved polls') +
      ' \u00b7 Latest: ' + latest.itemName + ', ' + latest.percent + '% polled' +
      (latest.outcomeText ? ' \u00b7 ' + latest.outcomeText : '');
  }

  function pollPercentText(part, total) {
    if (!total) return '0%';
    return Math.round(part / total * 100) + '%';
  }

  function pollReliabilityNote(sampleSize) {
    return 'MNN polled ' + sampleSize + (sampleSize === 1 ? ' islander' : ' islanders') +
      ' for this preview. Smaller samples are less reliable: a 10% poll can point the wrong way, and even a 70% poll is a projection, not the result.';
  }

  function pollShareValue(part, total) {
    return total ? part / total * 100 : 0;
  }

  function formatPollShare(share) {
    var rounded = Math.round((Number(share) || 0) * 10) / 10;
    return (rounded % 1 === 0 ? String(Math.round(rounded)) : rounded.toFixed(1)) + '%';
  }

  /* Point tooltips always show one decimal place, so a stored
     42% reads as the exact recorded 42.0%. */
  function formatPollShareExact(share) {
    return (Math.round((Number(share) || 0) * 10) / 10).toFixed(1) + '%';
  }

  function formatPollPoints(points) {
    var rounded = Math.round(Math.abs(points) * 10) / 10;
    return (rounded % 1 === 0 ? String(Math.round(rounded)) : rounded.toFixed(1)) +
      (rounded === 1 ? ' point' : ' points');
  }

  function pollDeltaText(name, currentShare, previousShare, comparison) {
    var delta = currentShare - previousShare;
    if (Math.abs(delta) < 0.05) {
      return name + ' is unchanged since ' + comparison + '.';
    }
    return name + (delta > 0 ? ' up ' : ' down ') + formatPollPoints(delta) +
      ' since ' + comparison + '.';
  }

  function formatPollDateTime(ts) {
    var date = new Date(ts);
    return date.toLocaleDateString('en-AU', {
      day: 'numeric', month: 'short', year: 'numeric'
    }) + ' · ' + date.toLocaleTimeString('en-AU', {
      hour: 'numeric', minute: '2-digit'
    });
  }

  function pollKindLabel(kind, convertedFromSeats) {
    if (kind === 'cabinet') {
      return convertedFromSeats
        ? 'President and government election, converted from seat election'
        : 'President and government election';
    }
    if (kind === 'referendum') return 'Referendum';
    return 'Single-office election';
  }

  /* An independent is identified by candidate name everywhere in
     polling, as "Independent (Name)", so two independents in one
     poll are never two identical "Independent" cards. New snapshots
     record candidateId, candidateName and isIndependent on each
     party share row. Older snapshots only recorded "Independent"
     with a partyKey of "independent:<candidateId>", so the name is
     recovered from the poll's own candidate rows where possible,
     then from the current islanders. */
  function pollRowIsIndependent(row) {
    if (!row) return false;
    if (row.isIndependent) return true;
    if (typeof row.partyKey === 'string' &&
        row.partyKey.indexOf('independent:') === 0) return true;
    return !row.partyId && row.partyName === 'Independent';
  }

  function pollIndependentCandidateId(row) {
    if (!row) return '';
    if (row.candidateId) return row.candidateId;
    if (typeof row.partyKey === 'string' &&
        row.partyKey.indexOf('independent:') === 0) {
      return row.partyKey.slice('independent:'.length);
    }
    return '';
  }

  function pollCandidateNameInPoll(poll, candidateId) {
    if (!poll || !candidateId) return '';
    var found = '';
    (poll.candidates || []).forEach(function (candidate) {
      if (candidate.candidateId === candidateId && candidate.candidateName) {
        found = candidate.candidateName;
      }
    });
    if (!found && poll.projectedWinnerId === candidateId &&
        poll.projectedWinnerName) {
      found = poll.projectedWinnerName;
    }
    return found;
  }

  function pollPartyDisplayName(row, poll) {
    if (!row) return 'Independent';
    if (!pollRowIsIndependent(row)) return row.partyName || 'Unnamed party';
    var name = row.candidateName ||
      pollCandidateNameInPoll(poll, pollIndependentCandidateId(row));
    if (!name) {
      var person = islanderById(pollIndependentCandidateId(row));
      if (person) name = displayName(person);
    }
    return name ? 'Independent (' + name + ')' : 'Independent';
  }

  /* A stable colour for an independent whose snapshot colour is
     just the shared default, so two independents differ by colour
     as well as by name. */
  function pollIndependentColour(candidateId, colour) {
    if (colour && colour !== DEFAULT_PARTY_COLOURS[0]) return colour;
    return DEFAULT_PARTY_COLOURS[
      Math.floor(seededRandom('independent|' + candidateId) *
        DEFAULT_PARTY_COLOURS.length)];
  }

  /* Add candidate first preferences up by party, so sentiment can
     be followed by party even when the candidate changes. An
     independent is their own line, named for the candidate, and
     distinct independents are never merged into one series. */
  function aggregatePollPartyShares(candidateRows, total) {
    var byKey = {};
    var order = [];
    candidateRows.forEach(function (row) {
      var key = row.partyKey || row.partyId || ('independent:' + row.candidateId);
      if (!byKey[key]) {
        var independent = !row.partyId &&
          (row.isIndependent || !row.partyName ||
            row.partyName === 'Independent');
        byKey[key] = {
          partyKey: key,
          partyId: row.partyId || '',
          partyName: row.partyName || 'Independent',
          candidateId: row.candidateId || '',
          candidateName: row.candidateName || '',
          roleKind: row.roleKind || '',
          roleCandidateId: row.roleCandidateId || '',
          roleCandidateName: row.roleCandidateName || '',
          roleFallback: row.roleFallback === true,
          isIndependent: independent,
          colour: independent
            ? independentColourForRecord(row, row.candidateId || key,
                row.colour)
            : (row.colour || DEFAULT_PARTY_COLOURS[0]),
          logoId: Number.isInteger(row.logoId) ? row.logoId : null,
          firstPrefs: 0,
          share: 0
        };
        if (independent &&
            typeof row.independentIdentityAuto === 'boolean') {
          byKey[key].independentIdentityAuto =
            row.independentIdentityAuto;
        }
        order.push(key);
      }
      byKey[key].firstPrefs += row.firstPrefs || 0;
    });
    return order.map(function (key) {
      byKey[key].share = pollShareValue(byKey[key].firstPrefs, total);
      return byKey[key];
    }).sort(function (a, b) {
      return b.share - a.share ||
        pollPartyDisplayName(a, null).localeCompare(pollPartyDisplayName(b, null));
    });
  }

  /* Two-candidate-preferred rows from a sampled count: the final
     two candidates, their counts after preferences distribute,
     and each share of that final-two total. A tied final two is
     recorded the same way. No final two (one candidate, or no
     formal ballots) records nothing. */
  function pollTcpShares(count, candidateRows) {
    var finalists = null;
    var counts = null;
    if (count && count.tcp && Array.isArray(count.tcp.candidates) &&
        count.tcp.candidates.length === 2) {
      finalists = count.tcp.candidates;
      counts = count.tcp.counts || {};
    } else if (count && count.tie && count.tie.final &&
        Array.isArray(count.tie.candidates) &&
        count.tie.candidates.length === 2) {
      finalists = count.tie.candidates;
      counts = count.tie.counts || {};
    }
    if (!finalists) return [];
    var total = finalists.reduce(function (sum, id) {
      return sum + (Number(counts[id]) || 0);
    }, 0);
    if (!total) return [];
    return finalists.map(function (id) {
      var row = null;
      candidateRows.forEach(function (candidate) {
        if (candidate.candidateId === id) row = candidate;
      });
      if (!row) return null;
      var tcpRow = {
        partyKey: row.partyKey,
        partyId: row.partyId,
        partyName: row.partyName,
        candidateId: row.candidateId,
        candidateName: row.candidateName,
        roleKind: row.roleKind || '',
        roleCandidateId: row.roleCandidateId || '',
        roleCandidateName: row.roleCandidateName || '',
        roleFallback: row.roleFallback === true,
        isIndependent: row.isIndependent,
        colour: row.colour,
        logoId: row.logoId,
        firstPrefs: Number(counts[id]) || 0,
        share: pollShareValue(Number(counts[id]) || 0, total)
      };
      if (typeof row.independentIdentityAuto === 'boolean') {
        tcpRow.independentIdentityAuto = row.independentIdentityAuto;
      }
      return tcpRow;
    }).filter(function (row) { return !!row; });
  }

  /* Hypothetical two-candidate-preferred pairings from the same
     sampled ballots. The pool is the five highest first-preference
     candidates, plus either actual finalist if preferences carried
     them into the final two from outside that five. Every pairing
     in the pool is counted, the actual final two is left to
     tcpShares, and the strongest other pairings by combined first
     preferences are kept. Rows are full snapshots, so later party
     renames, recolours, logo changes or deletion cannot rewrite a
     saved pairing, and independents stay named individually. */
  function pollHypotheticalTcp(ballots, candidateIds, candidateRows, count) {
    if (!candidateRows || candidateRows.length < 3) return [];
    var ranked = candidateRows.slice().sort(function (a, b) {
      return b.firstPrefs - a.firstPrefs ||
        pollPartyDisplayName(a, null).localeCompare(
          pollPartyDisplayName(b, null));
    });
    var pool = ranked.slice(0, 5);
    var actualIds = [];
    if (count && count.tcp && Array.isArray(count.tcp.candidates)) {
      actualIds = count.tcp.candidates.slice();
    } else if (count && count.tie && count.tie.final &&
        Array.isArray(count.tie.candidates)) {
      actualIds = count.tie.candidates.slice();
    }
    actualIds.forEach(function (id) {
      var row = null;
      candidateRows.forEach(function (candidate) {
        if (candidate.candidateId === id) row = candidate;
      });
      if (row && pool.indexOf(row) === -1) pool.push(row);
    });
    function pairKey(a, b) {
      return [a, b].sort().join('|');
    }
    var actualKey = actualIds.length === 2
      ? pairKey(actualIds[0], actualIds[1]) : '';
    var pairs = [];
    for (var i = 0; i < pool.length; i++) {
      for (var j = i + 1; j < pool.length; j++) {
        var left = pool[i], right = pool[j];
        if (pairKey(left.candidateId, right.candidateId) === actualKey) {
          continue;
        }
        var result = hypotheticalTcp(ballots, candidateIds,
          [left.candidateId, right.candidateId]);
        if (!result.total) continue;
        function pairRow(row) {
          var clean = {
            partyKey: row.partyKey,
            partyId: row.partyId,
            partyName: row.partyName,
            candidateId: row.candidateId,
            candidateName: row.candidateName,
            roleKind: row.roleKind || '',
            roleCandidateId: row.roleCandidateId || '',
            roleCandidateName: row.roleCandidateName || '',
            roleFallback: row.roleFallback === true,
            isIndependent: row.isIndependent,
            colour: row.colour,
            logoId: row.logoId,
            firstPrefs: row.firstPrefs,
            votes: result.counts[row.candidateId] || 0,
            share: result.shares[row.candidateId] || 0
          };
          if (typeof row.independentIdentityAuto === 'boolean') {
            clean.independentIdentityAuto = row.independentIdentityAuto;
          }
          return clean;
        }
        pairs.push({
          rows: [pairRow(left), pairRow(right)],
          exhausted: result.exhausted,
          informal: result.informal,
          total: result.total,
          combinedFirstPrefs: left.firstPrefs + right.firstPrefs,
          margin: Math.abs(result.shares[left.candidateId] -
            result.shares[right.candidateId])
        });
      }
    }
    return pairs.sort(function (a, b) {
      return b.combinedFirstPrefs - a.combinedFirstPrefs ||
        a.margin - b.margin;
    }).slice(0, 10).map(function (pair) {
      return {
        rows: pair.rows,
        exhausted: pair.exhausted,
        informal: pair.informal,
        total: pair.total
      };
    });
  }

  /* Inbound preference flow from the same sampled ballots, kept
     deliberately small in the save: a count matrix keyed by
     group index, like {"1":{"0":2}}, where each index is a
     party group in the order of the poll's existing party share
     snapshot (independents share one group). Names, colours and
     first-preference totals come from that snapshot, so nothing
     is repeated here. Existing poll data cannot yield this on
     its own: shares, final-two and hypothetical pairings are
     aggregates with no next-preference breakdown, and sampled
     ballots are not stored. For each first-preference party,
     the count is how many of its voters put each other party
     next, counting the next distinct party on the ballot. Zero
     pairs are omitted; a missing pair means no recorded flow. */
  function pollFlowGroups(partyShares) {
    var groups = [];
    var indexByKey = {};
    (partyShares || []).forEach(function (row) {
      var key = pollRowIsIndependent(row)
        ? 'independents:all' : (row.partyKey || row.partyId);
      if (indexByKey[key] === undefined) {
        indexByKey[key] = groups.length;
        groups.push({
          key: key,
          identity: key === 'independents:all' ? {
            partyKey: key, partyId: '',
            partyName: 'Independents (all)',
            isIndependent: true, colour: '#6b7280'
          } : row,
          voters: 0
        });
      }
      groups[indexByKey[key]].voters += row.firstPrefs || 0;
    });
    return { groups: groups, indexByKey: indexByKey };
  }

  function pollPreferenceFlow(ballots, candidateRows, partyShares) {
    var grouped = pollFlowGroups(partyShares);
    var indexByCandidate = {};
    (candidateRows || []).forEach(function (row) {
      var key = pollRowIsIndependent(row)
        ? 'independents:all' : (row.partyKey || row.partyId);
      indexByCandidate[row.candidateId] = grouped.indexByKey[key];
    });
    var matrix = {};
    (ballots || []).forEach(function (ballot) {
      if (!Array.isArray(ballot) || !ballot.length) return;
      var sequence = [];
      ballot.forEach(function (candidateId) {
        var index = indexByCandidate[candidateId];
        if (index !== undefined &&
            sequence[sequence.length - 1] !== index) {
          sequence.push(index);
        }
      });
      if (sequence.length < 2) return;
      var source = String(sequence[0]);
      var target = String(sequence[1]);
      if (!matrix[source]) matrix[source] = {};
      matrix[source][target] = (matrix[source][target] || 0) + 1;
    });
    return matrix;
  }

  /* Recent preference flow for the Manage parties cards: the
     last three polls of the most recently polled election that
     recorded flow, added together so a small sample does not
     swing the percentages on one or two ballots. Polls of other
     elections are not mixed in, because their candidate fields
     differ. Source totals and identities come from each poll's
     existing party share snapshot. Returns null when no poll
     has recorded flow yet. */
  function recentPreferenceFlow() {
    var recorded = (state.polls || []).filter(function (poll) {
      return poll.kind !== 'referendum' &&
        poll.preferenceFlow &&
        typeof poll.preferenceFlow === 'object' &&
        !Array.isArray(poll.preferenceFlow) &&
        Object.keys(poll.preferenceFlow).length > 0;
    }).sort(function (a, b) { return b.conductedAt - a.conductedAt; });
    if (!recorded.length) return null;
    var latest = recorded[0];
    var polls = recorded.filter(function (poll) {
      return poll.itemId === latest.itemId && poll.kind === latest.kind;
    }).slice(0, 3);
    var sources = {};
    var targets = {};
    var sampledBallots = 0;
    polls.forEach(function (poll) {
      sampledBallots += poll.sampleSize || 0;
      var grouped = pollFlowGroups(poll.partyShares);
      grouped.groups.forEach(function (group) {
        if (!sources[group.key]) {
          sources[group.key] = {
            identity: group.identity, voters: 0, flowTo: {}
          };
        }
        sources[group.key].voters += group.voters;
        if (!targets[group.key]) targets[group.key] = group.identity;
      });
      Object.keys(poll.preferenceFlow).forEach(function (sourceIndex) {
        var sourceGroup = grouped.groups[Number(sourceIndex)];
        if (!sourceGroup) return;
        Object.keys(poll.preferenceFlow[sourceIndex])
          .forEach(function (targetIndex) {
            var targetGroup = grouped.groups[Number(targetIndex)];
            if (!targetGroup) return;
            var source = sources[sourceGroup.key];
            source.flowTo[targetGroup.key] =
              (source.flowTo[targetGroup.key] || 0) +
              (poll.preferenceFlow[sourceIndex][targetIndex] || 0);
          });
      });
    });
    return {
      polls: polls,
      itemName: latest.itemName,
      latestAt: latest.conductedAt,
      sampledBallots: sampledBallots,
      sources: sources,
      targets: targets
    };
  }

  /* Save one conducted poll as a snapshot record. This append is
     the only state change polling makes: the election or
     referendum votes, results, offices and history are untouched. */
  function savePollRecord(record) {
    if (!Array.isArray(state.polls)) state.polls = [];
    state.polls.push(record);
    var saved = save();
    if (lastPoll) {
      lastPoll.recordId = record.id;
      lastPoll.savedToHistory = saved;
    }
    renderPolling();
  }

  /* Run one poll of the selected item. Each run draws a fresh
     random sample, so polling again can give a different
     preview, and each run is saved to polling history. */
  function conductPoll() {
    if (syncAllElectionsFromManagedParties()) save();
    var item = selectedPollItem();
    if (!item) return;
    var conductedAt = Date.now();
    if (item.kind === 'office' || item.kind === 'cabinet') {
      var election = item.election;
      var sample = sampleWithoutReplacement(
        state.islanders, pollSampleSize(state.islanders.length, pollPercent));
      var votes = generateVotes(election, sample);
      var candidateIds = getCandidateIds(election);
      var ballots = sample.map(function (voter) { return votes[voter.id]; })
        .filter(function (ballot) { return !!ballot; });
      var firstPrefs = {};
      candidateIds.forEach(function (id) { firstPrefs[id] = 0; });
      ballots.forEach(function (ballot) {
        if (ballot.length && firstPrefs[ballot[0]] !== undefined) firstPrefs[ballot[0]] += 1;
      });
      var count = countPreferential(ballots, candidateIds, {}, POLL_COUNT_OPTIONS);
      var candidateRows = candidateIds.map(function (id) {
        var person = islanderById(id);
        var slot = null;
        (election.parties || []).forEach(function (party) {
          if (party.leaderId === id) slot = party;
        });
        var slotPartyId = slot ? (slot.partyId || slot.deletedPartyId || '') : '';
        var independent = isIndependentSlot(slot);
        /* Snapshot the one party role this election uses, so
           polling cards can name the Leader in a Presidential
           or other single-office poll and the Deputy Leader in
           a mayoral poll even after roles later change. A
           mayoral party with no Deputy Leader falls back to
           its Leader, and the snapshot says so. An explicit
           candidate who is neither role stays recorded as the
           candidate, separate from the role person. */
        var mayoralPoll = electionPolicyKind(election) === 'mayoral';
        var pollLeaderId = slot ? slotPartyLeaderId(slot) : '';
        var pollDeputyId = slot ? slotPartyDeputyLeaderId(slot) : '';
        var roleKind = independent ? 'independent'
          : (mayoralPoll && pollDeputyId ? 'deputy'
            : (pollLeaderId ? 'leader' : ''));
        var roleCandidateId = independent ? id
          : (roleKind === 'deputy' ? pollDeputyId
            : (roleKind === 'leader' ? pollLeaderId : ''));
        var rolePerson = roleCandidateId
          ? islanderById(roleCandidateId) : null;
        var namedParty = !!(slot && !independent && slot.name &&
          slot.name !== 'Independent');
        var candidateRow = {
          candidateId: id,
          candidateName: person ? displayName(person)
            : (recordedCandidateName(election, id) || id),
          roleKind: roleKind,
          roleCandidateId: roleCandidateId,
          roleCandidateName: rolePerson ? displayName(rolePerson)
            : (roleCandidateId === id && person ? displayName(person) : ''),
          roleFallback: !independent && mayoralPoll &&
            !pollDeputyId && !!pollLeaderId,
          partyId: slotPartyId,
          partyKey: slotPartyId ||
            (namedParty ? 'named-party:' + id : 'independent:' + id),
          partyName: namedParty ? slot.name : 'Independent',
          isIndependent: independent,
          colour: independent
            ? independentColourForRecord(slot, id, partyColour(slot))
            : partyColour(slot),
          logoId: slot && Number.isInteger(slot.logoId) ? slot.logoId : null,
          firstPrefs: firstPrefs[id] || 0,
          share: pollShareValue(firstPrefs[id] || 0, sample.length)
        };
        if (independent && slot &&
            typeof slot.independentIdentityAuto === 'boolean') {
          candidateRow.independentIdentityAuto =
            slot.independentIdentityAuto;
        }
        return candidateRow;
      });
      var winnerRow = null;
      candidateRows.forEach(function (row) {
        if (row.candidateId === count.winner) winnerRow = row;
      });
      lastPoll = {
        kind: item.kind, id: item.id, name: item.name, percent: pollPercent,
        sampleSize: sample.length, electorateSize: state.islanders.length,
        candidateIds: candidateIds, firstPrefs: firstPrefs,
        count: count,
        manual: election.voteMode === 'manual'
      };
      var partyShareRows =
        aggregatePollPartyShares(candidateRows, sample.length);
      savePollRecord({
        id: uid('poll'), conductedAt: conductedAt, kind: item.kind,
        itemId: item.id, itemName: item.name,
        winnerTitle: election.winnerTitle || '',
        percent: pollPercent,
        sampleSize: sample.length, electorateSize: state.islanders.length,
        manual: election.voteMode === 'manual',
        outcomeText: winnerRow
          ? (item.kind === 'cabinet' ? 'Projected ' + leaderTitleOf(election) + ': ' : 'Projected winner: ') +
            (pollPartyDisplayName(winnerRow, null).indexOf('Independent (') === 0
              ? pollPartyDisplayName(winnerRow, null)
              : winnerRow.candidateName + ' (' +
                pollPartyDisplayName(winnerRow, null) + ')') + '.'
          : 'Too close to call.',
        projectedWinnerId: winnerRow ? winnerRow.candidateId : null,
        projectedWinnerName: winnerRow ? winnerRow.candidateName : '',
        projectedWinnerPartyName: winnerRow
          ? pollPartyDisplayName(winnerRow, null) : '',
        candidates: candidateRows,
        partyShares: partyShareRows,
        tcpShares: pollTcpShares(count, candidateRows),
        hypotheticalTcp: pollHypotheticalTcp(ballots, candidateIds,
          candidateRows, count),
        preferenceFlow: pollPreferenceFlow(ballots, candidateRows,
          partyShareRows),
        yes: 0, no: 0, yesShare: 0, noShare: 0
      });
    } else {
      var ref = item.referendum;
      var refSample = sampleWithoutReplacement(
        state.islanders, pollSampleSize(state.islanders.length, pollPercent));
      var refVotes = generateReferendumVotes(ref, refSample);
      var yes = 0, no = 0;
      refSample.forEach(function (voter) {
        if (refVotes[voter.id] === 'yes') yes += 1;
        else if (refVotes[voter.id] === 'no') no += 1;
      });
      lastPoll = {
        kind: 'referendum', id: item.id, name: item.name, percent: pollPercent,
        sampleSize: refSample.length, electorateSize: state.islanders.length,
        yes: yes, no: no, manual: ref.voteMode === 'manual'
      };
      savePollRecord({
        id: uid('poll'), conductedAt: conductedAt, kind: 'referendum',
        itemId: item.id, itemName: item.name, percent: pollPercent,
        sampleSize: refSample.length, electorateSize: state.islanders.length,
        manual: ref.voteMode === 'manual',
        outcomeText: yes > no ? 'Projected outcome: Yes.'
          : (no > yes ? 'Projected outcome: No.' : 'Sample tied. No projected outcome.'),
        projectedWinnerId: null, projectedWinnerName: '',
        projectedWinnerPartyName: '',
        candidates: [], partyShares: [], tcpShares: [], hypotheticalTcp: [],
        preferenceFlow: {},
        yes: yes, no: no,
        yesShare: pollShareValue(yes, yes + no),
        noShare: pollShareValue(no, yes + no)
      });
    }
  }

  function sortedPollsNewestFirst() {
    return (state.polls || []).slice().sort(function (a, b) {
      return b.conductedAt - a.conductedAt;
    });
  }

  function pollPartyRow(poll, partyKey) {
    var found = null;
    (poll.partyShares || []).forEach(function (row) {
      if (row.partyKey === partyKey) found = row;
    });
    return found;
  }

