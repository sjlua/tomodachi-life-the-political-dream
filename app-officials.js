/* The Political Dream: Manage officials, government actions, vote generation, live party sync.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['officials'] = 181;
  function rebuildOfficeIfEnded(election) {
    if (!election || election.kind !== 'office') return;
    var key = titleKeyOf(election.winnerTitle);
    if (!isOfficeEnded(key)) return;
    state.endedOffices = (state.endedOffices || []).filter(function (entry) { return entry.titleKey !== key; });
  }

  /* ---------- President, cabinet and Mayor: one person, one side ----------

     The Mayor is the elected local office beside the island-wide
     President and government, so nobody holds the Mayor office and
     a government role at the same time. Standing for the other
     side is always allowed; winning or taking the new role is what
     vacates the old one:

     - The sitting President (whatever the government leader title
       is) wins, is appointed to, or is transferred the Mayor
       office: the whole government is dissolved at that moment,
       using the existing dissolution record, so History marks it
       Dissolved and every cabinet term ends with it. It is not
       Lost (no successor government election beat it) and not
       Replaced (that label is only the neutral fallback for
       records that cannot show their timing).
     - A cabinet minister takes the Mayor office the same ways:
       they retire from their portfolio, which stays vacant until
       a replacement is appointed. The government carries on.
     - The sitting Mayor becomes President or a minister, by
       forming a government after winning a President and
       government election, by being chosen in that cabinet, or by
       a later appointment or transfer in Manage officials: the
       mayoralty is retired at that moment and stays vacant until
       the next Mayor election or appointment. Winning the
       presidential count alone changes nothing, because a
       President-elect does not displace the sitting government
       until formation, and the same moment is when they actually
       take the new role. A President-elect who then wins the
       mayoralty is simply Mayor until formation, which vacates it.
     - East Mayor, West Mayor and every other single office are
       distinct offices, so holding one beside the presidency, a
       portfolio or the Mayor office is allowed, as before. The
       rule keys on the Mayor office identity (its original winner
       title), so renaming the Mayor office display name does not
       escape it, and renaming another office to display as Mayor
       does not bring it under the rule.
     - A save from before this rule where one person already holds
       both sides is left exactly as recorded on load. Nothing is
       dissolved or retired retroactively, because the date it
       should have happened cannot be known; the next win,
       appointment, transfer or formation involving that person
       applies the rule from then on.

     Each vacating record carries a vacatedFor tag naming the
     election that caused it, so regenerating or deleting that
     election can put things back when nothing has moved on since:
     a dissolved government returns only while it is still the
     latest government and its President is not Mayor again, a
     retired portfolio returns only while it is still vacant in
     the sitting government, and a retired mayoralty returns only
     while that same term is still the latest Mayor term with
     nobody in it. Once a successor government has formed, a
     replacement minister or Mayor has taken over, or the person
     holds the other side again, the record stays and History
     keeps the ending as recorded. Nothing is ever restored by
     deleting a later record. */
  var MAYOR_TITLE_KEY = 'mayor';

  function mayorOfficeRecord() {
    var found = null;
    officesFor().forEach(function (office) {
      if (office.titleKey === MAYOR_TITLE_KEY) found = office;
    });
    return found;
  }

  function currentMayorHolder() {
    if (isOfficeEnded(MAYOR_TITLE_KEY)) return null;
    return currentLeaderForTitle(MAYOR_TITLE_KEY);
  }

  function mayorDisplayTitle() {
    var office = mayorOfficeRecord();
    return office ? office.displayTitle : 'Mayor';
  }

  /* The government role one person currently holds, if any: the
     presidency first, then a portfolio. Only the sitting
     government counts; a role in an ended government, or being
     President-elect of an unformed one, is not a current role. */
  function governmentRoleOf(personId) {
    if (!personId) return null;
    var government = currentGovernment();
    if (!government) return null;
    if (government.president.holder &&
        government.president.holder.holderId === personId) {
      return { kind: 'president', government: government,
        holder: government.president.holder, entry: null };
    }
    var found = null;
    government.cabinet.forEach(function (entry) {
      if (!found && entry.holder && entry.holder.holderId === personId) {
        found = { kind: 'portfolio', government: government,
          holder: entry.holder, entry: entry };
      }
    });
    return found;
  }

  /* Plain words for what taking the Mayor office would do to the
     government role this person holds, or '' when they hold none.
     Used before a count (for each candidate who could trigger it,
     without giving away the winner), and before an appointment or
     transfer of the Mayor office. */
  function mayorWinConsequence(personId, personName) {
    var role = governmentRoleOf(personId);
    if (!role) return '';
    var name = personName || role.holder.holderName;
    if (role.kind === 'president') {
      return name + ' is the current ' + role.government.leaderTitle +
        '. If ' + name + ' becomes ' + mayorDisplayTitle() +
        ', the government will be dissolved and every minister ' +
        'will leave office.';
    }
    return name + ' currently holds the ' + role.entry.displayTitle +
      ' portfolio. If ' + name + ' becomes ' + mayorDisplayTitle() +
      ', ' + name + ' will leave that portfolio and it will be vacant.';
  }

  /* Vacate the government role of someone who has just taken the
     Mayor office. Returns what happened, or null. */
  function vacateGovernmentRoleForMayor(personId, at, cause) {
    var role = governmentRoleOf(personId);
    if (!role) return null;
    var government = role.government;
    if (role.kind === 'president') {
      if (!Array.isArray(state.dissolvedGovernments)) {
        state.dissolvedGovernments = [];
      }
      var already = state.dissolvedGovernments.some(function (entry) {
        return entry.electionId === government.electionId;
      });
      if (already) return null;
      state.dissolvedGovernments.push({
        id: uid('gd'),
        electionId: government.electionId,
        formedAt: government.formedAt,
        dissolvedAt: at,
        presidentId: role.holder.holderId,
        presidentName: role.holder.holderName,
        vacatedFor: cause
      });
      return { type: 'dissolved', government: government };
    }
    if (!Array.isArray(state.governmentRetirements)) {
      state.governmentRetirements = [];
    }
    state.governmentRetirements.push({
      id: uid('gr'),
      electionId: government.electionId,
      formedAt: government.formedAt,
      role: 'portfolio',
      portfolioId: role.entry.portfolioId,
      termId: role.holder.termId,
      holderId: role.holder.holderId,
      holderName: role.holder.holderName,
      partyKey: role.holder.partyKey,
      retiredAt: at,
      vacatedFor: cause
    });
    return { type: 'portfolio-retired', government: government,
      entry: role.entry };
  }

  /* Vacate the mayoralty of someone who has just taken a
     government role. Returns the retirement, or null when they
     are not the sitting Mayor. */
  function vacateMayorForGovernmentRole(personId, at, cause) {
    var holder = currentMayorHolder();
    if (!holder || holder.winnerId !== personId) return null;
    if (retirementFor(holder.termId)) return null;
    var office = mayorOfficeRecord();
    if (!Array.isArray(state.retirements)) state.retirements = [];
    var record = {
      termId: holder.termId,
      title: office ? office.title : 'Mayor',
      titleKey: MAYOR_TITLE_KEY,
      holderId: holder.winnerId || '',
      holderName: holder.winnerName || '',
      retiredAt: at,
      vacatedFor: cause
    };
    state.retirements.push(record);
    return record;
  }

  /* After a Mayor election is counted: the winner cannot keep a
     government role as well. Other single offices, including
     East Mayor and West Mayor, never trigger this. */
  function applyDualOfficeRuleAfterMayoralWin(election) {
    if (!isMayoralElection(election) || !election.winnerId) return null;
    return vacateGovernmentRoleForMayor(election.winnerId,
      election.countedAt || Date.now(),
      { kind: 'mayor-election', electionId: election.id });
  }

  /* After a government is formed: the President and every chosen
     minister cannot keep the mayoralty as well. Only the sitting
     Mayor is affected, so at most one retirement is written. */
  function applyDualOfficeRuleAfterFormation(election) {
    if (!election.formation) return null;
    var at = election.formation.formedAt || Date.now();
    var cause = { kind: 'government-formation', electionId: election.id };
    var people = [election.formation.presidentId];
    (election.formation.cabinet || []).forEach(function (entry) {
      people.push(entry.ministerId);
    });
    var vacated = null;
    people.forEach(function (personId) {
      if (!vacated && personId) {
        vacated = vacateMayorForGovernmentRole(personId, at, cause);
      }
    });
    return vacated;
  }

  /* Candidates in an uncounted Mayor election whose win would
     vacate a government role, with the words to warn with. The
     count asks first with these, naming every candidate it could
     apply to, so the reveal is not spoiled. */
  function mayoralCountConflicts(election) {
    if (!isMayoralElection(election)) return [];
    var conflicts = [];
    getCandidateIds(election).forEach(function (personId) {
      var person = islanderById(personId);
      var text = mayorWinConsequence(personId,
        person ? person.name : '');
      if (text) conflicts.push({ personId: personId, text: text });
    });
    return conflicts;
  }

  /* Whether forming this draft government would vacate the
     mayoralty, and the words to warn with. */
  function formationMayorConflict(election, draft) {
    var holder = currentMayorHolder();
    if (!holder) return null;
    var role = '';
    if (election.winnerId === holder.winnerId) {
      role = leaderTitleOf(election);
    } else {
      (draft.cabinet || []).forEach(function (entry) {
        if (entry.ministerId === holder.winnerId) {
          role = entry.title && entry.title.trim()
            ? entry.title.trim() : 'a minister';
        }
      });
    }
    if (!role) return null;
    return {
      holder: holder,
      text: holder.winnerName + ' is the current ' +
        mayorDisplayTitle() + '. Forming this government makes ' +
        holder.winnerName + ' ' +
        (role === 'a minister' ? 'a minister' : 'the ' + role) +
        ', so the ' + mayorDisplayTitle() +
        ' office will be vacated and stay vacant until the next ' +
        mayorDisplayTitle() + ' election or appointment.'
    };
  }

  /* What giving a government role to this person would vacate,
     when they are the sitting Mayor. roleLabel is the presidency
     title or portfolio name they would take. */
  function governmentRoleMayorConflict(personId, personName, roleLabel) {
    var holder = currentMayorHolder();
    if (!holder || holder.winnerId !== personId) return '';
    var name = personName || holder.winnerName;
    return name + ' is the current ' + mayorDisplayTitle() +
      '. Taking ' + roleLabel + ' will vacate the ' +
      mayorDisplayTitle() + ' office, which will stay vacant ' +
      'until the next ' + mayorDisplayTitle() +
      ' election or appointment.';
  }

  function vacatedForElection(record, electionId) {
    return !!(record && record.vacatedFor &&
      record.vacatedFor.electionId === electionId);
  }

  function hasVacatedRecordsForElection(electionId) {
    return (state.dissolvedGovernments || []).some(function (entry) {
        return vacatedForElection(entry, electionId);
      }) ||
      (state.governmentRetirements || []).some(function (entry) {
        return vacatedForElection(entry, electionId);
      }) ||
      (state.retirements || []).some(function (entry) {
        return vacatedForElection(entry, electionId);
      });
  }

  /* The honest line for regenerate and delete confirmations when
     this election vacated another office. */
  function vacatedRestorationNote(electionId) {
    if (!hasVacatedRecordsForElection(electionId)) return '';
    return ' This election vacated another office. That office ' +
      'will be restored only if it is still vacant and has not ' +
      'been filled or replaced since; otherwise the vacancy stays.';
  }

  /* Put back what one election vacated, after that election has
     been regenerated (result cleared) or deleted. Each record is
     removed only while restoring it cannot create a dual holder
     or overwrite a successor, as set out above. Returns short
     descriptions of what was restored. */
  function restoreVacatedOfficesForElection(electionId) {
    var restored = [];
    /* A government dissolved because its President became Mayor. */
    (state.dissolvedGovernments || []).slice().forEach(function (entry) {
      if (!vacatedForElection(entry, electionId) ||
          entry.vacatedFor.kind !== 'mayor-election') return;
      var history = buildGovernmentHistory();
      var latest = history[0] || null;
      if (!latest || latest.electionId !== entry.electionId ||
          latest.endReason !== 'dissolved') return;
      var mayor = currentMayorHolder();
      if (mayor && mayor.winnerId === entry.presidentId) return;
      state.dissolvedGovernments = state.dissolvedGovernments
        .filter(function (other) { return other !== entry; });
      restored.push('government');
    });
    /* A portfolio retired because its minister became Mayor. */
    (state.governmentRetirements || []).slice().forEach(function (entry) {
      if (!vacatedForElection(entry, electionId) ||
          entry.vacatedFor.kind !== 'mayor-election') return;
      var government = currentGovernment();
      if (!government || government.electionId !== entry.electionId) return;
      var portfolio = null;
      government.cabinet.forEach(function (item) {
        if (item.portfolioId === entry.portfolioId) portfolio = item;
      });
      if (!portfolio || portfolio.holder) return;
      if (!portfolio.lastHolder ||
          portfolio.lastHolder.termId !== entry.termId) return;
      var mayor = currentMayorHolder();
      if (mayor && mayor.winnerId === entry.holderId) return;
      if (governmentRoleOf(entry.holderId)) return;
      state.governmentRetirements = state.governmentRetirements
        .filter(function (other) { return other !== entry; });
      restored.push('portfolio');
    });
    /* A mayoralty retired because its holder joined the
       government this election formed, at formation or by a
       later appointment or transfer into it. */
    (state.retirements || []).slice().forEach(function (entry) {
      if (!vacatedForElection(entry, electionId) ||
          ['government-formation', 'government-appointment',
            'government-transfer'].indexOf(entry.vacatedFor.kind) === -1) return;
      var lastHolder = currentHolderForTitle(MAYOR_TITLE_KEY);
      if (!lastHolder || lastHolder.termId !== entry.termId) return;
      if (currentMayorHolder()) return;
      if (governmentRoleOf(entry.holderId)) return;
      state.retirements = state.retirements
        .filter(function (other) { return other !== entry; });
      restored.push('mayoralty');
    });
    return restored;
  }

  /* Which office is waiting for a retire confirmation on the Manage
     officials page. Only one confirmation is shown at a time. */
  var pendingRetireTitleKey = null;

  /* Which office is waiting to be renamed on the Manage officials
     page. Only one rename form is shown at a time. */
  var pendingRenameTitleKey = null;
  /* Unsaved text typed into the office rename form, keyed by title,
     so rebuilding the officials list for another control does not
     wipe it. Cleared when the rename is saved or cancelled. */
  var pendingRenameDraft = null;

  /* Which office is waiting for an End role confirmation on the
     Manage officials page. Only one confirmation is shown at a time. */
  var pendingEndRoleTitleKey = null;

  /* Which official (term) on the History page is having its note
     edited, and which office on the Manage officials page is having
     its position transferred. Only one editor is open at a time. */
  var pendingNoteTermId = null;
  /* Unsaved note text, keyed by term, so a History rerender or
     opening another note editor does not lose it. Cleared when
     the note is saved or its editor is cancelled. */
  var pendingNoteDraft = null;
  var pendingTransferTitleKey = null;
  var pendingTransferCandidateId = null;
  /* Set when a Mayor office transfer is waiting for the second,
     explicit confirmation that it will vacate the new Mayor's
     government role. */
  var pendingTransferConfirmVacate = false;

  /* Retire the occupier of an office (the person), not the office
     itself. The office is vacant until the next election for that
     title, and the title stays free for future elections. */
  function affiliationSnapshot(person) {
    var party = partyForIslander(person.id);
    if (party) {
      return { id: party.id, partyId: party.id, name: party.name,
        colour: partyColour(party), logoId: party.logoId,
        isIndependent: false, leaderId: person.id, memberIds: [person.id] };
    }
    return { id: '', partyId: '', name: independentDisplayName(person.name),
      colour: '#757575', logoId: 0, isIndependent: true,
      leaderId: person.id, memberIds: [person.id] };
  }
  var appointFormOpen = false;
  var appointFormTitle = '';
  var appointFormPersonId = '';
  /* Set when the appoint form is waiting for the second, explicit
     confirmation that appointing this person as Mayor will vacate
     their government role. Reset whenever title or person changes. */
  var appointConfirmVacate = false;
  /* What appointing this person to this title would vacate, when
     the title resolves to the Mayor office and they hold a
     government role. Any other title, including East Mayor,
     vacates nothing. */
  function appointMayorConflict(title, personId) {
    var requestedKey = String(title || '').trim().toLocaleLowerCase();
    if (!requestedKey || !personId) return '';
    var existing = officesFor().filter(function (office) {
      return office.titleKey === requestedKey ||
        office.displayTitle.toLocaleLowerCase() === requestedKey;
    })[0];
    var titleKey = existing ? existing.titleKey : requestedKey;
    if (titleKey !== MAYOR_TITLE_KEY) return '';
    if (existing && existing.holder) return '';
    var person = islanderById(personId);
    return mayorWinConsequence(personId, person ? person.name : '');
  }
  function appointOfficial(title, personId) {
    title = String(title || '').trim();
    var person = islanderById(personId);
    if (!title) return 'Give the position a title, for example Governor or Chief Justice.';
    if (!person) return 'Choose who to appoint.';
    var requestedKey = title.toLocaleLowerCase();
    var existing = officesFor().filter(function (office) {
      return office.titleKey === requestedKey ||
        office.displayTitle.toLocaleLowerCase() === requestedKey;
    })[0];
    var titleKey = existing ? existing.titleKey : requestedKey;
    if (existing) title = existing.title;
    if (existing && existing.holder) {
      return existing.displayTitle + ' already has a current holder, ' +
        existing.holder.winnerName + '. Retire them or transfer the role first.';
    }
    var presidentBefore = sittingPresidentId();
    var appointment = {
      id: uid('a'), title: title, titleKey: titleKey,
      personId: person.id, personName: person.name,
      party: affiliationSnapshot(person), appointedAt: Date.now()
    };
    state.appointments = state.appointments || [];
    state.appointments.push(appointment);
    /* Appointing the President or a minister as Mayor vacates
       their government role at the same moment. */
    if (titleKey === MAYOR_TITLE_KEY) {
      vacateGovernmentRoleForMayor(person.id, appointment.appointedAt,
        { kind: 'mayor-appointment', appointmentId: appointment.id });
      refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    }
    appointFormOpen = false;
    appointFormTitle = '';
    appointFormPersonId = '';
    appointConfirmVacate = false;
    save();
    return '';
  }

  function retireOccupier(titleKey) {
    var holder = currentLeaderForTitle(titleKey);
    if (!holder) return;
    var offices = listOffices();
    var office = null;
    for (var i = 0; i < offices.length; i++) {
      if (offices[i].titleKey === titleKey) { office = offices[i]; break; }
    }
    if (!office || retirementFor(holder.termId)) return;
    state.retirements.push({
      termId: holder.termId,
      title: office.title,
      titleKey: titleKey,
      holderId: holder.winnerId || '',
      holderName: holder.winnerName || '',
      retiredAt: Date.now()
    });
    pendingEndRoleTitleKey = null;
    pendingRetireTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* End a role permanently. The office card is deleted from the
     Manage officials page, but past history is not changed. The
     title stays free, and a new counted election for it rebuilds
     the office. There is no undo. The occupier is already retired
     (or never existed), so this does not touch retirements. */
  function endRole(titleKey) {
    var offices = listOffices();
    var office = null;
    for (var i = 0; i < offices.length; i++) {
      if (offices[i].titleKey === titleKey) { office = offices[i]; break; }
    }
    if (!office || isOfficeEnded(titleKey)) return;
    var lastHolder = currentHolderForTitle(titleKey);
    state.endedOffices.push({
      title: office.title,
      titleKey: titleKey,
      endedAt: Date.now(),
      lastHolderId: lastHolder ? (lastHolder.winnerId || '') : '',
      lastHolderName: lastHolder ? (lastHolder.winnerName || '') : '',
      lastTermId: lastHolder ? (lastHolder.termId || '') : ''
    });
    pendingEndRoleTitleKey = null;
    pendingRetireTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* Hand a position from its current holder to another member of the
     holder's party. The election record itself is not changed: the
     original winner stays the election winner. */
  function transferOffice(titleKey, toId) {
    var holder = currentLeaderForTitle(titleKey);
    var candidate = islanderById(toId);
    if (!holder || !candidate) return;
    if (holder.winnerId === toId) return;
    var offices = listOffices();
    var office = offices.filter(function (o) { return o.titleKey === titleKey; })[0];
    var presidentBefore = sittingPresidentId();
    var transfer = {
      id: uid('t'),
      title: holder.election ? holder.election.winnerTitle : (office ? office.title : titleKey),
      titleKey: titleKey,
      fromId: holder.winnerId,
      fromName: holder.winnerName,
      toId: candidate.id,
      toName: candidate.name,
      transferredAt: Date.now(),
      electionId: holder.election ? holder.election.id : '',
      appointmentId: holder.appointment ? holder.appointment.id : '',
      party: holder.appointed ? affiliationSnapshot(candidate) : null
    };
    state.transfers.push(transfer);
    /* Transferring the Mayor office to the President or a
       minister vacates their government role at the same moment.
       Transferring any other office vacates nothing. */
    if (titleKey === MAYOR_TITLE_KEY) {
      vacateGovernmentRoleForMayor(candidate.id, transfer.transferredAt,
        { kind: 'mayor-transfer', transferId: transfer.id });
      refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    }
    pendingEndRoleTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingTransferConfirmVacate = false;
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* Return focus to an office card's Rename button after the rename
     form closes. */
  function focusOfficeRenameButton(titleKey) {
    var rows = document.querySelectorAll('.leadership-office');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-title-key') !== titleKey) continue;
      var btn = rows[i].querySelector('.office-rename-btn');
      if (btn) focusWithoutScroll(btn);
      return;
    }
  }

  /* Rename an office's display name. The original title stays the
     office's identity: history, results and stored records keep it,
     and only the office's name going forward changes. Renaming back
     to the original clears the rename. */
  function saveOfficeRename(titleKey, rawValue, errorEl) {
    if (!state.officeRenames || typeof state.officeRenames !== 'object' || Array.isArray(state.officeRenames)) state.officeRenames = {};
    var value = String(rawValue == null ? '' : rawValue).trim();
    var offices = listOffices();
    var office = null;
    for (var i = 0; i < offices.length; i++) {
      if (offices[i].titleKey === titleKey) { office = offices[i]; break; }
    }
    if (!office) {
      pendingRenameTitleKey = null;
      renderOfficialsList();
      return;
    }
    if (!value) {
      errorEl.textContent = 'Give the office a name.';
      errorEl.hidden = false;
      return;
    }
    var lower = value.toLocaleLowerCase();
    if (lower === titleKey) {
      delete state.officeRenames[titleKey];
    } else {
      var clash = null;
      for (var j = 0; j < offices.length; j++) {
        if (offices[j].titleKey === titleKey) continue;
        if (offices[j].titleKey === lower || offices[j].displayTitle.toLocaleLowerCase() === lower) { clash = offices[j]; break; }
      }
      if (clash) {
        errorEl.textContent = 'There is already an office called ' + clash.displayTitle + '. Choose a different name.';
        errorEl.hidden = false;
        return;
      }
      state.officeRenames[titleKey] = value;
    }
    pendingRenameTitleKey = null;
    pendingRenameDraft = null;
    save();
    renderOfficialsPage();
    renderMainPage();
    focusOfficeRenameButton(titleKey);
  }

  /* The offices list on the Manage officials page: every office
     title, its status, its current holder (or Vacant), and Retire,
     End role or Transfer buttons. A retired occupier leaves the
     office vacant; the title stays free for a future election. */
  /* ---------- Manage government ----------
     The current government sits at the top of the Manage
     officials page, above the single offices. The President can
     be transferred within their party or retired; retiring the
     President leaves the role vacant until a member of a
     governing party is appointed, and the cabinet stays in
     place. A minister can be retired, leaving the portfolio
     vacant until a replacement is appointed, and a portfolio
     can be renamed. Dissolving ends the whole government early;
     forming a newer government replaces it. */

  /* Which government action is open on the Manage officials
     page: a transfer or appointment picker, a retire confirm,
     a portfolio rename or the dissolve confirm. Only one is
     open at a time. */
  var pendingGovAction = null;

  function joinNames(names) {
    if (names.length <= 1) return names.join('');
    if (names.length === 2) return names[0] + ' and ' + names[1];
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function governingPartyNames(government) {
    return government.governingParties.map(function (party) {
      return governingPartyDisplayName(government, party);
    });
  }

  function governmentSummaryText(government) {
    var names = governingPartyNames(government);
    var portfolios = government.cabinet.length;
    var text = joinNames(names) + (names.length === 1 ? ' forms' : ' form') +
      ' government with a cabinet of ' + portfolios +
      (portfolios === 1 ? ' portfolio.' : ' portfolios.');
    if (government.vacantPortfolios > 0) {
      text += ' ' + government.vacantPortfolios +
        (government.vacantPortfolios === 1 ? ' portfolio is' : ' portfolios are') +
        ' vacant.';
    }
    text += ' Formed ' + formatShortDate(government.formedAt) +
      ' from ' + government.electionName + '.';
    return text;
  }

  /* The party key a candidate would take a role for: the
     President's own party for a transfer, the governing party
     they belong to for a President appointment, and their own
     party (or Independent (Name)) for a minister appointment. */
  function governmentCandidatePartyKey(government, role, portfolioId, candidateId) {
    if (role === 'president' && government.president.holder) {
      return government.president.holder.partyKey;
    }
    if (role === 'portfolio') return ministerPartyKeyFor(candidateId);
    var found = '';
    government.governingPartyKeys.forEach(function (partyKey) {
      if (found) return;
      if (governmentPartyMemberIds(government, partyKey).indexOf(candidateId) !== -1) {
        found = partyKey;
      }
    });
    return found || ministerPartyKeyFor(candidateId);
  }

  function transferGovernmentRole(role, portfolioId, toId) {
    var presidentBefore = sittingPresidentId();
    var government = currentGovernment();
    var candidate = islanderById(toId);
    if (!government || !candidate) return;
    var allowed = governmentTransferCandidates(government, role, portfolioId)
      .some(function (person) { return person.id === toId; });
    if (!allowed) return;
    var record = role === 'president' ? government.president : null;
    if (role === 'portfolio') {
      government.cabinet.forEach(function (entry) {
        if (entry.portfolioId === portfolioId) record = entry;
      });
    }
    if (!record) return;
    var appointment = !record.holder;
    var from = record.holder || record.lastHolder;
    if (!from && !appointment) return;
    if (!Array.isArray(state.governmentTransfers)) state.governmentTransfers = [];
    var govTransfer = {
      id: uid('gt'),
      electionId: government.electionId,
      formedAt: government.formedAt,
      role: role,
      portfolioId: role === 'portfolio' ? portfolioId : null,
      fromId: from ? from.holderId : '',
      fromName: from ? from.holderName : '',
      toId: candidate.id,
      toName: candidate.name,
      partyKey: governmentCandidatePartyKey(government, role, portfolioId, candidate.id),
      appointment: appointment,
      transferredAt: Date.now()
    };
    state.governmentTransfers.push(govTransfer);
    /* The sitting Mayor taking the presidency or a portfolio,
       by transfer or appointment, vacates the mayoralty at the
       same moment. */
    vacateMayorForGovernmentRole(candidate.id, govTransfer.transferredAt,
      { kind: appointment ? 'government-appointment' : 'government-transfer',
        electionId: government.electionId, transferId: govTransfer.id });
    pendingGovAction = null;
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  function retireGovernmentRole(role, portfolioId) {
    var presidentBefore = sittingPresidentId();
    var government = currentGovernment();
    if (!government) return;
    var holder = null;
    if (role === 'president') {
      holder = government.president.holder;
    } else {
      government.cabinet.forEach(function (entry) {
        if (entry.portfolioId === portfolioId) holder = entry.holder;
      });
    }
    if (!holder) return;
    if (!Array.isArray(state.governmentRetirements)) state.governmentRetirements = [];
    state.governmentRetirements.push({
      id: uid('gr'),
      electionId: government.electionId,
      formedAt: government.formedAt,
      role: role,
      portfolioId: role === 'portfolio' ? portfolioId : null,
      termId: holder.termId,
      holderId: holder.holderId,
      holderName: holder.holderName,
      partyKey: holder.partyKey,
      retiredAt: Date.now()
    });
    pendingGovAction = null;
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  function dissolveGovernment() {
    var presidentBefore = sittingPresidentId();
    var government = currentGovernment();
    if (!government) return;
    if (!Array.isArray(state.dissolvedGovernments)) state.dissolvedGovernments = [];
    var president = government.president.holder || government.president.lastHolder;
    state.dissolvedGovernments.push({
      id: uid('gd'),
      electionId: government.electionId,
      formedAt: government.formedAt,
      dissolvedAt: Date.now(),
      presidentId: president ? president.holderId : '',
      presidentName: president ? president.holderName : ''
    });
    pendingGovAction = null;
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* Rename a current portfolio from Manage government. Only the
     display name changes, so Manage government, the main page
     and History use the new name while the result report keeps
     the name the ministry was announced with. Blank reverts to
     the announced name. */
  function savePortfolioRename(government, entry, rawValue, errorEl) {
    var election = government.election;
    var portfolio = null;
    ((election.formation && election.formation.cabinet) || []).forEach(function (item) {
      if (item.id === entry.portfolioId) portfolio = item;
    });
    if (!portfolio) {
      pendingGovAction = null;
      renderOfficialsList();
      return;
    }
    var value = String(rawValue == null ? '' : rawValue).trim().slice(0, 60);
    if (!value) value = portfolio.title;
    var clash = null;
    (election.formation.cabinet || []).forEach(function (item) {
      if (item.id === portfolio.id) return;
      var otherName = item.displayTitle || item.title;
      if (otherName && otherName.toLocaleLowerCase() === value.toLocaleLowerCase()) {
        clash = otherName;
      }
    });
    if (clash) {
      errorEl.textContent = 'There is already a portfolio called ' + clash +
        '. Choose a different name.';
      errorEl.hidden = false;
      return;
    }
    portfolio.displayTitle = value;
    pendingGovAction = null;
    save();
    renderOfficialsPage();
    renderMainPage();
    var row = document.querySelector(
      '.gov-role-row[data-portfolio-id="' + portfolio.id + '"]');
    var btn = row && row.querySelector('.gov-portfolio-rename-btn');
    if (btn) focusWithoutScroll(btn);
  }

  function clearOfficePendings() {
    pendingRetireTitleKey = null;
    pendingEndRoleTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingRenameTitleKey = null;
  }

  /* One role row in the government card: the President, or one
     portfolio. Shows the holder or Vacant, their party, how they
     came to hold it, and the Transfer, Appoint, Retire and
     Rename actions with inline confirms and pickers. */
  function buildGovernmentRoleRow(government, role, entry) {
    var isPresident = role === 'president';
    var record = isPresident ? government.president : entry;
    var holder = record.holder;
    var roleTitle = isPresident ? government.leaderTitle : entry.displayTitle;
    var row = document.createElement('div');
    row.className = 'gov-role-row' + (holder ? '' : ' is-vacant');
    row.setAttribute('data-role', role);
    if (!isPresident) row.setAttribute('data-portfolio-id', entry.portfolioId);
    var colour = holder ? partyColour(holder.party) : '';
    if (holder && colour) setChartColourVars(row, colour);

    var head = document.createElement('div');
    head.className = 'gov-role-head';
    var title = document.createElement('span');
    title.className = 'gov-role-title';
    title.textContent = roleTitle;
    head.appendChild(title);
    if (!isPresident && holder) {
      var governing = government.governingPartyKeys.indexOf(holder.partyKey) !== -1;
      var tag = document.createElement('span');
      tag.className = 'gov-role-tag' + (governing ? ' is-governing' : '');
      tag.textContent = governing ? 'In government' : 'Outside the coalition';
      head.appendChild(tag);
    }
    var noLeader = isPresident && !holder && record.terms.length === 0;
    var status = document.createElement('span');
    status.className = 'leadership-office-status ' + (holder ? 'is-active' : 'is-vacant');
    status.textContent = holder ? 'Active' : (noLeader ? 'To be appointed' : 'Vacant');
    head.appendChild(status);
    row.appendChild(head);

    var profile = document.createElement('div');
    profile.className = 'gov-role-profile';
    if (holder && holder.islander) {
      profile.appendChild(createTemplateAvatar(holder.islander, 'large', colour));
    }
    var copy = document.createElement('div');
    copy.className = 'gov-role-copy';
    var holderEl = document.createElement('h4');
    holderEl.className = 'gov-role-holder';
    holderEl.textContent = holder
      ? (holder.islander ? displayName(holder.islander) : holder.holderName)
      : (noLeader ? government.leaderTitle + ' to be appointed' : 'Vacant');
    copy.appendChild(holderEl);
    if (holder && holder.party) {
      var partyLine = document.createElement('p');
      partyLine.className = 'gov-role-party';
      if (!holder.party.isIndependent) {
        partyLine.appendChild(createPartyLogo(colour, holder.party.logoId, 'small'));
      }
      partyLine.appendChild(document.createTextNode(
        (holder.party.isIndependent ? '' : ' ') +
        partyDisplayName(holder.party, holder.holderName)));
      copy.appendChild(partyLine);
    }
    profile.appendChild(copy);
    row.appendChild(profile);

    var detail = document.createElement('p');
    detail.className = 'gov-role-detail';
    if (holder) {
      var how = holder.viaAppointment
        ? 'Appointed ' + formatShortDate(holder.startedAt) +
          (holder.transferredFrom ? ' after ' + holder.transferredFrom + ' retired' : '')
        : holder.viaTransfer
          ? 'Transferred from ' + holder.transferredFrom + ' on ' + formatShortDate(holder.startedAt)
          : 'In office since ' + formatShortDate(holder.startedAt);
      detail.textContent = how + '.';
      if (isPresident) {
        var ownPortfolio = null;
        government.cabinet.forEach(function (item) {
          if (item.holder && item.holder.holderId === holder.holderId) ownPortfolio = item;
        });
        if (ownPortfolio) {
          detail.textContent += ' Also holds ' + ownPortfolio.displayTitle + '.';
        }
      } else if (government.president.holder &&
          government.president.holder.holderId === holder.holderId) {
        detail.textContent += ' Also the ' + government.leaderTitle + '.';
      }
      if (!holder.islander) detail.textContent += ' No longer an islander.';
    } else if (record.retirement) {
      detail.textContent = 'Last held by ' +
        (record.retirement.holderName || (record.lastHolder ? record.lastHolder.holderName : '')) +
        ' · Vacant since ' + formatShortDate(record.retirement.retiredAt) + '. ' +
        (isPresident
          ? 'Appoint a member of a governing party to fill the role. The cabinet stays in place.'
          : 'Appoint a replacement minister to fill the portfolio.');
    } else if (noLeader) {
      detail.textContent = 'This government needs a ' + government.leaderTitle +
        '. Appoint a member of a governing party. The cabinet stays in place.';
    } else {
      detail.textContent = isPresident
        ? 'No holder yet.'
        : 'This portfolio is vacant. Appoint a minister to fill it.';
    }
    row.appendChild(detail);

    var pending = pendingGovAction &&
      ((isPresident && pendingGovAction.role === 'president') ||
       (!isPresident && pendingGovAction.role === 'portfolio' &&
         pendingGovAction.portfolioId === entry.portfolioId))
      ? pendingGovAction : null;
    var candidates = governmentTransferCandidates(
      government, role, isPresident ? null : entry.portfolioId);
    var independent = holder && holder.party && holder.party.isIndependent;

    if (pending && pending.type === 'retire' && holder) {
      var retireText;
      if (isPresident) {
        retireText = 'Retire ' + holder.holderName + ' as ' + government.leaderTitle + '? ' +
          (independent
            ? 'The role will stay vacant until you appoint a member of a governing party. '
            : 'The role will be vacant until you appoint a member of a governing party. ') +
          'The cabinet stays in place and the government stays in office. This cannot be undone.';
      } else {
        retireText = 'Retire ' + holder.holderName + ' from ' + entry.displayTitle +
          '? The portfolio will be vacant until you appoint a replacement minister. ' +
          (government.president.holder &&
              government.president.holder.holderId === holder.holderId
            ? holder.holderName + ' will stay on as ' + government.leaderTitle + '. ' : '') +
          'This cannot be undone.';
      }
      row.appendChild(confirmBlock(retireText, 'Retire ' + holder.holderName, function () {
        retireGovernmentRole(role, isPresident ? null : entry.portfolioId);
      }, function () {
        pendingGovAction = null;
        renderOfficialsList();
      }));
      return row;
    }

    if (pending && pending.type === 'rename' && !isPresident) {
      var renameForm = document.createElement('div');
      renameForm.className = 'gov-portfolio-rename-form';
      var renameLabel = document.createElement('label');
      var renameInputId = 'govPortfolioRename-' + entry.portfolioId;
      renameLabel.setAttribute('for', renameInputId);
      renameLabel.textContent = 'Portfolio name';
      renameForm.appendChild(renameLabel);
      var renameInput = document.createElement('input');
      renameInput.type = 'text';
      renameInput.id = renameInputId;
      renameInput.className = 'gov-portfolio-rename-input';
      renameInput.value = typeof pending.draftTitle === 'string'
        ? pending.draftTitle : entry.displayTitle;
      renameInput.placeholder = entry.announcedTitle;
      renameInput.maxLength = 60;
      renameForm.appendChild(renameInput);
      var renameHint = document.createElement('p');
      renameHint.className = 'field-hint gov-portfolio-rename-hint';
      renameHint.id = renameInputId + '-hint';
      renameHint.textContent = 'Clear this to use the announced name, ' +
        entry.announcedTitle + '. The result report keeps the announced name.';
      renameForm.appendChild(renameHint);
      var renameError = document.createElement('p');
      renameError.className = 'field-error gov-portfolio-rename-error';
      renameError.id = renameInputId + '-error';
      renameError.hidden = true;
      renameForm.appendChild(renameError);
      renameInput.setAttribute('aria-describedby',
        renameHint.id + ' ' + renameError.id);
      renameInput.addEventListener('input', function () {
        renameError.hidden = true;
        pending.draftTitle = renameInput.value;
      });
      renameInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          savePortfolioRename(government, entry, renameInput.value, renameError);
        }
      });
      var renameActions = document.createElement('div');
      renameActions.className = 'form-actions';
      var renameSaveBtn = document.createElement('button');
      renameSaveBtn.type = 'button';
      renameSaveBtn.className = 'btn btn-primary gov-portfolio-rename-save-btn';
      renameSaveBtn.textContent = 'Save';
      renameSaveBtn.addEventListener('click', function () {
        savePortfolioRename(government, entry, renameInput.value, renameError);
      });
      var renameCancelBtn = document.createElement('button');
      renameCancelBtn.type = 'button';
      renameCancelBtn.className = 'btn btn-secondary gov-portfolio-rename-cancel-btn';
      renameCancelBtn.textContent = 'Cancel';
      renameCancelBtn.addEventListener('click', function () {
        pendingGovAction = null;
        renderOfficialsList();
        var rowNow = document.querySelector(
          '.gov-role-row[data-portfolio-id="' + entry.portfolioId + '"]');
        var btnNow = rowNow && rowNow.querySelector('.gov-portfolio-rename-btn');
        if (btnNow) focusWithoutScroll(btnNow);
      });
      renameActions.appendChild(renameSaveBtn);
      renameActions.appendChild(renameCancelBtn);
      renameForm.appendChild(renameActions);
      row.appendChild(renameForm);
      return row;
    }

    var actions = document.createElement('div');
    actions.className = 'gov-role-actions';
    if (!isPresident) {
      var renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn btn-secondary gov-portfolio-rename-btn';
      renameBtn.textContent = 'Rename';
      renameBtn.setAttribute('aria-label', 'Rename ' + entry.displayTitle);
      renameBtn.addEventListener('click', function () {
        clearOfficePendings();
        pendingGovAction = { type: 'rename', role: 'portfolio', portfolioId: entry.portfolioId, candidateId: null };
        renderOfficialsList();
        var input = document.querySelector('.gov-portfolio-rename-input');
        if (input) focusWithoutScroll(input);
      });
      actions.appendChild(renameBtn);
    }
    if (holder && isPresident) {
      var transferBtn = document.createElement('button');
      transferBtn.type = 'button';
      transferBtn.className = 'btn btn-secondary gov-transfer-btn';
      transferBtn.textContent = 'Transfer';
      transferBtn.disabled = candidates.length === 0;
      transferBtn.setAttribute('aria-label',
        'Transfer the ' + roleTitle + ' role to another party member');
      transferBtn.addEventListener('click', function () {
        clearOfficePendings();
        pendingGovAction = { type: 'transfer', role: role, portfolioId: null, candidateId: null };
        renderOfficialsList();
      });
      actions.appendChild(transferBtn);
    }
    if (holder) {
      var retireBtn = document.createElement('button');
      retireBtn.type = 'button';
      retireBtn.className = 'btn btn-secondary gov-retire-btn';
      retireBtn.textContent = 'Retire';
      retireBtn.setAttribute('aria-label', 'Retire ' + holder.holderName + ' from the ' + roleTitle + ' role');
      retireBtn.addEventListener('click', function () {
        clearOfficePendings();
        pendingGovAction = { type: 'retire', role: role, portfolioId: isPresident ? null : entry.portfolioId, candidateId: null };
        renderOfficialsList();
      });
      actions.appendChild(retireBtn);
    } else {
      var appointBtn = document.createElement('button');
      appointBtn.type = 'button';
      appointBtn.className = 'btn btn-primary gov-appoint-btn';
      appointBtn.textContent = isPresident
        ? 'Appoint a ' + government.leaderTitle
        : 'Appoint a minister';
      appointBtn.disabled = candidates.length === 0;
      appointBtn.addEventListener('click', function () {
        clearOfficePendings();
        pendingGovAction = { type: 'appoint', role: role, portfolioId: isPresident ? null : entry.portfolioId, candidateId: null };
        renderOfficialsList();
      });
      actions.appendChild(appointBtn);
    }
    if (actions.childNodes.length) row.appendChild(actions);

    if (holder && isPresident && candidates.length === 0) {
      var hint = document.createElement('p');
      hint.className = 'field-hint gov-role-hint';
      hint.textContent = independent
        ? 'An independent has no party to transfer within.'
        : 'No other members in this party can take this role. Members who already hold a portfolio cannot hold it as well.';
      row.appendChild(hint);
    }
    if (!holder && candidates.length === 0) {
      var appointHint = document.createElement('p');
      appointHint.className = 'field-hint gov-role-hint';
      appointHint.textContent = isPresident
        ? 'No member of a governing party can be appointed. Dissolve the government or run a new President and government election to fill the role.'
        : 'No islander can be appointed to this portfolio right now.';
      row.appendChild(appointHint);
    }

    if (pending && (pending.type === 'transfer' || pending.type === 'appoint')) {
      var picker = document.createElement('div');
      picker.className = 'transfer-picker gov-transfer-picker';
      var pickerTitle = document.createElement('p');
      pickerTitle.className = 'transfer-picker-title';
      pickerTitle.textContent = pending.type === 'appoint'
        ? (isPresident
            ? 'Appoint a member of a governing party as ' + government.leaderTitle + ':'
            : 'Appoint a minister for ' + entry.displayTitle + ':')
        : 'Transfer the ' + roleTitle + ' role to:';
      picker.appendChild(pickerTitle);
      candidates.forEach(function (candidate) {
        var candidateBtn = document.createElement('button');
        candidateBtn.type = 'button';
        candidateBtn.className = 'transfer-candidate gov-transfer-candidate' +
          (pending.candidateId === candidate.id ? ' is-selected' : '');
        candidateBtn.setAttribute('data-candidate-id', candidate.id);
        candidateBtn.setAttribute('aria-pressed', String(pending.candidateId === candidate.id));
        var partyKey = governmentCandidatePartyKey(
          government, role, isPresident ? null : entry.portfolioId, candidate.id);
        var partySnapshot = null;
        government.governingParties.forEach(function (party) {
          if (party.key === partyKey) partySnapshot = party;
        });
        if (!partySnapshot) {
          partySnapshot = governingSnapshotFor(partyKey, government.election);
        }
        candidateBtn.appendChild(createTemplateAvatar(candidate, 'small',
          partySnapshot ? partySnapshot.colour : ''));
        var candidateCopy = document.createElement('span');
        candidateCopy.className = 'gov-candidate-copy';
        var candidateName = document.createElement('span');
        candidateName.className = 'gov-candidate-name';
        candidateName.textContent = displayName(candidate);
        candidateCopy.appendChild(candidateName);
        var candidateDetail = document.createElement('span');
        candidateDetail.className = 'gov-candidate-party';
        candidateDetail.textContent = candidate.type + ' · ' +
          partyDisplayName(partySnapshot, displayName(candidate)) +
          (government.governingPartyKeys.indexOf(partyKey) === -1
            ? ' · Outside the coalition' : '');
        candidateCopy.appendChild(candidateDetail);
        candidateBtn.appendChild(candidateCopy);
        candidateBtn.addEventListener('click', function () {
          pendingGovAction.candidateId = candidate.id;
          pendingGovAction.confirmMayorVacate = false;
          renderOfficialsList();
        });
        picker.appendChild(candidateBtn);
      });
      var selected = pending.candidateId ? islanderById(pending.candidateId) : null;
      var mayorConflict = selected
        ? governmentRoleMayorConflict(selected.id, selected.name,
            isPresident ? 'the ' + government.leaderTitle + ' role'
              : 'the ' + entry.displayTitle + ' portfolio')
        : '';
      if (selected && mayorConflict && pending.confirmMayorVacate) {
        picker.appendChild(confirmBlock(mayorConflict,
          (pending.type === 'appoint' ? 'Appoint ' : 'Transfer to ') +
            selected.name,
          function () {
            transferGovernmentRole(role,
              isPresident ? null : entry.portfolioId, selected.id);
          },
          function () {
            pendingGovAction.confirmMayorVacate = false;
            renderOfficialsList();
          }));
      }
      var pickerActions = document.createElement('div');
      pickerActions.className = 'transfer-confirm';
      if (selected && !(mayorConflict && pending.confirmMayorVacate)) {
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-primary gov-transfer-confirm-btn';
        confirmBtn.textContent = (pending.type === 'appoint' ? 'Appoint ' : 'Transfer to ') + selected.name;
        confirmBtn.addEventListener('click', function () {
          /* Giving the role to the sitting Mayor vacates the
             mayoralty, so it asks once more with that stated. */
          if (mayorConflict && !pendingGovAction.confirmMayorVacate) {
            pendingGovAction.confirmMayorVacate = true;
            renderOfficialsList();
            return;
          }
          transferGovernmentRole(role, isPresident ? null : entry.portfolioId, selected.id);
        });
        pickerActions.appendChild(confirmBtn);
      }
      var pickerCancel = document.createElement('button');
      pickerCancel.type = 'button';
      pickerCancel.className = 'btn btn-secondary';
      pickerCancel.textContent = 'Cancel';
      pickerCancel.addEventListener('click', function () {
        pendingGovAction = null;
        renderOfficialsList();
      });
      pickerActions.appendChild(pickerCancel);
      picker.appendChild(pickerActions);
      row.appendChild(picker);
    }
    return row;
  }

  /* The Current government section at the top of the Manage
     officials page, or a plain empty state when no government
     is in office. */
  function buildGovernmentManageSection() {
    var section = document.createElement('section');
    section.className = 'gov-manage';
    section.setAttribute('aria-label', 'Current government');
    var heading = document.createElement('h3');
    heading.className = 'leadership-offices-title gov-manage-title';
    heading.textContent = 'Current government';
    section.appendChild(heading);
    var government = currentGovernment();
    if (!government) {
      var empty = document.createElement('p');
      empty.className = 'field-hint gov-empty';
      var past = buildGovernmentHistory();
      empty.textContent = past.length
        ? 'No government is in office. The last government ended on ' +
          formatShortDate(past[0].endAt) +
          '. Run a President and government election to form a new one.'
        : 'No government yet. Run a President and government election and the government will appear here.';
      section.appendChild(empty);
      return section;
    }
    var card = document.createElement('div');
    card.className = 'gov-manage-card';
    card.setAttribute('data-election-id', government.electionId);
    var leadParty = government.president.holder
      ? government.president.holder.party
      : government.governingParties[0];
    if (leadParty && leadParty.colour) {
      setChartColourVars(card, leadParty.colour);
    }
    var band = document.createElement('div');
    band.className = 'leadership-office-band';
    band.setAttribute('aria-hidden', 'true');
    card.appendChild(band);
    var head = document.createElement('div');
    head.className = 'gov-manage-head';
    var partiesEl = document.createElement('span');
    partiesEl.className = 'gov-manage-parties';
    partiesEl.textContent = joinNames(governingPartyNames(government)) +
      (government.isCoalition ? ' coalition' : '');
    head.appendChild(partiesEl);
    var status = document.createElement('span');
    status.className = 'leadership-office-status ' +
      (government.president.holder ? 'is-active' : 'is-vacant');
    status.textContent = government.president.holder
      ? 'In office'
      : (government.president.terms.length === 0
        ? 'In office · Leader to be appointed'
        : government.leaderTitle + ' vacant');
    head.appendChild(status);
    card.appendChild(head);
    var summary = document.createElement('p');
    summary.className = 'gov-manage-summary';
    summary.textContent = 'Cabinet of ' + government.cabinet.length +
      (government.cabinet.length === 1 ? ' portfolio' : ' portfolios') +
      (government.vacantPortfolios > 0
        ? ' · ' + government.vacantPortfolios + ' vacant' : '') +
      ' · Formed ' + formatShortDate(government.formedAt) +
      ' · ' + government.electionName;
    card.appendChild(summary);

    card.appendChild(buildGovernmentRoleRow(government, 'president', null));
    var cabinetTitle = document.createElement('h4');
    cabinetTitle.className = 'gov-manage-cabinet-title';
    cabinetTitle.textContent = 'Cabinet';
    card.appendChild(cabinetTitle);
    var cabinetGrid = document.createElement('div');
    cabinetGrid.className = 'gov-cabinet-grid';
    government.cabinet.forEach(function (entry) {
      cabinetGrid.appendChild(buildGovernmentRoleRow(government, 'portfolio', entry));
    });
    card.appendChild(cabinetGrid);

    if (pendingGovAction && pendingGovAction.type === 'dissolve') {
      card.appendChild(confirmBlock(
        'Dissolve this government early? The ' + government.leaderTitle +
        ' and every minister will leave office, and the government will end. ' +
        'Its history will stay. You can run a new President and government election whenever you like. ' +
        'This cannot be undone.',
        'Dissolve government',
        function () { dissolveGovernment(); },
        function () {
          pendingGovAction = null;
          renderOfficialsList();
        }));
    } else {
      var dissolveActions = document.createElement('div');
      dissolveActions.className = 'gov-manage-actions';
      var dissolveBtn = document.createElement('button');
      dissolveBtn.type = 'button';
      dissolveBtn.className = 'btn btn-danger gov-dissolve-btn';
      dissolveBtn.textContent = 'Dissolve government';
      dissolveBtn.addEventListener('click', function () {
        clearOfficePendings();
        pendingGovAction = { type: 'dissolve', role: null, portfolioId: null, candidateId: null };
        renderOfficialsList();
      });
      dissolveActions.appendChild(dissolveBtn);
      card.appendChild(dissolveActions);
    }
    section.appendChild(card);
    return section;
  }

  function renderOfficialsPage() {
    var offices = officesFor().filter(function (office) { return !office.ended; });
    var vacantCount = offices.filter(function (office) { return office.vacantReason === 'retired'; }).length;
    var government = currentGovernment();
    var title = officialsTitle(government);
    $('officialsPageTitle').textContent = title;
    officialsPageEl.setAttribute('aria-label', title);
    $('officialsCountSub').textContent = officialsSummary(
      offices.length, vacantCount, government,
      buildGovernmentHistory().length > 0);
    renderOfficialsList();
  }

  function buildAppointOfficialSection() {
    var section = document.createElement('section');
    section.className = 'appoint-official';
    var heading = document.createElement('h3');
    heading.className = 'leadership-offices-title';
    heading.textContent = 'Appointed positions';
    section.appendChild(heading);
    var intro = document.createElement('p');
    intro.className = 'field-hint';
    intro.textContent = 'Appoint someone to a position such as Governor or Chief Justice. Appointed officials are shown separately from elected officials.';
    section.appendChild(intro);
    if (!appointFormOpen) {
      var openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary appoint-official-open';
      openBtn.textContent = 'Appoint an official';
      openBtn.disabled = state.islanders.length === 0;
      openBtn.addEventListener('click', function () {
        appointFormOpen = true;
        renderOfficialsList();
        var input = document.querySelector('.appoint-title-input');
        if (input) focusWithoutScroll(input);
      });
      section.appendChild(openBtn);
      if (state.islanders.length === 0) {
        var noPeople = document.createElement('p');
        noPeople.className = 'field-hint';
        noPeople.textContent = 'Add a resident before appointing an official.';
        section.appendChild(noPeople);
      }
      return section;
    }
    var form = document.createElement('div');
    form.className = 'appoint-official-form';
    var titleLabel = document.createElement('label');
    titleLabel.textContent = 'Position title';
    var titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'appoint-title-input';
    titleInput.placeholder = 'For example Governor or Chief Justice';
    titleInput.value = appointFormTitle || '';
    titleInput.addEventListener('input', function () {
      appointFormTitle = titleInput.value;
      appointConfirmVacate = false;
    });
    titleLabel.appendChild(titleInput);
    form.appendChild(titleLabel);
    var personLabel = document.createElement('label');
    personLabel.textContent = 'Person';
    var personSelect = document.createElement('select');
    personSelect.className = 'appoint-person-select';
    state.islanders.forEach(function (person) {
      var option = document.createElement('option');
      option.value = person.id;
      option.textContent = islanderPickerLabel(person);
      if (person.id === appointFormPersonId) option.selected = true;
      personSelect.appendChild(option);
    });
    personSelect.addEventListener('change', function () {
      appointFormPersonId = personSelect.value;
      appointConfirmVacate = false;
    });
    personLabel.appendChild(personSelect);
    form.appendChild(personLabel);
    var error = document.createElement('p');
    error.className = 'field-error appoint-official-error';
    error.hidden = true;
    form.appendChild(error);
    /* Appointing the President or a minister as Mayor vacates
       their government role, so the first Appoint press states
       that and asks for an explicit second press. */
    var appointConflict = appointConfirmVacate
      ? appointMayorConflict(appointFormTitle,
          appointFormPersonId || personSelect.value)
      : '';
    if (appointConflict) {
      form.appendChild(confirmBlock(appointConflict, 'Appoint anyway',
        function () {
          var message = appointOfficial(titleInput.value,
            personSelect.value);
          if (message) {
            error.textContent = message;
            error.hidden = false;
            return;
          }
          renderOfficialsPage();
          renderMainPage();
        },
        function () {
          appointConfirmVacate = false;
          renderOfficialsList();
        }));
    }
    var actions = document.createElement('div');
    actions.className = 'form-actions';
    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = 'Appoint';
    saveBtn.hidden = !!appointConflict;
    saveBtn.addEventListener('click', function () {
      appointFormTitle = titleInput.value;
      appointFormPersonId = personSelect.value;
      if (appointMayorConflict(titleInput.value, personSelect.value) &&
          !appointConfirmVacate) {
        appointConfirmVacate = true;
        renderOfficialsList();
        return;
      }
      var message = appointOfficial(titleInput.value, personSelect.value);
      if (message) {
        error.textContent = message;
        error.hidden = false;
        return;
      }
      renderOfficialsPage();
      renderMainPage();
    });
    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', function () {
      appointFormOpen = false;
      appointFormTitle = '';
      appointFormPersonId = '';
      appointConfirmVacate = false;
      renderOfficialsList();
    });
    actions.appendChild(saveBtn);
    actions.appendChild(cancelBtn);
    form.appendChild(actions);
    section.appendChild(form);
    return section;
  }

  function renderOfficialsList() {
    var container = $('officialsList');
    if (!container) return;
    container.innerHTML = '';
    /* Government first, then elected offices, then appointed
       officials and the appoint action. */
    container.appendChild(buildGovernmentManageSection());
    var offices = officesFor().filter(function (office) { return !office.ended; })
      .sort(function (a, b) {
        if (!!a.appointed !== !!b.appointed) return a.appointed ? 1 : -1;
        return 0;
      });
    if (offices.length === 0) {
      var hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.textContent = currentGovernment()
        ? 'No single offices yet. Single offices appear here once a single-office election has a winner title, or once you appoint an official.'
        : 'No single offices yet. Single offices appear here once an election has a winner title, or once you appoint an official.';
      container.appendChild(hint);
      container.appendChild(buildAppointOfficialSection());
      return;
    }
    var heading = document.createElement('h3');
    heading.className = 'leadership-offices-title';
    heading.textContent = 'Offices';
    container.appendChild(heading);
    var officesGrid = document.createElement('div');
    officesGrid.className = 'officials-grid';
    container.appendChild(officesGrid);
    offices.forEach(function (office) {
      /* holder is the current leader, or null when the office is
         vacant. lastHolder is the latest occupier regardless, so a
         vacant office can still show who held it last. Both come
         from the shared officesFor derivation. */
      var holder = office.holder;
      var lastHolder = office.lastHolder;
      var retirement = office.retirement;
      var vacant = !holder;
      var holderName = holder ? (holder.islander ? displayName(holder.islander) : holder.winnerName) : '';
      var party = holder ? (holder.party || winningPartyOf(holder.election)) : null;
      var colour = party ? partyColour(party) : '';
      var candidates = office.transferCandidates;
      var row = document.createElement('div');
      row.className = 'leadership-office' + (vacant ? ' is-vacant' : '');
      row.setAttribute('data-title-key', office.titleKey);
      if (!vacant && colour) setChartColourVars(row, colour);
      var band = document.createElement('div');
      band.className = 'leadership-office-band';
      band.setAttribute('aria-hidden', 'true');
      row.appendChild(band);
      var head = document.createElement('div');
      head.className = 'leadership-office-head';
      var name = document.createElement('span');
      name.className = 'leadership-office-title';
      name.textContent = office.displayTitle;
      head.appendChild(name);
      var status = document.createElement('span');
      status.className = 'leadership-office-status' + (vacant ? ' is-vacant' : ' is-active');
      status.textContent = vacant ? 'Vacant' : 'Active';
      head.appendChild(status);
      if (office.appointed) {
        var appointedBadge = document.createElement('span');
        appointedBadge.className = 'leadership-office-status is-appointed appointed-badge';
        appointedBadge.textContent = 'Appointed';
        head.appendChild(appointedBadge);
      }
      row.appendChild(head);
      var profile = document.createElement('div');
      profile.className = 'leadership-office-profile';
      if (holder && holder.islander) profile.appendChild(createTemplateAvatar(holder.islander, 'large', colour));
      var profileCopy = document.createElement('div');
      profileCopy.className = 'leadership-office-profile-copy';
      var holderEl = document.createElement('h3');
      holderEl.className = 'leadership-office-holder';
      holderEl.textContent = holderName || 'Vacant';
      profileCopy.appendChild(holderEl);
      if (holder && party) {
        var partyLine = document.createElement('p');
        partyLine.className = 'leadership-office-party';
        if (party.name && party.name !== 'Independent') {
          partyLine.appendChild(createPartyLogo(colour, party.logoId, 'small'));
          partyLine.appendChild(document.createTextNode(' '));
        }
        partyLine.appendChild(document.createTextNode(
          slotPartyDisplayName(party, holderName)));
        profileCopy.appendChild(partyLine);
      }
      profile.appendChild(profileCopy);
      row.appendChild(profile);
      var detail = document.createElement('p');
      detail.className = 'leadership-office-detail';
      if (holder && holder.transfer) {
        detail.textContent = 'Transferred from ' + holder.transfer.fromName + ' on ' + formatShortDate(holder.transfer.transferredAt);
      } else if (holder && holder.appointed) {
        detail.textContent = 'Appointed ' + formatShortDate(holder.startedAt);
      } else if (holder) {
        detail.textContent = 'Elected ' + formatShortDate(holder.election.countedAt);
      } else if (retirement) {
        detail.textContent = 'Last held by ' + (retirement.holderName || (lastHolder ? lastHolder.winnerName : '')) + ' · Vacant since ' + formatShortDate(retirement.retiredAt);
      } else {
        detail.textContent = 'No leader yet';
      }
      row.appendChild(detail);
      if (pendingRetireTitleKey === office.titleKey) {
        row.appendChild(confirmBlock('Retire ' + holderName + ' as ' + office.displayTitle + '? ' + holderName + ' will no longer be shown as the leader, and the office will be vacant until ' + (office.appointed ? 'someone is appointed or elected to it' : 'the next ' + office.displayTitle + ' election') + '. The title can still be used for future elections and appointments. This cannot be undone.', 'Retire ' + holderName, function () { retireOccupier(office.titleKey); }, function () {
          pendingRetireTitleKey = null;
          renderOfficialsList();
        }));
      } else if (pendingEndRoleTitleKey === office.titleKey) {
        var endRoleText;
        if (retirement) {
          var endedHolderName = retirement.holderName || (lastHolder ? lastHolder.winnerName : '');
          endRoleText = 'End the ' + office.displayTitle + ' role? This permanently deletes this office. ' + endedHolderName + '\'s time as ' + office.displayTitle + ' will stay in the history, but the role will be gone. This cannot be undone. You can create a new election or appointment for the ' + office.displayTitle + ' office later, but it will start fresh and will not be linked to the past holders.';
        } else {
          endRoleText = 'End the ' + office.displayTitle + ' role? This permanently deletes this office. Past history will not change. You can create a new election or appointment for the ' + office.displayTitle + ' office later, but it will start fresh and will not be linked to past history. This cannot be undone.';
        }
        row.appendChild(confirmBlock(endRoleText, 'End role', function () { endRole(office.titleKey); }, function () {
          pendingEndRoleTitleKey = null;
          renderOfficialsList();
        }));
      } else if (pendingRenameTitleKey === office.titleKey) {
        /* Rename this office's display name. The original title stays
           the identity, so history and stored records keep it. */
        var renameForm = document.createElement('div');
        renameForm.className = 'office-rename-form';
        var renameInput = document.createElement('input');
        renameInput.type = 'text';
        renameInput.className = 'office-rename-input';
        renameInput.value = pendingRenameDraft &&
          pendingRenameDraft.titleKey === office.titleKey
          ? pendingRenameDraft.value : office.displayTitle;
        renameInput.addEventListener('input', function () {
          pendingRenameDraft = { titleKey: office.titleKey,
            value: renameInput.value };
        });
        renameInput.setAttribute('aria-label', 'New name for the ' + office.displayTitle + ' office');
        var renameError = document.createElement('p');
        renameError.className = 'field-error office-rename-error';
        renameError.hidden = true;
        renameInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); saveOfficeRename(office.titleKey, renameInput.value, renameError); }
        });
        renameForm.appendChild(renameInput);
        renameForm.appendChild(renameError);
        var renameActions = document.createElement('div');
        renameActions.className = 'form-actions';
        var renameSaveBtn = document.createElement('button');
        renameSaveBtn.type = 'button';
        renameSaveBtn.className = 'btn btn-primary';
        renameSaveBtn.textContent = 'Save';
        renameSaveBtn.addEventListener('click', function () { saveOfficeRename(office.titleKey, renameInput.value, renameError); });
        var renameCancelBtn = document.createElement('button');
        renameCancelBtn.type = 'button';
        renameCancelBtn.className = 'btn btn-secondary';
        renameCancelBtn.textContent = 'Cancel';
        renameCancelBtn.addEventListener('click', function () {
          pendingRenameTitleKey = null;
          pendingRenameDraft = null;
          renderOfficialsList();
          focusOfficeRenameButton(office.titleKey);
        });
        renameActions.appendChild(renameSaveBtn);
        renameActions.appendChild(renameCancelBtn);
        renameForm.appendChild(renameActions);
        row.appendChild(renameForm);
      } else {
        var rowActions = document.createElement('div');
        rowActions.className = 'leadership-office-actions';
        var renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'btn btn-secondary office-rename-btn';
        renameBtn.textContent = 'Rename';
        renameBtn.setAttribute('data-title-key', office.titleKey);
        renameBtn.setAttribute('aria-label', 'Rename the ' + office.displayTitle + ' office');
        renameBtn.addEventListener('click', function () {
          pendingRetireTitleKey = null;
          pendingEndRoleTitleKey = null;
          pendingTransferTitleKey = null;
          pendingTransferCandidateId = null;
          pendingRenameTitleKey = office.titleKey;
          pendingRenameDraft = null;
          renderOfficialsList();
          var input = document.querySelector('.office-rename-input');
          if (input) focusWithoutScroll(input);
        });
        rowActions.appendChild(renameBtn);
        if (holder) {
          var transferBtn = document.createElement('button');
          transferBtn.type = 'button';
          transferBtn.className = 'btn btn-secondary';
          transferBtn.textContent = 'Transfer';
          transferBtn.disabled = candidates.length === 0;
          transferBtn.addEventListener('click', function () {
            pendingRetireTitleKey = null;
            pendingTransferTitleKey = office.titleKey;
            pendingTransferCandidateId = null;
            pendingRenameTitleKey = null;
            renderOfficialsList();
          });
          rowActions.appendChild(transferBtn);
          var retireActionBtn = document.createElement('button');
          retireActionBtn.type = 'button';
          retireActionBtn.className = 'btn btn-secondary';
          retireActionBtn.textContent = 'Retire';
          retireActionBtn.addEventListener('click', function () {
            pendingTransferTitleKey = null;
            pendingTransferCandidateId = null;
            pendingRenameTitleKey = null;
            pendingRetireTitleKey = office.titleKey;
            renderOfficialsList();
          });
          rowActions.appendChild(retireActionBtn);
        } else {
          var appointVacantBtn = document.createElement('button');
          appointVacantBtn.type = 'button';
          appointVacantBtn.className = 'btn btn-secondary';
          appointVacantBtn.textContent = 'Appoint';
          appointVacantBtn.disabled = state.islanders.length === 0;
          appointVacantBtn.addEventListener('click', function () {
            appointFormOpen = true;
            appointFormTitle = office.displayTitle;
            renderOfficialsList();
            var select = document.querySelector('.appoint-person-select');
            if (select) focusWithoutScroll(select);
          });
          rowActions.appendChild(appointVacantBtn);
          var endRoleActionBtn = document.createElement('button');
          endRoleActionBtn.type = 'button';
          endRoleActionBtn.className = 'btn btn-danger';
          endRoleActionBtn.textContent = 'End role';
          endRoleActionBtn.addEventListener('click', function () {
            pendingRetireTitleKey = null;
            pendingTransferTitleKey = null;
            pendingTransferCandidateId = null;
            pendingRenameTitleKey = null;
            pendingEndRoleTitleKey = office.titleKey;
            renderOfficialsList();
          });
          rowActions.appendChild(endRoleActionBtn);
        }
        row.appendChild(rowActions);
        if (holder && candidates.length === 0) {
          var noTransfer = document.createElement('p');
          noTransfer.className = 'field-hint transfer-hint';
          noTransfer.textContent = office.appointed ? 'No other islanders to transfer to.' : (party ? 'No other members in this party to transfer to.' : 'This official has no party to transfer within.');
          row.appendChild(noTransfer);
        }
        if (pendingTransferTitleKey === office.titleKey) {
          var picker = document.createElement('div');
          picker.className = 'transfer-picker';
          var pickerTitle = document.createElement('p');
          pickerTitle.className = 'transfer-picker-title';
          pickerTitle.textContent = 'Transfer the ' + (office.appointed ? 'appointed ' : '') + office.displayTitle + ' office to:';
          picker.appendChild(pickerTitle);
          candidates.forEach(function (candidate) {
            var candidateBtn = document.createElement('button');
            candidateBtn.type = 'button';
            candidateBtn.className = 'transfer-candidate' + (pendingTransferCandidateId === candidate.id ? ' is-selected' : '');
            candidateBtn.setAttribute('aria-pressed', String(pendingTransferCandidateId === candidate.id));
            candidateBtn.appendChild(createTemplateAvatar(candidate, 'small', colour));
            var candidateName = document.createElement('span');
            candidateName.textContent = islanderPickerLabel(candidate);
            candidateBtn.appendChild(candidateName);
            candidateBtn.addEventListener('click', function () {
              pendingTransferCandidateId = candidate.id;
              pendingTransferConfirmVacate = false;
              renderOfficialsList();
            });
            picker.appendChild(candidateBtn);
          });
          var selected = pendingTransferCandidateId ? islanderById(pendingTransferCandidateId) : null;
          var mayorConflict = selected && office.titleKey === MAYOR_TITLE_KEY
            ? mayorWinConsequence(selected.id, selected.name) : '';
          if (selected && mayorConflict && pendingTransferConfirmVacate) {
            picker.appendChild(confirmBlock(mayorConflict,
              'Transfer to ' + selected.name,
              function () { transferOffice(office.titleKey, selected.id); },
              function () {
                pendingTransferConfirmVacate = false;
                renderOfficialsList();
              }));
          } else if (selected) {
            var confirmRow = document.createElement('div');
            confirmRow.className = 'transfer-confirm';
            var confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'btn btn-primary';
            confirmBtn.textContent = 'Transfer to ' + selected.name;
            confirmBtn.addEventListener('click', function () {
              /* Transferring Mayor to the President or a minister
                 vacates their government role, so it asks once
                 more with that stated. */
              if (mayorConflict && !pendingTransferConfirmVacate) {
                pendingTransferConfirmVacate = true;
                renderOfficialsList();
                return;
              }
              transferOffice(office.titleKey, selected.id);
            });
            var pickerCancel = document.createElement('button');
            pickerCancel.type = 'button';
            pickerCancel.className = 'btn btn-secondary';
            pickerCancel.textContent = 'Cancel';
            pickerCancel.addEventListener('click', function () {
              pendingTransferTitleKey = null;
              pendingTransferCandidateId = null;
              pendingTransferConfirmVacate = false;
              renderOfficialsList();
            });
            confirmRow.appendChild(confirmBtn);
            confirmRow.appendChild(pickerCancel);
            picker.appendChild(confirmRow);
          } else {
            var closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'btn btn-secondary';
            closeBtn.textContent = 'Cancel';
            closeBtn.addEventListener('click', function () {
              pendingTransferTitleKey = null;
              pendingTransferCandidateId = null;
              renderOfficialsList();
            });
            picker.appendChild(closeBtn);
          }
          row.appendChild(picker);
        }
      }
      officesGrid.appendChild(row);
    });
    container.appendChild(buildAppointOfficialSection());
  }

  /* ---------- Auto-fill (ported from the main site) ---------- */

  /* The word for a swing value: -2 to +2, one point per step. */
  function swingWord(v) {
    if (v <= -2) return 'Strongly against';
    if (v === -1) return 'Against';
    if (v === 1) return 'Favourable';
    if (v >= 2) return 'Strongly favourable';
    return 'Neutral';
  }

  /* The candidate ids (party leaders) for an election, in party order. */
  function getCandidateIds(election) {
    return election.parties.map(function (p) { return p.leaderId; }).filter(function (id) { return !!id; });
  }

  /* Generate every voter's ranking from the algorithm. Party loyalty
     is absolute: if the voter leads a party in this election, they put
     themselves first; if they are a member of a running party, that
     party's candidate goes first, whatever the scores say. The rest
     are scored mainly on ideology closeness (the party ideology for
     a party candidate, the personal ideology for an independent),
     then personality family, the party leader's likeability for
     every voter (the candidate is the leader, so their own
     component applies too), personal appeal and party swing,
     with seeded and random jitters to vary generated ballots. */
  /* voters defaults to every islander. MNN polling passes its
     sampled voters instead, so a poll uses the same model without
     touching the election's stored votes. */
  function generateVotes(election, voters) {
    var candidateIds = getCandidateIds(election);
    /* The sitting President gets a small incumbency bonus when
       standing again. Ministers get none. */
    var sittingPresidentId = null;
    if (isCabinetElection(election)) {
      var sitting = currentGovernment();
      if (sitting && sitting.electionId !== election.id &&
          sitting.president.holder) {
        sittingPresidentId = sitting.president.holder.holderId;
      }
    }
    var candidates = candidateIds.map(islanderById).filter(function (c) { return !!c; });
    var votes = {};
    (voters || state.islanders).forEach(function (voter) {
      var ranked = candidates.slice();
      var ownPartyCandidate = null;
      var ownSlot = null;
      var i;
      for (i = 0; i < election.parties.length; i++) {
        if (election.parties[i].leaderId === voter.id) { ownPartyCandidate = voter.id; ownSlot = election.parties[i]; break; }
      }
      if (!ownPartyCandidate) {
        for (i = 0; i < election.parties.length; i++) {
          var slot = election.parties[i];
          if (!slot.leaderId) continue;
          if ((slot.memberIds || []).indexOf(voter.id) !== -1) { ownPartyCandidate = slot.leaderId; ownSlot = slot; break; }
        }
      }
      /* Cache one randomised score per candidate so sorting stays
         consistent while regenerating votes can still vary. A party
         candidate is judged on the slot's party ideology; a draft
         party with no ideology chosen yet falls back to the
         candidate's personal ideology. */
      var scoreByCandidate = {};
      candidates.forEach(function (cand) {
        var slot = null;
        for (var j = 0; j < election.parties.length; j++) {
          if (election.parties[j].leaderId === cand.id) { slot = election.parties[j]; break; }
        }
        /* Each role has its own rating and an election uses
           exactly one: the Deputy Leader rating in a mayoral
           election with a Deputy Leader, the Leader rating
           otherwise, including the Leader standing for Mayor
           as fallback. The role person gets the extra
           candidate component; an explicit candidate who is
           not that role gets the party component only. A
           missing role has no effect. Polling samples through
           this same model, so it follows the same rule. */
        var likeability = slotLikeabilityInfo(slot, election);
        scoreByCandidate[cand.id] =
          scoreCandidateForVoter(cand, voter, {
            candidateIdeology: candidateIdeology(cand, slot),
            leaderLikeability: likeability.value,
            candidateIsLeader: !!likeability.roleId &&
              likeability.roleId === cand.id
          }) +
          swingBonus(ownSlot, cand, election) +
          (cand.id === sittingPresidentId ? PRESIDENT_INCUMBENCY_BONUS : 0);
      });
      function scoreWithSwing(cand) { return scoreByCandidate[cand.id]; }
      /* Loyalty puts the own-party candidate first; everything
         below the top choice is re-ordered with extra seeded
         jitter, so the lower preferences differ more. */
      ranked = orderBallotForVoter(ranked, ownPartyCandidate, scoreWithSwing, function (cand) {
        return scoreWithSwing(cand) + seededRandom(voter.name + '|low|' + cand.name) * 2;
      });
      votes[voter.id] = ranked.map(function (c) { return c.id; });
    });
    return votes;
  }

  /* Generate every voter's Yes/No from their party stance and
     their own ideology stance, with a little randomness so
     results can vary between generations. Party loyalty is the
     strong force (a Yes party member votes Yes 70 to 90% of the
     time depending on their outlook, a No party member mirrors
     it), while undecided voters in a Maybe party or with no
     party are swayed by ideology: about 70% Yes when their
     outlook stands for Yes, 30% when it stands for No, and about
     evenly with a small per-person lean when it is Maybe. The
     weights live in core referendumYesChance. Polling samples
     through this same model. */
  function generateReferendumVotes(ref, voters) {
    var votes = {};
    (voters || state.islanders).forEach(function (voter) {
      var party = partyForIslander(voter.id);
      var stance = party ? referendumStanceFor(ref, party.id) : 'maybe';
      var ideologyStance = referendumIdeologyStanceFor(ref, voter.ideology);
      var lean = (seededRandom(voter.name + '|ref') - 0.5) * 0.2;
      var yesChance = referendumYesChance(stance, ideologyStance, lean);
      votes[voter.id] = Math.random() < yesChance ? 'yes' : 'no';
    });
    return votes;
  }

  /* Islanders shape auto votes through their personality family and
     ideology (and a new islander has no stored ballot at all), so
     adding an islander or editing those fields rebuilds the stored
     auto votes of every uncounted election and referendum. Without
     this the real count tallies ballots made under the old values
     while MNN Polling, which samples the model fresh, already
     reflects the change. Manual votes and counted items are locked
     snapshots and stay untouched. */
  function regenerateUncountedAutoVotes() {
    (state.elections || []).forEach(function (election) {
      if (electionIsCounted(election) || election.voteMode === 'manual') return;
      if (getCandidateIds(election).length < MIN_CANDIDATE_COUNT) return;
      setElectionVotes(election, generateVotes(election), 'generated');
      election.tieBreaks = {};
    });
    (state.referendums || []).forEach(function (ref) {
      if (ref.countedAt || ref.result || ref.voteMode === 'manual') return;
      setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
    });
  }

  function regenerateUncountedAutoReferendumVotes() {
    (state.referendums || []).forEach(function (ref) {
      if (ref.countedAt || ref.result || ref.voteMode === 'manual') return;
      setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
    });
  }

  /* The sitting President is the only incumbency input to the
     vote model, and it applies only to President and government
     elections. Polling samples that model fresh, so when forming,
     transferring, retiring, appointing or dissolving changes who
     holds the presidency, stored uncounted auto ballots for the
     next President and government election are rebuilt too.
     Minister-only changes leave the holder unchanged and do not
     reshuffle ballots. Manual and counted elections, and every
     single-office election, stay untouched. */
  function sittingPresidentId() {
    var government = currentGovernment();
    return government && government.president.holder
      ? government.president.holder.holderId : '';
  }

  function refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore) {
    if (sittingPresidentId() === (presidentBefore || '')) return;
    (state.elections || []).forEach(function (election) {
      if (!isCabinetElection(election) || electionIsCounted(election) ||
          election.voteMode === 'manual') return;
      if (getCandidateIds(election).length < MIN_CANDIDATE_COUNT) return;
      setElectionVotes(election, generateVotes(election), 'generated');
      election.tieBreaks = {};
    });
  }

  function sameMemberSet(a, b) {
    var left = (a || []).slice().sort();
    var right = (b || []).slice().sort();
    return left.length === right.length && left.every(function (id, i) { return id === right[i]; });
  }

  /* ---------- Preferential count (ported from the main site) ---------- */

  /* Two-candidate races get one short reveal because first preferences
     are already the final count. Longer counts scale with the final margin. */
  function countDurationMs(result) {
    if (result.rounds.length === 1 && result.rounds[0].remaining.length === 2) return 8000;
    var margin = 0;
    if (result.tcp) {
      var a = result.tcp.counts[result.tcp.candidates[0]];
      var b = result.tcp.counts[result.tcp.candidates[1]];
      margin = Math.abs(a - b) / result.formal;
    } else if (result.rounds.length > 0) {
      var last = result.rounds[result.rounds.length - 1];
      var vals = Object.keys(last.counts).map(function (k) { return last.counts[k]; }).sort(function (x, y) { return y - x; });
      if (vals.length >= 2) margin = (vals[0] - vals[1]) / result.formal;
    }
    var closeness = 1 - Math.min(margin, 0.5) / 0.5;
    return Math.round((30 + closeness * 90) * 1000);
  }

  /* ---------- Pages ---------- */

  function hideAllPages() {
    onboardingEl.hidden = true;
    mainPageEl.hidden = true;
    residentPageEl.hidden = true;
    partyPageEl.hidden = true;
    electionPageEl.hidden = true;
    referendumPageEl.hidden = true;
    pollingHistoryPageEl.hidden = true;
    resultsPageEl.hidden = true;
    historyPageEl.hidden = true;
    officialsPageEl.hidden = true;
  }

  /* Move keyboard focus to the page title on navigation, so keyboard
     users do not have to Tab from the top on every page change. */
  function focusPageTitle(id) {
    var heading = $(id);
    focusWithoutScroll(heading);
  }

  function showMainPage() {
    document.title = 'The Political Dream';
    hideAllPages();
    mainPageEl.hidden = false;
    renderMainPage();
    focusPageTitle('statsIslandName');
    scrollToPageTop();
  }

  function showOnboarding(page) {
    document.title = 'Set up your island - The Political Dream';
    hideAllPages();
    onboardingEl.hidden = false;
    goToPage(page || 1);
  }

  function showResidentPage() {
    document.title = 'Manage islanders - The Political Dream';
    hideAllPages();
    residentPageEl.hidden = false;
    renderResidentPage();
    focusPageTitle('residentPageTitle');
    scrollToPageTop();
  }

  function showPartyPage() {
    document.title = 'Manage parties - The Political Dream';
    hideAllPages();
    partyPageEl.hidden = false;
    $('partyBack').setAttribute('aria-label',
      returnToElectionAfterPartyPage && getEditingElection()
        ? 'Back to election' : 'Back to home');
    renderPartyPage();
    focusPageTitle('partyPageTitle');
    scrollToPageTop();
  }

  /* Live party sync: until an election is counted, a candidate
     slot linked to a Manage parties record mirrors that record:
     name, colour, logo, slogan, policies, ideology, leader
     likeability ratings, swing and members in ranking order. The slot
     candidate follows the Leader, or the Deputy Leader in a
     mayoral election, unless the user explicitly chose another
     candidate in the election. That explicit person stays while
     the party details around them update. Counted elections are
     locked snapshots and never sync. */
  function electionIsCounted(election) {
    return !!(election && (election.countResult || election.countedAt));
  }

  function syncSlotFromManagedParty(election, slot, party, previousRoles) {
    var result = { changed: false, voteChanged: false, candidateFrom: '', candidateTo: '' };
    if (!slot || !party || electionIsCounted(election)) return result;
    function set(field, value, affectsVotes) {
      var same = Array.isArray(value) || (value && typeof value === 'object')
        ? JSON.stringify(slot[field] || (Array.isArray(value) ? [] : {})) === JSON.stringify(value)
        : slot[field] === value;
      if (same) return;
      slot[field] = Array.isArray(value) ? value.slice()
        : (value && typeof value === 'object' ? Object.assign({}, value) : value);
      result.changed = true;
      if (affectsVotes) result.voteChanged = true;
    }
    var previousLeaderId = typeof previousRoles === 'string'
      ? previousRoles : (previousRoles && previousRoles.leaderId) || '';
    var previousDeputyLeaderId = previousRoles &&
      typeof previousRoles === 'object'
      ? (previousRoles.deputyLeaderId || '') : slotPartyDeputyLeaderId(slot);
    var mayoral = electionPolicyKind(election) === 'mayoral';
    var previousDefaultCandidateId = mayoral
      ? (previousDeputyLeaderId || previousLeaderId) : previousLeaderId;
    var defaultCandidateId = partyCandidateIdForElection(party, election);
    if (typeof slot.candidateExplicit !== 'boolean') {
      slot.candidateExplicit = !!(slot.leaderId && defaultCandidateId &&
        slot.leaderId !== defaultCandidateId &&
        slot.leaderId !== previousDefaultCandidateId);
    }
    if (previousDefaultCandidateId &&
        slot.leaderId === previousDefaultCandidateId &&
        defaultCandidateId &&
        defaultCandidateId !== previousDefaultCandidateId) {
      slot.candidateExplicit = false;
    }
    /* Role snapshots only shape ballots when they change the
       likeability this election actually uses: which rating
       applies, its value, or whether the standing candidate
       gets the extra component. Changing the Deputy Leader
       rating does not reshuffle a Presidential election, and
       changing the Leader rating does not reshuffle a mayoral
       election with a Deputy Leader. A pure ranking reorder
       behind an explicit candidate must not reshuffle stored
       auto ballots either. A default candidate change below
       still marks the votes changed. */
    var candidateBeforeSync = slot.leaderId || '';
    var likeabilityBefore = slotLikeabilityInfo(slot, election);
    var likeabilityAfter = slotLikeabilityInfo({
      partyId: party.id,
      partyLeaderId: partyLeaderId(party),
      partyDeputyLeaderId: partyDeputyLeaderId(party),
      leaderLikeability: party.leaderLikeability,
      deputyLeaderLikeability: party.deputyLeaderLikeability,
      memberIds: party.memberIds || [],
      leaderId: candidateBeforeSync
    }, election);
    var bonusBefore = likeabilityBonus(likeabilityBefore.value,
      !!likeabilityBefore.roleId &&
        likeabilityBefore.roleId === candidateBeforeSync);
    var bonusAfter = likeabilityBonus(likeabilityAfter.value,
      !!likeabilityAfter.roleId &&
        likeabilityAfter.roleId === candidateBeforeSync);
    if (bonusBefore !== bonusAfter) result.voteChanged = true;
    set('partyLeaderId', partyLeaderId(party), false);
    set('partyDeputyLeaderId', partyDeputyLeaderId(party), false);
    set('name', party.name || '', false);
    set('colour', partyColour(party), false);
    set('logoId', party.logoId, false);
    set('slogan', party.slogan || '', false);
    set('presidentialPolicy', party.presidentialPolicy || '', false);
    set('mayoralPolicy', party.mayoralPolicy || '', false);
    var policyKind = electionPolicyKind(election);
    set('policyKind', policyKind, false);
    set('policy', recordPolicyText(party, policyKind), false);
    var rankedMembers = rankedMemberIds(party.memberIds || [], partyLeaderId(party), partyDeputyLeaderId(party));
    /* Ranking order alone does not shape votes, so a pure reorder
       updates the slot without reshuffling stored auto ballots.
       Only a change to who is a member does that. */
    set('memberIds', rankedMembers, !sameMemberSet(slot.memberIds, rankedMembers));
    set('swing', party.swing || {}, true);
    set('ideology', normaliseIdeology(party.ideology), true);
    var likeability = normaliseLikeability(party.leaderLikeability);
    set('leaderLikeability', likeability === null ? 0 : likeability, false);
    var deputyLikeability =
      normaliseLikeability(party.deputyLeaderLikeability);
    set('deputyLeaderLikeability',
      deputyLikeability === null ? 0 : deputyLikeability, false);
    if (slot.partyDeleted) { slot.partyDeleted = false; slot.deletedPartyId = ''; result.changed = true; }
    if (slot.isDraft) { slot.isDraft = false; result.changed = true; }
    if (slot.isIndependent) { slot.isIndependent = false; result.changed = true; }
    if (typeof slot.independentIdentityAuto === 'boolean') {
      clearIndependentIdentity(slot);
      result.changed = true;
    }
    if (!slot.candidateExplicit && defaultCandidateId &&
        slot.leaderId !== defaultCandidateId) {
      var duplicate = election.parties.some(function (other) {
        return other !== slot && other.leaderId === defaultCandidateId;
      });
      if (!duplicate) {
        result.candidateFrom = slot.leaderId || '';
        result.candidateTo = defaultCandidateId;
        slot.leaderId = defaultCandidateId;
        result.changed = true;
        result.voteChanged = true;
      }
    }
    if (slot.candidateExplicit && slot.leaderId === defaultCandidateId) {
      slot.candidateExplicit = false;
      result.changed = true;
    }
    return result;
  }

  function syncElectionFromManagedParties(election, previousLeaders) {
    if (!election || electionIsCounted(election)) return false;
    var changed = false;
    var voteChanged = false;
    var replacements = {};
    election.parties.forEach(function (slot) {
      if (!slot.partyId) return;
      var party = partyById(slot.partyId);
      if (!party) {
        if (!slot.partyDeleted) {
          slot.partyDeleted = true;
          slot.deletedPartyId = slot.partyId;
          slot.partyId = '';
          slot.candidateExplicit = true;
          changed = true;
        }
        return;
      }
      var previousRoles = previousLeaders && previousLeaders[party.id];
      var synced = syncSlotFromManagedParty(election, slot, party, previousRoles);
      if (synced.changed) changed = true;
      if (synced.voteChanged) voteChanged = true;
      if (synced.candidateFrom && synced.candidateTo) {
        replacements[synced.candidateFrom] = synced.candidateTo;
      }
    });
    if (!changed) return false;
    if (voteChanged) {
      if (election.voteMode === 'manual') {
        var candidateIds = getCandidateIds(election);
        Object.keys(election.votes || {}).forEach(function (voterId) {
          election.votes[voterId] = (election.votes[voterId] || [])
            .map(function (candidateId) {
              return replacements[candidateId] || candidateId;
            })
            .filter(function (candidateId, index, ballot) {
              return candidateIds.indexOf(candidateId) !== -1 &&
                ballot.indexOf(candidateId) === index;
            });
        });
      } else if (getCandidateIds(election).length >= MIN_CANDIDATE_COUNT) {
        setElectionVotes(election, generateVotes(election), 'generated');
      }
      election.tieBreaks = {};
    }
    return true;
  }

  function syncAllElectionsFromManagedParties(previousLeaders) {
    var changed = false;
    state.elections.forEach(function (election) {
      if (syncElectionFromManagedParties(election, previousLeaders)) changed = true;
    });
    return changed;
  }

  function showElectionPage(electionId) {
    editingElectionId = electionId;
    var electionTitle = electionById(electionId);
    document.title = (electionTitle ? electionTitle.name : 'Election') + ' - The Political Dream';
    hideAllPages();
    electionPageEl.hidden = false;
    renderElectionPage();
    focusPageTitle('electionPageTitle');
    scrollToPageTop();
  }

  /* returnPage names a non-home origin ('polling' or
     'election'); the scroll position at opening is kept so Back
     lands where the user left that page. */
  function captureReturn(returnPage) {
    if (!returnPage) return null;
    return { page: returnPage,
      scrollY: window.scrollY || window.pageYOffset || 0 };
  }

  function backLabelFor(returnInfo) {
    if (returnInfo && returnInfo.page === 'polling') {
      return 'Back to polling history';
    }
    if (returnInfo && returnInfo.page === 'election') {
      return 'Back to election';
    }
    return 'Back to home';
  }

  function showReferendumPage(referendumId, returnPage) {
    editingReferendumId = referendumId;
    referendumReturn = captureReturn(returnPage);
    document.title = 'Referendum - The Political Dream';
    hideAllPages();
    referendumPageEl.hidden = false;
    $('referendumBack').setAttribute('aria-label',
      backLabelFor(referendumReturn));
    renderReferendumPage();
    focusPageTitle('referendumPageTitle');
    scrollToPageTop();
  }

  /* restore carries a return trip from a result opened here:
     same selected vote, same scroll position, focus back on the
     Final result action. A plain visit starts at the top. */
  function showPollingHistoryPage(restore) {
    document.title = 'Polling history - The Political Dream';
    hideAllPages();
    pollingHistoryPageEl.hidden = false;
    renderPollingHistory();
    if (restore) {
      var root = document.documentElement;
      var previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, restore.scrollY || 0);
      root.style.scrollBehavior = previous;
      var openBtn = document.querySelector('.polling-final-result-open');
      if (openBtn) focusWithoutScroll(openBtn);
      else focusPageTitle('pollingHistoryPageTitle');
      return;
    }
    focusPageTitle('pollingHistoryPageTitle');
    scrollToPageTop();
  }

  function showResultsPage(electionId, returnPage) {
    resultsElectionId = electionId;
    resultsReturn = captureReturn(returnPage);
    resultsVotesResetPending = true;
    var resultsTitle = electionById(electionId);
    document.title = (resultsTitle ? resultsTitle.name : 'Election') + ' results - The Political Dream';
    hideAllPages();
    resultsPageEl.hidden = false;
    $('resultsBack').setAttribute('aria-label',
      backLabelFor(resultsReturn));
    renderResultsPage();
    focusPageTitle('resultsPageTitle');
    scrollToPageTop();
  }

  /* Back from results or a referendum: return to the page the
     result was opened from, or home for main-page entries. */
  function leaveResultsPage() {
    var returnInfo = resultsReturn;
    resultsReturn = null;
    if (returnInfo && returnInfo.page === 'polling') {
      showPollingHistoryPage(returnInfo);
    } else if (returnInfo && returnInfo.page === 'election' &&
        electionById(resultsElectionId)) {
      showElectionPage(resultsElectionId);
      var root = document.documentElement;
      var previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, returnInfo.scrollY || 0);
      root.style.scrollBehavior = previous;
      var seeResults = document.querySelector('.count-results-btn');
      if (seeResults) focusWithoutScroll(seeResults);
    } else {
      showMainPage();
    }
  }

  function leaveReferendumPage() {
    var returnInfo = referendumReturn;
    referendumReturn = null;
    if (returnInfo && returnInfo.page === 'polling') {
      showPollingHistoryPage(returnInfo);
    } else {
      showMainPage();
    }
  }

  function showHistoryPage() {
    document.title = 'History of officials - The Political Dream';
    hideAllPages();
    historyPageEl.hidden = false;
    renderHistoryPage();
    focusPageTitle('historyPageTitle');
    scrollToPageTop();
  }

  function showOfficialsPage() {
    document.title = officialsTitle(currentGovernment()) + ' - The Political Dream';
    hideAllPages();
    officialsPageEl.hidden = false;
    renderOfficialsPage();
    focusPageTitle('officialsPageTitle');
    scrollToPageTop();
  }

  /* ---------- History of officials ---------- */

