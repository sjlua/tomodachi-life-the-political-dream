/* Home screen renderer. Reads shared state through core.js
   derivations and draws with shared identity.js visuals. Every
   screen opens in shell. No news branding in the tool UI:
   counted results are plain See results links into the
   separate news section. */
(function (root, factory) {
  var deps = root || {};
  if (typeof module !== 'undefined' && module.exports &&
      !deps.TLPLDomain) {
    try {
      deps = {
        TLPLCore: require('../core.js'),
        TLPLDomain: require('../domain.js'),
        TLPLIdentity: require('../identity.js')
      };
    } catch (e) { deps = root || {}; }
  }
  var home = factory(deps);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = home;
  }
  if (root) root.TLPLHome = home;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  var VISIBLE_COUNT = 3;

  function occurrenceAt(item) {
    return (item && (item.countedAt || item.createdAt)) || 0;
  }

  /* Most recent occurrence first, matching main: counted by
     voted date, uncounted by created date, stable ties. */
  function sortByOccurrence(items) {
    return (items || []).map(function (item, index) {
      return { item: item, index: index };
    }).sort(function (a, b) {
      return occurrenceAt(b.item) - occurrenceAt(a.item) ||
        ((b.item.createdAt || 0) - (a.item.createdAt || 0)) ||
        (a.index - b.index);
    }).map(function (entry) { return entry.item; });
  }

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU',
      { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatMonthYear(value) {
    if (!value) return '-';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('en-AU',
      { month: 'short', year: 'numeric' });
  }

  function candidateCount(election) {
    if (typeof election.candidateCount === 'number') {
      return election.candidateCount;
    }
    return (election.parties || []).length;
  }

  function electionSub(election, core) {
    var date = election.countedAt
      ? 'Voted ' + formatDate(election.countedAt)
      : 'Created ' + formatDate(election.createdAt);
    var count = candidateCount(election);
    var candidates = count + (count === 1 ? ' candidate' : ' candidates');
    if (core.isCabinetElection(election)) {
      return 'President and government · ' + candidates + ' · ' + date;
    }
    return candidates + ' · ' + date;
  }

  function referendumSub(ref, core) {
    var date = ref.countedAt
      ? 'Voted ' + formatDate(ref.countedAt)
      : 'Created ' + formatDate(ref.createdAt);
    if (ref.result) {
      return core.referendumOutcomeLabel(
        core.referendumOutcome(ref.result)) + ' · ' +
        ref.result.yes + ' Yes, ' + ref.result.no + ' No · ' + date;
    }
    return 'Not run yet · ' + date;
  }

  /* Scroll anchoring for SEE MORE / SEE LESS: given the toggle's
     viewport top before the rerender and after it, the scroll
     position that puts the toggle back exactly where it was.
     Expanding reveals rows below the toggle and collapsing
     removes them, so the toggle itself never needs to move. */
  function anchoredScrollY(scrollY, toggleTopBefore, toggleTopAfter) {
    var next = scrollY + (toggleTopAfter - toggleTopBefore);
    return next > 0 ? next : 0;
  }

  /* Expanded list state, persisted by boot in sessionStorage so
     it survives rerenders and navigating back. Unknown or
     damaged values fall back to collapsed. */
  function parseExpanded(text) {
    var expanded = { elections: false, referendums: false };
    try {
      var parsed = JSON.parse(text || '');
      if (parsed && typeof parsed === 'object') {
        expanded.elections = parsed.elections === true;
        expanded.referendums = parsed.referendums === true;
      }
    } catch (e) { /* collapsed */ }
    return expanded;
  }

  function joinNames(names) {
    if (names.length <= 1) return names[0] || '';
    return names.slice(0, -1).join(', ') + ' and ' +
      names[names.length - 1];
  }

  function renderHome(doc, state, options) {
    var core = root.TLPLCore;
    var identity = root.TLPLIdentity;
    var multi = !!options.multiLeadership;
    var onOpenElection = options.onOpenElection || function () {};
    var mainHref = options.mainHref || '#home';
    var expanded = options.expanded || {};
    var onToggleList = options.onToggleList || function () {};
    var ui = options.ui || {};
    var onUi = options.onUi || function () {};
    var onIslandChange = options.onIslandChange || function () {};
    var writes = options.writesEnabled !== false;

    function el(tag, className, text) {
      var node = doc.createElement(tag);
      if (className) node.className = className;
      if (typeof text === 'string') node.textContent = text;
      return node;
    }
    /* Inline SVG icon from the shell sprite in index.html.
       currentColor stroke, sized by CSS at 20-24px. */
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
    function iconTile(name, className) {
      var tile = el('span', className);
      tile.setAttribute('aria-hidden', 'true');
      tile.appendChild(icon(name, 'icon'));
      return tile;
    }
    function islanderById(id) {
      return (state.islanders || []).filter(function (person) {
        return person.id === id;
      })[0] || null;
    }
    function partyForPerson(person) {
      if (!person) return null;
      return (state.parties || []).filter(function (party) {
        return party.leaderId === person.id ||
          (party.memberIds || []).indexOf(person.id) !== -1;
      })[0] || null;
    }
    function avatar(person, size, colour) {
      var party = partyForPerson(person);
      var background = colour ||
        (party ? identity.partyColour(party)
          : identity.familyColour(person && person.family));
      return identity.createTemplateAvatar(doc, person, size, background);
    }
    function partyName(party, personName) {
      if (!party) {
        return personName ? 'Independent (' + personName + ')'
          : 'Independent';
      }
      var name = String(party.partyName || party.name || '').trim();
      if (party.isIndependent || name === 'Independent') {
        return personName ? 'Independent (' + personName + ')'
          : 'Independent';
      }
      return name || 'Unnamed party';
    }

    var fragment = doc.createDocumentFragment();

    /* Island hero */
    var hero = el('section', 'island-hero card');
    hero.setAttribute('aria-label', 'Island');
    var heroTop = el('div', 'island-hero-top');
    var flag = el('button', 'island-flag island-flag-btn');
    flag.type = 'button';
    flag.disabled = !writes;
    flag.setAttribute('aria-label', 'Choose island flag');
    flag.setAttribute('aria-expanded', String(!!ui.flagOpen));
    flag.setAttribute('data-focus-key', 'island-flag');
    flag.appendChild(identity.createIslandFlag(
      doc, identity.islandFlagIndex(state)));
    flag.addEventListener('click', function () {
      ui.flagOpen = !ui.flagOpen;
      onUi(ui);
      onIslandChange('island-flag', true);
    });
    heroTop.appendChild(flag);
    var heroCopy = el('div', 'island-hero-copy');
    if (ui.renaming) {
      var renameRow = el('div', 'island-rename-row');
      var renameInput = el('input', 'form-control');
      renameInput.type = 'text';
      renameInput.value = ui.renameDraft !== undefined
        ? ui.renameDraft : (state.islandName || '');
      renameInput.maxLength = 60;
      renameInput.setAttribute('aria-label', 'Island name');
      renameInput.setAttribute('data-focus-key', 'island-rename');
      renameInput.addEventListener('input', function () {
        ui.renameDraft = renameInput.value;
        onUi(ui);
      });
      renameRow.appendChild(renameInput);
      var saveName = el('button', 'btn btn-primary', 'Save');
      saveName.type = 'button';
      saveName.setAttribute('data-focus-key', 'island-rename-save');
      saveName.addEventListener('click', function () {
        state.islandName = renameInput.value.trim();
        ui.renaming = false;
        ui.renameDraft = undefined;
        onUi(ui);
        onIslandChange('island-rename-btn', false);
      });
      renameRow.appendChild(saveName);
      var cancelName = el('button', 'btn btn-outline-primary',
        'Cancel');
      cancelName.type = 'button';
      cancelName.addEventListener('click', function () {
        ui.renaming = false;
        ui.renameDraft = undefined;
        onUi(ui);
        onIslandChange('island-rename-btn', true);
      });
      renameRow.appendChild(cancelName);
      heroCopy.appendChild(renameRow);
    } else {
      var nameRow = el('div', 'island-name-row');
      var islandTitle = el('h1', 'island-name',
        state.islandName || 'Your island');
      islandTitle.setAttribute('tabindex', '-1');
      islandTitle.setAttribute('data-screen-title', '');
      nameRow.appendChild(islandTitle);
      var renameBtn = el('button', 'icon-btn');
      renameBtn.type = 'button';
      renameBtn.disabled = !writes;
      renameBtn.setAttribute('aria-label', 'Rename island');
      renameBtn.setAttribute('data-focus-key', 'island-rename-btn');
      renameBtn.appendChild(icon('edit'));
      renameBtn.addEventListener('click', function () {
        ui.renaming = true;
        ui.renameDraft = state.islandName || '';
        onUi(ui);
        onIslandChange('island-rename', true);
      });
      nameRow.appendChild(renameBtn);
      heroCopy.appendChild(nameRow);
    }
    heroCopy.appendChild(el('p', 'island-hero-sub',
      'Parties, elections and island politics'));
    heroTop.appendChild(heroCopy);

    hero.appendChild(heroTop);
    if (ui.flagOpen) {
      var flagGrid = el('div', 'island-flag-grid');
      flagGrid.setAttribute('role', 'group');
      flagGrid.setAttribute('aria-label', 'Available island flags');
      var selectedFlag = identity.islandFlagIndex(state);
      for (var flagIndex = 0; flagIndex < 30; flagIndex++) {
        (function (index) {
          var option = el('button', 'island-flag-option');
          option.type = 'button';
          option.setAttribute('aria-label', 'Flag ' + (index + 1));
          option.setAttribute('aria-pressed',
            String(index === selectedFlag));
          option.setAttribute('data-focus-key',
            'island-flag-' + index);
          option.appendChild(identity.createIslandFlag(doc, index));
          option.addEventListener('click', function () {
            state.islandFlagId = index;
            ui.flagOpen = false;
            onUi(ui);
            onIslandChange('island-flag', false);
          });
          flagGrid.appendChild(option);
        })(flagIndex);
      }
      hero.appendChild(flagGrid);
    }

    var stats = el('div', 'stat-row');
    [
      [state.islanders.length,
        state.islanders.length === 1 ? 'Resident' : 'Residents'],
      [state.elections.length,
        state.elections.length === 1 ? 'Election' : 'Elections'],
      [state.referendums.length,
        state.referendums.length === 1 ? 'Referendum' : 'Referendums'],
      [formatMonthYear(state.createdAt), 'First used']
    ].forEach(function (pair) {
      var stat = el('div', 'stat');
      stat.appendChild(el('span', 'stat-value', String(pair[0])));
      stat.appendChild(el('span', 'stat-label', pair[1]));
      stats.appendChild(stat);
    });
    hero.appendChild(stats);

    /* Home power strip: one government panel with a miniature
       chamber, then a flexible shelf of offices that exist.
       No fixed Mayor or Opposition slots. */
    var government = core.currentGovernment(state);
    var domain = root.TLPLDomain || {};
    var chamber = domain.chamberModel
      ? domain.chamberModel(state) : null;
    var power = el('div', 'power-strip');
    if (government) {
      var president = government.president.holder;
      var govColour = president
        ? identity.partyColour(president.party)
        : identity.partyColour(government.governingParties[0]);
      var govCard = el('a', 'gov-card power-government');
      govCard.href = '#officials';
      govCard.setAttribute('aria-label',
        'Current government. Opens the chamber in Officials.');
      var govBand = el('span', 'party-band');
      govBand.setAttribute('aria-hidden', 'true');
      govBand.style.setProperty('--party-colour', govColour);
      govCard.appendChild(govBand);
      var govVisuals = el('span', 'gov-visuals');
      if (president && president.islander) {
        govVisuals.appendChild(
          avatar(president.islander, 'large', govColour));
      }
      government.governingParties.forEach(function (party) {
        if (!party.isIndependent) {
          govVisuals.appendChild(identity.createPartyLogo(
            doc, identity.partyColour(party), party.logoId,
            'small'));
        }
      });
      govCard.appendChild(govVisuals);
      var govCopy = el('span', 'gov-copy');
      govCopy.appendChild(el('span', 'eyebrow', 'Current government'));
      var govNames = government.governingParties.map(function (party) {
        return partyName(party,
          party.candidateName || party.winnerName || '');
      });
      var leaderToAppoint = !president &&
        government.president.terms.length === 0;
      govCopy.appendChild(el('strong', 'gov-title', president
        ? government.leaderTitle + ' ' +
          (president.islander ? president.islander.name
            : president.holderName)
        : (leaderToAppoint
          ? joinNames(govNames) +
            (government.isCoalition ? ' coalition' : ' government')
          : government.leaderTitle + ' vacant')));
      govCopy.appendChild(el('span', 'gov-detail',
        (leaderToAppoint ? 'Leader to be appointed · ' : '') +
        joinNames(govNames) +
        (govNames.length === 1 ? ' forms' : ' form') +
        ' government · Cabinet of ' + government.cabinet.length +
        (government.cabinet.length === 1 ? ' portfolio' : ' portfolios') +
        (government.vacantPortfolios > 0
          ? ' · ' + government.vacantPortfolios + ' vacant' : '')));
      govCard.appendChild(govCopy);
      var miniChamber = el('span', 'power-mini-chamber is-' +
        (chamber ? chamber.cabinetArc : 'wide'));
      miniChamber.setAttribute('aria-hidden', 'true');
      var miniCabinet = chamber ? chamber.cabinet
        : government.cabinet;
      var miniRows = miniCabinet.length > 6
        ? [miniCabinet.slice(0, Math.ceil(miniCabinet.length / 2)),
           miniCabinet.slice(Math.ceil(miniCabinet.length / 2))]
        : [miniCabinet];
      miniRows.forEach(function (row, rowIndex) {
        row.forEach(function (entry, index) {
          var holder = entry.holder;
          var fraction = row.length === 1 ? 0.5
            : index / (row.length - 1);
          var seat = el('span', 'power-mini-seat' +
            (holder ? '' : ' is-vacant'));
          seat.style.left = (10 + fraction * 80) + '%';
          seat.style.top = (miniRows.length === 2
            ? (rowIndex === 0 ? 28 : 68)
            : 38 + Math.pow(Math.abs(fraction - 0.5) * 2, 2) * 18) + '%';
          if (holder && holder.party) {
            seat.style.setProperty('--seat-colour',
              identity.partyColour(holder.party));
          }
          if (holder && holder.islander) {
            seat.appendChild(avatar(holder.islander, 'small',
              identity.partyColour(holder.party)));
          } else {
            seat.appendChild(el('span', 'power-mini-vacant', '+'));
          }
          miniChamber.appendChild(seat);
        });
      });
      govCard.appendChild(miniChamber);
      power.appendChild(govCard);
    } else if (chamber && chamber.presidentElect) {
      var elect = chamber.presidentElect;
      var electCard = el('a', 'gov-card power-government');
      electCard.href = '#officials/formation/' +
        encodeURIComponent(elect.id);
      var electPerson = islanderById(elect.winnerId);
      var electVisuals = el('span', 'gov-visuals');
      if (electPerson) {
        electVisuals.appendChild(avatar(electPerson, 'large'));
      }
      electCard.appendChild(electVisuals);
      var electCopy = el('span', 'gov-copy');
      electCopy.appendChild(el('span', 'eyebrow',
        'Government to be formed'));
      electCopy.appendChild(el('strong', 'gov-title',
        domain.leaderTitleOf(elect) + '-elect ' +
          (elect.winnerName || '')));
      electCopy.appendChild(el('span', 'gov-detail',
        'Form the government in Officials. ' +
          domain.appointerSentence(chamber.appointer) +
          ' until then.'));
      electCard.appendChild(electCopy);
      power.appendChild(electCard);
    }

    var leaders = core.getCurrentLeaders(state);
    if (leaders.length) {
      var shelf = el('div', 'power-offices');
      leaders.forEach(function (leader) {
        var winner = leader.islander;
        var winnerName = winner ? winner.name
          : (leader.winnerName ||
            (leader.election ? leader.election.winnerName : ''));
        var winParty = leader.party ||
          (leader.election ? core.winningPartyOf(leader.election) : null);
        var bench = domain.officeBenchKind
          ? domain.officeBenchKind({
              titleKey: leader.titleKey,
              displayTitle: leader.displayTitle,
              appointed: leader.appointed
            }) : '';
        var colour = bench === 'judicial' ? ''
          : identity.partyColour(winParty);
        var card = el('a', 'mini-leader power-office is-' + bench);
        card.href = '#officials';
        var band = el('span', 'party-band');
        band.setAttribute('aria-hidden', 'true');
        if (colour) band.style.setProperty('--party-colour', colour);
        card.appendChild(band);
        card.setAttribute('aria-label',
          leader.displayTitle + ': ' + winnerName +
          '. Opens Officials in shell.');
        var visuals = el('span', 'mini-leader-visuals');
        if (winner) visuals.appendChild(avatar(winner, 'regular', colour));
        if (winParty && !winParty.isIndependent) {
          visuals.appendChild(identity.createPartyLogo(
            doc, colour || identity.partyColour(winParty),
            winParty.logoId, 'small'));
        }
        card.appendChild(visuals);
        var copy = el('span', 'mini-leader-copy');
        copy.appendChild(el('span', 'eyebrow',
          leader.displayTitle + (leader.appointed ? ' · Appointed' : '')));
        copy.appendChild(el('strong', 'mini-leader-name', winnerName));
        copy.appendChild(el('span', 'mini-leader-party',
          partyName(winParty, winnerName)));
        if (leader.appointed && domain.appointerForTerm) {
          copy.appendChild(el('span', 'power-appointed-by',
            domain.appointerSentence(
              domain.appointerForTerm(state, leader))));
        }
        card.appendChild(copy);
        shelf.appendChild(card);
      });
      power.appendChild(shelf);
    }
    if (power.childNodes.length) hero.appendChild(power);
    fragment.appendChild(hero);

    /* Manage destinations open in shell. History and polling
       live in MNN, so neither is duplicated here. */
    var manageHead = el('div', 'section-head');
    manageHead.appendChild(el('h2', 'section-title', 'Manage'));
    fragment.appendChild(manageHead);

    var offices = core.officesFor(state).filter(function (office) {
      return !office.ended;
    });
    var grid = el('div', 'manage-grid');
    function manageCard(title, sub, stack, iconName, href) {
      var card = el('a', 'manage-card card');
      card.href = href || mainHref;
      card.appendChild(iconTile(iconName, 'manage-icon'));
      var copy = el('span', 'manage-copy');
      copy.appendChild(el('strong', 'manage-title', title));
      copy.appendChild(el('span', 'manage-sub', sub));
      card.appendChild(copy);
      if (stack) card.appendChild(stack);
      var chevron = icon('chevron-right', 'icon manage-chevron');
      card.appendChild(chevron);
      grid.appendChild(card);
    }
    function avatarStack() {
      var stack = el('span', 'avatar-stack');
      state.islanders.slice(0, 3).forEach(function (person) {
        stack.appendChild(avatar(person, 'small'));
      });
      if (state.islanders.length > 3) {
        stack.appendChild(el('span', 'stack-overflow',
          '+' + (state.islanders.length - 3)));
      }
      return stack;
    }
    function logoStack() {
      var stack = el('span', 'logo-stack');
      state.parties.slice(0, 3).forEach(function (party) {
        stack.appendChild(identity.createPartyLogo(
          doc, identity.partyColour(party), party.logoId, 'small'));
      });
      if (state.parties.length > 3) {
        stack.appendChild(el('span', 'stack-overflow',
          '+' + (state.parties.length - 3)));
      }
      return stack;
    }
    manageCard('Islanders',
      state.islanders.length + ' resident' +
        (state.islanders.length === 1 ? '' : 's') +
        (state.islandName ? ' on ' + state.islandName : ''),
      avatarStack(), 'users', '#islanders');
    manageCard('Parties',
      state.parties.length + ' part' +
        (state.parties.length === 1 ? 'y' : 'ies'),
      logoStack(), 'flag', '#parties');
    manageCard('Officials',
      (government ? 'Government in office · ' : '') +
        offices.length + ' single office' +
        (offices.length === 1 ? '' : 's'), null, 'crown', '#officials');
    var historyCard = el('a', 'manage-card card mnn-history-card');
    historyCard.href = 'mnn/index.html#/history';
    var historyMark = el('span', 'mnn-history-mark');
    historyMark.setAttribute('aria-hidden', 'true');
    historyMark.appendChild(el('span', 'mnn-history-mark-m', 'M'));
    historyMark.appendChild(el('span', 'mnn-history-mark-n1', 'N'));
    historyMark.appendChild(el('span', 'mnn-history-mark-n2', 'N'));
    historyCard.appendChild(historyMark);
    var historyCopy = el('span', 'manage-copy');
    historyCopy.appendChild(el('span', 'mnn-history-kicker',
      'MNN History museum'));
    historyCopy.appendChild(el('strong', 'manage-title', 'History'));
    historyCopy.appendChild(el('span', 'manage-sub',
      'Every official and government, elected and retired'));
    historyCard.appendChild(historyCopy);
    historyCard.appendChild(icon('chevron-right',
      'icon manage-chevron'));
    grid.appendChild(historyCard);
    fragment.appendChild(grid);

    function voteSection(kind, title, items, emptyText, rowFor) {
      var section = el('section', 'vote-section');
      section.id = kind;
      var head = el('div', 'section-head');
      head.appendChild(el('h2', 'section-title', title));
      /* Creation starts from the plus beside each title,
         straight into that creator. No generic Create
         button or chooser on Home, and no create forms
         here. The plus stays in empty states too. */
      var createBtn = el('button', 'icon-btn vote-create-btn');
      createBtn.type = 'button';
      createBtn.disabled = !writes;
      createBtn.setAttribute('aria-label',
        kind === 'referendums'
          ? 'Create referendum' : 'Create election');
      createBtn.setAttribute('data-create-kind',
        kind === 'referendums' ? 'referendum' : 'election');
      createBtn.setAttribute('data-focus-key',
        'home-create-' + kind);
      createBtn.appendChild(icon('plus', 'icon icon-lg'));
      createBtn.addEventListener('click', function () {
        if (options.onCreate) {
          options.onCreate(kind === 'referendums'
            ? 'referendum' : 'election');
        }
      });
      head.appendChild(createBtn);
      section.appendChild(head);
      var sorted = sortByOccurrence(items);
      if (!sorted.length) {
        section.appendChild(el('p', 'empty-note', emptyText));
        return section;
      }
      var list = el('ul', 'vote-list');
      var isExpanded = !!expanded[kind];
      sorted.forEach(function (item, index) {
        if (index === VISIBLE_COUNT && sorted.length > VISIBLE_COUNT) {
          var toggleRow = el('li', 'see-more-row');
          var toggle = el('button', 'see-more',
            isExpanded ? 'SEE LESS'
              : 'SEE MORE (' + (sorted.length - VISIBLE_COUNT) + ' older)');
          toggle.type = 'button';
          toggle.setAttribute('aria-expanded', String(isExpanded));
          toggle.setAttribute('data-list-toggle', kind);
          toggle.addEventListener('click', function (event) {
            var target = event && event.currentTarget;
            var rect = target && target.getBoundingClientRect
              ? target.getBoundingClientRect() : null;
            onToggleList(kind, {
              toggleTop: rect ? rect.top : null,
              scrollY: typeof window !== 'undefined'
                ? window.scrollY : 0
            });
          });
          toggleRow.appendChild(toggle);
          list.appendChild(toggleRow);
        }
        var row = rowFor(item);
        if (index >= VISIBLE_COUNT) {
          row.classList.add('is-older');
          row.hidden = !isExpanded;
        }
        list.appendChild(row);
      });
      section.appendChild(list);
      return section;
    }

    fragment.appendChild(voteSection(
      'elections', 'Elections', state.elections,
      'No elections yet. Use the plus button to create your first vote.',
      function (election) {
        var isGov = core.isCabinetElection(election);
        var counted = !!(election.winnerName ||
          (isGov && election.formation));
        var winningParty = core.winningPartyOf(election);
        var recordedColour = winningParty &&
          typeof winningParty.colour === 'string' &&
          winningParty.colour ? winningParty.colour : '';
        var hasResult = !!(election.countedAt ||
          election.countResult || counted);
        var row = el('li', 'vote-row' +
          (hasResult && recordedColour ? ' vote-row--glow' : ''));
        if (hasResult && recordedColour) {
          row.style.setProperty('--party-colour', recordedColour);
        }
        var rowIcon = iconTile('vote', 'vote-row-icon');
        if (hasResult && recordedColour) {
          /* Party colour rings the row icon, so counted and
             uncounted rows keep one aligned text column. */
          rowIcon.classList.add('has-party');
          rowIcon.style.setProperty('--party-colour',
            recordedColour);
        }
        row.appendChild(rowIcon);
        var main = el('span', 'vote-main');
        main.appendChild(el('strong', 'vote-title', election.name));
        main.appendChild(el('span', 'vote-sub',
          electionSub(election, core)));
        row.appendChild(main);
        var action = el('span', 'vote-action');
        if (counted) {
          var winner = election.winnerId
            ? islanderById(election.winnerId) : null;
          if (winner) {
            action.appendChild(avatar(winner, 'small',
              recordedColour));
          }
          action.appendChild(el('span', 'vote-winner',
            winner ? winner.name : (election.winnerName || '')));
          var results = el('a', 'btn btn-outline-primary vote-btn',
            'See results');
          results.href = 'mnn/index.html#/election/' +
            encodeURIComponent(election.id);
          action.appendChild(results);
        } else if (isGov && election.countedAt && !election.formation) {
          action.appendChild(el('span', 'status-chip',
            (election.winnerName || '') + ' · ' +
            (election.winnerTitle || 'President') + '-elect'));
          var form = el('a', 'btn btn-primary vote-btn',
            'Form the government');
          form.href = '#officials/formation/' +
            encodeURIComponent(election.id);
          action.appendChild(form);
        } else {
          action.appendChild(el('span', 'status-chip', 'Not run yet'));
          var edit = el('a', 'btn btn-outline-primary vote-btn', 'Edit');
          edit.href = '#elections/election/' + encodeURIComponent(election.id);
          action.appendChild(edit);
        }
        row.appendChild(action);
        return row;
      }));

    fragment.appendChild(voteSection(
      'referendums', 'Referendums', state.referendums,
      'No referendums yet. Use the plus button to ask your island a question.',
      function (ref) {
        var outcome = ref.result
          ? core.referendumOutcome(ref.result) : '';
        var row = el('li', 'vote-row' +
          (outcome === 'yes' || outcome === 'no' ||
            outcome === 'tied'
            ? ' vote-row--glow is-' + outcome : ''));
        row.appendChild(iconTile('scale', 'vote-row-icon'));
        var main = el('span', 'vote-main');
        main.appendChild(el('strong', 'vote-title', ref.question));
        main.appendChild(el('span', 'vote-sub',
          referendumSub(ref, core)));
        row.appendChild(main);
        var action = el('span', 'vote-action');
        if (ref.result) {
          var chip = el('span',
            'status-chip status-' + outcome,
            core.referendumOutcomeLabel(outcome));
          action.appendChild(chip);
          var see = el('a', 'btn btn-outline-primary vote-btn',
            'See result');
          see.href = 'mnn/index.html#/referendum/' +
            encodeURIComponent(ref.id);
          action.appendChild(see);
        } else {
          action.appendChild(el('span', 'status-chip', 'Not run yet'));
          var edit = el('a', 'btn btn-outline-primary vote-btn', 'Edit');
          edit.href = '#referendums/referendum/' + encodeURIComponent(ref.id);
          action.appendChild(edit);
        }
        row.appendChild(action);
        return row;
      }));

    return fragment;
  }

  return {
    VISIBLE_COUNT: VISIBLE_COUNT,
    sortByOccurrence: sortByOccurrence,
    anchoredScrollY: anchoredScrollY,
    parseExpanded: parseExpanded,
    electionSub: electionSub,
    referendumSub: referendumSub,
    renderHome: renderHome
  };
});
