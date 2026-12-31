/* The Political Dream: History archive, terms, timeline and statistics.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['history'] = 188;
  /* A free-text note per official (per term), keyed by the term id.
     The note explains why an official left office or any other
     context. It is stored on state, so save() keeps it. */
  function officialNoteFor(termId) {
    var notes = state.officialNotes || {};
    return typeof notes[termId] === 'string' ? notes[termId] : '';
  }

  function saveOfficialNote(termId, value) {
    if (!state.officialNotes || typeof state.officialNotes !== 'object' || Array.isArray(state.officialNotes)) state.officialNotes = {};
    var note = String(value == null ? '' : value).trim();
    if (note) state.officialNotes[termId] = note;
    else delete state.officialNotes[termId];
    pendingNoteTermId = null;
    pendingNoteDraft = null;
    save();
    renderHistoryPage();
    focusNoteButton(termId);
  }

  /* Return focus to the exhibit's Add/Edit note button after the
     editor closes. */
  function focusNoteButton(termId) {
    var card = document.querySelector('[data-term-id="' + termId + '"]');
    var btn = card && card.querySelector('.history-note-row-btn');
    if (btn) focusWithoutScroll(btn);
  }

  /* History at a glance is about time and who holds office now,
     not cumulative counts that grow forever. Government leader
     time is attributed only to the leader's party or named
     independent, never to every coalition partner. Office time
     sums office-holder days, so overlapping offices count
     separately. Archived offices remain included. */
  function historyDurationDays(start, end) {
    return Math.max(0, Math.floor(((end || Date.now()) - start) / 86400000));
  }
  function historyDaysLabel(days) {
    if (days < 1) return 'Under a day';
    return days + (days === 1 ? ' day' : ' days');
  }
  function historyDurationSlices(map, totalDays) {
    var slices = Object.keys(map).map(function (key) { return map[key]; })
      .sort(function (a, b) {
        return b.days - a.days || a.label.localeCompare(b.label);
      });
    if (slices.length > 6) {
      var other = { label: 'Other', colour: '#757575', logoId: null, days: 0 };
      slices.slice(6).forEach(function (slice) { other.days += slice.days; });
      slices = slices.slice(0, 6).concat([other]);
    }
    slices.forEach(function (slice) {
      slice.pct = totalDays ? Math.round(slice.days / totalDays * 1000) / 10 : 0;
    });
    if (totalDays && slices.length > 1) {
      var sum = slices.reduce(function (total, slice) { return total + slice.pct; }, 0);
      slices[0].pct = Math.round((slices[0].pct + 100 - sum) * 10) / 10;
    }
    return slices;
  }
  function addHistoryDuration(map, key, label, colour, logoId, days, at) {
    if (!map[key]) {
      map[key] = { label: label, colour: colour || '#757575',
        logoId: typeof logoId === 'number' ? logoId : null,
        days: 0, latestAt: at || 0 };
    }
    var slice = map[key];
    slice.days += days;
    if ((at || 0) >= slice.latestAt) {
      slice.latestAt = at || 0;
      slice.label = label;
      slice.colour = colour || slice.colour;
      if (typeof logoId === 'number') slice.logoId = logoId;
    }
  }
  function longestHistoryService(serviceByPerson) {
    var longest = null;
    Object.keys(serviceByPerson).forEach(function (key) {
      var entry = serviceByPerson[key];
      if (!longest || entry.days > longest.days ||
          (entry.days === longest.days &&
            entry.name.localeCompare(longest.name) < 0)) {
        longest = entry;
      }
    });
    return longest;
  }
  function addHistoryService(map, id, name, party, title, days, at) {
    var key = id || name;
    if (!map[key]) {
      map[key] = { name: name, id: id, party: party, title: title,
        days: 0, terms: 0, latestAt: at || 0 };
    }
    var entry = map[key];
    entry.days += days;
    entry.terms += 1;
    if ((at || 0) >= entry.latestAt) {
      entry.latestAt = at || 0;
      entry.name = name;
      entry.party = party;
      entry.title = title;
    }
  }

  function buildHistoryStats(wings) {
    var allTerms = [];
    wings.forEach(function (wing) {
      wing.terms.forEach(function (term) { allTerms.push(term); });
    });
    var electedTerms = allTerms.filter(function (term) { return !term.appointed; });
    var appointedTerms = allTerms.filter(function (term) { return term.appointed; });
    function summarise(terms) {
      var byParty = Object.create(null);
      var byPerson = Object.create(null);
      var totalDays = 0;
      terms.forEach(function (term) {
        var days = historyDurationDays(term.electedAt, term.endAt);
        totalDays += days;
        var label = slotPartyDisplayName(term.party, term.winnerName);
        var partyKey = term.party && term.party.partyId
          ? 'party:' + term.party.partyId
          : (term.party && term.party.isIndependent
            ? 'independent:' + (term.winnerId || term.winnerName)
            : 'label:' + label);
        addHistoryDuration(byParty, partyKey, label,
          term.party ? partyColour(term.party) : '#757575',
          term.party ? term.party.logoId : null, days, term.electedAt);
        addHistoryService(byPerson, term.winnerId, term.winnerName,
          term.party, term.title, days, term.electedAt);
      });
      return {
        totalDays: totalDays,
        byParty: historyDurationSlices(byParty, totalDays),
        longest: longestHistoryService(byPerson)
      };
    }
    var elected = summarise(electedTerms);
    var appointed = summarise(appointedTerms);
    var currentOffices = allTerms.filter(function (term) { return !term.endAt; })
      .map(function (term) {
        return {
          title: term.title,
          name: term.winnerName,
          id: term.winnerId,
          party: term.party,
          appointed: !!term.appointed,
          since: term.electedAt,
          days: historyDurationDays(term.electedAt, null)
        };
      }).sort(function (a, b) {
        return (a.appointed === b.appointed ? 0 : a.appointed ? 1 : -1) ||
          a.title.localeCompare(b.title) || a.name.localeCompare(b.name);
      });
    return {
      electedTerms: electedTerms.length,
      appointedTerms: appointedTerms.length,
      electedDays: elected.totalDays,
      appointedDays: appointed.totalDays,
      byParty: elected.byParty,
      appointedByParty: appointed.byParty,
      longest: elected.longest,
      longestAppointed: appointed.longest,
      currentOffices: currentOffices
    };
  }

  /* The plain-language outcome of a formed government. Core
     derives lost versus returned from the successor election:
     lost means an election counted while this government was
     sitting formed a different set of governing parties, and
     returned means exactly the same governing parties formed
     again. Dissolved stays dissolved, and replaced is only the
     neutral fallback for records that cannot prove that election
     timing. Office terms keep their own Replaced label. */
  function governmentEndOutcome(government) {
    if (!government || government.isCurrent || !government.endReason) {
      return 'current';
    }
    if (government.endReason === 'dissolved') return 'dissolved';
    if (government.endOutcome === 'lost' ||
        government.endOutcome === 'returned' ||
        government.endOutcome === 'replaced') {
      return government.endOutcome;
    }
    return 'replaced';
  }

  function governmentEndLabel(government) {
    var outcome = governmentEndOutcome(government);
    if (outcome === 'lost') return 'Lost';
    if (outcome === 'returned') return 'Re-elected';
    if (outcome === 'dissolved') return 'Dissolved';
    if (outcome === 'replaced') return 'Replaced';
    return 'Current';
  }

  function buildGovernmentHistoryStats(governments) {
    var byParty = Object.create(null);
    var byLeader = Object.create(null);
    var totalLeaderDays = 0;
    governments.forEach(function (government) {
      government.president.terms.forEach(function (term) {
        var days = historyDurationDays(term.startedAt,
          term.endAt || government.endAt);
        totalLeaderDays += days;
        addHistoryDuration(byParty,
          term.partyKey || ('label:' + partyDisplayName(term.party, term.holderName)),
          partyDisplayName(term.party, term.holderName),
          partyColour(term.party),
          term.party ? term.party.logoId : null,
          days, term.startedAt);
        addHistoryService(byLeader, term.holderId, term.holderName,
          term.party, government.leaderTitle, days, term.startedAt);
      });
    });
    var current = governments.filter(function (government) {
      return government.isCurrent;
    })[0] || null;
    var latest = governments[0] || null;
    return {
      current: current,
      latest: latest,
      longestLeader: longestHistoryService(byLeader),
      totalLeaderDays: totalLeaderDays,
      leaderTimeByParty: historyDurationSlices(byParty, totalLeaderDays)
    };
  }

  /* A compact duration breakdown. Rows state days and share in
     text, so bar length is never the only way to read the data.
     One decimal place keeps small shares honest while the
     displayed shares still add to 100.0. */
  function historyDurationChart(title, slices, totalDays, note) {
    var figure = document.createElement('div');
    figure.className = 'history-chart history-bar-chart history-duration-chart';
    var heading = document.createElement('h5');
    heading.className = 'history-chart-title';
    heading.textContent = title;
    figure.appendChild(heading);
    if (!totalDays) {
      var empty = document.createElement('p');
      empty.className = 'history-duration-empty';
      empty.textContent = 'No full day has elapsed yet, so there is no time to share out.';
      figure.appendChild(empty);
    }
    var list = document.createElement('ul');
    list.className = 'history-bars';
    slices.forEach(function (slice) {
      var item = document.createElement('li');
      item.className = 'history-bar-row';
      var head = document.createElement('div');
      head.className = 'history-bar-head';
      if (typeof slice.logoId === 'number') {
        head.appendChild(createPartyLogo(slice.colour, slice.logoId, 'small'));
      } else {
        var swatch = document.createElement('span');
        swatch.className = 'history-legend-swatch';
        setChartColourVars(swatch, slice.colour);
        swatch.setAttribute('aria-hidden', 'true');
        head.appendChild(swatch);
      }
      var label = document.createElement('span');
      label.className = 'history-bar-label';
      label.textContent = slice.label;
      head.appendChild(label);
      var value = document.createElement('span');
      value.className = 'history-bar-value';
      value.textContent = historyDaysLabel(slice.days) +
        (totalDays ? ' · ' + slice.pct.toFixed(1) + '%' : '');
      head.appendChild(value);
      item.appendChild(head);
      var track = document.createElement('div');
      track.className = 'history-bar-track';
      track.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('div');
      fill.className = 'history-bar-fill';
      setChartColourVars(fill, slice.colour);
      fill.style.width = (totalDays ? slice.days / totalDays * 100 : 0) + '%';
      track.appendChild(fill);
      item.appendChild(track);
      list.appendChild(item);
    });
    figure.appendChild(list);
    if (note) {
      var noteLine = document.createElement('p');
      noteLine.className = 'history-duration-note';
      noteLine.textContent = note;
      figure.appendChild(noteLine);
    }
    return figure;
  }

  /* Governments in the archive: one card per formed government,
     most recent first, with its President terms and who held
     each portfolio. A government is not an office wing, so a
     government President and a single-office President never
     merge. Result reports keep the original formation; this is
     where handovers, retirements, appointments, dissolutions
     and replacements are recorded. */
  function governmentTermEndText(term) {
    if (!term.endReason) return 'Currently in office';
    if (term.endReason === 'retired') return 'Retired ' + formatShortDate(term.endAt);
    if (term.endReason === 'transferred') {
      return 'Transferred ' + formatShortDate(term.endAt) + ' to ' + term.transferredTo;
    }
    if (term.endReason === 'dissolved') {
      return 'Government dissolved ' + formatShortDate(term.endAt);
    }
    if (term.endReason === 'superseded') {
      if (term.endOutcome === 'lost') {
        return 'Lost government ' + formatShortDate(term.endAt);
      }
      if (term.endOutcome === 'returned') {
        return 'Government re-elected ' + formatShortDate(term.endAt);
      }
      return 'Replaced by a new government ' + formatShortDate(term.endAt);
    }
    return formatShortDate(term.endAt);
  }

  /* Tracked policy for a government or office term in History,
     current terms included so a current card carries the same
     flat policy section as an ended one instead of empty space.
     A term taken over by transfer is the exception: the policy
     waits until that successor term ends, so it is never shown
     twice for one election. The snapshot and status belong to
     the election, so they survive party edits, party deletion
     and save/load, and the status can be corrected here. When
     the winning slot recorded no policy, a small honest line
     stands in its place. */
  function buildHistoryPolicy(electionId, context) {
    var election = electionId ? electionById(electionId) : null;
    var tracker = election ? buildPolicyTracker(election,
      { history: true, context: context }) : null;
    if (tracker) return tracker;
    var empty = document.createElement('p');
    empty.className = 'history-policy-empty';
    empty.textContent = 'No tracked policy for this term.';
    return empty;
  }

  function buildGovernmentHistorySection(governments) {
    var section = document.createElement('section');
    section.className = 'history-governments';
    var head = document.createElement('div');
    head.className = 'history-wing-head';
    var title = document.createElement('h3');
    title.className = 'history-wing-title';
    title.textContent = 'Governments';
    head.appendChild(title);
    section.appendChild(head);

    governments.forEach(function (government) {
      var card = document.createElement('article');
      card.className = 'gov-history-card';
      card.setAttribute('data-election-id', government.electionId);
      var statusText = governmentEndLabel(government);
      var badge = document.createElement('span');
      badge.className = 'history-status gov-history-status history-status-' +
        (government.isCurrent ? 'current'
          : governmentEndOutcome(government) === 'dissolved' ? 'retired'
          : governmentEndOutcome(government));
      badge.textContent = statusText;
      card.appendChild(badge);
      var heading = document.createElement('h4');
      heading.className = 'gov-history-title';
      heading.textContent = joinNames(governingPartyNames(government)) +
        (government.isCoalition ? ' coalition government' : ' government');
      card.appendChild(heading);
      var summary = document.createElement('p');
      summary.className = 'gov-history-summary';
      summary.textContent = 'Formed ' + formatShortDate(government.formedAt) +
        ' from ' + government.electionName + ' · Cabinet of ' +
        government.cabinet.length +
        (government.cabinet.length === 1 ? ' portfolio' : ' portfolios') +
        (government.endAt
          ? ' · ' + governmentEndLabel(government) + ' ' +
            formatShortDate(government.endAt)
          : ' · In office');
      card.appendChild(summary);

      var pmTitle = document.createElement('h5');
      pmTitle.className = 'gov-history-subtitle';
      pmTitle.textContent = government.leaderTitle;
      card.appendChild(pmTitle);
      var pmList = document.createElement('div');
      pmList.className = 'gov-history-terms';
      government.president.terms.slice().reverse().forEach(function (term) {
        var item = document.createElement('div');
        item.className = 'gov-history-term';
        item.dataset.termId = term.termId;
        var colour = partyColour(term.party);
        if (term.islander) item.appendChild(createTemplateAvatar(term.islander, 'small', colour));
        var copy = document.createElement('div');
        copy.className = 'gov-history-term-copy';
        var name = document.createElement('strong');
        name.className = 'gov-history-term-name';
        name.textContent = term.islander ? displayName(term.islander) : term.holderName;
        copy.appendChild(name);
        var partyLine = document.createElement('span');
        partyLine.className = 'gov-history-term-party';
        partyLine.textContent = partyDisplayName(term.party, term.holderName);
        copy.appendChild(partyLine);
        var plaque = document.createElement('dl');
        plaque.className = 'history-plaque gov-history-plaque';
        function plaqueLine(label, value) {
          var dt = document.createElement('dt');
          dt.textContent = label;
          var dd = document.createElement('dd');
          dd.textContent = value;
          plaque.appendChild(dt);
          plaque.appendChild(dd);
        }
        if (term.viaAppointment) {
          plaqueLine('Took office', 'Appointed ' + formatShortDate(term.startedAt) +
            (term.transferredFrom ? ' after ' + term.transferredFrom + ' retired' : ''));
        } else if (term.viaTransfer) {
          plaqueLine('Took office', 'By transfer from ' + term.transferredFrom +
            ' · ' + formatShortDate(term.startedAt));
        } else {
          plaqueLine('Formed government', formatShortDate(term.startedAt) +
            ' · ' + government.electionName);
        }
        plaqueLine('Status', governmentTermEndText(term));
        var termNote = officialNoteFor(term.termId);
        var noteDt = document.createElement('dt');
        noteDt.textContent = 'Note';
        plaque.appendChild(noteDt);
        var noteDd = document.createElement('dd');
        noteDd.className = 'history-plaque-note';
        function openGovNoteEditor() {
          pendingNoteTermId = term.termId;
          renderHistoryPage();
          var input = document.querySelector('.history-note-editor .history-note-input');
          if (input) focusWithoutScroll(input);
        }
        if (termNote) {
          var noteText = document.createElement('span');
          noteText.className = 'history-plaque-note-text';
          noteText.textContent = termNote;
          noteDd.appendChild(noteText);
          var noteEditBtn = document.createElement('button');
          noteEditBtn.type = 'button';
          noteEditBtn.className = 'history-note-row-btn';
          noteEditBtn.setAttribute('aria-label', 'Edit note for ' + term.holderName);
          noteEditBtn.textContent = 'Edit';
          noteEditBtn.addEventListener('click', openGovNoteEditor);
          noteDd.appendChild(noteEditBtn);
        } else {
          var noteAddBtn = document.createElement('button');
          noteAddBtn.type = 'button';
          noteAddBtn.className = 'history-note-row-btn is-text';
          noteAddBtn.setAttribute('aria-label', 'Add a note for ' + term.holderName);
          noteAddBtn.textContent = 'Add a note';
          noteAddBtn.addEventListener('click', openGovNoteEditor);
          noteDd.appendChild(noteAddBtn);
        }
        plaque.appendChild(noteDd);
        copy.appendChild(plaque);
        if (pendingNoteTermId === term.termId) {
          var editor = document.createElement('div');
          editor.className = 'history-note-editor';
          var noteInput = document.createElement('textarea');
          noteInput.className = 'history-note-input';
          noteInput.rows = 3;
          noteInput.maxLength = 500;
          noteInput.placeholder = 'Why did this official leave office? Any other context.';
          noteInput.setAttribute('aria-label', 'Note for ' + term.holderName);
          noteInput.value = pendingNoteDraft &&
            pendingNoteDraft.termId === term.termId
            ? pendingNoteDraft.value : termNote;
          noteInput.addEventListener('input', function () {
            pendingNoteDraft = { termId: term.termId,
              value: noteInput.value };
          });
          editor.appendChild(noteInput);
          var editorActions = document.createElement('div');
          editorActions.className = 'form-actions';
          var noteCancel = document.createElement('button');
          noteCancel.type = 'button';
          noteCancel.className = 'btn btn-secondary';
          noteCancel.textContent = 'Cancel';
          noteCancel.addEventListener('click', function () {
            pendingNoteTermId = null;
            pendingNoteDraft = null;
            renderHistoryPage();
            focusNoteButton(term.termId);
          });
          var noteSave = document.createElement('button');
          noteSave.type = 'button';
          noteSave.className = 'btn btn-primary';
          noteSave.textContent = 'Save note';
          noteSave.addEventListener('click', function () {
            saveOfficialNote(term.termId, noteInput.value);
          });
          editorActions.appendChild(noteCancel);
          editorActions.appendChild(noteSave);
          editor.appendChild(editorActions);
          copy.appendChild(editor);
        }
        item.appendChild(copy);
        pmList.appendChild(item);
      });
      if (government.president.terms.length === 0) {
        var noLeaderLine = document.createElement('p');
        noLeaderLine.className = 'gov-history-vacant gov-history-no-leader';
        noLeaderLine.textContent = government.isCurrent
          ? 'Leader to be appointed. Appoint a ' + government.leaderTitle +
            ' from Manage officials.'
          : 'No ' + government.leaderTitle + ' was appointed for this government.';
        pmList.appendChild(noLeaderLine);
      } else if (government.president.vacant && government.isCurrent) {
        var vacant = document.createElement('p');
        vacant.className = 'gov-history-vacant';
        vacant.textContent = 'The ' + government.leaderTitle +
          ' role is vacant. Appoint a replacement from Manage officials.';
        pmList.appendChild(vacant);
      }
      card.appendChild(pmList);
      {
        var govPolicy = buildHistoryPolicy(government.electionId,
          government.isCurrent
            ? 'This government is currently in office.'
            : governmentEndOutcome(government) === 'lost'
            ? 'This government lost the election and left office on ' +
              formatShortDate(government.endAt) + '.'
            : governmentEndOutcome(government) === 'returned'
              ? 'This government was re-elected and formed again on ' +
                formatShortDate(government.endAt) + '.'
              : governmentEndOutcome(government) === 'dissolved'
                ? 'This government was dissolved on ' +
                  formatShortDate(government.endAt) + '.'
                : 'This government was replaced on ' +
                  formatShortDate(government.endAt) + '.');
        if (govPolicy) card.appendChild(govPolicy);
      }

      var cabinetTitle = document.createElement('h5');
      cabinetTitle.className = 'gov-history-subtitle';
      cabinetTitle.textContent = 'Cabinet';
      card.appendChild(cabinetTitle);
      var cabinetList = document.createElement('ul');
      cabinetList.className = 'gov-history-cabinet';
      government.cabinet.forEach(function (entry) {
        var item = document.createElement('li');
        item.className = 'gov-history-portfolio';
        item.setAttribute('data-portfolio-id', entry.portfolioId);
        var last = entry.terms[entry.terms.length - 1] || null;
        var shown = entry.holder || last;
        if (shown) setChartColourVars(item, partyColour(shown.party));
        if (shown && shown.islander) {
          item.appendChild(createTemplateAvatar(
            shown.islander, 'small', partyColour(shown.party)));
        }
        var copy = document.createElement('div');
        copy.className = 'gov-history-portfolio-copy';
        var portfolioTitle = document.createElement('strong');
        portfolioTitle.className = 'gov-history-portfolio-title';
        portfolioTitle.textContent = entry.displayTitle;
        copy.appendChild(portfolioTitle);
        if (shown) {
          var minister = document.createElement('span');
          minister.className = 'gov-history-portfolio-minister';
          minister.textContent = shown.islander
            ? displayName(shown.islander) : shown.holderName;
          copy.appendChild(minister);
          var party = document.createElement('span');
          party.className = 'gov-history-portfolio-party';
          party.textContent = partyDisplayName(shown.party, shown.holderName);
          copy.appendChild(party);
        } else {
          var vacant = document.createElement('span');
          vacant.className = 'gov-history-portfolio-vacant';
          vacant.textContent = 'Vacant';
          copy.appendChild(vacant);
        }
        var detail = '';
        if (entry.vacant && government.isCurrent && entry.retirement) {
          detail = 'Vacant since ' + formatShortDate(entry.retirement.retiredAt);
        } else if (last && last.endReason === 'retired') {
          detail = 'Retired ' + formatShortDate(last.endAt);
        }
        if (entry.terms.length > 1) {
          var earlier = entry.terms.slice(0, -1).map(function (term, index) {
            var label = term.party && term.party.isIndependent
              ? partyDisplayName(term.party, term.holderName)
              : term.holderName + ' (' +
                partyDisplayName(term.party, term.holderName) + ')';
            if (index > 0) {
              label += term.viaAppointment ? ' by appointment' : ' by transfer';
            }
            return label;
          }).join(', then ');
          detail = detail ? detail + ' · Previously ' + earlier
            : 'Previously ' + earlier;
        }
        if (detail) {
          var detailLine = document.createElement('span');
          detailLine.className = 'gov-history-portfolio-detail';
          detailLine.textContent = detail;
          copy.appendChild(detailLine);
        }
        item.appendChild(copy);
        cabinetList.appendChild(item);
      });
      card.appendChild(cabinetList);
      section.appendChild(card);
    });
    return section;
  }

  /* The museum gallery: an MNN archive masthead, a lede built from the
     real counts, then one wing per office with a framed exhibit for
     each term. Only dates, names and counts from the real elections
     and retired occupiers are shown; nothing is invented. */
  /* Whether the Archived offices subsection on History is open.
     It starts hidden on every load; keeping the choice here
     means editing a note inside it does not collapse it. */
  var historyArchivedOpen = false;

  /* Term timeline for History: governments and office terms
     (the leaders) on one horizontal axis, oldest first.
     Counted referendums appear inside the selected term
     detail for the period they were counted in. Government
     entries come before
     office entries in the data order, and each row is a
     button that expands its detail below its chart. Charts
     scroll sideways inside their card on phones, so the
     page itself never overflows. */
  function historyPolicyInfo(electionId) {
    if (!electionId) return null;
    var election = electionById(electionId);
    if (!election) return null;
    var trackerState = policyTrackerState(election);
    if (!trackerState) return null;
    return {
      status: trackerState.status,
      statusLabel: policyStatusLabel(trackerState.status),
      partyName: trackerState.snapshot.partyName,
      policy: trackerState.snapshot.policy,
      policyKind: trackerState.snapshot.policyKind || 'key',
      colour: trackerState.snapshot.colour
    };
  }

  var selectedTimelineEntryId = null;
  function buildHistoryTimeline(governments, allWings) {
    var leaderEntries = [];
    governments.slice().reverse().forEach(function (government) {
      var governingNames = joinNames(governingPartyNames(government));
      var governmentEnd = government.endAt || Date.now();
      var segments = [];
      var cursor = government.formedAt;
      function governmentEndStatus() {
        return governmentEndLabel(government);
      }
      function pushVacantSegment(start, end, status) {
        if (!(end > start)) return;
        segments.push({
          id: 'government:' + government.electionId + ':vacant:' + start,
          kind: 'Government',
          label: government.leaderTitle +
            (start === government.formedAt &&
              !government.president.terms.some(function (term) {
                return term.startedAt <= start;
              }) ? ' to be appointed' : ' vacant'),
          sublabel: governingNames,
          detail: governingNames + ' · ' + government.electionName,
          start: start,
          end: end,
          current: !government.endAt && end >= governmentEnd,
          status: status,
          colour: partyColour(government.governingParties[0]),
          person: null,
          personId: null,
          personName: null,
          role: government.leaderTitle,
          policy: null,
          source: government.electionName,
          order: 0
        });
      }
      government.president.terms.forEach(function (term) {
        if (term.startedAt > cursor) {
          pushVacantSegment(cursor, term.startedAt, 'Vacant');
        }
        var termEnd = term.endAt || governmentEnd;
        segments.push({
          id: 'government:' + government.electionId + ':' + term.termId,
          kind: 'Government',
          label: term.holderName + ' · ' + government.leaderTitle,
          sublabel: governingNames,
          detail: governingNames + ' · ' + government.electionName +
            (term.viaTransfer ? ' · Took office by transfer'
              : (term.viaAppointment ? ' · Took office by appointment' : '')),
          start: term.startedAt,
          end: termEnd,
          current: !term.endAt && !government.endAt,
          status: term.endReason === 'retired' ? 'Retired'
            : (term.endReason === 'transferred' ? 'Transferred'
              : (term.endReason === 'dissolved' ||
                  term.endReason === 'superseded'
                  ? governmentEndStatus() : 'Current')),
          colour: partyColour(term.party),
          person: term.holderId ? islanderById(term.holderId) : null,
          personId: term.holderId || null,
          personName: term.holderName,
          role: government.leaderTitle,
          policy: null,
          source: term.viaTransfer
            ? 'Took office by transfer from ' + term.transferredFrom
            : (term.viaAppointment
              ? 'Took office by appointment'
              : government.electionName),
          order: 0
        });
        cursor = Math.max(cursor, termEnd);
      });
      if (cursor < governmentEnd || !segments.length) {
        pushVacantSegment(cursor, governmentEnd,
          government.endAt ? governmentEndStatus() : 'Vacant');
      }
      if (government.endAt && segments.length) {
        segments[segments.length - 1].policy =
          historyPolicyInfo(government.electionId);
      }
      leaderEntries = leaderEntries.concat(segments);
    });
    allWings.forEach(function (wing) {
      wing.terms.forEach(function (term) {
        leaderEntries.push({
          id: 'term:' + term.termId,
          kind: term.appointed ? 'Appointed office' : 'Office',
          label: (term.winnerName || 'Vacant') + ' · ' + wing.title,
          sublabel: slotPartyDisplayName(term.party, term.winnerName),
          detail: slotPartyDisplayName(term.party, term.winnerName) +
            (wing.ended ? ' · Archived office' : ''),
          source: term.viaTransfer
            ? 'Took office by transfer from ' + term.transferredFrom
            : (term.appointed ? 'Appointed' : term.electionName),
          archived: !!wing.ended,
          start: term.electedAt,
          end: term.endAt || Date.now(),
          current: !term.endAt,
          status: wing.ended ? 'Archived'
            : (term.endReason === 'retired' ? 'Retired'
              : (term.endReason === 'transferred' ? 'Transferred'
                : (term.endReason === 'replaced' ? 'Replaced' : 'Current'))),
          colour: partyColour(term.party),
          person: term.winnerId ? islanderById(term.winnerId) : null,
          personId: term.winnerId || null,
          personName: term.winnerName || null,
          role: wing.title,
          policy: term.endReason && term.endReason !== 'transferred'
            ? historyPolicyInfo(term.electionId) : null,
          order: 1
        });
      });
    });
    var countedReferendums = [];
    (state.referendums || []).forEach(function (ref) {
      if (!ref.countedAt || !ref.result) return;
      var yes = Number(ref.result.yes) || 0;
      var no = Number(ref.result.no) || 0;
      var total = yes + no;
      countedReferendums.push({
        id: ref.id,
        question: ref.question,
        countedAt: ref.countedAt,
        yes: yes,
        no: no,
        yesShare: total ? yes / total * 100 : 0,
        noShare: total ? no / total * 100 : 0,
        votes: (function () {
          var votes = {};
          if (ref.countedVotes && typeof ref.countedVotes === 'object') {
            Object.keys(ref.countedVotes).forEach(function (voterId) {
              if (ref.countedVotes[voterId] === 'yes' ||
                  ref.countedVotes[voterId] === 'no') {
                votes[voterId] = ref.countedVotes[voterId];
              }
            });
          }
          (Array.isArray(ref.partyBreakdown) ? ref.partyBreakdown : [])
            .forEach(function (row) {
              (row.voterIds || []).forEach(function (voterId) {
                if (!votes[voterId] &&
                    (ref.votes[voterId] === 'yes' ||
                     ref.votes[voterId] === 'no')) {
                  votes[voterId] = ref.votes[voterId];
                }
              });
            });
          Object.keys(ref.votes || {}).forEach(function (voterId) {
            if (!votes[voterId] &&
                (ref.votes[voterId] === 'yes' ||
                 ref.votes[voterId] === 'no')) {
              votes[voterId] = ref.votes[voterId];
            }
          });
          return votes;
        })(),
        chip: yes > no ? 'Yes' : (no > yes ? 'No' : 'Tied'),
        outcome: yes > no ? 'Passed'
          : (no > yes ? 'Did not pass' : 'Tied, did not pass')
      });
    });
    countedReferendums.sort(function (a, b) {
      return a.countedAt - b.countedAt ||
        String(a.question).localeCompare(String(b.question));
    });
    function buildReferendumList(referendums, headingText, emptyText, person) {
      var block = document.createElement('div');
      block.className = 'history-term-referendums';
      var head = document.createElement('div');
      head.className = 'history-term-referendums-head';
      var heading = document.createElement('strong');
      heading.className = 'history-term-referendums-title';
      heading.textContent = headingText + ' (' + referendums.length + ')';
      head.appendChild(heading);
      block.appendChild(head);
      if (!referendums.length) {
        var empty = document.createElement('p');
        empty.className = 'history-term-referendums-empty';
        empty.textContent = emptyText;
        block.appendChild(empty);
        return block;
      }
      var list = document.createElement('ul');
      list.className = 'history-term-referendum-list';
      block.appendChild(list);
      var expanded = false;
      var toggle = null;
      function renderRows() {
        list.innerHTML = '';
        referendums.slice(0, expanded ? referendums.length : 5)
          .forEach(function (ref) {
            var item = document.createElement('li');
            item.className = 'history-term-referendum';
            var question = document.createElement('span');
            question.className = 'history-term-referendum-question';
            question.textContent = ref.question;
            item.appendChild(question);
            var chip = document.createElement('span');
            chip.className = 'history-term-referendum-chip is-' +
              ref.chip.toLowerCase();
            chip.textContent = ref.chip;
            item.appendChild(chip);
            var meta = document.createElement('span');
            meta.className = 'history-term-referendum-meta';
            meta.textContent = formatShortDate(ref.countedAt) +
              ' · ' + ref.outcome + ' · Yes ' + ref.yes + ' (' +
              formatPollShare(ref.yesShare) + ') · No ' + ref.no +
              ' (' + formatPollShare(ref.noShare) + ')';
            item.appendChild(meta);
            if (person && person.name) {
              var leaderVote = person.id ? ref.votes[person.id] : null;
              var voteLine = document.createElement('span');
              voteLine.className = 'history-term-referendum-leader-vote' +
                (leaderVote ? ' is-' + leaderVote : ' is-unrecorded');
              voteLine.textContent = leaderVote
                ? person.name + ' voted ' +
                  (leaderVote === 'yes' ? 'Yes' : 'No')
                : person.name + ': vote not recorded';
              item.appendChild(voteLine);
            }
            list.appendChild(item);
          });
        if (toggle) {
          toggle.textContent = expanded
            ? 'Show fewer referendums'
            : 'Show all ' + referendums.length + ' referendums';
          toggle.setAttribute('aria-expanded', String(expanded));
        }
      }
      if (referendums.length > 5) {
        toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className =
          'btn btn-secondary history-term-referendums-toggle';
        toggle.addEventListener('click', function () {
          expanded = !expanded;
          renderRows();
          toggle.focus({ preventScroll: true });
        });
        block.appendChild(toggle);
      }
      renderRows();
      return block;
    }
    function sortEntries(entries) {
      return entries.filter(function (entry) {
        return typeof entry.start === 'number' && isFinite(entry.start);
      }).sort(function (a, b) {
        return a.start - b.start || a.order - b.order ||
          a.label.localeCompare(b.label);
      });
    }
    leaderEntries = sortEntries(leaderEntries);
    if (!leaderEntries.length && !countedReferendums.length) return null;

    /* One chart: axis, rows and the detail line below it.
       Each timeline gets its own chart and detail, so
       selecting a referendum never rewrites the leaders
       detail, and the other way round. */
    function buildTimelineChart(entries, ariaLabel) {
      var minStart = Math.min.apply(null, entries.map(function (e) {
        return e.start;
      }));
      var maxEnd = Math.max.apply(null, entries.map(function (e) {
        return Math.max(e.end, e.start);
      }).concat([Date.now()]));
      if (maxEnd - minStart < 86400000) maxEnd = minStart + 86400000;
      var span = maxEnd - minStart;
      function percentAt(time) {
        return Math.max(0, Math.min(100, (time - minStart) / span * 100));
      }
      var wrap = document.createElement('div');
      wrap.className = 'history-timeline-chart-wrap';
      var scroll = document.createElement('div');
      scroll.className = 'history-timeline-scroll';
      scroll.setAttribute('tabindex', '0');
      scroll.setAttribute('role', 'region');
      scroll.setAttribute('aria-label', ariaLabel);
      var chart = document.createElement('div');
      chart.className = 'history-timeline-chart';
      var axis = document.createElement('div');
      axis.className = 'history-timeline-axis';
      [minStart, minStart + span / 2, maxEnd].forEach(function (time, index) {
        var tick = document.createElement('span');
        tick.className = 'history-timeline-tick tick-' + index;
        tick.style.left = percentAt(time) + '%';
        tick.textContent = formatShortDate(time);
        axis.appendChild(tick);
      });
      chart.appendChild(axis);

      var detail = document.createElement('div');
      detail.className = 'history-timeline-detail';
      detail.setAttribute('aria-live', 'polite');
      function showDetail(entry) {
        selectedTimelineEntryId = entry.id;
        chart.querySelectorAll('.history-timeline-row').forEach(function (row) {
          var selected = row.dataset.entryId === entry.id;
          row.classList.toggle('is-selected', selected);
          row.setAttribute('aria-pressed', String(selected));
        });
        detail.innerHTML = '';
        detail.dataset.kind = entry.kind;
        setChartColourVars(detail, entry.colour);
        var head = document.createElement('div');
        head.className = 'history-timeline-detail-head';
        if (entry.person) {
          head.appendChild(createTemplateAvatar(
            entry.person, 'small', entry.colour));
        }
        var headingCopy = document.createElement('div');
        headingCopy.className = 'history-timeline-detail-heading';
        var eyebrow = document.createElement('span');
        eyebrow.className = 'history-timeline-detail-eyebrow';
        eyebrow.textContent = entry.kind;
        headingCopy.appendChild(eyebrow);
        var heading = document.createElement('h4');
        heading.className = 'history-timeline-detail-title';
        heading.textContent = entry.personName || entry.label;
        headingCopy.appendChild(heading);
        var subtitleText = entry.personName
          ? [entry.role, entry.sublabel].filter(Boolean).join(' · ')
          : entry.sublabel;
        if (subtitleText) {
          var subtitle = document.createElement('span');
          subtitle.className = 'history-timeline-detail-subtitle';
          subtitle.textContent = subtitleText;
          headingCopy.appendChild(subtitle);
        }
        head.appendChild(headingCopy);
        var chip = document.createElement('span');
        chip.className = 'history-timeline-detail-status history-status-' +
          entry.status.toLowerCase().replace(/[^a-z]+/g, '-');
        chip.textContent = entry.status;
        head.appendChild(chip);
        detail.appendChild(head);

        var facts = document.createElement('dl');
        facts.className = 'history-timeline-facts';
        function fact(label, value) {
          if (!value) return;
          var item = document.createElement('div');
          item.className = 'history-timeline-fact';
          var term = document.createElement('dt');
          term.textContent = label;
          var definition = document.createElement('dd');
          definition.textContent = value;
          item.appendChild(term);
          item.appendChild(definition);
          facts.appendChild(item);
        }
        {
          fact('Term', formatShortDate(entry.start) + ' to ' +
            (entry.current ? 'present' : formatShortDate(entry.end)));
          fact('Duration', historyDaysLabel(
            historyDurationDays(entry.start, entry.current ? null : entry.end)));
          fact('Source', entry.source);
          if (entry.archived) fact('Office', 'Archived office');
        }
        detail.appendChild(facts);

        if (entry.policy) {
          var policyBlock = document.createElement('div');
          policyBlock.className = 'history-timeline-policy';
          var policyHead = document.createElement('div');
          policyHead.className = 'history-timeline-policy-head';
          var policyTitle = document.createElement('strong');
          policyTitle.className = 'history-timeline-policy-title';
          policyTitle.textContent = policyKindLabel(entry.policy.policyKind || 'key');
          policyHead.appendChild(policyTitle);
          var policyChip = document.createElement('span');
          policyChip.className = 'policy-status-badge policy-status-' +
            entry.policy.status;
          policyChip.textContent = entry.policy.statusLabel;
          policyHead.appendChild(policyChip);
          policyBlock.appendChild(policyHead);
          if (entry.policy.partyName) {
            var policyParty = document.createElement('span');
            policyParty.className = 'history-timeline-policy-party';
            policyParty.textContent = entry.policy.partyName;
            policyBlock.appendChild(policyParty);
          }
          var policyText = document.createElement('p');
          policyText.className = 'history-timeline-policy-text';
          policyText.textContent = entry.policy.policy;
          policyBlock.appendChild(policyText);
          detail.appendChild(policyBlock);
        }
        var periodEnd = entry.current ? Date.now() : entry.end;
        detail.appendChild(buildReferendumList(
          countedReferendums.filter(function (ref) {
            return ref.countedAt >= entry.start &&
              ref.countedAt <= periodEnd;
          }),
          'Referendums during this term',
          'No referendums were counted during this term.',
          entry.personName
            ? { id: entry.personId, name: entry.personName } : null));
      }
      entries.forEach(function (entry) {
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'history-timeline-row';
        row.dataset.entryId = entry.id;
        row.dataset.kind = entry.kind;
        row.setAttribute('aria-pressed', 'false');
        row.setAttribute('aria-label', entry.kind + ': ' + entry.label +
          ', ' + entry.detail + ', from ' + formatShortDate(entry.start) +
          (entry.current ? ', current' : '') + ', ' + entry.status);
        setChartColourVars(row, entry.colour);
        var label = document.createElement('span');
        label.className = 'history-timeline-label';
        if (entry.person) {
          label.appendChild(createTemplateAvatar(
            entry.person, 'small', entry.colour));
        }
        var labelText = document.createElement('span');
        labelText.className = 'history-timeline-label-text';
        var labelMain = document.createElement('span');
        labelMain.className = 'history-timeline-label-main';
        labelMain.textContent = entry.label;
        labelText.appendChild(labelMain);
        if (entry.sublabel) {
          var labelSub = document.createElement('span');
          labelSub.className = 'history-timeline-label-sub';
          labelSub.textContent = entry.sublabel;
          labelText.appendChild(labelSub);
        }
        labelText.title = entry.kind + ': ' + entry.label +
          (entry.sublabel ? ', ' + entry.sublabel : '');
        label.appendChild(labelText);
        row.appendChild(label);
        var track = document.createElement('span');
        track.className = 'history-timeline-track';
        var bar = document.createElement('span');
        bar.className = 'history-timeline-bar' +
          (entry.end <= entry.start ? ' is-point' : '');
        /* A term starting today sits at the right edge of the
           axis. Give every bar a visible 28px minimum, and clamp
           its left edge so that minimum stays inside the track
           instead of spilling over the status label. Longer bars
           keep their true percentage width: if their width is
           over 28px, their start is already far enough from the
           right edge for the clamp not to move them. Point
           entries, such as referendums, use a 16px marker with
           the same inside-the-track clamp. */
        var barLeft = percentAt(entry.start);
        if (entry.end > entry.start) {
          bar.style.left = 'min(' + barLeft + '%, calc(100% - 28px))';
          bar.style.width = 'max(28px, ' +
            (percentAt(entry.end) - barLeft) + '%)';
        } else {
          bar.style.left = 'min(' + barLeft + '%, calc(100% - 16px))';
          bar.style.width = '16px';
        }
        track.appendChild(bar);
        row.appendChild(track);
        var status = document.createElement('span');
        status.className = 'history-timeline-status';
        status.textContent = entry.status;
        row.appendChild(status);
        row.addEventListener('click', function () { showDetail(entry); });
        chart.appendChild(row);
      });
      scroll.appendChild(chart);
      wrap.appendChild(scroll);
      wrap.appendChild(detail);
      var initial = entries.filter(function (entry) {
        return entry.id === selectedTimelineEntryId;
      })[0] || entries[entries.length - 1];
      showDetail(initial);
      return wrap;
    }

    var section = document.createElement('section');
    section.className = 'history-timeline-section';
    var title = document.createElement('h3');
    title.className = 'history-stats-title';
    title.textContent = 'Term timeline';
    section.appendChild(title);
    var note = document.createElement('p');
    note.className = 'field-hint';
    note.textContent = 'Governments and offices on one timeline. Select an entry for its dates, detail and referendums counted during that term.';
    section.appendChild(note);
    if (leaderEntries.length) {
      var leaders = buildTimelineChart(leaderEntries,
        'Term timeline, scrolls sideways');
      leaders.classList.add('history-leader-timeline');
      section.appendChild(leaders);
    } else {
      var leadersEmpty = document.createElement('p');
      leadersEmpty.className = 'field-hint history-timeline-empty';
      leadersEmpty.textContent = 'No leaders recorded yet.';
      section.appendChild(leadersEmpty);
    }

    if (!leaderEntries.length && countedReferendums.length) {
      section.appendChild(buildReferendumList(
        countedReferendums,
        'Counted referendums',
        'No referendums have been counted yet.'));
    }
    return section;
  }

  function renderHistoryPage() {
    var content = $('historyContent');
    content.innerHTML = '';
    /* Wings come from the shared officesFor derivation, in the same
       most-recent-activity order buildHistoryTerms produced. */
    var allWings = officesFor()
      .filter(function (office) { return office.terms.length > 0; })
      .sort(function (a, b) { return a.historyOrder - b.historyOrder; })
      .map(function (office) {
        return { title: office.historyTitle, titleKey: office.titleKey, terms: office.terms, latestAt: office.latestAt, ended: !!office.ended };
      });
    /* Elected office wings before appointed-only wings;
       archived offices stay at the bottom. */
    var wings = allWings.filter(function (wing) { return !wing.ended; })
      .sort(function (a, b) {
        var aAppointedOnly = a.terms.every(function (term) { return term.appointed; });
        var bAppointedOnly = b.terms.every(function (term) { return term.appointed; });
        if (aAppointedOnly !== bAppointedOnly) return aAppointedOnly ? 1 : -1;
        return 0;
      });
    var archivedWings = allWings.filter(function (wing) { return wing.ended; });

    var header = document.createElement('div');
    header.className = 'mnn-broadcast-header';
    var masthead = document.createElement('div');
    masthead.className = 'mnn-masthead';
    var bug = document.createElement('div');
    bug.className = 'mnn-bug';
    bug.appendChild(svgIcon('news', 'mnn-bug-icon'));
    var bugName = document.createElement('span');
    bugName.className = 'mnn-bug-name';
    bugName.textContent = 'Mii News Network';
    bug.appendChild(bugName);
    var bugNet = document.createElement('span');
    bugNet.className = 'mnn-bug-net';
    bugNet.textContent = 'MNN';
    bug.appendChild(bugNet);
    masthead.appendChild(bug);
    header.appendChild(masthead);
    var banner = document.createElement('div');
    banner.className = 'mnn-breaking';
    banner.appendChild(svgIcon('book', 'icon-small'));
    banner.appendChild(document.createTextNode(' MNN Archive'));
    header.appendChild(banner);
    content.appendChild(header);

    var totalTerms = 0;
    var officials = Object.create(null);
    var firstElected = null;
    allWings.forEach(function (wing) {
      wing.terms.forEach(function (term) {
        totalTerms++;
        officials[term.winnerId || term.winnerName] = true;
        if (!firstElected || term.electedAt < firstElected) firstElected = term.electedAt;
      });
    });
    var totalOfficials = Object.keys(officials).length;

    var governments = buildGovernmentHistory();

    var intro = document.createElement('div');
    intro.className = 'history-intro';
    var headline = document.createElement('h3');
    headline.className = 'history-headline';
    var hasAppointedTerms = allWings.some(function (wing) { return wing.terms.some(function (term) { return term.appointed; }); });
    headline.textContent = (hasAppointedTerms ? 'The Officials of ' : 'The Elected Officials of ') + (state.islandName || 'the island');
    intro.appendChild(headline);
    var lede = document.createElement('p');
    lede.className = 'history-lede';
    if (totalTerms === 0 && governments.length === 0) {
      lede.textContent = 'No officials have been elected or appointed yet.';
    } else if (totalTerms === 0) {
      lede.textContent = governments.length + (governments.length === 1 ? ' government has' : ' governments have') +
        ' held office on ' + (state.islandName || 'the island') + '.';
    } else {
      lede.textContent = totalOfficials + (totalOfficials === 1 ? ' official has' : ' officials have') + ' held ' + allWings.length + (allWings.length === 1 ? ' office' : ' offices') + ' on ' + (state.islandName || 'the island') +         (firstElected ? ', beginning on ' + formatShortDate(firstElected) + '.' : '.') +
        (governments.length
          ? ' ' + governments.length + (governments.length === 1 ? ' government is' : ' governments are') + ' recorded below.'
          : '');
    }
    intro.appendChild(lede);
    content.appendChild(intro);

    var hasCountedReferendums = (state.referendums || []).some(function (ref) {
      return ref.countedAt && ref.result;
    });
    if (totalTerms === 0 && governments.length === 0 && !hasCountedReferendums) {
      var empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'Run an election and its winner will appear here.';
      content.appendChild(empty);
      return;
    }

    var statsSection = document.createElement('section');
    statsSection.className = 'history-stats';
    var statsTitle = document.createElement('h3');
    statsTitle.className = 'history-stats-title';
    statsTitle.textContent = 'History at a glance';
    statsSection.appendChild(statsTitle);
    function glancePanel(kind, title) {
      var panel = document.createElement('section');
      panel.className = 'history-glance-panel';
      panel.dataset.kind = kind;
      var heading = document.createElement('h4');
      heading.className = 'history-stats-subtitle';
      heading.textContent = title;
      panel.appendChild(heading);
      return panel;
    }
    function personCard(options) {
      var card = document.createElement('article');
      card.className = 'history-highlight' +
        (options.current ? ' is-current' : '');
      if (options.colour) setChartColourVars(card, options.colour);
      var islander = options.id ? islanderById(options.id) : null;
      if (islander) {
        card.appendChild(createTemplateAvatar(
          islander, 'large', options.colour || partyColour(options.party)));
      }
      var copy = document.createElement('div');
      copy.className = 'history-highlight-copy';
      var eyebrow = document.createElement('span');
      eyebrow.className = 'history-highlight-label';
      eyebrow.textContent = options.label;
      copy.appendChild(eyebrow);
      var name = document.createElement('strong');
      name.className = 'history-highlight-name';
      name.textContent = options.name;
      copy.appendChild(name);
      if (options.role) {
        var role = document.createElement('span');
        role.className = 'history-highlight-role';
        role.textContent = options.role;
        copy.appendChild(role);
      }
      if (options.detail) {
        var detail = document.createElement('span');
        detail.className = 'history-highlight-detail';
        detail.textContent = options.detail;
        copy.appendChild(detail);
      }
      (options.records || []).forEach(function (record) {
        var line = document.createElement('span');
        line.className = 'history-highlight-record';
        var recordLabel = document.createElement('strong');
        recordLabel.textContent = record.label + ': ';
        line.appendChild(recordLabel);
        line.appendChild(document.createTextNode(record.text));
        copy.appendChild(line);
      });
      if (options.meta) {
        var meta = document.createElement('span');
        meta.className = 'history-highlight-meta';
        meta.textContent = options.meta;
        copy.appendChild(meta);
      }
      card.appendChild(copy);
      return card;
    }
    function longestCard(person, label) {
      return personCard({
        id: person.id,
        name: person.name,
        party: person.party,
        colour: partyColour(person.party),
        label: label,
        role: person.title,
        detail: slotPartyDisplayName(person.party, person.name),
        meta: historyDaysLabel(person.days) +
          (person.terms > 1 ? ' across ' + person.terms + ' terms' : '')
      });
    }

    var glanceGrid = document.createElement('div');
    glanceGrid.className = 'history-glance-grid';
    glanceGrid.dataset.panels = String(
      (governments.length ? 1 : 0) + (totalTerms > 0 ? 1 : 0));

    if (governments.length) {
      var govStats = buildGovernmentHistoryStats(governments);
      var govPanel = glancePanel('governments', 'Governments');
      var govCards = document.createElement('div');
      govCards.className = 'history-highlights';
      var currentGov = govStats.current;
      var currentLeader = currentGov && currentGov.president.holder;
      if (currentGov && currentLeader) {
        govCards.appendChild(personCard({
          id: currentLeader.holderId,
          name: currentLeader.holderName,
          role: currentGov.leaderTitle,
          party: currentLeader.party,
          colour: partyColour(currentLeader.party),
          current: true,
          label: 'Current government',
          detail: joinNames(governingPartyNames(currentGov)),
          meta: 'Since ' + formatShortDate(currentLeader.startedAt) +
            ' · ' + historyDaysLabel(
              historyDurationDays(currentLeader.startedAt, null)) +
            ' in office'
        }));
      } else if (currentGov) {
        govCards.appendChild(personCard({
          name: currentGov.leaderTitle + ' vacant',
          colour: partyColour(currentGov.governingParties[0]),
          current: true,
          label: 'Current government',
          detail: joinNames(governingPartyNames(currentGov)),
          meta: 'Formed ' + formatShortDate(currentGov.formedAt)
        }));
      } else {
        govCards.appendChild(personCard({
          name: 'No current government',
          colour: govStats.latest
            ? partyColour(govStats.latest.governingParties[0]) : '#757575',
          label: 'Current government',
          detail: govStats.latest
            ? joinNames(governingPartyNames(govStats.latest)) : '',
          meta: govStats.latest && govStats.latest.endAt
            ? governmentEndLabel(govStats.latest) + ' ' +
              formatShortDate(govStats.latest.endAt)
            : ''
        }));
      }
      /* One person, one card: a current leader who is also the
         longest-serving carries that record on the current
         government card, across however many terms, instead of
         appearing twice with the same portrait and party. */
      if (govStats.longestLeader &&
          !(currentLeader &&
            (govStats.longestLeader.id || govStats.longestLeader.name) ===
              (currentLeader.holderId || currentLeader.holderName))) {
        govCards.appendChild(longestCard(
          govStats.longestLeader, 'Longest-serving leader'));
      } else if (govStats.longestLeader && currentLeader) {
        var currentMeta = govCards.querySelector('.history-highlight-meta');
        if (currentMeta) {
          currentMeta.textContent += ' · Longest-serving leader' +
            (govStats.longestLeader.terms > 1
              ? ' (' + historyDaysLabel(govStats.longestLeader.days) +
                ' across ' + govStats.longestLeader.terms + ' terms)'
              : '');
        }
      }
      govPanel.appendChild(govCards);
      govPanel.appendChild(historyDurationChart(
        'Leadership time by party',
        govStats.leaderTimeByParty,
        govStats.totalLeaderDays,
        'Leader time only; coalition and vacant time excluded.'));
      glanceGrid.appendChild(govPanel);
    }

    if (totalTerms > 0) {
      var stats = buildHistoryStats(allWings);
      var officePanel = glancePanel('offices', 'Offices');
      if (stats.currentOffices.length) {
        var currentBox = document.createElement('div');
        currentBox.className = 'history-current-offices';
        var currentTitle = document.createElement('h5');
        currentTitle.className = 'history-chart-title';
        currentTitle.textContent = 'Currently in office';
        currentBox.appendChild(currentTitle);
        var currentList = document.createElement('ul');
        currentList.className = 'history-current-office-list';
        stats.currentOffices.slice(0, 6).forEach(function (office) {
          var item = document.createElement('li');
          item.className = 'history-current-office';
          setChartColourVars(item, partyColour(office.party));
          var officeCopy = document.createElement('span');
          officeCopy.className = 'history-current-office-copy';
          var officeTitle = document.createElement('strong');
          officeTitle.className = 'history-current-office-title';
          officeTitle.textContent = office.title;
          officeCopy.appendChild(officeTitle);
          var officeHolder = document.createElement('span');
          officeHolder.className = 'history-current-office-holder';
          officeHolder.textContent = office.name;
          officeCopy.appendChild(officeHolder);
          var officeParty = document.createElement('span');
          officeParty.className = 'history-current-office-party';
          officeParty.textContent =
            slotPartyDisplayName(office.party, office.name) +
            (office.appointed ? ' · Appointed' : ' · Elected');
          officeCopy.appendChild(officeParty);
          item.appendChild(officeCopy);
          var officeMeta = document.createElement('span');
          officeMeta.className = 'history-current-office-meta';
          officeMeta.textContent = 'Since ' + formatShortDate(office.since) +
            ' · ' + historyDaysLabel(office.days);
          item.appendChild(officeMeta);
          currentList.appendChild(item);
        });
        currentBox.appendChild(currentList);
        if (stats.currentOffices.length > 6) {
          var more = document.createElement('p');
          more.className = 'history-duration-note';
          more.textContent = '+ ' + (stats.currentOffices.length - 6) +
            ' more current offices in the timeline below.';
          currentBox.appendChild(more);
        }
        officePanel.appendChild(currentBox);
      } else {
        var noCurrent = document.createElement('p');
        noCurrent.className = 'history-duration-empty';
        noCurrent.textContent = 'No office is currently filled.';
        officePanel.appendChild(noCurrent);
      }
      var officeCards = document.createElement('div');
      officeCards.className = 'history-highlights';
      var sameLongest = stats.longest && stats.longestAppointed &&
        (stats.longest.id || stats.longest.name) ===
          (stats.longestAppointed.id || stats.longestAppointed.name);
      if (sameLongest) {
        officeCards.appendChild(personCard({
          id: stats.longest.id,
          name: stats.longest.name,
          party: stats.longest.party,
          colour: partyColour(stats.longest.party),
          label: 'Longest-serving office holder',
          records: [
            { label: 'Elected', text: stats.longest.title + ' · ' +
              slotPartyDisplayName(stats.longest.party, stats.longest.name) +
              ' · ' + historyDaysLabel(stats.longest.days) },
            { label: 'Appointed', text: stats.longestAppointed.title +
              ' · ' + slotPartyDisplayName(
                stats.longestAppointed.party, stats.longestAppointed.name) +
              ' · ' + historyDaysLabel(stats.longestAppointed.days) }
          ]
        }));
      } else {
        if (stats.longest) {
          officeCards.appendChild(longestCard(
            stats.longest, 'Longest-serving office holder'));
        }
        if (stats.longestAppointed) {
          officeCards.appendChild(personCard({
            id: stats.longestAppointed.id,
            name: stats.longestAppointed.name,
            party: stats.longestAppointed.party,
            colour: partyColour(stats.longestAppointed.party),
            label: 'Longest-serving appointed official',
            role: stats.longestAppointed.title,
            detail: slotPartyDisplayName(
              stats.longestAppointed.party, stats.longestAppointed.name),
            meta: historyDaysLabel(stats.longestAppointed.days)
          }));
        }
      }
      if (officeCards.children.length) officePanel.appendChild(officeCards);
      if (stats.electedTerms > 0) {
        officePanel.appendChild(historyDurationChart(
          'Elected office time by party',
          stats.byParty,
          stats.electedDays,
          null));
      }
      if (stats.appointedTerms > 0) {
        officePanel.appendChild(historyDurationChart(
          'Appointed office time by party',
          stats.appointedByParty,
          stats.appointedDays,
          null));
      }
      if (stats.electedTerms > 0 || stats.appointedTerms > 0) {
        var officeNote = document.createElement('p');
        officeNote.className = 'history-duration-note history-glance-note';
        officeNote.textContent =
          'Office-holder days; overlapping offices count separately.';
        officePanel.appendChild(officeNote);
      }
      glanceGrid.appendChild(officePanel);
    }
    if (glanceGrid.children.length) statsSection.appendChild(glanceGrid);

    if (governments.length || totalTerms > 0) {
      content.appendChild(statsSection);
    }
    var timeline = buildHistoryTimeline(governments, allWings);
    if (timeline) content.appendChild(timeline);
    if (governments.length) {
      content.appendChild(buildGovernmentHistorySection(governments));
    }
    if (totalTerms === 0) return;

    function buildHistoryWing(wing) {
      var section = document.createElement('section');
      section.className = 'history-wing' + (wing.ended ? ' is-archived' : '');
      section.dataset.titleKey = wing.titleKey;
      var wingHead = document.createElement('div');
      wingHead.className = 'history-wing-head';
      var wingTitle = document.createElement('h3');
      wingTitle.className = 'history-wing-title';
      wingTitle.textContent = wing.title;
      wingHead.appendChild(wingTitle);
      section.appendChild(wingHead);
      var grid = document.createElement('div');
      grid.className = 'history-exhibits';
      wing.terms.forEach(function (term) {
        var status = term.endReason === 'replaced' ? 'Replaced' : (term.endReason === 'retired' ? 'Retired' : (term.endReason === 'transferred' ? 'Transferred' : 'Current'));
        var card = document.createElement('article');
        card.className = 'history-exhibit';
        card.dataset.termId = term.termId;
        var badge = document.createElement('span');
        badge.className = 'history-status history-status-' + status.toLowerCase();
        badge.textContent = status;
        card.appendChild(badge);
        if (term.appointed) {
          var appointedBadge = document.createElement('span');
          appointedBadge.className = 'history-status history-status-appointed appointed-badge';
          appointedBadge.textContent = 'Appointed';
          card.appendChild(appointedBadge);
        }
        var islander = term.winnerId ? islanderById(term.winnerId) : null;
        var party = term.party;
        var colour = partyColour(party);
        if (islander) card.appendChild(createTemplateAvatar(islander, 'large', colour));
        var name = document.createElement('h4');
        name.className = 'history-exhibit-name';
        name.textContent = islander ? displayName(islander) : term.winnerName;
        card.appendChild(name);
        var office = document.createElement('p');
        office.className = 'history-exhibit-office';
        office.textContent = term.title;
        card.appendChild(office);
        var partyLine = document.createElement('p');
        partyLine.className = 'history-exhibit-party';
        var swatch = document.createElement('span');
        swatch.className = 'party-swatch';
        setChartColourVars(swatch, colour);
        swatch.setAttribute('aria-hidden', 'true');
        partyLine.appendChild(swatch);
        partyLine.appendChild(document.createTextNode(' ' +
          slotPartyDisplayName(party, term.winnerName)));
        card.appendChild(partyLine);
        var termDates = document.createElement('p');
        termDates.className = 'history-exhibit-dates';
        var termDays = Math.max(0, Math.floor(((term.endAt || Date.now()) - term.electedAt) / 86400000));
        termDates.textContent = formatShortDate(term.electedAt) + ' to ' +
          (term.endAt ? formatShortDate(term.endAt) : 'present') + ' · ' +
          termDays + (termDays === 1 ? ' day' : ' days');
        card.appendChild(termDates);
        var panel = document.createElement('div');
        panel.className = 'history-plaque-panel';
        var plaque = document.createElement('dl');
        plaque.className = 'history-plaque';
        function plaqueLine(label, value) {
          var dt = document.createElement('dt');
          dt.textContent = label;
          var dd = document.createElement('dd');
          dd.textContent = value;
          plaque.appendChild(dt);
          plaque.appendChild(dd);
        }
        if (term.viaTransfer) plaqueLine('Took office', 'By transfer from ' + term.transferredFrom + ' · ' + formatShortDate(term.electedAt));
        else if (term.appointed) plaqueLine('Appointed', formatShortDate(term.electedAt));
        else plaqueLine('Elected', formatShortDate(term.electedAt) + ' · ' + term.electionName);
        if (term.endReason === 'replaced') plaqueLine('Replaced', formatShortDate(term.endAt) + ' by ' + term.replacedBy);
        if (term.endReason === 'retired') plaqueLine('Retired', formatShortDate(term.endAt));
        if (term.endReason === 'transferred') plaqueLine('Transferred', formatShortDate(term.endAt) + ' to ' + term.transferredTo);
        if (!term.endReason) plaqueLine('Status', 'Currently in office');
        if (term.formalVotes !== null) plaqueLine('Formal votes', String(term.formalVotes));
        /* The note is a plaque row like the others, after Formal
           votes. It only shows text when the official has a note;
           otherwise the row offers a small Add a note button. */
        var termNote = officialNoteFor(term.termId);
        var noteDt = document.createElement('dt');
        noteDt.textContent = 'Note';
        plaque.appendChild(noteDt);
        var noteDd = document.createElement('dd');
        noteDd.className = 'history-plaque-note';
        function openNoteEditor() {
          pendingNoteTermId = term.termId;
          renderHistoryPage();
          var input = document.querySelector('.history-note-editor .history-note-input');
          if (input) focusWithoutScroll(input);
        }
        if (termNote) {
          var noteText = document.createElement('span');
          noteText.className = 'history-plaque-note-text';
          noteText.textContent = termNote;
          noteDd.appendChild(noteText);
          var noteEditBtn = document.createElement('button');
          noteEditBtn.type = 'button';
          noteEditBtn.className = 'history-note-row-btn';
          noteEditBtn.setAttribute('aria-label', 'Edit note for ' + term.winnerName);
          noteEditBtn.textContent = 'Edit';
          noteEditBtn.addEventListener('click', openNoteEditor);
          noteDd.appendChild(noteEditBtn);
        } else {
          var noteAddBtn = document.createElement('button');
          noteAddBtn.type = 'button';
          noteAddBtn.className = 'history-note-row-btn is-text';
          noteAddBtn.setAttribute('aria-label', 'Add a note for ' + term.winnerName);
          noteAddBtn.textContent = 'Add a note';
          noteAddBtn.addEventListener('click', openNoteEditor);
          noteDd.appendChild(noteAddBtn);
        }
        plaque.appendChild(noteDd);
        panel.appendChild(plaque);
        card.appendChild(panel);
        if (term.endReason !== 'transferred' &&
            !(term.viaTransfer && !term.endReason)) {
          var termPolicy = buildHistoryPolicy(term.electionId,
            !term.endReason
              ? term.winnerName + ' is currently in office.'
              : term.endReason === 'retired'
                ? 'This term ended when ' + term.winnerName +
                  ' retired on ' + formatShortDate(term.endAt) + '.'
                : 'This term ended on ' + formatShortDate(term.endAt) +
                  (term.replacedBy ? ', replaced by ' + term.replacedBy : '') +
                  '.');
          card.appendChild(termPolicy);
        }
        if (pendingNoteTermId === term.termId) {
          var editor = document.createElement('div');
          editor.className = 'history-note-editor';
          var noteInput = document.createElement('textarea');
          noteInput.className = 'history-note-input';
          noteInput.rows = 3;
          noteInput.maxLength = 500;
          noteInput.placeholder = 'Why did this official leave office? Any other context.';
          noteInput.setAttribute('aria-label', 'Note for ' + term.winnerName);
          noteInput.value = pendingNoteDraft &&
            pendingNoteDraft.termId === term.termId
            ? pendingNoteDraft.value : termNote;
          noteInput.addEventListener('input', function () {
            pendingNoteDraft = { termId: term.termId,
              value: noteInput.value };
          });
          editor.appendChild(noteInput);
          var editorActions = document.createElement('div');
          editorActions.className = 'form-actions';
          var noteCancel = document.createElement('button');
          noteCancel.type = 'button';
          noteCancel.className = 'btn btn-secondary';
          noteCancel.textContent = 'Cancel';
          noteCancel.addEventListener('click', function () {
            pendingNoteTermId = null;
            pendingNoteDraft = null;
            renderHistoryPage();
            focusNoteButton(term.termId);
          });
          var noteSave = document.createElement('button');
          noteSave.type = 'button';
          noteSave.className = 'btn btn-primary';
          noteSave.textContent = 'Save note';
          noteSave.addEventListener('click', function () {
            saveOfficialNote(term.termId, noteInput.value);
          });
          editorActions.appendChild(noteCancel);
          editorActions.appendChild(noteSave);
          editor.appendChild(editorActions);
          card.appendChild(editor);
        }
        grid.appendChild(card);
      });
      section.appendChild(grid);
      return section;
    }

    wings.forEach(function (wing) {
      content.appendChild(buildHistoryWing(wing));
    });
    if (wings.length === 0 && archivedWings.length > 0) {
      var archivedEmpty = document.createElement('p');
      archivedEmpty.className = 'history-empty';
      archivedEmpty.textContent = 'No current offices are shown here. ' +
        'Ended offices are in Archived offices below.';
      content.appendChild(archivedEmpty);
    }
    if (archivedWings.length > 0) {
      var archivedSection = document.createElement('section');
      archivedSection.className = 'history-archived';
      var archivedToggle = document.createElement('button');
      archivedToggle.type = 'button';
      archivedToggle.className = 'btn btn-secondary history-archived-toggle';
      archivedToggle.textContent = 'Archived offices (' + archivedWings.length + ')';
      archivedToggle.setAttribute('aria-expanded', String(historyArchivedOpen));
      archivedToggle.setAttribute('aria-controls', 'historyArchivedOffices');
      var archivedOffices = document.createElement('div');
      archivedOffices.id = 'historyArchivedOffices';
      archivedOffices.className = 'history-archived-offices';
      archivedOffices.hidden = !historyArchivedOpen;
      archivedWings.forEach(function (wing) {
        archivedOffices.appendChild(buildHistoryWing(wing));
      });
      archivedToggle.addEventListener('click', function () {
        historyArchivedOpen = !historyArchivedOpen;
        archivedOffices.hidden = !historyArchivedOpen;
        archivedToggle.setAttribute('aria-expanded', String(historyArchivedOpen));
      });
      archivedSection.appendChild(archivedToggle);
      archivedSection.appendChild(archivedOffices);
      content.appendChild(archivedSection);
    }
  }

  /* ---------- Results page ---------- */

