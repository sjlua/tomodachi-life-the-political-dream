/* The Political Dream: Election page, candidates, manual votes and count reveal.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['election'] = 213;
  /* The Candidates card on a single-office election page: how many
     slots there are, the large-field note above 8, and the add
     button. Removing a slot happens on its party card. */
  function renderCandidateSlots(election) {
    var summary = $('candidateCountSummary');
    if (summary) {
      summary.textContent = isConvertedCountedElection(election)
        ? 'Converted from seat election' +
          (convertedSeatCount(election)
            ? ' · ' + convertedSeatCount(election) +
              (convertedSeatCount(election) === 1 ? ' seat' : ' seats')
            : '')
        : election.candidateCount +
          (election.candidateCount === 1 ? ' candidate' : ' candidates');
    }
    var note = $('largeFieldNote');
    if (note) {
      note.hidden = isConvertedCountedElection(election) ||
        election.candidateCount <= LARGE_FIELD_THRESHOLD;
    }
  }

  function renderElectionPage() {
    var election = getEditingElection();
    if (!election) { showMainPage(); return; }
    var cabinet = isCabinetElection(election);
    var locked = electionIsCounted(election);
    $('electionPageTitle').textContent = election.name;
    $('tieBreakArea').hidden = true;
    $('countedElectionWarning').hidden = !locked;
    var countedWarningText = document.querySelector('#countedElectionWarning p');
    if (countedWarningText) {
      countedWarningText.textContent = cabinet
        ? 'This President and government election has been counted and is locked. Regenerate the votes to run it again, which clears the result, any government formed, and its transfers, retirements and dissolution.'
        : 'This election has been counted and is locked. Regenerate the votes to run it again, which clears the result.';
    }
    $('countArea').hidden = true;
    $('deleteElectionConfirm').hidden = true;
    $('deleteElectionBtn').hidden = false;
    $('electionNameInput').value = election.name;
    $('electionNameInput').disabled = locked;
    $('raceTypeInput').value = election.winnerTitle || (cabinet ? 'President' : 'Mayor');
    $('raceTypeInput').disabled = locked;
    $('raceTypeInput').placeholder = cabinet ? 'e.g. President' : 'e.g. Mayor';
    $('raceTypeLabel').textContent = cabinet
      ? 'What should the leader of ' + islandDisplayName() + ' be called?'
      : 'What are they running for?';
    $('raceTypeHint').textContent = cabinet
      ? 'The winner becomes the ' + leaderTitleOf(election) + ' of ' +
        islandDisplayName() +
        ', then forms a government and chooses a cabinet.'
      : 'The winner will be called the President, Mayor, Prime Minister, and so on.';
    var raceTitle = $('raceTypeCardTitle');
    raceTitle.childNodes[raceTitle.childNodes.length - 1].textContent =
      cabinet ? ' President and government' : ' Race type';
    updateElectionTypeTooltip(cabinet);
    var deleteElectionText = document.querySelector('#deleteElectionConfirm p');
    if (deleteElectionText) {
      deleteElectionText.textContent = cabinet
        ? (election.countedAt
          ? 'Delete this election? Its results, any government formed and its history entries will disappear too. This cannot be undone.'
          : 'Delete this election? This cannot be undone.')
        : (locked
          ? 'Delete this election? Its results and history entries will disappear too. This cannot be undone.'
          : 'Delete this election? This cannot be undone.');
    }
    if (syncElectionFromManagedParties(election)) save();
    renderCandidateSlots(election);
    renderParties();
    if (locked) {
      /* Counted elections are locked in both types: candidate
         cards can still be opened to read, but nothing in them can
         change the counted snapshot. */
      Array.prototype.forEach.call(
        document.querySelectorAll('#officeCandidatesCard input, #officeCandidatesCard select, #officeCandidatesCard button:not(.party-card-toggle)'),
        function (control) { control.disabled = true; });
      var addSlotBtn = $('addCandidateSlotBtn');
      if (addSlotBtn) addSlotBtn.disabled = true;
    }
    renderVoteMode();
    renderCountArea();
  }

  function hasCompleteCandidateLineup(election) {
    if (!election || !isValidCandidateCount(election.candidateCount)) return false;
    var candidateIds = getCandidateIds(election);
    return candidateIds.length === election.candidateCount && candidateIds.every(function (id, index) {
      if (candidateIds.indexOf(id) !== index) return false;
      if (islanderById(id)) return true;
      /* A counted lineup stays downloadable after a candidate
         is deleted: the name snapshot taken at count time is
         enough, so the historical lineup never depends on the
         resident still existing. */
      return electionIsCounted(election) &&
        !!recordedCandidateName(election, id);
    });
  }

  /* Editing a linked slot's party fields writes through to
     Manage parties, then every uncounted slot syncs from there.
     The election field and Manage parties cannot drift apart. */
  function writeThroughPartyField(slot, field, value) {
    var election = getEditingElection();
    if (electionIsCounted(election)) return;
    slot[field] = value;
    if (!slot.partyId) return;
    var party = partyById(slot.partyId);
    if (!party) return;
    party[field] = value;
    syncAllElectionsFromManagedParties();
  }

  function renderParties() {
    var election = getEditingElection();
    if (!election) return;
    var list = $('electionPartyList');
    list.innerHTML = '';
    election.parties.forEach(function (party, i) {
      var card = document.createElement('div');
      card.className = 'party-card';
      /* Collapsible by default: the header shows the slot and its
         leader, and the fields hide until it is opened. A collapsed
         card carries a theme-matched tint of its party colour, so the party
         is recognisable even before it is opened. */
      var isOpen = !!expandedPartySlots[i];
      var independentSlot = isIndependentSlot(party);
      card.dataset.partyColour = partyColour(party);
      setChartColourVars(card, card.dataset.partyColour);
      if (!isOpen) card.style.background = tintColour(card.dataset.partyColour, 0.85);
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'party-card-toggle';
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      var toggleTitle = document.createElement('span');
      toggleTitle.className = 'party-card-title';
      var leader = party.leaderId ? islanderById(party.leaderId) : null;
      /* Collapsed: the slot, the leader and their party on their
         own lines, so the header reads "Party 1 / Melinda / of the
         Elite Party" instead of one line squeezed between the
         portrait and the Remove button, where names broke
         mid-word on a phone. */
      if (party.partyId || party.name || party.leaderId) toggleTitle.appendChild(createPartyLogo(party.colour, party.logoId, 'small'));
      if (leader) toggleTitle.appendChild(createTemplateAvatar(leader, 'small', partyColour(party)));
      var titleText = document.createElement('span');
      titleText.className = 'party-card-title-text';
      var slotLabel = document.createElement('span');
      slotLabel.className = 'party-card-slot-label';
      slotLabel.textContent = (independentSlot ? 'Candidate ' : 'Party ') + (i + 1);
      titleText.appendChild(slotLabel);
      var leaderDisplayName = leader ? leader.name
        : (typeof party.candidateName === 'string'
          ? party.candidateName : '');
      if (leaderDisplayName) {
        var candidateName = document.createElement('span');
        candidateName.className = 'party-card-candidate-name';
        candidateName.textContent = leaderDisplayName;
        titleText.appendChild(document.createTextNode(' '));
        titleText.appendChild(candidateName);
        if (party.name) {
          var partyName = document.createElement('span');
          partyName.className = 'party-card-party-name';
          partyName.textContent = independentSlot
            ? independentDisplayName(leaderDisplayName)
            : 'of the ' + party.name;
          titleText.appendChild(document.createTextNode(' '));
          titleText.appendChild(partyName);
        }
      } else if (party.name) {
        var onlyPartyName = document.createElement('span');
        onlyPartyName.className = 'party-card-candidate-name';
        onlyPartyName.textContent = independentSlot
          ? 'Independent candidate' : party.name;
        titleText.appendChild(document.createTextNode(' '));
        titleText.appendChild(onlyPartyName);
      }
      toggleTitle.appendChild(titleText);
      toggle.appendChild(toggleTitle);
      var chevron = svgIcon('back', isOpen ? 'icon-up' : 'icon-down');
      toggle.appendChild(chevron);
      toggle.addEventListener('click', function () {
        if (expandedPartySlots[i]) delete expandedPartySlots[i]; else expandedPartySlots[i] = true;
        renderParties();
      });
      /* The header holds the collapse toggle and the slot remove
         button, so a slot can be removed without opening its
         card. They sit side by side on wider screens; on a phone
         the remove button drops to its own row under the toggle
         so it cannot squeeze the candidate title. At the minimum
         of 2 candidates every remove button is disabled. */
      var cardHeader = document.createElement('div');
      cardHeader.className = 'party-card-header';
      cardHeader.appendChild(toggle);
      var removeSlotBtn = document.createElement('button');
      removeSlotBtn.type = 'button';
      removeSlotBtn.className = 'btn btn-secondary party-slot-remove';
      removeSlotBtn.textContent = 'Remove';
      removeSlotBtn.disabled = election.parties.length <= MIN_CANDIDATE_COUNT;
      removeSlotBtn.setAttribute('aria-label',
        'Remove candidate slot ' + (i + 1) +
        (leaderDisplayName ? ' (' + leaderDisplayName + ')' : '') +
        (election.parties.length <= MIN_CANDIDATE_COUNT
          ? '. An election needs at least 2 candidates.' : ''));
      removeSlotBtn.addEventListener('click', function () {
        removeCandidateSlot(i);
      });
      cardHeader.appendChild(removeSlotBtn);
      card.appendChild(cardHeader);
      var slotPolicy = slotPolicyInfo(party, election);
      if (!independentSlot && (party.slogan || slotPolicy.text ||
          slotPolicy.kind === 'mayoral')) {
        var slotSummary = document.createElement('div');
        slotSummary.className = 'party-card-summary';
        appendPartySloganPolicy(slotSummary, party, slotPolicy.kind);
        card.appendChild(slotSummary);
      }
      if (party.partyDeleted) {
        var deletedNote = document.createElement('p');
        deletedNote.className = 'party-card-summary party-deleted-note';
        deletedNote.textContent = 'This party was deleted from Manage parties. The slot keeps its last party details until you choose another party or an independent.';
        card.appendChild(deletedNote);
      }
      var body = document.createElement('div');
      body.className = 'party-card-body';
      body.hidden = !isOpen;
      card.appendChild(body);

      /* Choose a saved party, start a new party, or stand an
         independent before showing the candidate details form.
         The same choices apply to single-office and President
         and government elections. */
      var partyField = document.createElement('div');
      partyField.className = 'field';
      var partyLabel = document.createElement('label');
      partyLabel.textContent = 'Choose a party or independent';
      var partySelect = document.createElement('select');
      partySelect.className = 'party-picker';
      var hasDraftDetails = !!(party.name || party.leaderId || party.slogan || party.presidentialPolicy || party.mayoralPolicy ||
        (party.memberIds || []).length || party.colour || normaliseIdeology(party.ideology) !== null);
      var isNewDraft = !independentSlot && !party.partyId &&
        (!!party.isDraft || hasDraftDetails);
      var hasPartyChoice = !!party.partyId || isNewDraft || independentSlot;
      var partyNone = document.createElement('option');
      partyNone.value = '';
      partyNone.textContent = state.parties.length === 0 ? 'Choose how to add a candidate' : 'Choose a saved party, create one, or add an independent';
      partyNone.selected = !hasPartyChoice;
      partyNone.disabled = hasPartyChoice;
      partySelect.appendChild(partyNone);
      state.parties.forEach(function (savedParty) {
        /* A party can only run once in an election. Skip parties
           already in another slot, but always list this slot's own
           party so it can be kept or changed away (an older save may
           hold the same party in two slots). */
        var usedElsewhere = election.parties.some(function (other, j) {
          return j !== i && other.partyId === savedParty.id;
        });
        if (usedElsewhere && savedParty.id !== party.partyId) return;
        /* A party is offered when it has the candidate for this
           election: the Deputy Leader for Mayor, falling back
           to the Leader, and the Leader otherwise. This slot's
           own party is always listed so an older save can be
           fixed. */
        if (!islanderById(partyCandidateIdForElection(savedParty, election)) &&
            savedParty.id !== party.partyId) return;
        var opt = document.createElement('option');
        opt.value = savedParty.id;
        opt.textContent = savedParty.name;
        if (savedParty.id === party.partyId) opt.selected = true;
        partySelect.appendChild(opt);
      });
      var partyNew = document.createElement('option');
      partyNew.value = '__new__';
      partyNew.textContent = isNewDraft ? 'New party' : 'Create a new party';
      partyNew.selected = isNewDraft;
      partySelect.appendChild(partyNew);
      var partyIndependent = document.createElement('option');
      partyIndependent.value = '__independent__';
      partyIndependent.textContent = independentSlot
        ? 'Independent' : 'Add an independent';
      partyIndependent.selected = independentSlot;
      partySelect.appendChild(partyIndependent);
      partySelect.addEventListener('change', function () {
        if (electionIsCounted(election)) { renderParties(); return; }
        if (partySelect.value === '__independent__') {
          /* Stand the current candidate as an independent, or
             start with no candidate chosen. Party details do not
             carry over, colour and logo included: the independent
             gets a seeded identity of their own, so they never
             look like the party they replaced. Voters judge the
             candidate's own outlook, and each party's
             Independents (all) swing applies. */
          var keepLeaderId = party.leaderId || '';
          party.partyId = '';
          party.name = 'Independent';
          party.leaderId = keepLeaderId;
          party.slogan = '';
          party.policy = '';
          party.presidentialPolicy = '';
          party.mayoralPolicy = '';
          delete party.policyKind;
          party.memberIds = keepLeaderId ? [keepLeaderId] : [];
          assignIndependentIdentity(party, election, i);
          party.swing = {};
          party.ideology = null;
          party.leaderLikeability = 0;
          party.deputyLeaderLikeability = 0;
          party.isIndependent = true;
          party.isDraft = false;
          party.partyDeleted = false;
          party.deletedPartyId = '';
          party.candidateExplicit = false;
          party.partyLeaderId = '';
          party.partyDeputyLeaderId = '';
          expandedPartySlots[i] = true;
          refreshVotesAfterLeaderChange();
          save();
          renderParties();
          var independentCard = $('electionPartyList').children[i];
          var candidateSelect = independentCard &&
            independentCard.querySelector('.party-leader');
          if (candidateSelect && !keepLeaderId) candidateSelect.focus();
          return;
        }
        if (partySelect.value === '__new__') {
          /* Make a new party right here: clear the slot to a blank
             party, open the card, and focus the name field so the
             new party can be typed in. */
          party.partyId = '';
          party.name = '';
          party.leaderId = '';
          party.slogan = '';
          party.policy = '';
          party.presidentialPolicy = '';
          party.mayoralPolicy = '';
          delete party.policyKind;
          party.memberIds = [];
          party.colour = '';
          party.logoId = defaultPartyLogoId(election.id + '-' + i);
          party.swing = {};
          party.ideology = null;
          party.leaderLikeability = 0;
          party.deputyLeaderLikeability = 0;
          party.isDraft = true;
          party.isIndependent = false;
          clearIndependentIdentity(party);
          party.partyDeleted = false;
          party.deletedPartyId = '';
          party.candidateExplicit = false;
          party.partyLeaderId = '';
          party.partyDeputyLeaderId = '';
          expandedPartySlots[i] = true;
          refreshVotesAfterLeaderChange();
          save();
          renderParties();
          var cardEl = $('electionPartyList').children[i];
          if (cardEl) {
            var nameInputEl = cardEl.querySelector('.party-card-body input[type="text"]');
            if (nameInputEl) nameInputEl.focus();
          }
          return;
        }
        var savedParty = partyById(partySelect.value);
        if (!savedParty) {
          return;
        }
        party.partyId = savedParty.id;
        party.isDraft = false;
        party.isIndependent = false;
        clearIndependentIdentity(party);
        party.partyDeleted = false;
        party.deletedPartyId = '';
        party.candidateExplicit = false;
        party.partyLeaderId = partyLeaderId(savedParty);
        party.partyDeputyLeaderId = partyDeputyLeaderId(savedParty);
        party.name = savedParty.name;
        party.leaderId = partyCandidateIdForElection(savedParty, election);
        party.slogan = savedParty.slogan;
        party.presidentialPolicy = savedParty.presidentialPolicy || '';
        party.mayoralPolicy = savedParty.mayoralPolicy || '';
        refreshSlotPolicy(party, election);
        party.colour = partyColour(savedParty);
        party.logoId = savedParty.logoId;
        party.memberIds = rankedMemberIds(savedParty.memberIds || [], partyLeaderId(savedParty), partyDeputyLeaderId(savedParty));
        party.swing = Object.assign({}, savedParty.swing || {});
        party.ideology = normaliseIdeology(savedParty.ideology);
        party.leaderLikeability = normaliseLikeability(savedParty.leaderLikeability) === null
          ? 0 : normaliseLikeability(savedParty.leaderLikeability);
        party.deputyLeaderLikeability =
          normaliseLikeability(savedParty.deputyLeaderLikeability) === null
            ? 0 : normaliseLikeability(savedParty.deputyLeaderLikeability);
        refreshVotesAfterLeaderChange();
        save();
        renderParties();
      });
      partyField.appendChild(partyLabel);
      partyField.appendChild(partySelect);
      body.appendChild(partyField);
      var choicePrompt = document.createElement('p');
      choicePrompt.className = 'party-choice-prompt';
      choicePrompt.hidden = hasPartyChoice;
      choicePrompt.textContent = state.parties.length === 0
        ? 'Create a new party, or add an independent candidate.'
        : 'Choose a saved party above, create a new party, or add an independent candidate.';
      body.appendChild(choicePrompt);
      var details = document.createElement('div');
      details.className = 'party-details';
      details.hidden = !hasPartyChoice;
      body.appendChild(details);

      /* Linked fields write through to Manage parties and sync back
         to every uncounted election. New draft parties can be
         saved to Manage Parties from here. */
      var nameField = document.createElement('div');
      nameField.className = 'field party-name-field';
      var nameLabel = document.createElement('label');
      nameLabel.textContent = 'Party name';
      var nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.maxLength = 60;
      nameInput.placeholder = 'e.g. Build Party';
      nameInput.value = party.name || '';
      nameInput.addEventListener('change', function () { writeThroughPartyField(party, 'name', nameInput.value.trim()); save(); renderParties(); });
      nameField.appendChild(nameLabel);
      nameField.appendChild(nameInput);
      nameField.hidden = independentSlot;
      details.appendChild(nameField);

      var colourField = document.createElement('div');
      colourField.className = 'field party-colour-field';
      var colourLabel = document.createElement('label');
      colourLabel.textContent = 'Colour';
      var colourWrap = document.createElement('div');
      colourWrap.className = 'colour-field';
      var colourInput = document.createElement('input');
      colourInput.type = 'color';
      colourInput.className = 'colour-swatch';
      colourInput.value = partyColour(party);
      colourInput.setAttribute('aria-label', (independentSlot ? 'Independent colour for candidate ' : 'Party colour for party ') + (i + 1));
      var colourValue = document.createElement('span');
      colourValue.className = 'colour-value';
      colourValue.textContent = partyColour(party);
      colourInput.addEventListener('input', function () {
        if (electionIsCounted(election)) { colourInput.value = partyColour(party); return; }
        /* A colour whose text would not have enough contrast
           cannot be saved: put the old colour back and say why. */
        if (!partyColourPasses(colourInput.value)) {
          setDataStatus('That colour does not have enough contrast for its text. Choose a darker or lighter colour.', true);
          colourInput.value = partyColour(party);
          colourValue.textContent = partyColour(party);
          return;
        }
        writeThroughPartyField(party, 'colour', colourInput.value);
        /* A hand-picked independent colour is kept when the
           candidate changes; only an untouched seeded identity
           follows the new candidate. */
        if (independentSlot) party.independentIdentityAuto = false;
        colourValue.textContent = colourInput.value;
        save();
      });
      colourWrap.appendChild(colourInput);
      colourWrap.appendChild(colourValue);
      colourField.appendChild(colourLabel);
      colourField.appendChild(colourWrap);
      details.appendChild(colourField);

      var leaderField = document.createElement('div');
      leaderField.className = 'field party-leader-field';
      var leaderLabel = document.createElement('label');
      leaderLabel.textContent = party.partyId || independentSlot
        ? 'Candidate' : 'Leader (Presidential candidate)';
      var leaderSelect = document.createElement('select');
      leaderSelect.className = 'party-leader';
      var none = document.createElement('option');
      none.value = '';
      none.textContent = party.partyId || independentSlot ? 'Choose a candidate' : 'Choose a Leader';
      leaderSelect.appendChild(none);
      state.islanders.forEach(function (isl) {
        var opt = document.createElement('option');
        opt.value = isl.id;
        /* Show the party an islander already belongs to. The slot's
           own linked party is skipped: its members are the right
           leaders for this slot. */
        opt.textContent = islanderPickerLabel(isl);
        if (isl.id === party.leaderId) opt.selected = true;
        leaderSelect.appendChild(opt);
      });
      leaderSelect.addEventListener('change', function () {
        if (electionIsCounted(election)) { leaderSelect.value = party.leaderId || ''; return; }
        var chosenId = leaderSelect.value;
        var duplicateSlot = -1;
        if (chosenId) {
          election.parties.forEach(function (other, j) {
            if (j !== i && other.leaderId === chosenId) duplicateSlot = j;
          });
        }
        if (duplicateSlot !== -1) {
          var dupPerson = islanderById(chosenId);
          var duplicateIndependent = isIndependentSlot(election.parties[duplicateSlot]);
          setDataStatus((dupPerson ? dupPerson.name : 'That islander') +
            (duplicateIndependent
              ? ' already stands in Candidate ' + (duplicateSlot + 1) + '. Choose a different candidate.'
              : ' already stands for Party ' + (duplicateSlot + 1) + '. Choose a different candidate.'), true);
          leaderSelect.value = party.leaderId || '';
          return;
        }
        party.leaderId = chosenId;
        if (independentSlot) {
          party.memberIds = chosenId ? [chosenId] : [];
          party.candidateExplicit = false;
          party.partyLeaderId = '';
          party.partyDeputyLeaderId = '';
          /* An untouched seeded identity follows the candidate.
             A hand-picked colour, and an older independent slot
             with no flag, keep their recorded colour and logo. */
          if (party.independentIdentityAuto === true) {
            assignIndependentIdentity(party, election, i);
          }
        }
        var linkedParty = party.partyId ? partyById(party.partyId) : null;
        party.candidateExplicit = !!(linkedParty && chosenId &&
          chosenId !== partyCandidateIdForElection(linkedParty, election));
        if (linkedParty) {
          party.partyLeaderId = partyLeaderId(linkedParty);
          party.partyDeputyLeaderId = partyDeputyLeaderId(linkedParty);
        }
        refreshVotesAfterLeaderChange();
        save();
        /* Re-render so the card header picks up the new leader name. */
        renderParties();
      });
      leaderField.appendChild(leaderLabel);
      leaderField.appendChild(leaderSelect);
      if (party.partyId && !independentSlot) {
        var candidateHint = document.createElement('p');
        candidateHint.className = 'field-hint party-candidate-role-hint';
        var linkedForHint = partyById(party.partyId);
        var defaultCandidateId = linkedForHint
          ? partyCandidateIdForElection(linkedForHint, election)
          : slotDefaultCandidateId(party, election);
        var defaultCandidate = islanderById(defaultCandidateId);
        var mayoralSlot = electionPolicyKind(election) === 'mayoral';
        var deputyForHint = linkedForHint
          ? partyDeputyLeaderId(linkedForHint)
          : slotPartyDeputyLeaderId(party);
        if (party.candidateExplicit && party.leaderId &&
            party.leaderId !== defaultCandidateId) {
          candidateHint.textContent = 'Chosen for this election. The party default is ' +
            (defaultCandidate ? defaultCandidate.name : 'not set') + '.';
        } else if (mayoralSlot && deputyForHint) {
          candidateHint.textContent = 'Deputy Leader and Mayoral candidate, filled in automatically.';
        } else if (mayoralSlot) {
          candidateHint.textContent = 'No Deputy Leader yet, so the Leader stands for Mayor.';
        } else {
          candidateHint.textContent = 'Leader and Presidential candidate, filled in automatically.';
        }
        leaderField.appendChild(candidateHint);
      }
      details.appendChild(leaderField);
      if (independentSlot) {
        var independentHint = document.createElement('p');
        independentHint.className = 'party-choice-prompt party-independent-hint';
        independentHint.textContent = 'Independent candidates are judged on their own outlook. Each party uses its Independents (all) swing towards them.';
        details.appendChild(independentHint);
      }

      var sloganField = document.createElement('div');
      sloganField.className = 'field party-slogan-field';
      var sloganLabel = document.createElement('label');
      sloganLabel.textContent = 'Slogan';
      var sloganInput = document.createElement('input');
      sloganInput.type = 'text';
      sloganInput.maxLength = SLOGAN_MAX_LENGTH;
      sloganInput.placeholder = 'e.g. Look after each other.';
      sloganInput.value = party.slogan || '';
      sloganInput.setAttribute('aria-describedby', 'partySlotSloganHint' + i);
      sloganInput.addEventListener('change', function () { writeThroughPartyField(party, 'slogan', sloganInput.value.trim()); save(); renderParties(); });
      var sloganHint = document.createElement('p');
      sloganHint.className = 'field-hint';
      sloganHint.id = 'partySlotSloganHint' + i;
      sloganHint.textContent = 'A short phrase people remember. Up to 48 characters.';
      sloganField.appendChild(sloganLabel);
      sloganField.appendChild(sloganInput);
      sloganField.appendChild(sloganHint);
      sloganField.hidden = independentSlot;
      details.appendChild(sloganField);

      var policyField = document.createElement('div');
      policyField.className = 'field party-policy-field';
      var policyLabel = document.createElement('label');
      var policyKind = electionPolicyKind(election);
      policyLabel.textContent = policyKindLabel(policyKind);
      var policyInput = document.createElement('input');
      policyInput.type = 'text';
      policyInput.maxLength = POLICY_MAX_LENGTH;
      policyInput.placeholder = policyKind === 'mayoral'
        ? 'e.g. Fix the town paths and keep the hall open late.'
        : 'e.g. Build a new library and open it every day.';
      policyInput.value = slotPolicyInfo(party, election).text;
      policyInput.setAttribute('aria-describedby', 'partySlotPolicyHint' + i);
      policyInput.addEventListener('change', function () { writeThroughPartyField(party, policyFieldForKind(policyKind), policyInput.value.trim()); refreshSlotPolicy(party, election); save(); renderParties(); });
      var policyHint = document.createElement('p');
      policyHint.className = 'field-hint';
      policyHint.id = 'partySlotPolicyHint' + i;
      policyHint.textContent = policyKind === 'mayoral'
        ? 'One local promise for the Mayor to deliver. Up to 140 characters.'
        : 'One island-wide promise the party will deliver. Up to 140 characters.';
      policyField.appendChild(policyLabel);
      policyField.appendChild(policyInput);
      policyField.appendChild(policyHint);
      policyField.hidden = independentSlot;
      details.appendChild(policyField);

      var ideologyField = document.createElement('div');
      ideologyField.className = 'field party-ideology-field';
      var ideologyLabel = document.createElement('label');
      ideologyLabel.textContent = 'Ideology';
      var ideologySelect = document.createElement('select');
      ideologySelect.className = 'party-ideology';
      ideologySelect.setAttribute('aria-label', 'Ideology for party ' + (i + 1));
      /* A new party must have its ideology chosen. A saved party
         brings its ideology with it, shown here and editable; edits
         write through to Manage parties. */
      fillIdeologyOptions(ideologySelect, party.ideology, party.partyId ? null : 'Choose an ideology');
      ideologySelect.addEventListener('change', function () {
        writeThroughPartyField(party, 'ideology', normaliseIdeology(parseInt(ideologySelect.value, 10)));
        /* Ideology shapes the generated votes, so rebuild them
           the same way a leader change does. */
        refreshVotesAfterLeaderChange();
        save();
      });
      var ideologyHint = document.createElement('p');
      ideologyHint.className = 'field-hint';
      ideologyHint.textContent = 'Voters favour parties close to their own outlook.';
      ideologyField.appendChild(ideologyLabel);
      ideologyField.appendChild(ideologySelect);
      ideologyField.appendChild(ideologyHint);
      ideologyField.hidden = independentSlot;
      details.appendChild(ideologyField);

      /* The slot shows the rating this election uses: the
         Deputy Leader rating in a mayoral election with a
         Deputy Leader, the Leader rating otherwise. Edits
         write through to that role's rating only. */
      var slotLikeability = slotLikeabilityInfo(party, election);
      var likeabilityField = document.createElement('div');
      likeabilityField.className = 'field party-likeability-field';
      var likeabilityLabelEl = document.createElement('label');
      likeabilityLabelEl.textContent =
        (slotLikeability.roleLabel || 'Leader') + ' likeability';
      var likeabilitySelect = document.createElement('select');
      likeabilitySelect.className = 'party-likeability';
      likeabilitySelect.setAttribute('aria-label',
        likeabilityLabelEl.textContent + ' for party ' + (i + 1));
      likeabilitySelect.setAttribute('aria-describedby', 'partySlotLikeabilityHint' + i);
      fillLikeabilityOptions(likeabilitySelect,
        slotLikeability.value === null ? 0 : slotLikeability.value);
      likeabilitySelect.addEventListener('change', function () {
        writeThroughPartyField(party,
          slotLikeability.field || 'leaderLikeability',
          normaliseLikeability(parseInt(likeabilitySelect.value, 10)) || 0);
        /* Likeability shapes the generated votes for every voter,
           so rebuild them the same way a leader change does. */
        refreshVotesAfterLeaderChange();
        save();
      });
      var likeabilityHint = document.createElement('p');
      likeabilityHint.className = 'field-hint';
      likeabilityHint.id = 'partySlotLikeabilityHint' + i;
      likeabilityHint.textContent = slotLikeability.roleLabel
        ? 'A liked ' + slotLikeability.roleLabel +
          ' makes the whole party more electable in this election, and helps that person most.'
        : 'No ' + (electionPolicyKind(election) === 'mayoral'
          ? 'Deputy Leader or Leader' : 'Leader') +
          ' yet, so likeability has no effect in this election.';
      likeabilityField.appendChild(likeabilityLabelEl);
      likeabilityField.appendChild(likeabilitySelect);
      likeabilityField.appendChild(likeabilityHint);
      likeabilityField.hidden = independentSlot;
      details.appendChild(likeabilityField);

      var saveActions = document.createElement('div');
      saveActions.className = 'party-save-actions';
      var saveButton = document.createElement('button');
      saveButton.type = 'button';
      saveButton.className = 'btn btn-secondary';
      saveButton.textContent = party.partyId ? 'Save changes' : 'Save party';
      saveButton.title = 'Save this party to Manage Parties so you can adjust its swing there.';
      saveButton.setAttribute('aria-label', 'Save this party to Manage Parties, where you can adjust its swing.');
      var saveStatus = document.createElement('span');
      saveStatus.className = 'party-save-status';
      saveStatus.setAttribute('role', 'status');
      saveStatus.setAttribute('aria-live', 'polite');
      saveButton.addEventListener('click', function () {
        if (electionIsCounted(election)) return;
        var name = (party.name || '').trim();
        var savedParty = party.partyId ? partyById(party.partyId) : null;
        if (!name || (!savedParty && !party.leaderId)) {
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = !name ? 'Give the party a name before saving.' : 'Choose a Leader before saving.';
          return;
        }
        if (normaliseIdeology(party.ideology) === null) {
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = 'Choose the party ideology before saving.';
          return;
        }
        /* Saving a linked slot must not turn its candidate into
           the party Leader. In a mayoral election that candidate
           is normally the Deputy Leader, and an explicit
           candidate may be neither role. The saved party keeps
           its Leader and Deputy Leader; only a new draft party
           takes its candidate as Leader, with no Deputy Leader
           yet unless its member ranking already has a rank 2. */
        var savedLeaderId = savedParty ? partyLeaderId(savedParty) : party.leaderId;
        var savedDeputyLeaderId = savedParty ? partyDeputyLeaderId(savedParty) : '';
        var memberIds = rankedMemberIds(
          party.memberIds || [], savedLeaderId, savedDeputyLeaderId);
        if (!savedParty && memberIds.length > 1) {
          savedDeputyLeaderId = memberIds[1];
        }
        var previousSlotMemberIds = savedParty ? (savedParty.memberIds || []).slice() : [];
        var conflict = findPartyConflict(savedLeaderId, memberIds, savedParty ? savedParty.id : null);
        if (conflict) {
          var conflictPerson = islanderById(conflict.personId);
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = (conflictPerson ? conflictPerson.name : 'That person') + ' is already in ' + conflict.otherPartyName + '. A person can only be in one party.';
          return;
        }
        var isNew = !savedParty;
        if (!savedParty) {
          savedParty = {
            id: uid('p'),
            name: name,
            leaderId: savedLeaderId,
            deputyLeaderId: savedDeputyLeaderId,
            slogan: party.slogan || '',
            presidentialPolicy: party.presidentialPolicy || '',
            mayoralPolicy: party.mayoralPolicy || '',
            colour: partyColour(party),
            logoId: party.logoId,
            memberIds: memberIds,
            swing: {},
            ideology: normaliseIdeology(party.ideology),
            leaderLikeability: normaliseLikeability(party.leaderLikeability) || 0,
            deputyLeaderLikeability: normaliseLikeability(party.deputyLeaderLikeability) || 0
          };
          state.parties.push(savedParty);
        } else {
          savedParty.name = name;
          savedParty.leaderId = savedLeaderId;
          savedParty.deputyLeaderId = savedDeputyLeaderId;
          savedParty.slogan = party.slogan || '';
          savedParty.presidentialPolicy = party.presidentialPolicy || '';
          savedParty.mayoralPolicy = party.mayoralPolicy || '';
          delete savedParty.policy;
          savedParty.colour = partyColour(party);
          savedParty.logoId = party.logoId;
          savedParty.memberIds = memberIds;
          savedParty.ideology = normaliseIdeology(party.ideology);
          savedParty.leaderLikeability = normaliseLikeability(party.leaderLikeability) || 0;
          savedParty.deputyLeaderLikeability = normaliseLikeability(party.deputyLeaderLikeability) || 0;
        }
        party.partyId = savedParty.id;
        party.isDraft = false;
        party.isIndependent = false;
        clearIndependentIdentity(party);
        party.partyDeleted = false;
        party.deletedPartyId = '';
        party.partyLeaderId = partyLeaderId(savedParty);
        party.partyDeputyLeaderId = partyDeputyLeaderId(savedParty);
        party.candidateExplicit = !!(party.leaderId &&
          party.leaderId !== partyCandidateIdForElection(savedParty, election));
        party.swing = Object.assign({}, savedParty.swing || {});
        syncAllElectionsFromManagedParties();
        if (!sameMemberSet(previousSlotMemberIds, memberIds)) {
          regenerateUncountedAutoReferendumVotes();
        }
        save();
        renderParties();
        var updatedCard = list.children[i];
        var updatedStatus = updatedCard && updatedCard.querySelector('.party-save-status');
        if (updatedStatus) updatedStatus.textContent = isNew ? 'Saved to Manage Parties.' : 'Changes saved.';
      });
      saveActions.appendChild(saveButton);
      saveActions.appendChild(saveStatus);
      saveActions.hidden = independentSlot;
      details.appendChild(saveActions);

      list.appendChild(card);
    });
    if (electionIsCounted(election)) {
      Array.prototype.forEach.call(
        list.querySelectorAll('input, select, button:not(.party-card-toggle)'),
        function (control) { control.disabled = true; });
    }
    $('shareLineupBtn').hidden = isConvertedCountedElection(election) ||
      !hasCompleteCandidateLineup(election);
    $('shareLineupLabel').textContent = isMobileDevice() ? 'Share candidate lineup' : 'Download candidate lineup';
  }

  /* Add one empty candidate slot to the election being edited.
     There is no maximum; the new card opens so its party and
     leader can be chosen straight away. Adding a slot clears any
     counted result, like any other lineup change. */
  function addCandidateSlot() {
    var election = getEditingElection();
    if (!election) return;
    if (electionIsCounted(election)) return;
    election.parties.push(blankCandidateSlot(election.parties.length));
    election.candidateCount = election.parties.length;
    expandedPartySlots[election.parties.length - 1] = true;
    refreshVotesAfterLeaderChange();
    save();
    renderElectionPage();
    /* The new slot is expanded at the end of the merged
       Candidates section. Focus its card toggle so keyboard and
       screen reader users land on the candidate they just added,
       with Add a candidate next in the flow below it. */
    var cards = $('electionPartyList').children;
    var newToggle = cards[cards.length - 1] &&
      cards[cards.length - 1].querySelector('.party-card-toggle');
    if (newToggle) {
      focusWithoutScroll(newToggle);
      revealElement(newToggle);
    }
  }

  /* Remove the candidate slot at the given index. The minimum of
     2 candidates is enforced here as well as by the disabled
     buttons, so no path can shrink the field below a contest.
     Manual rankings keep the candidates who stay, in order, and
     any counted result is cleared. */
  function removeCandidateSlot(index) {
    var election = getEditingElection();
    if (!election) return;
    if (electionIsCounted(election)) return;
    if (election.parties.length <= MIN_CANDIDATE_COUNT) return;
    if (index < 0 || index >= election.parties.length) return;
    election.parties.splice(index, 1);
    election.candidateCount = election.parties.length;
    var nextExpanded = {};
    Object.keys(expandedPartySlots).forEach(function (key) {
      var slotIndex = Number(key);
      if (slotIndex < index) nextExpanded[slotIndex] = true;
      else if (slotIndex > index) nextExpanded[slotIndex - 1] = true;
    });
    expandedPartySlots = nextExpanded;
    refreshVotesAfterLeaderChange();
    save();
    renderElectionPage();
    /* The remove button that was pressed is gone, so focus moves
       to the card that took its place (or the last card). */
    var cards = $('electionPartyList').children;
    var focusIndex = Math.min(index, cards.length - 1);
    var focusToggle = cards[focusIndex] &&
      cards[focusIndex].querySelector('.party-card-toggle');
    if (focusToggle) focusWithoutScroll(focusToggle);
  }

  /* When leaders or the candidate slots change, the stored votes can
     point at candidates who no longer exist. Regenerate them so the
     votes always match the current parties. */
  function refreshVotesAfterLeaderChange() {
    var election = getEditingElection();
    if (!election || electionIsCounted(election)) return;
    /* Manual rankings survive a lineup change for the candidates
       who stay, in order; a new candidate simply starts unranked.
       Generated votes are rebuilt from scratch. */
    if (election.voteMode === 'manual') {
      var candidateIds = getCandidateIds(election);
      Object.keys(election.votes).forEach(function (voterId) {
        election.votes[voterId] = election.votes[voterId].filter(function (candidateId) {
          return candidateIds.indexOf(candidateId) !== -1;
        });
      });
    } else {
      setElectionVotes(election, generateVotes(election), 'generated');
    }
    if (isCabinetElection(election)) clearGovernmentResult(election);
    election.countResult = null;
    election.countedAt = null;
    election.winnerName = null;
    election.winnerId = null;
    election.tieBreaks = {};
    election.resultStale = false;
    $('tieBreakArea').hidden = true;
    renderVoteMode();
    renderCountArea();
  }


  function renderVoteMode() {
    var election = getEditingElection();
    if (!election) return;
    var radio = document.querySelector('input[name="voteMode"][value="' + election.voteMode + '"]');
    if (radio) radio.checked = true;
    var candidateIds = getCandidateIds(election);
    var hint = $('voteModeHint');
    var summary = $('voteSummary');
    var manual = $('manualVotes');
    var draftButton = $('generateDraftVotesBtn');
    var draftLabel = $('generateDraftVotesLabel');
    var draftConfirmText = $('generateDraftConfirmText');
    if (electionIsCounted(election)) {
      Array.prototype.forEach.call(document.querySelectorAll('input[name="voteMode"]'), function (r) {
        r.disabled = true;
      });
      hint.textContent = isCabinetElection(election)
        ? 'This President and government election has been counted and is locked. Regenerate the votes to run it again.'
        : 'This election has been counted and is locked. Regenerate the votes to run it again.';
      summary.textContent = isCabinetElection(election)
        ? (election.formation
          ? 'Government formed. See the ministry on the results page.'
          : (election.winnerName || 'The ' + leaderElectLabel(election)) + ' is the ' +
            leaderElectLabel(election) + '. Cabinet to be announced.')
        : (election.winnerName || 'The winner') + ' won the ' +
          (election.winnerTitle || 'office') + ' election.';
      manual.hidden = true;
      draftButton.hidden = false;
      draftLabel.textContent = 'Regenerate votes';
      draftConfirmText.textContent = (isCabinetElection(election)
        ? 'Replace the counted votes with new generated votes? The result and any government formed will be cleared, along with its transfers, retirements and any dissolution.'
        : 'Replace the counted votes with new generated votes? The result will be cleared.') +
        vacatedRestorationNote(election.id);
      return;
    }
    Array.prototype.forEach.call(document.querySelectorAll('input[name="voteMode"]'), function (r) {
      r.disabled = false;
    });
    if (candidateIds.length < election.candidateCount) {
      hint.textContent = 'Choose a candidate for every slot first, then the votes can be set.';
      summary.textContent = '';
      manual.hidden = true;
      draftButton.hidden = true;
      return;
    }
    if (election.voteMode === 'auto') {
      hint.textContent = 'Votes are generated mainly from ideology, so islanders favour parties close to their own outlook, plus personality, the standing role likeability for every voter and party swing, with a little randomness so results can vary between elections. Party members vote along party lines, putting their party\'s candidate first.' +
        (isCabinetElection(election) ? ' The sitting President gets a small incumbency bonus.' : '');
      var autoBallots = electionBallots(election);
      var formal = autoBallots.filter(function (b) { return isFormalBallot(b, candidateIds); }).length;
      var informal = autoBallots.length - formal;
      summary.textContent = formal > 0
        ? formal + ' formal vote' + (formal === 1 ? '' : 's') + (informal > 0 ? ' · ' + informal + ' incomplete' : '') + '.'
        : '';
      manual.hidden = true;
      draftButton.hidden = true;
    } else {
      hint.textContent = 'Set each islander\'s ranking below. Drag candidates to reorder, or use the arrow buttons. Every candidate must be ranked once for the ballot to count.';
      summary.textContent = '';
      manual.hidden = false;
      draftButton.hidden = false;
      draftLabel.textContent = 'Generate draft votes';
      draftConfirmText.textContent = 'Replace your current rankings with generated draft votes? Your hand-made rankings will be lost.';
      ensureManualElectorateSnapshot(election);
      renderManualVotes();
    }
  }

  /* Build one voter card. Extracted from renderManualVotes so a
     ranking change can rebuild just that card instead of the whole
     list, keeping the other cards open and focus in place. */
  function buildManualVoterCard(election, voter, candidateIds, isResultsBreakdown, manual, wasOpen, readOnly) {
    var votesStore = election.votes;
    var savedRanking = Array.isArray(votesStore[voter.id]) ? votesStore[voter.id] : [];
    var ranking = [];
    savedRanking.forEach(function (id) {
      if (candidateIds.indexOf(id) !== -1 && ranking.indexOf(id) === -1) ranking.push(id);
    });
    var unrankedIds = candidateIds.filter(function (id) { return ranking.indexOf(id) === -1; });

    var card = document.createElement('details');
    card.className = 'manual-voter-card';
    card.dataset.voterId = voter.id;
    card.open = wasOpen;

    var cardSummary = document.createElement('summary');
    cardSummary.className = 'manual-voter-summary';
    cardSummary.appendChild(createTemplateAvatar(voter, 'small'));
    var summaryCopy = document.createElement('span');
    summaryCopy.className = 'manual-voter-summary-copy';
    var name = document.createElement('span');
    name.className = 'manual-voter-name';
    name.textContent = voter.name;
    summaryCopy.appendChild(name);
    var profile = document.createElement('span');
    profile.className = 'voter-profile';
    var personality = document.createElement('span');
    personality.className = 'voter-personality';
    var family = voter.family || TYPE_TO_FAMILY[voter.type] || '';
    personality.dataset.family = family;
    personality.textContent = [voter.type, family].filter(Boolean).join(' · ');
    profile.appendChild(personality);
    var voterParties = state.parties.filter(function (party) {
      return (party.memberIds || []).indexOf(voter.id) !== -1 || party.leaderId === voter.id;
    });
    if (voterParties.length === 0) {
      var independent = document.createElement('span');
      independent.className = 'voter-party-chip';
      independent.textContent = 'Independent';
      profile.appendChild(independent);
    } else {
      voterParties.forEach(function (party) {
        var partyChip = document.createElement('span');
        partyChip.className = 'voter-party-chip';
        var partySwatch = document.createElement('span');
        partySwatch.className = 'voter-party-swatch';
        setChartColourVars(partySwatch, partyColour(party));
        partySwatch.setAttribute('aria-hidden', 'true');
        var partyName = document.createElement('span');
        partyName.textContent = party.name || 'Unnamed party';
        partyChip.appendChild(partySwatch);
        partyChip.appendChild(partyName);
        profile.appendChild(partyChip);
      });
    }
    summaryCopy.appendChild(profile);
    var rankCount = document.createElement('span');
    rankCount.className = 'voter-rank-count' + (ranking.length === candidateIds.length ? ' is-complete' : '');
    rankCount.textContent = ranking.length + ' of ' + candidateIds.length + ' ranked';
    if (ranking.length > 0 && ranking.length < candidateIds.length) {
      var rankWarning = document.createElement('span');
      rankWarning.className = 'voter-rank-warning';
      rankWarning.textContent = 'Incomplete, will not count';
      summaryCopy.appendChild(rankWarning);
    }
    var disclosureIcon = svgIcon('back', 'icon-down');
    cardSummary.appendChild(summaryCopy);
    cardSummary.appendChild(rankCount);
    cardSummary.appendChild(disclosureIcon);
    card.appendChild(cardSummary);

    var editor = document.createElement('div');
    editor.className = 'voter-editor';
    var editorHeading = document.createElement('div');
    editorHeading.className = 'voter-editor-heading';
    var rankingTitle = document.createElement('h4');
    rankingTitle.textContent = 'Preferences';
    editorHeading.appendChild(rankingTitle);
    var rankedList = document.createElement('ol');
    rankedList.className = 'manual-voter-ranks';
    rankedList.setAttribute('aria-label', voter.name + '\'s ranked preferences');

    function saveRanking(nextRanking, focusCandidateId, focusAction) {
      if (readOnly) return;
      ensureManualElectorateSnapshot(election);
      votesStore[voter.id] = nextRanking;
      /* A ranking changed after the count: the stored result is
         stale until the count is rerun, and a tie-break choice
         made against the old votes must not decide the new ones. */
      if (election.countResult) {
        election.resultStale = true;
        var staleBanner = document.getElementById('resultsStaleBanner');
        if (staleBanner) staleBanner.hidden = false;
      }
      election.tieBreaks = {};
      save();
      /* Only the card that changed is rebuilt, so the other
         cards keep their open state and focus stays put. */
      var freshCard = buildManualVoterCard(election, voter,
        getCandidateIds(election),
        isResultsBreakdown, manual, true, readOnly);
      preserveScrollPosition(function () {
        card.replaceWith(freshCard);
        if (!isResultsBreakdown) renderCountArea();
      })();
      if (!focusCandidateId) return;
      var updatedCard = Array.prototype.find.call(manual.querySelectorAll('.manual-voter-card'), function (item) {
        return item.dataset.voterId === voter.id;
      });
      var updatedRow = updatedCard && Array.prototype.find.call(updatedCard.querySelectorAll('.voter-rank-item'), function (item) {
        return item.dataset.candidateId === focusCandidateId;
      });
      var focusButton = updatedRow && updatedRow.querySelector('[data-move="' + focusAction + '"]');
      if (!focusButton || focusButton.disabled) focusButton = updatedRow && updatedRow.querySelector('button:not(:disabled)');
      if (focusButton) focusWithoutScroll(focusButton);
      else if (updatedCard) focusWithoutScroll(updatedCard.querySelector('.manual-voter-summary'));
    }

    function makeCandidateRow(candidateId, rankIndex) {
      var candidate = islanderById(candidateId);
      var candidateParty = election.parties.filter(function (party) { return party.leaderId === candidateId; })[0];
      var candidateRecordedName = candidate ? candidate.name
        : recordedCandidateName(election, candidateId);
      var candidatePartyName = slotPartyDisplayName(candidateParty,
          candidate ? displayName(candidate) : candidateRecordedName);
      var row = document.createElement('li');
      row.className = 'voter-rank-item';
      row.dataset.candidateId = candidateId;
      row.draggable = !readOnly;
      var position = document.createElement('span');
      position.className = 'voter-rank-number';
      position.textContent = rankIndex === null ? '-' : String(rankIndex + 1);
      var candidateInfo = document.createElement('span');
      candidateInfo.className = 'voter-candidate-info';
      if (candidate) candidateInfo.appendChild(createTemplateAvatar(candidate, 'small', candidateParty ? partyColour(candidateParty) : undefined));
      var candidateCopy = document.createElement('span');
      candidateCopy.className = 'voter-candidate-copy';
      var candidateName = document.createElement('span');
      candidateName.className = 'voter-candidate-name';
      candidateName.textContent = candidateRecordedName || 'Unknown candidate';
      var candidatePartyLabel = document.createElement('span');
      candidatePartyLabel.className = 'voter-candidate-party';
      if (candidateParty) {
        var candidateSwatch = document.createElement('span');
        candidateSwatch.className = 'voter-party-swatch';
        setChartColourVars(candidateSwatch, partyColour(candidateParty));
        candidateSwatch.setAttribute('aria-hidden', 'true');
        candidatePartyLabel.appendChild(candidateSwatch);
      }
      candidatePartyLabel.appendChild(document.createTextNode(candidatePartyName));
      candidateCopy.appendChild(candidateName);
      candidateCopy.appendChild(candidatePartyLabel);
      candidateInfo.appendChild(candidateCopy);
      row.appendChild(position);
      row.appendChild(candidateInfo);
      var dragHandle = document.createElement('span');
      dragHandle.className = 'voter-drag-handle';
      dragHandle.setAttribute('aria-hidden', 'true');
      dragHandle.appendChild(svgIcon('list', 'icon-small'));
      row.appendChild(dragHandle);

      var actions = document.createElement('span');
      actions.className = 'voter-rank-actions';
      if (rankIndex === null) {
        var addButton = document.createElement('button');
        addButton.type = 'button';
        addButton.className = 'voter-add-rank-btn';
        addButton.setAttribute('aria-label', 'Add ' + (candidateRecordedName || 'candidate') + ' to the ranking');
        addButton.appendChild(svgIcon('plus', 'icon-small'));
        addButton.addEventListener('click', function () {
          var next = ranking.concat([candidateId]);
          saveRanking(next, candidateId, 'up');
        });
        actions.appendChild(addButton);
      } else {
        ['up', 'down'].forEach(function (direction) {
          var moveButton = document.createElement('button');
          moveButton.type = 'button';
          moveButton.className = 'voter-move-btn';
          moveButton.dataset.move = direction;
          moveButton.disabled = readOnly || (direction === 'up' ? rankIndex === 0 : rankIndex === ranking.length - 1);
          moveButton.setAttribute('aria-label', 'Move ' + (candidateRecordedName || 'candidate') + ' ' + direction);
          moveButton.appendChild(svgIcon('back', direction === 'up' ? 'icon-up' : 'icon-down'));
          moveButton.addEventListener('click', function () {
            var next = ranking.slice();
            var nextIndex = rankIndex + (direction === 'up' ? -1 : 1);
            var moved = next.splice(rankIndex, 1)[0];
            next.splice(nextIndex, 0, moved);
            saveRanking(next, candidateId, direction);
          });
          actions.appendChild(moveButton);
        });
      }
      row.appendChild(actions);

      row.addEventListener('dragstart', function (event) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', candidateId);
        row.classList.add('is-dragging');
      });
      row.addEventListener('dragend', function () { row.classList.remove('is-dragging'); });
      return row;
    }

    ranking.forEach(function (candidateId, rankIndex) {
      rankedList.appendChild(makeCandidateRow(candidateId, rankIndex));
    });
    rankedList.addEventListener('dragover', function (event) { event.preventDefault(); });
    rankedList.addEventListener('drop', function (event) {
      event.preventDefault();
      var draggedId = event.dataTransfer.getData('text/plain');
      if (candidateIds.indexOf(draggedId) === -1) return;
      var target = event.target.closest('.voter-rank-item');
      if (target && target.dataset.candidateId === draggedId) return;
      var next = ranking.filter(function (id) { return id !== draggedId; });
      var insertAt = next.length;
      if (target) {
        var targetIndex = next.indexOf(target.dataset.candidateId);
        if (targetIndex !== -1) {
          var targetBounds = target.getBoundingClientRect();
          insertAt = targetIndex + (event.clientY > targetBounds.top + targetBounds.height / 2 ? 1 : 0);
        }
      }
      next.splice(insertAt, 0, draggedId);
      saveRanking(next);
    });

    editor.appendChild(editorHeading);
    editor.appendChild(rankedList);
    if (unrankedIds.length > 0) {
      var unrankedTitle = document.createElement('h4');
      unrankedTitle.className = 'voter-unranked-title';
      unrankedTitle.textContent = 'Not ranked yet';
      var unrankedList = document.createElement('ul');
      unrankedList.className = 'manual-voter-ranks voter-unranked-list';
      unrankedIds.forEach(function (candidateId) {
        unrankedList.appendChild(makeCandidateRow(candidateId, null));
      });
      editor.appendChild(unrankedTitle);
      editor.appendChild(unrankedList);
    }
    card.appendChild(editor);
    return card;
  }

  function renderManualVotes(electionOverride, manualOverride, isResultsBreakdown, readOnly) {
    var election = electionOverride || getEditingElection();
    if (!election) return;
    var manual = manualOverride || $('manualVotes');
    var candidateIds = getCandidateIds(election);
    var hasRenderedCards = !!manual.querySelector('.manual-voter-card');
    var openVoterIds = {};
    Array.prototype.forEach.call(manual.querySelectorAll('.manual-voter-card[open]'), function (card) {
      openVoterIds[card.dataset.voterId] = true;
    });
    manual.innerHTML = '';
    var eligible = eligibleVoterIdSet(election);
    var voters = state.islanders.filter(function (voter) {
      return !!eligible[voter.id];
    }).sort(function (a, b) {
      return a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
    });
    voters.forEach(function (voter, voterIndex) {
      manual.appendChild(buildManualVoterCard(election, voter, candidateIds, isResultsBreakdown, manual, hasRenderedCards ? !!openVoterIds[voter.id] : voterIndex === 0, readOnly));
    });
  }

  function renderCountArea() {
    var election = getEditingElection();
    if (!election) return;
    $('countBtn').lastChild.textContent = isCabinetElection(election)
      ? ' Count the vote' : ' Run the election';
    var candidateIds = getCandidateIds(election);
    var ballots = electionBallots(election);
    var formal = ballots.filter(function (b) { return isFormalBallot(b, candidateIds); }).length;
    var countBtn = $('countBtn');
    var ready = candidateIds.length === election.candidateCount && formal > 0;
    countBtn.disabled = !ready || electionIsCounted(election);
    /* The card has no title (the button says it), so a short summary
       fills the space instead: how many formal votes are ready. */
    var summary = $('countSummary');
    var informal = ballots.length - formal;
    if (ready) {
      summary.textContent = formal + ' formal vote' + (formal === 1 ? '' : 's') +
        (informal > 0 ? ' · ' + informal + ' incomplete' : '') +
        ' · ' + candidateIds.length + ' candidate' + (candidateIds.length === 1 ? '' : 's');
    } else if (candidateIds.length < election.candidateCount) {
      summary.textContent = 'Choose a candidate for every party first.';
    } else if (formal === 0 && ballots.length > 0) {
      summary.textContent = 'No formal votes yet. ' + informal + ' ballot' + (informal === 1 ? ' is' : 's are') + ' incomplete and will not count.';
    } else {
      summary.textContent = 'No formal votes yet.';
    }
    if (isCabinetElection(election) && election.countedAt && !election.countResult) {
      /* Converted government: no count to show, the ministry is
         the result. */
      countBtn.disabled = true;
      summary.textContent = election.formation
        ? 'Government formed. See the ministry on the results page.'
        : (election.winnerName || 'The ' + leaderElectLabel(election)) + ' is the ' +
          leaderElectLabel(election) + '. Now form the government.';
      var convertedArea = $('countResult');
      convertedArea.innerHTML = '';
      convertedArea.hidden = false;
      convertedArea.appendChild(buildMinistrySection(election, function () {
        renderElectionPage();
        renderMainPage();
      }));
      var convertedResultsBtn = document.createElement('button');
      convertedResultsBtn.type = 'button';
      convertedResultsBtn.className = 'btn btn-primary count-results-btn';
      convertedResultsBtn.textContent = 'See the MNN results';
      convertedResultsBtn.addEventListener('click', function () { showResultsPage(election.id, 'election'); });
      convertedArea.appendChild(convertedResultsBtn);
      return;
    }
    if (election.countResult) {
      showCountResult(election);
      if (election.resultStale) {
        var staleNote = document.createElement('p');
        staleNote.className = 'stale-result-note';
        staleNote.textContent = 'Votes changed since this result was counted. Regenerate the votes from the election page to run it again.';
        var area = $('countResult');
        area.insertBefore(staleNote, area.firstChild);
      }
    } else {
      $('countResult').hidden = true;
      $('countResult').innerHTML = '';
    }
    if (!ready) {
      $('countResult').hidden = true;
    }
  }

  function showCountResult(election) {
    var result = election.countResult;
    if (!result) return;
    var area = $('countResult');
    area.innerHTML = '';
    area.hidden = false;
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || '');
    var winnerCard = document.createElement('div');
    winnerCard.className = 'count-winner-card';
    winnerCard.appendChild(svgIcon('trophy', 'count-winner-icon'));
    var winnerCopy = document.createElement('div');
    winnerCopy.className = 'count-winner-copy';
    var winnerKicker = document.createElement('p');
    winnerKicker.className = 'count-winner-kicker';
    winnerKicker.textContent = 'Election complete';
    winnerCopy.appendChild(winnerKicker);
    var w = document.createElement('p');
    w.className = 'count-winner';
    w.textContent = isCabinetElection(election) && !election.formation
      ? winnerName + ' elected ' + (election.winnerTitle || 'President')
      : winnerName + ' wins';
    winnerCopy.appendChild(w);
    var d = document.createElement('p');
    d.className = 'count-detail';
    var cast = (Number(result.formal) || 0) + (Number(result.informal) || 0);
    d.textContent = election.winnerTitle + ' of ' + election.name + ' · ' + result.formal + ' votes' + (result.informal > 0 ? ' · ' + result.informal + ' informal votes' : '') +
      ' · ' + cast + ' of ' + electorateSizeFor(election, cast) + ' ballots cast';
    winnerCopy.appendChild(d);
    winnerCard.appendChild(winnerCopy);
    area.appendChild(winnerCard);
    (result.notes || []).forEach(function (note) {
      var n = document.createElement('p');
      n.className = 'count-result-note';
      n.textContent = note;
      area.appendChild(n);
    });
    /* What this Mayor win vacated, read back from the tagged
       record so it still shows when the result is reopened. */
    var vacatedNote = '';
    (state.dissolvedGovernments || []).forEach(function (entry) {
      if (vacatedForElection(entry, election.id)) {
        vacatedNote = 'The government was dissolved because ' +
          winnerName + ' became ' + mayorDisplayTitle() + '.';
      }
    });
    (state.governmentRetirements || []).forEach(function (entry) {
      if (vacatedForElection(entry, election.id)) {
        vacatedNote = winnerName + ' left their cabinet portfolio ' +
          'on becoming ' + mayorDisplayTitle() +
          '. The portfolio is vacant.';
      }
    });
    if (vacatedNote) {
      var vacatedEl = document.createElement('p');
      vacatedEl.className = 'count-result-note';
      vacatedEl.textContent = vacatedNote;
      area.appendChild(vacatedEl);
    }
    var roundsTitle = document.createElement('h4');
    roundsTitle.className = 'count-rounds-title';
    roundsTitle.textContent = 'Round-by-round count';
    area.appendChild(roundsTitle);
    var roundsWrap = document.createElement('div');
    roundsWrap.className = 'count-rounds';
    result.rounds.forEach(function (round) {
      var roundCard = document.createElement('section');
      roundCard.className = 'count-round';
      var roundHeader = document.createElement('div');
      roundHeader.className = 'count-round-header';
      var roundLabel = document.createElement('h5');
      roundLabel.className = 'count-round-label';
      roundLabel.textContent = 'Round ' + round.round;
      roundHeader.appendChild(roundLabel);
      if (round.eliminated) {
        var eliminated = document.createElement('span');
        eliminated.className = 'count-eliminated';
        eliminated.textContent = (candidateNameForElection(
          election, round.eliminated) || 'Candidate') + ' eliminated';
        roundHeader.appendChild(eliminated);
      }
      if (round.majority) {
        var majorityTag = document.createElement('span');
        majorityTag.className = 'count-majority';
        majorityTag.textContent = 'Majority';
        roundHeader.appendChild(majorityTag);
      }
      roundCard.appendChild(roundHeader);
      var voteRows = document.createElement('div');
      voteRows.className = 'count-round-votes';
      round.remaining.forEach(function (id) {
        var cand = islanderById(id);
        var voteRow = document.createElement('div');
        voteRow.className = 'count-round-vote';
        var candidateName = document.createElement('span');
        candidateName.className = 'count-round-candidate';
        candidateName.textContent = cand ? cand.name
          : (recordedCandidateName(election, id) || id);
        var candidateVotes = document.createElement('span');
        candidateVotes.className = 'count-round-vote-total';
        candidateVotes.textContent = String(round.counts[id] || 0);
        voteRow.appendChild(candidateName);
        voteRow.appendChild(candidateVotes);
        voteRows.appendChild(voteRow);
      });
      roundCard.appendChild(voteRows);
      roundsWrap.appendChild(roundCard);
    });
    area.appendChild(roundsWrap);
    if (isCabinetElection(election)) {
      area.appendChild(buildMinistrySection(election, function () {
        renderElectionPage();
        renderMainPage();
      }));
    }
    /* Once the results are in, a card-wide button leads to the MNN
       results page for this election. */
    var resultsBtn = document.createElement('button');
    resultsBtn.type = 'button';
    resultsBtn.className = 'btn btn-primary count-results-btn';
    resultsBtn.textContent = 'See the MNN results';
    resultsBtn.addEventListener('click', function () { showResultsPage(election.id, 'election'); });
    area.appendChild(resultsBtn);
  }

  function startCount(confirmedVacate) {
    var election = getEditingElection();
    if (!election || electionIsCounted(election)) return;
    var candidateIds = getCandidateIds(election);
    if (candidateIds.length !== election.candidateCount) return;
    /* A Mayor win by the President or a minister vacates their
       government role the moment the count lands. Ask first,
       naming every candidate that could apply to, so the timed
       reveal still does not give away the winner. A final-two
       tie choice passes confirmedVacate, because the tie area
       already states the same consequence beside each choice. */
    var conflicts = confirmedVacate ? [] : mayoralCountConflicts(election);
    if (conflicts.length) {
      var area = $('countResult');
      area.innerHTML = '';
      area.hidden = false;
      area.appendChild(confirmBlock(
        conflicts.map(function (conflict) { return conflict.text; })
          .join(' ') + ' Run the election?',
        'Run the election',
        function () { startCount(true); },
        function () { renderCountArea(); }));
      return;
    }
    var ballots = electionBallots(election);
    var result = countPreferential(ballots, candidateIds, election.tieBreaks,
      lotCountOptions(ballots, candidateIds));
    if (result.status === 'no-ballots') return;
    /* A winner and a final-two tie both go through the timed
       reveal: lot elimination rounds show in order, and a tie
       reveal ends on the tie decision rather than a winner. */
    $('tieBreakArea').hidden = true;
    startCountReveal({
      kind: 'office',
      election: election,
      result: result,
      steps: result.rounds.map(function (round) {
        return { round: round };
      }),
      duration: result.status === 'tie'
        ? Math.max(8000, Math.min(60000, result.rounds.length * 4000))
        : countDurationMs(result)
    });
  }

  /* The timed count reveal, shared by single-office and President
     and government counts. Steps are rounds in order. The timer
     reveals one step at a time and cannot
     skip ahead; Skip to the result finishes the reveal at once,
     landing on the stored result or, for a final-two tie, the tie
     decision. Nothing is committed before the reveal ends. */
  function startCountReveal(reveal) {
    var stepCount = Math.max(1, reveal.steps.length);
    var roundInterval = Math.max(700, reveal.duration / stepCount);
    var duration = Math.max(reveal.duration, roundInterval * stepCount);
    var startedAt = Date.now();
    countState = {
      kind: reveal.kind,
      election: reveal.election,
      result: reveal.result || null,
      outcome: reveal.outcome || null,
      steps: reveal.steps,
      start: startedAt,
      endAt: startedAt + duration,
      roundInterval: roundInterval,
      nextRoundAt: startedAt,
      shownRound: -1
    };
    $('countResult').hidden = true;
    $('countResult').innerHTML = '';
    $('countArea').hidden = false;
    $('countBtn').disabled = true;
    $('countStatus').textContent = 'Revealing the count';
    $('countLiveRound').innerHTML = '';
    $('countProgressFill').style.width = '0%';
    $('countProgress').setAttribute('aria-valuenow', '0');
    $('countTimer').textContent = '';
    if (countTimerId) clearInterval(countTimerId);
    countTimerId = setInterval(tickCount, 100);
    tickCount();
  }

  /* A final-two tie first preferences could not break. Elimination
     ties were decided by lot during the count, so this is the only
     tie the user picks: the winner, recorded, then the count runs
     again and lands on the same lot eliminations. */
  function showTieBreak(election, result) {
    var tie = result.tie;
    if (!tie) return;
    $('countArea').hidden = true;
    $('countResult').hidden = true;
    $('countBtn').disabled = false;
    var area = $('tieBreakArea');
    area.hidden = false;
    var votes = tie.counts[tie.candidates[0]];
    var tieConflicts = isMayoralElection(election)
      ? tie.candidates.map(function (id) {
          var cand = islanderById(id);
          return mayorWinConsequence(id, cand ? cand.name : '');
        }).filter(Boolean)
      : [];
    $('tieBreakText').textContent =
      'Tied at ' + votes + ' votes each in the final round. Choose the winner. Ties are broken by first preferences, then elimination ties are decided by lot. You only choose when the final two are tied.' +
      (tieConflicts.length ? ' ' + tieConflicts.join(' ') : '');
    var options = $('tieBreakOptions');
    options.innerHTML = '';
    tie.candidates.forEach(function (id) {
      var cand = islanderById(id);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary';
      btn.textContent = (cand ? cand.name
        : (recordedCandidateName(election, id) || id)) + ' wins';
      btn.addEventListener('click', function () {
        if (!election.tieBreaks) election.tieBreaks = {};
        election.tieBreaks[String(tie.round)] = { winner: id };
        save();
        area.hidden = true;
        startCount(true);
      });
      options.appendChild(btn);
    });
  }

  function renderCountRound(round, election) {
    var chart = document.createElement('div');
    chart.className = 'count-live-bars';
    chart.setAttribute('role', 'group');
    chart.setAttribute('aria-label', 'Round ' + round.round + ' vote totals');
    round.remaining.slice().sort(function (a, b) {
      return (round.counts[b] || 0) - (round.counts[a] || 0);
    }).forEach(function (id) {
      var candidate = islanderById(id);
      var party = election.parties.filter(function (slot) { return slot.leaderId === id; })[0];
      var partyName = slotPartyDisplayName(party,
          candidate ? candidate.name :
            (party && party.candidateName ? party.candidateName : ''));
      var votes = round.counts[id] || 0;
      var percentage = round.total ? Math.round((votes / round.total) * 100) : 0;
      var row = document.createElement('div');
      row.className = 'count-live-row';

      var label = document.createElement('span');
      label.className = 'count-live-label';
      var labelName = document.createElement('span');
      labelName.className = 'count-live-name';
      labelName.textContent = candidate ? candidate.name
        : (party && party.candidateName ? party.candidateName : id);
      label.appendChild(labelName);
      var labelParty = document.createElement('span');
      labelParty.className = 'count-live-party';
      labelParty.textContent = partyName;
      label.appendChild(labelParty);

      var total = document.createElement('span');
      total.className = 'count-live-total';
      total.textContent = votes + ' vote' + (votes === 1 ? '' : 's') + ' \u00b7 ' + percentage + '%';

      var track = document.createElement('span');
      track.className = 'count-live-track';
      track.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('span');
      fill.className = 'count-live-fill';
      fill.style.width = percentage + '%';
      setChartColourVars(fill, partyColour(party));
      track.appendChild(fill);

      row.appendChild(label);
      row.appendChild(total);
      row.appendChild(track);
      chart.appendChild(row);
    });
    return chart;
  }

  function tickCount() {
    if (!countState) return;
    var now = Date.now();
    var stepCount = countState.steps.length;
    var elapsed = now - countState.start;
    // Reveal one round at a time so delayed timer ticks cannot skip ahead.
    if (countState.shownRound < stepCount - 1 && now >= countState.nextRoundAt) {
      countState.shownRound += 1;
      var step = countState.steps[countState.shownRound];
      var round = step.round;
      var chart = $('countLiveRound');
      chart.innerHTML = '';
      if (countState.kind === 'office' && stepCount === 1 &&
          round.remaining.length === 2) {
        $('countStatus').textContent = 'Revealing first preferences\u2026';
      } else {
        var majoritySeen = countState.steps.slice(0, countState.shownRound)
          .some(function (earlier) { return !!earlier.round.majority; });
        $('countStatus').textContent = 'Round ' + round.round + ' vote totals' +
          (round.majority
            ? ' \u00b7 Majority reached, distributing preferences for two-candidate preferred'
            : (majoritySeen
              ? ' \u00b7 Two-candidate-preferred distribution'
              : ''));
        chart.appendChild(renderCountRound(round, countState.election));
      }
      countState.nextRoundAt = now + countState.roundInterval;
    }
    var effectiveDuration = countState.endAt - countState.start;
    var progress = Math.min(elapsed / effectiveDuration, 1);
    $('countProgressFill').style.width = Math.round(progress * 100) + '%';
    $('countProgress').setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    var remainingSeconds = Math.max(0, Math.ceil((countState.endAt - now) / 1000));
    var minutes = Math.floor(remainingSeconds / 60);
    var seconds = remainingSeconds % 60;
    $('countTimer').textContent = minutes + ':' + (seconds < 10 ? '0' : '') + seconds + ' remaining';
    if (now >= countState.endAt && countState.shownRound >= stepCount - 1) finishCount();
  }

  function finishCount() {
    if (countTimerId) { clearInterval(countTimerId); countTimerId = null; }
    if (!countState) return;
    var election = countState.election;
    var result = countState.result;
    countState = null;
    $('countArea').hidden = true;
    $('countBtn').disabled = false;
    if (result.status === 'tie') {
      showTieBreak(election, result);
      return;
    }
    var winner = islanderById(result.winner);
    var presidentBefore = sittingPresidentId();
    var countedAt = Date.now();
    syncStateStore().tallyElection(election.id, result, countedAt, {
      winnerId: result.winner,
      winnerName: winner ? winner.name : (election.winnerName || ''),
      resultStale: false
    });
    snapshotCountedCandidateNames(election);
    lockElectorateSnapshotForCount(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0),
      election.countedAt);
    syncStateStore().openElection(election.id);
    /* A President-elect does not displace the sitting government:
       only forming the new government does. A Mayor winner who
       holds a government role vacates that role now, dissolving
       the government if they are its President. */
    if (!isCabinetElection(election)) rebuildOfficeIfEnded(election);
    applyDualOfficeRuleAfterMayoralWin(election);
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    renderElectionPage();
    renderMainPage();
  }

  $('skipCountBtn').addEventListener('click', function () { finishCount(); });
  $('countBtn').addEventListener('click', function () {
    startCount();
  });
  $('shareLineupBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (!hasCompleteCandidateLineup(election)) {
      setDataStatus('Select each candidate before sharing the lineup.', true);
      return;
    }
    try {
      shareSvgImage(
        createLineupShareSvg(election),
        1200,
        lineupShareHeight(election),
        safeShareFileName(election.name) + '-candidate-lineup.png',
        'The race is on: ' + election.name,
        'The candidates are set for ' + election.name + ' on ' + (state.islandName || 'the island') + '. Who will win?'
      );
    } catch (error) {
      console.error(error);
      setDataStatus('Could not prepare the candidate lineup image.', true);
    }
  });

  $('electionBack').addEventListener('click', function () { showMainPage(); });

  /* Delete this election, from the button at the bottom of its page. */
  function deleteElection(id) {
    var presidentBefore = sittingPresidentId();
    var transferIds = [];
    (state.transfers || []).forEach(function (transfer) {
      if (transfer.electionId === id) transferIds.push(transfer.id);
    });
    state.transfers = (state.transfers || []).filter(function (transfer) { return transfer.electionId !== id; });
    state.retirements = (state.retirements || []).filter(function (entry) {
      if (entry.termId === 'election:' + id) return false;
      if (typeof entry.termId === 'string' && entry.termId.indexOf('transfer:') === 0 &&
          transferIds.indexOf(entry.termId.slice('transfer:'.length)) !== -1) return false;
      return true;
    });
    Object.keys(state.officialNotes || {}).forEach(function (key) {
      if (key === 'election:' + id) delete state.officialNotes[key];
      if (key.indexOf('transfer:') === 0 && transferIds.indexOf(key.slice('transfer:'.length)) !== -1) delete state.officialNotes[key];
    });
    /* A government election takes its government, its history
       entries and its lifecycle records with it. */
    purgeGovernmentLifecycle(id);
    state.elections = state.elections.filter(function (e) { return e.id !== id; });
    if (state.activeElectionId === id) {
      var remaining = state.elections.slice().sort(function (x, y) { return (y.createdAt || 0) - (x.createdAt || 0); });
      state.activeElectionId = remaining.length > 0 ? remaining[0].id : null;
    }
    /* Deleting the election that vacated another office puts
       that office back only while nothing has replaced it. */
    restoreVacatedOfficesForElection(id);
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
  }
  $('deleteElectionBtn').addEventListener('click', function () {
    var election = getEditingElection();
    var confirmText = $('deleteElectionConfirm').querySelector('p');
    if (confirmText && election) {
      confirmText.textContent = 'Delete this election? This cannot be undone.' +
        vacatedRestorationNote(election.id);
    }
    $('deleteElectionConfirm').hidden = false;
    $('deleteElectionBtn').hidden = true;
  });
  $('deleteElectionCancelBtn').addEventListener('click', function () {
    $('deleteElectionConfirm').hidden = true;
    $('deleteElectionBtn').hidden = false;
  });
  $('deleteElectionConfirmBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (election) deleteElection(election.id);
    $('deleteElectionConfirm').hidden = true;
    $('deleteElectionBtn').hidden = false;
    showMainPage();
  });

  /* The election name is editable here, so an election can be
     renamed after it was created. */
  $('electionNameInput').addEventListener('change', function () {
    var election = getEditingElection();
    if (!election) return;
    if (electionIsCounted(election)) { $('electionNameInput').value = election.name; return; }
    var name = $('electionNameInput').value.trim();
    if (!name) {
      $('electionNameInput').value = election.name;
      return;
    }
    election.name = name;
    $('electionPageTitle').textContent = name;
    save();
  });

  /* Any title can be used for a race: retiring an occupier never
     blocks the title. The cabinet hint follows the typed title
     so it never calls a Premier or Prime Minister President. */
  $('raceTypeInput').addEventListener('input', function () {
    var election = getEditingElection();
    if (!election || !isCabinetElection(election)) return;
    var title = $('raceTypeInput').value.trim() || 'President';
    $('raceTypeHint').textContent = 'The winner becomes the ' + title +
      ' of ' + islandDisplayName() +
      ', then forms a government and chooses a cabinet.';
  });
  $('raceTypeInput').addEventListener('change', function () {
    var election = getEditingElection();
    if (!election) return;
    if (electionIsCounted(election)) { $('raceTypeInput').value = election.winnerTitle || ''; return; }
    var title = $('raceTypeInput').value.trim();
    election.winnerTitle = title ||
      (isCabinetElection(election) ? 'President' : 'Mayor');
    $('raceTypeInput').value = election.winnerTitle;
    /* The winner title decides which party policy and which
       party candidate this election uses. Retitling to Mayor
       switches default candidates to Deputy Leaders and slots
       to Mayoral Policy; retitling away switches both back to
       Leaders and Presidential Policy. An explicit candidate
       stays chosen. The live sync also rebuilds or remaps
       ballots for any default candidate who changed. */
    (election.parties || []).forEach(function (slot) {
      refreshSlotPolicy(slot, election);
    });
    syncElectionFromManagedParties(election);
    save();
    renderParties();
  });

  $('addCandidateSlotBtn').addEventListener('click', function () {
    addCandidateSlot();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="voteMode"]'), function (radio) {
    radio.addEventListener('change', function () {
      var election = getEditingElection();
      if (!election) return;
      if (electionIsCounted(election)) {
        renderVoteMode();
        return;
      }
      /* Manual to Generate replaces hand-made rankings, so it
         asks first, exactly like Generate draft votes. The
         radio reverts to Manual until the user confirms. */
      if (radio.value === 'auto' && election.voteMode === 'manual' &&
          Object.keys(election.votes || {}).length > 0) {
        pendingElectionGenerateSwitch = true;
        renderVoteMode();
        $('generateDraftConfirm').hidden = false;
        focusWithoutScroll($('generateDraftCancelBtn'));
        return;
      }
      election.voteMode = radio.value;
      /* Switching to Generate replaces the votes, so any stored
         result no longer matches them. Tie-break choices belong
         to the old votes either way. */
      if (election.voteMode === 'auto') {
        setElectionVotes(election, generateVotes(election), 'generated');
        if (isCabinetElection(election)) clearGovernmentResult(election);
        election.countResult = null;
        election.countedAt = null;
        election.winnerName = null;
        election.winnerId = null;
        election.resultStale = false;
        restoreVacatedOfficesForElection(election.id);
      }
      election.tieBreaks = {};
      if (election.voteMode === 'manual' && Object.keys(election.votes).length === 0) {
        setElectionVotes(election, generateVotes(election), 'manual');
      }
      save();
      renderVoteMode();
      renderCountArea();
    });
  });

  /* Generating draft votes replaces hand-made rankings, so it
     asks first. The count is cleared with the votes. */
  $('generateDraftVotesBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (!election) return;
    pendingElectionGenerateSwitch = false;
    $('generateDraftConfirm').hidden = false;
  });
  $('generateDraftCancelBtn').addEventListener('click', function () {
    var wasSwitch = pendingElectionGenerateSwitch;
    pendingElectionGenerateSwitch = false;
    $('generateDraftConfirm').hidden = true;
    if (wasSwitch) {
      var manualRadio = document.querySelector(
        'input[name="voteMode"][value="manual"]');
      if (manualRadio) focusWithoutScroll(manualRadio);
    }
  });
  $('generateDraftConfirmBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (!election) return;
    pendingElectionGenerateSwitch = false;
    $('generateDraftConfirm').hidden = true;
    var wasCounted = electionIsCounted(election);
    var presidentBefore = sittingPresidentId();
    election.voteMode = 'auto';
    setElectionVotes(election, generateVotes(election), 'generated');
    if (isCabinetElection(election)) clearGovernmentResult(election);
    election.countResult = null;
    election.countedAt = null;
    election.winnerName = null;
    election.winnerId = null;
    election.resultStale = false;
    election.tieBreaks = {};
    /* Regenerating the election that vacated another office puts
       that office back only while nothing has replaced it, so a
       recount can reverse the vacating without rewriting a
       successor government, minister or Mayor. */
    restoreVacatedOfficesForElection(election.id);
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    $('tieBreakArea').hidden = true;
    save();
    if (wasCounted) {
      renderElectionPage();
      renderMainPage();
    } else {
      renderVoteMode();
      renderCountArea();
    }
  });

  /* ---------- Onboarding: islanders ---------- */

