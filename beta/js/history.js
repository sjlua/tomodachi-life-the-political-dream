/* Beta History screen (Phase 3). Tool History only: glance,
   compact timeline, governments, office wings and archived
   offices, all from the shared domain.js derivations main
   renders too. Historical election stories link into the
   separate news section where a counted result exists. The
   news History section joins the news topics only when that
   section ships in a later phase. Monochrome surfaces, party
   colour as accent, no news branding in the tool UI. */
(function (root, factory) {
  var deps = root || {};
  if (typeof module !== 'undefined' && module.exports &&
      !deps.TLPLDomain) {
    try {
      deps = {
        TLPLCore: require('../../core.js'),
        TLPLDomain: require('../../domain.js'),
        TLPLIdentity: require('../../identity.js')
      };
    } catch (e) { deps = root || {}; }
  }
  var history = factory(deps);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = history;
  }
  if (root) root.TLPLBetaHistory = history;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  function betaHistoryFormatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU',
      { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function betaHistoryShareLabel(share) {
    var value = Number(share) || 0;
    return (Math.round(value * 10) / 10).toFixed(1) + '%';
  }

  /* The composed History model, for tests and the renderer. */
  function betaHistoryModel(state, now) {
    return root.TLPLDomain.buildHistoryGlance(state, now);
  }

  function renderHistory(doc, state, options) {
    options = options || {};
    var domain = root.TLPLDomain;
    var identity = root.TLPLIdentity;
    var writesEnabled = options.writesEnabled !== false;
    var model = betaHistoryModel(state, options.now);
    var officeWings = model.officeWings;
    var governments = model.governments;
    var entries = model.timeline.entries;
    var countedRefs = model.timeline.countedReferendums;
    var onSelectEntry = options.onSelectEntry || function () {};
    var onToggleArchived = options.onToggleArchived || function () {};
    var onToggleReferendums =
      options.onToggleReferendums || function () {};
    var onNoteOpen = options.onNoteOpen || function () {};
    var onNoteDraft = options.onNoteDraft || function () {};
    var onNoteCancel = options.onNoteCancel || function () {};
    var onNoteSave = options.onNoteSave || function () {};
    var onPolicyStatus = options.onPolicyStatus || function () {};
    var noteDraft = options.noteDraft || null;
    var archivedOpen = !!options.archivedOpen;
    var selected = entries.filter(function (entry) {
      return entry.id === options.selectedEntryId;
    })[0] || entries[entries.length - 1] || null;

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
    function setPartyColour(node, colour) {
      node.style.setProperty('--party-colour', colour);
      if (identity.setChartColourVars) {
        identity.setChartColourVars(node, colour);
      }
      return node;
    }
    function islanderById(id) {
      return (state.islanders || []).filter(function (person) {
        return person.id === id;
      })[0] || null;
    }
    function electionById(id) {
      return (state.elections || []).filter(function (election) {
        return election.id === id;
      })[0] || null;
    }
    function storyLink(electionId, label) {
      var election = electionId ? electionById(electionId) : null;
      if (!domain.historyIsCountedElectionStory(election)) return null;
      var link = el('a', 'btn btn-outline-primary history-story-link',
        label || 'See election story');
      link.href = 'mnn/index.html#/election/' +
        encodeURIComponent(election.id);
      return link;
    }
    function badge(text, kind) {
      return el('span', 'status-chip history-badge history-badge-' +
        String(kind || text).toLowerCase().replace(/[^a-z]+/g, '-'),
        text);
    }
    function sectionHead(title, note) {
      var head = el('div', 'section-head history-section-head');
      head.appendChild(el('h2', 'section-title', title));
      if (note) head.appendChild(el('p', 'section-note', note));
      return head;
    }
    function factList(pairs, className) {
      var list = el('dl', className || 'history-facts');
      pairs.forEach(function (pair) {
        if (!pair[1]) return;
        var item = el('div', 'history-fact');
        item.appendChild(el('dt', '', pair[0]));
        item.appendChild(el('dd', '', pair[1]));
        list.appendChild(item);
      });
      return list;
    }

    /* Tracked policy: snapshot as counted, status badge, and
       correction buttons only when beta writes are enabled.
       The same block serves timeline detail, government cards
       and office term cards, current and ended alike. */
    function policyBlock(info, context) {
      if (!info) {
        return el('p', 'history-policy-empty',
          'No tracked policy for this term.');
      }
      var block = el('div', 'history-policy');
      setPartyColour(block, info.colour);
      var head = el('div', 'history-policy-head');
      var title = el('strong', 'history-policy-title');
      title.appendChild(icon('book', 'icon'));
      title.appendChild(doc.createTextNode(' Tracked policy'));
      head.appendChild(title);
      head.appendChild(badge(info.statusLabel, info.status));
      block.appendChild(head);
      var line = el('p', 'history-policy-line');
      line.appendChild(el('span', 'history-policy-label',
        info.partyName + ' ' + info.policyLabel.toLowerCase() + ': '));
      line.appendChild(doc.createTextNode(info.policy));
      block.appendChild(line);
      block.appendChild(el('p', 'history-policy-note',
        'From ' + info.electionName + ', as counted.' +
        (info.updatedAt
          ? ' Updated ' + betaHistoryFormatDate(info.updatedAt) + '.'
          : '') +
        (writesEnabled ? ' Correct the status if needed.' : '')));
      if (writesEnabled) {
        var controls = el('div', 'history-policy-controls');
        controls.setAttribute('role', 'group');
        controls.setAttribute('aria-label',
          'Policy status for ' + info.electionName);
        domain.POLICY_STATUSES.forEach(function (entry) {
          var button = el('button', 'history-policy-btn' +
            (info.status === entry[0] ? ' is-selected' : ''), entry[1]);
          button.type = 'button';
          button.setAttribute('aria-pressed',
            String(info.status === entry[0]));
          button.setAttribute('data-focus-key',
            'policy-' + context + '-' + info.electionId + '-' + entry[0]);
          button.addEventListener('click', function () {
            onPolicyStatus(info.electionId, entry[0],
              button.getAttribute('data-focus-key'));
          });
          controls.appendChild(button);
        });
        block.appendChild(controls);
      }
      return block;
    }

    /* Note row plus editor. The draft lives with boot, so an
       in-place rerender keeps unsaved text. */
    function noteBlock(termId, personName) {
      var note = domain.officialNoteFor(state, termId);
      var wrap = el('div', 'history-note');
      var row = el('div', 'history-note-row');
      row.appendChild(el('span', 'history-note-label', 'Note'));
      if (note) {
        row.appendChild(el('span', 'history-note-text', note));
      }
      if (writesEnabled && !(noteDraft && noteDraft.termId === termId)) {
        var toggle = el('button', 'btn btn-outline-primary history-note-btn',
          note ? 'Edit' : 'Add a note');
        toggle.type = 'button';
        toggle.setAttribute('aria-label',
          (note ? 'Edit note for ' : 'Add a note for ') + personName);
        toggle.setAttribute('data-focus-key', 'note-add-' + termId);
        toggle.addEventListener('click', function () {
          onNoteOpen(termId, note);
        });
        row.appendChild(toggle);
      }
      wrap.appendChild(row);
      if (writesEnabled && noteDraft && noteDraft.termId === termId) {
        var editor = el('div', 'history-note-editor');
        var input = el('textarea', 'form-control history-note-input');
        input.rows = 3;
        input.maxLength = 500;
        input.placeholder =
          'Why did this official leave office? Any other context.';
        input.setAttribute('aria-label', 'Note for ' + personName);
        input.setAttribute('data-focus-key', 'note-input-' + termId);
        input.value = noteDraft.value;
        input.addEventListener('input', function () {
          onNoteDraft(termId, input.value);
        });
        editor.appendChild(input);
        var actions = el('div', 'history-note-actions');
        var cancel = el('button', 'btn btn-outline-primary', 'Cancel');
        cancel.type = 'button';
        cancel.setAttribute('data-focus-key', 'note-cancel-' + termId);
        cancel.addEventListener('click', function () {
          onNoteCancel(termId);
        });
        var save = el('button', 'btn btn-primary', 'Save note');
        save.type = 'button';
        save.setAttribute('data-focus-key', 'note-save-' + termId);
        save.addEventListener('click', function () {
          onNoteSave(termId, input.value);
        });
        actions.appendChild(cancel);
        actions.appendChild(save);
        editor.appendChild(actions);
        wrap.appendChild(editor);
      }
      return wrap;
    }

    var fragment = doc.createDocumentFragment();

    /* Header and lede from the real counts. */
    var head = el('div', 'history-head');
    var title = el('h1', 'screen-title', 'History');
    title.setAttribute('data-screen-title', '');
    title.setAttribute('tabindex', '-1');
    head.appendChild(title);
    var islandName = state.islandName || 'the island';
    var lede;
    if (officeWings.totalTerms === 0 && governments.length === 0) {
      lede = 'No officials have been elected or appointed yet.';
    } else if (officeWings.totalTerms === 0) {
      lede = governments.length +
        (governments.length === 1
          ? ' government has' : ' governments have') +
        ' held office on ' + islandName + '.';
    } else {
      lede = officeWings.totalOfficials +
        (officeWings.totalOfficials === 1
          ? ' official has' : ' officials have') + ' held ' +
        officeWings.allWings.length +
        (officeWings.allWings.length === 1 ? ' office' : ' offices') +
        ' on ' + islandName +
        (officeWings.firstElected
          ? ', beginning on ' +
            betaHistoryFormatDate(officeWings.firstElected) + '.'
          : '.') +
        (governments.length
          ? ' ' + governments.length +
            (governments.length === 1
              ? ' government is' : ' governments are') +
            ' recorded below.'
          : '');
    }
    head.appendChild(el('p', 'screen-sub history-lede', lede));
    fragment.appendChild(head);

    if (officeWings.totalTerms === 0 && governments.length === 0 &&
        countedRefs.length === 0) {
      var empty = el('section', 'card empty-card history-empty');
      empty.appendChild(el('p', '',
        'Run an election and its winner will appear here.'));
      fragment.appendChild(empty);
      return fragment;
    }

    /* ---------- History at a glance ---------- */
    function durationChart(chartTitle, slices, totalDays, note) {
      var figure = el('div', 'history-chart');
      figure.appendChild(el('h4', 'history-chart-title', chartTitle));
      if (!totalDays) {
        figure.appendChild(el('p', 'history-chart-empty',
          'No full day has elapsed yet, so there is no time to share out.'));
      }
      var list = el('ul', 'history-bars');
      slices.forEach(function (slice) {
        var item = el('li', 'history-bar-row');
        var rowHead = el('div', 'history-bar-head');
        if (typeof slice.logoId === 'number') {
          rowHead.appendChild(identity.createPartyLogo(
            doc, slice.colour, slice.logoId, 'small'));
        } else {
          var swatch = el('span', 'history-swatch');
          setPartyColour(swatch, slice.colour);
          swatch.setAttribute('aria-hidden', 'true');
          rowHead.appendChild(swatch);
        }
        rowHead.appendChild(el('span', 'history-bar-label', slice.label));
        rowHead.appendChild(el('span', 'history-bar-value',
          domain.historyDaysLabel(slice.days) +
          (totalDays ? ' \u00b7 ' + slice.pct.toFixed(1) + '%' : '')));
        item.appendChild(rowHead);
        var track = el('div', 'history-bar-track');
        track.setAttribute('aria-hidden', 'true');
        var fill = el('div', 'history-bar-fill');
        setPartyColour(fill, slice.colour);
        fill.style.width =
          (totalDays ? slice.days / totalDays * 100 : 0) + '%';
        track.appendChild(fill);
        item.appendChild(track);
        list.appendChild(item);
      });
      figure.appendChild(list);
      if (note) figure.appendChild(el('p', 'history-chart-note', note));
      return figure;
    }

    function personCard(cardOptions) {
      var card = el('article', 'history-person' +
        (cardOptions.current ? ' is-current' : ''));
      if (cardOptions.colour) setPartyColour(card, cardOptions.colour);
      var person = cardOptions.id ? islanderById(cardOptions.id) : null;
      if (person) {
        card.appendChild(identity.createTemplateAvatar(
          doc, person, 'large', cardOptions.colour));
      }
      var copy = el('div', 'history-person-copy');
      copy.appendChild(el('span', 'eyebrow', cardOptions.label));
      copy.appendChild(el('strong', 'history-person-name',
        cardOptions.name));
      if (cardOptions.role) {
        copy.appendChild(el('span', 'history-person-role',
          cardOptions.role));
      }
      if (cardOptions.detail) {
        copy.appendChild(el('span', 'history-person-detail',
          cardOptions.detail));
      }
      (cardOptions.records || []).forEach(function (record) {
        var line = el('span', 'history-person-record');
        line.appendChild(el('strong', '', record.label + ': '));
        line.appendChild(doc.createTextNode(record.text));
        copy.appendChild(line);
      });
      if (cardOptions.meta) {
        copy.appendChild(el('span', 'history-person-meta',
          cardOptions.meta));
      }
      card.appendChild(copy);
      return card;
    }

    function longestCard(person, label) {
      return personCard({
        id: person.id,
        name: person.name,
        colour: domain.historyPartyColour(person.party),
        label: label,
        role: person.title,
        detail: domain.slotPartyDisplayName(state, person.party, person.name),
        meta: domain.historyDaysLabel(person.days) +
          (person.terms > 1 ? ' across ' + person.terms + ' terms' : '')
      });
    }

    if (governments.length || officeWings.totalTerms > 0) {
      var glance = el('section', 'history-glance');
      glance.appendChild(sectionHead('History at a glance'));
      var glanceGrid = el('div', 'history-glance-grid');

      if (governments.length) {
        var govStats = model.governmentStats;
        var govPanel = el('section', 'card history-panel');
        govPanel.setAttribute('data-kind', 'governments');
        govPanel.appendChild(el('h3', 'history-panel-title', 'Governments'));
        var govCards = el('div', 'history-people');
        var currentGov = govStats.current;
        var currentLeader = currentGov && currentGov.president.holder;
        var currentCard;
        if (currentGov && currentLeader) {
          currentCard = personCard({
            id: currentLeader.holderId,
            name: currentLeader.holderName,
            role: currentGov.leaderTitle,
            colour: domain.historyPartyColour(currentLeader.party),
            current: true,
            label: 'Current government',
            detail: domain.joinNames(
              domain.governingPartyNames(state, currentGov)),
            meta: 'Since ' +
              betaHistoryFormatDate(currentLeader.startedAt) +
              ' \u00b7 ' + domain.historyDaysLabel(
                domain.historyDurationDays(
                  currentLeader.startedAt, null, options.now)) +
              ' in office'
          });
        } else if (currentGov) {
          currentCard = personCard({
            name: currentGov.leaderTitle + ' vacant',
            colour: domain.historyPartyColour(
              currentGov.governingParties[0]),
            current: true,
            label: 'Current government',
            detail: domain.joinNames(
              domain.governingPartyNames(state, currentGov)),
            meta: 'Formed ' + betaHistoryFormatDate(currentGov.formedAt)
          });
        } else {
          currentCard = personCard({
            name: 'No current government',
            colour: govStats.latest
              ? domain.historyPartyColour(
                govStats.latest.governingParties[0]) : '#757575',
            label: 'Current government',
            detail: govStats.latest
              ? domain.joinNames(
                domain.governingPartyNames(state, govStats.latest)) : '',
            meta: govStats.latest && govStats.latest.endAt
              ? domain.governmentEndLabel(govStats.latest) + ' ' +
                betaHistoryFormatDate(govStats.latest.endAt) : ''
          });
        }
        govCards.appendChild(currentCard);
        /* One person, one card: a current leader who is also
           the longest-serving carries the record on the current
           card instead of appearing twice. */
        if (govStats.longestLeader &&
            !(currentLeader &&
              (govStats.longestLeader.id || govStats.longestLeader.name) ===
                (currentLeader.holderId || currentLeader.holderName))) {
          govCards.appendChild(longestCard(
            govStats.longestLeader, 'Longest-serving leader'));
        } else if (govStats.longestLeader && currentLeader) {
          var meta = currentCard.querySelector('.history-person-meta');
          if (meta) {
            meta.textContent += ' \u00b7 Longest-serving leader' +
              (govStats.longestLeader.terms > 1
                ? ' (' + domain.historyDaysLabel(govStats.longestLeader.days) +
                  ' across ' + govStats.longestLeader.terms + ' terms)'
                : '');
          }
        }
        govPanel.appendChild(govCards);
        govPanel.appendChild(durationChart(
          'Leadership time by party',
          govStats.leaderTimeByParty,
          govStats.totalLeaderDays,
          'Leader time only; coalition and vacant time excluded.'));
        glanceGrid.appendChild(govPanel);
      }

      if (officeWings.totalTerms > 0) {
        var stats = model.officeStats;
        var officePanel = el('section', 'card history-panel');
        officePanel.setAttribute('data-kind', 'offices');
        officePanel.appendChild(el('h3', 'history-panel-title', 'Offices'));
        if (stats.currentOffices.length) {
          var currentBox = el('div', 'history-current');
          currentBox.appendChild(el('h4', 'history-chart-title',
            'Currently in office'));
          var currentList = el('ul', 'history-current-list');
          stats.currentOffices.slice(0, 6).forEach(function (office) {
            var item = el('li', 'history-current-row');
            setPartyColour(item, domain.historyPartyColour(office.party));
            var copy = el('span', 'history-current-copy');
            copy.appendChild(el('strong', 'history-current-title',
              office.title));
            copy.appendChild(el('span', 'history-current-holder',
              office.name));
            copy.appendChild(el('span', 'history-current-party',
              domain.slotPartyDisplayName(state, office.party, office.name) +
              (office.appointed ? ' \u00b7 Appointed' : ' \u00b7 Elected')));
            item.appendChild(copy);
            item.appendChild(el('span', 'history-current-meta',
              'Since ' + betaHistoryFormatDate(office.since) +
              ' \u00b7 ' + domain.historyDaysLabel(office.days)));
            currentList.appendChild(item);
          });
          currentBox.appendChild(currentList);
          if (stats.currentOffices.length > 6) {
            currentBox.appendChild(el('p', 'history-chart-note',
              '+ ' + (stats.currentOffices.length - 6) +
              ' more current offices in the timeline below.'));
          }
          officePanel.appendChild(currentBox);
        } else {
          officePanel.appendChild(el('p', 'history-chart-empty',
            'No office is currently filled.'));
        }
        var officeCards = el('div', 'history-people');
        var sameLongest = stats.longest && stats.longestAppointed &&
          (stats.longest.id || stats.longest.name) ===
            (stats.longestAppointed.id || stats.longestAppointed.name);
        if (sameLongest) {
          /* Same person holds both records: one combined card. */
          officeCards.appendChild(personCard({
            id: stats.longest.id,
            name: stats.longest.name,
            colour: domain.historyPartyColour(stats.longest.party),
            label: 'Longest-serving office holder',
            records: [
              { label: 'Elected',
                text: stats.longest.title + ' \u00b7 ' +
                  domain.slotPartyDisplayName(
                    state, stats.longest.party, stats.longest.name) +
                  ' \u00b7 ' + domain.historyDaysLabel(stats.longest.days) },
              { label: 'Appointed',
                text: stats.longestAppointed.title + ' \u00b7 ' +
                  domain.slotPartyDisplayName(state,
                    stats.longestAppointed.party,
                    stats.longestAppointed.name) +
                  ' \u00b7 ' +
                  domain.historyDaysLabel(stats.longestAppointed.days) }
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
              colour: domain.historyPartyColour(
                stats.longestAppointed.party),
              label: 'Longest-serving appointed official',
              role: stats.longestAppointed.title,
              detail: domain.slotPartyDisplayName(state,
                stats.longestAppointed.party,
                stats.longestAppointed.name),
              meta: domain.historyDaysLabel(stats.longestAppointed.days)
            }));
          }
        }
        if (officeCards.children.length) {
          officePanel.appendChild(officeCards);
        }
        if (stats.electedTerms > 0) {
          officePanel.appendChild(durationChart(
            'Elected office time by party',
            stats.byParty, stats.electedDays, null));
        }
        if (stats.appointedTerms > 0) {
          officePanel.appendChild(durationChart(
            'Appointed office time by party',
            stats.appointedByParty, stats.appointedDays, null));
        }
        if (stats.electedTerms > 0 || stats.appointedTerms > 0) {
          officePanel.appendChild(el('p', 'history-chart-note',
            'Office-holder days; overlapping offices count separately.'));
        }
        glanceGrid.appendChild(officePanel);
      }
      glance.appendChild(glanceGrid);
      fragment.appendChild(glance);
    }

    /* ---------- Referendum list (term detail) ---------- */
    function referendumList(refs, headingText, emptyText, person, entryId) {
      var block = el('div', 'history-refs');
      var blockHead = el('div', 'history-refs-head');
      blockHead.appendChild(el('strong', 'history-refs-title',
        headingText + ' (' + refs.length + ')'));
      block.appendChild(blockHead);
      if (!refs.length) {
        block.appendChild(el('p', 'history-refs-empty', emptyText));
        return block;
      }
      var expanded = options.referendumEntryId === entryId &&
        !!options.referendumsExpanded;
      var list = el('ul', 'history-ref-list');
      refs.slice(0, expanded ? refs.length : 5).forEach(function (ref) {
        var item = el('li', 'history-ref');
        item.appendChild(el('span', 'history-ref-question', ref.question));
        item.appendChild(badge(ref.chip, ref.chip));
        item.appendChild(el('span', 'history-ref-meta',
          betaHistoryFormatDate(ref.countedAt) + ' \u00b7 ' + ref.outcome +
          ' \u00b7 Yes ' + ref.yes + ' (' +
          betaHistoryShareLabel(ref.yesShare) + ') \u00b7 No ' + ref.no +
          ' (' + betaHistoryShareLabel(ref.noShare) + ')'));
        if (person && person.name) {
          item.appendChild(el('span', 'history-ref-vote' +
            (ref.holderVote ? ' is-' + ref.holderVote : ' is-unrecorded'),
            ref.holderVote
              ? person.name + ' voted ' +
                (ref.holderVote === 'yes' ? 'Yes' : 'No')
              : person.name + ': vote not recorded'));
        }
        var link = el('a', 'history-ref-link', 'See result');
        link.href = 'mnn/index.html#/referendum/' +
          encodeURIComponent(ref.id);
        item.appendChild(link);
        list.appendChild(item);
      });
      block.appendChild(list);
      if (refs.length > 5) {
        var toggle = el('button',
          'btn btn-outline-primary history-refs-toggle',
          expanded ? 'Show fewer referendums'
            : 'Show all ' + refs.length + ' referendums');
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.setAttribute('data-focus-key', 'refs-toggle-' + entryId);
        toggle.addEventListener('click', function (event) {
          var target = event && event.currentTarget;
          var rect = target && target.getBoundingClientRect
            ? target.getBoundingClientRect() : null;
          onToggleReferendums(entryId, {
            toggleTop: rect ? rect.top : null,
            focusKey: toggle.getAttribute('data-focus-key')
          });
        });
        block.appendChild(toggle);
      }
      return block;
    }

    /* ---------- Compact timeline ---------- */
    if (entries.length || countedRefs.length) {
      var timeline = el('section', 'history-timeline');
      timeline.appendChild(sectionHead('Term timeline',
        'Governments and offices on one timeline. Select an entry ' +
        'for its dates, detail and referendums counted during that term.'));
      if (entries.length) {
        var minStart = Math.min.apply(null, entries.map(function (entry) {
          return entry.start;
        }));
        var nowAt = typeof options.now === 'number'
          ? options.now : Date.now();
        var maxEnd = Math.max.apply(null, entries.map(function (entry) {
          return Math.max(entry.end, entry.start);
        }).concat([nowAt]));
        if (maxEnd - minStart < 86400000) maxEnd = minStart + 86400000;
        var span = maxEnd - minStart;
        function percentAt(time) {
          return Math.max(0, Math.min(100, (time - minStart) / span * 100));
        }
        var card = el('div', 'card history-timeline-card');
        var axis = el('div', 'history-axis');
        axis.setAttribute('aria-hidden', 'true');
        [minStart, minStart + span / 2, maxEnd].forEach(
          function (time, index) {
            var tick = el('span', 'history-axis-tick tick-' + index,
              betaHistoryFormatDate(time));
            tick.style.left = percentAt(time) + '%';
            axis.appendChild(tick);
          });
        card.appendChild(axis);
        var rows = el('div', 'history-timeline-rows');
        entries.forEach(function (entry) {
          var isSelected = selected && entry.id === selected.id;
          var row = el('button', 'history-timeline-row' +
            (isSelected ? ' is-selected' : ''));
          row.type = 'button';
          row.setAttribute('aria-pressed', String(!!isSelected));
          row.setAttribute('data-focus-key', 'timeline-' + entry.id);
          row.setAttribute('aria-label', entry.kind + ': ' + entry.label +
            ', ' + entry.detail + ', from ' +
            betaHistoryFormatDate(entry.start) +
            (entry.current ? ', current' : '') + ', ' + entry.status);
          setPartyColour(row, entry.colour);
          var label = el('span', 'history-timeline-label');
          if (entry.person) {
            label.appendChild(identity.createTemplateAvatar(
              doc, entry.person, 'small', entry.colour));
          }
          var labelText = el('span', 'history-timeline-label-text');
          labelText.appendChild(el('span', 'history-timeline-label-main',
            entry.label));
          if (entry.sublabel) {
            labelText.appendChild(el('span', 'history-timeline-label-sub',
              entry.sublabel));
          }
          label.appendChild(labelText);
          row.appendChild(label);
          var track = el('span', 'history-timeline-track');
          track.setAttribute('aria-hidden', 'true');
          var bar = el('span', 'history-timeline-bar' +
            (entry.end <= entry.start ? ' is-point' : '') +
            (entry.vacant ? ' is-vacant' : ''));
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
          row.appendChild(el('span', 'history-timeline-status',
            entry.status));
          row.addEventListener('click', function () {
            onSelectEntry(entry.id,
              row.getAttribute('data-focus-key'));
          });
          rows.appendChild(row);
        });
        card.appendChild(rows);

        if (selected) {
          var detail = el('div', 'history-detail');
          detail.setAttribute('aria-live', 'polite');
          setPartyColour(detail, selected.colour);
          var detailHead = el('div', 'history-detail-head');
          if (selected.person) {
            detailHead.appendChild(identity.createTemplateAvatar(
              doc, selected.person, 'small', selected.colour));
          }
          var headingCopy = el('div', 'history-detail-heading');
          headingCopy.appendChild(el('span', 'eyebrow', selected.kind));
          headingCopy.appendChild(el('h3', 'history-detail-title',
            selected.personName || selected.label));
          var subtitle = selected.personName
            ? [selected.role, selected.sublabel].filter(Boolean).join(' \u00b7 ')
            : selected.sublabel;
          if (subtitle) {
            headingCopy.appendChild(el('span', 'history-detail-subtitle',
              subtitle));
          }
          detailHead.appendChild(headingCopy);
          detailHead.appendChild(badge(selected.status, selected.status));
          detail.appendChild(detailHead);
          detail.appendChild(factList([
            ['Term', betaHistoryFormatDate(selected.start) + ' to ' +
              (selected.current
                ? 'present' : betaHistoryFormatDate(selected.end))],
            ['Duration', domain.historyDaysLabel(
              domain.historyDurationDays(selected.start,
                selected.current ? null : selected.end, options.now))],
            ['Source', selected.source],
            ['Office', selected.archived ? 'Archived office' : '']
          ]));
          var detailStory = storyLink(selected.electionId);
          if (detailStory) detail.appendChild(detailStory);
          if (selected.policy) {
            detail.appendChild(policyBlock(selected.policy, 'timeline'));
          }
          var periodEnd = selected.current ? nowAt : selected.end;
          detail.appendChild(referendumList(
            domain.referendumsDuringTerm(
              countedRefs, selected.start, periodEnd, selected.personId),
            'Referendums during this term',
            'No referendums were counted during this term.',
            selected.personName
              ? { id: selected.personId, name: selected.personName }
              : null,
            selected.id));
          card.appendChild(detail);
        }
        timeline.appendChild(card);
      } else {
        timeline.appendChild(el('p', 'history-chart-empty',
          'No leaders recorded yet.'));
        timeline.appendChild(referendumList(
          domain.referendumsDuringTerm(countedRefs, 0, Infinity, null),
          'Counted referendums',
          'No referendums have been counted yet.', null, 'counted'));
      }
      fragment.appendChild(timeline);
    }

    /* ---------- Governments ---------- */
    if (governments.length) {
      var govSection = el('section', 'history-governments');
      govSection.appendChild(sectionHead('Governments'));
      governments.forEach(function (government) {
        var card = el('article', 'card history-gov');
        var cardHead = el('div', 'history-gov-head');
        cardHead.appendChild(el('h3', 'history-gov-title',
          domain.joinNames(domain.governingPartyNames(state, government)) +
          (government.isCoalition
            ? ' coalition government' : ' government')));
        cardHead.appendChild(badge(
          domain.governmentEndLabel(government),
          government.isCurrent ? 'current'
            : domain.governmentEndOutcome(government)));
        card.appendChild(cardHead);
        card.appendChild(el('p', 'history-gov-summary',
          'Formed ' + betaHistoryFormatDate(government.formedAt) +
          ' from ' + government.electionName + ' \u00b7 Cabinet of ' +
          government.cabinet.length +
          (government.cabinet.length === 1
            ? ' portfolio' : ' portfolios') +
          (government.endAt
            ? ' \u00b7 ' + domain.governmentEndLabel(government) + ' ' +
              betaHistoryFormatDate(government.endAt)
            : ' \u00b7 In office')));
        var govStory = storyLink(government.electionId);
        if (govStory) card.appendChild(govStory);

        card.appendChild(el('h4', 'history-subtitle',
          government.leaderTitle));
        var terms = el('div', 'history-gov-terms');
        government.president.terms.slice().reverse().forEach(
          function (term) {
            var item = el('div', 'history-gov-term');
            setPartyColour(item, domain.historyPartyColour(term.party));
            if (term.islander) {
              item.appendChild(identity.createTemplateAvatar(
                doc, term.islander, 'small',
                domain.historyPartyColour(term.party)));
            }
            var copy = el('div', 'history-gov-term-copy');
            copy.appendChild(el('strong', 'history-gov-term-name',
              term.islander
                ? domain.historyDisplayName(state, term.islander)
                : term.holderName));
            copy.appendChild(el('span', 'history-gov-term-party',
              domain.partyDisplayName(state, term.party, term.holderName)));
            var tookOffice;
            if (term.viaAppointment) {
              tookOffice = 'Appointed ' +
                betaHistoryFormatDate(term.startedAt) +
                (term.transferredFrom
                  ? ' after ' + term.transferredFrom + ' retired' : '');
            } else if (term.viaTransfer) {
              tookOffice = 'By transfer from ' + term.transferredFrom +
                ' \u00b7 ' + betaHistoryFormatDate(term.startedAt);
            } else {
              tookOffice = betaHistoryFormatDate(term.startedAt) +
                ' \u00b7 ' + government.electionName;
            }
            copy.appendChild(factList([
              [term.viaAppointment || term.viaTransfer
                ? 'Took office' : 'Formed government', tookOffice],
              ['Status', domain.governmentTermEndText(
                term, betaHistoryFormatDate)]
            ], 'history-facts history-plaque'));
            copy.appendChild(noteBlock(term.termId, term.holderName));
            item.appendChild(copy);
            terms.appendChild(item);
          });
        if (government.president.terms.length === 0) {
          terms.appendChild(el('p', 'history-vacant',
            government.isCurrent
              ? 'Leader to be appointed. Appoint a ' +
                government.leaderTitle + ' from Manage officials.'
              : 'No ' + government.leaderTitle +
                ' was appointed for this government.'));
        } else if (government.president.vacant && government.isCurrent) {
          terms.appendChild(el('p', 'history-vacant',
            'The ' + government.leaderTitle +
            ' role is vacant. Appoint a replacement from Manage officials.'));
        }
        card.appendChild(terms);
        card.appendChild(policyBlock(
          domain.historyPolicyInfo(state, government.electionId), 'gov'));

        card.appendChild(el('h4', 'history-subtitle', 'Cabinet'));
        var cabinet = el('ul', 'history-cabinet');
        government.cabinet.forEach(function (entry) {
          var item = el('li', 'history-portfolio');
          var last = entry.terms[entry.terms.length - 1] || null;
          var shown = entry.holder || last;
          if (shown) {
            setPartyColour(item, domain.historyPartyColour(shown.party));
          }
          if (shown && shown.islander) {
            item.appendChild(identity.createTemplateAvatar(
              doc, shown.islander, 'small',
              domain.historyPartyColour(shown.party)));
          }
          var copy = el('div', 'history-portfolio-copy');
          copy.appendChild(el('strong', 'history-portfolio-title',
            entry.displayTitle));
          if (shown) {
            copy.appendChild(el('span', 'history-portfolio-minister',
              shown.islander
                ? domain.historyDisplayName(state, shown.islander)
                : shown.holderName));
            copy.appendChild(el('span', 'history-portfolio-party',
              domain.partyDisplayName(state, shown.party, shown.holderName)));
          } else {
            copy.appendChild(el('span', 'history-vacant', 'Vacant'));
          }
          var detailText = '';
          if (entry.vacant && government.isCurrent && entry.retirement) {
            detailText = 'Vacant since ' +
              betaHistoryFormatDate(entry.retirement.retiredAt);
          } else if (last && last.endReason === 'retired') {
            detailText = 'Retired ' + betaHistoryFormatDate(last.endAt);
          }
          if (entry.terms.length > 1) {
            var earlier = entry.terms.slice(0, -1).map(
              function (term, index) {
                var label = term.party && term.party.isIndependent
                  ? domain.partyDisplayName(state, term.party, term.holderName)
                  : term.holderName + ' (' +
                    domain.partyDisplayName(
                      state, term.party, term.holderName) + ')';
                if (index > 0) {
                  label += term.viaAppointment
                    ? ' by appointment' : ' by transfer';
                }
                return label;
              }).join(', then ');
            detailText = detailText
              ? detailText + ' \u00b7 Previously ' + earlier
              : 'Previously ' + earlier;
          }
          if (detailText) {
            copy.appendChild(el('span', 'history-portfolio-detail',
              detailText));
          }
          item.appendChild(copy);
          cabinet.appendChild(item);
        });
        card.appendChild(cabinet);
        govSection.appendChild(card);
      });
      fragment.appendChild(govSection);
    }

    /* ---------- Office wings ---------- */
    function wingSection(wing) {
      var section = el('section', 'history-wing' +
        (wing.ended ? ' is-archived' : ''));
      section.appendChild(sectionHead(wing.title));
      var grid = el('div', 'history-terms');
      wing.terms.forEach(function (term) {
        var status = term.endReason === 'replaced' ? 'Replaced'
          : (term.endReason === 'retired' ? 'Retired'
            : (term.endReason === 'transferred'
              ? 'Transferred' : 'Current'));
        var card = el('article', 'card history-term');
        var colour = domain.historyPartyColour(term.party);
        setPartyColour(card, colour);
        var band = el('span', 'party-band');
        band.setAttribute('aria-hidden', 'true');
        band.style.setProperty('--party-colour', colour);
        card.appendChild(band);
        var badges = el('div', 'history-term-badges');
        badges.appendChild(badge(status, status));
        if (term.appointed) badges.appendChild(badge('Appointed', 'appointed'));
        card.appendChild(badges);
        var person = term.winnerId ? islanderById(term.winnerId) : null;
        if (person) {
          card.appendChild(identity.createTemplateAvatar(
            doc, person, 'large', colour));
        }
        card.appendChild(el('h3', 'history-term-name',
          person ? domain.historyDisplayName(state, person)
            : term.winnerName));
        card.appendChild(el('p', 'history-term-office', term.title));
        var partyLine = el('p', 'history-term-party');
        var swatch = el('span', 'history-swatch');
        setPartyColour(swatch, colour);
        swatch.setAttribute('aria-hidden', 'true');
        partyLine.appendChild(swatch);
        partyLine.appendChild(doc.createTextNode(' ' +
          domain.slotPartyDisplayName(state, term.party, term.winnerName)));
        card.appendChild(partyLine);
        var termDays = domain.historyDurationDays(
          term.electedAt, term.endAt, options.now);
        card.appendChild(el('p', 'history-term-dates',
          betaHistoryFormatDate(term.electedAt) + ' to ' +
          (term.endAt ? betaHistoryFormatDate(term.endAt) : 'present') +
          ' \u00b7 ' + termDays + (termDays === 1 ? ' day' : ' days')));
        var pairs = [];
        if (term.viaTransfer) {
          pairs.push(['Took office', 'By transfer from ' +
            term.transferredFrom + ' \u00b7 ' +
            betaHistoryFormatDate(term.electedAt)]);
        } else if (term.appointed) {
          pairs.push(['Appointed', betaHistoryFormatDate(term.electedAt)]);
        } else {
          pairs.push(['Elected', betaHistoryFormatDate(term.electedAt) +
            ' \u00b7 ' + term.electionName]);
        }
        if (term.endReason === 'replaced') {
          pairs.push(['Replaced', betaHistoryFormatDate(term.endAt) +
            ' by ' + term.replacedBy]);
        }
        if (term.endReason === 'retired') {
          pairs.push(['Retired', betaHistoryFormatDate(term.endAt)]);
        }
        if (term.endReason === 'transferred') {
          pairs.push(['Transferred', betaHistoryFormatDate(term.endAt) +
            ' to ' + term.transferredTo]);
        }
        if (!term.endReason) pairs.push(['Status', 'Currently in office']);
        if (term.formalVotes !== null && term.formalVotes !== undefined) {
          pairs.push(['Formal votes', String(term.formalVotes)]);
        }
        card.appendChild(factList(pairs, 'history-facts history-plaque'));
        card.appendChild(noteBlock(term.termId, term.winnerName));
        if (domain.historyTermPolicyVisible(term)) {
          card.appendChild(policyBlock(
            domain.historyPolicyInfo(state, term.electionId), 'term'));
        }
        var termStory = storyLink(term.electionId);
        if (termStory) card.appendChild(termStory);
        grid.appendChild(card);
      });
      section.appendChild(grid);
      return section;
    }

    officeWings.wings.forEach(function (wing) {
      fragment.appendChild(wingSection(wing));
    });
    if (officeWings.wings.length === 0 &&
        officeWings.archivedWings.length > 0) {
      fragment.appendChild(el('p', 'history-chart-empty',
        'No current offices are shown here. Ended offices are in ' +
        'Archived offices below.'));
    }
    if (officeWings.archivedWings.length > 0) {
      var archived = el('section', 'history-archived');
      var toggle = el('button',
        'btn btn-outline-primary history-archived-toggle',
        'Archived offices (' + officeWings.archivedWings.length + ')');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(archivedOpen));
      toggle.setAttribute('aria-controls', 'betaHistoryArchivedOffices');
      toggle.setAttribute('data-focus-key', 'archived-toggle');
      toggle.appendChild(icon('chevron-right', 'icon history-archived-chevron'));
      toggle.addEventListener('click', function (event) {
        var target = event && event.currentTarget;
        var rect = target && target.getBoundingClientRect
          ? target.getBoundingClientRect() : null;
        onToggleArchived({
          toggleTop: rect ? rect.top : null,
          focusKey: 'archived-toggle'
        });
      });
      archived.appendChild(toggle);
      var archivedBody = el('div', 'history-archived-body');
      archivedBody.id = 'betaHistoryArchivedOffices';
      archivedBody.hidden = !archivedOpen;
      officeWings.archivedWings.forEach(function (wing) {
        archivedBody.appendChild(wingSection(wing));
      });
      archived.appendChild(archivedBody);
      fragment.appendChild(archived);
    }

    return fragment;
  }

  return {
    formatDate: betaHistoryFormatDate,
    shareLabel: betaHistoryShareLabel,
    historyModel: betaHistoryModel,
    renderHistory: renderHistory
  };
});
