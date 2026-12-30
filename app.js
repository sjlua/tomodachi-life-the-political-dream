/* The Political Dream: paginated onboarding wizard, then a main page, plus
   resident management and election management pages.
   First launch walks the user through island
   details, then adding islanders, then lands on the main page: a stats
   card, a manage-islanders card, and the elections list. The first
   election is created at setup only if at least one islander exists;
   the plus button adds more. Each election can be edited: race type,
   candidate slots (at least 2, no maximum),
   parties (leader, slogan, key policy), votes (generated or manual),
   and a preferential count with a timer. Counted elections have a
   results page (first preferences, two-candidate preferred, round by
   round, and an editable vote breakdown). Data is saved locally under
   tlpl-v1.
   Add ?onboarding to the URL to force the wizard open again for testing.
   Segmented controls and primary actions use an accessible dark
   green with white text, not the brand green with dark text. */
(function () {
  'use strict';

  /* Pure logic lives in core.js behind the TLPLCore namespace,
     loaded before this script. Bind the names this file has always
     used; derivations that read state get thin wrappers that pass
     state in, so call sites are unchanged. */
  var TLPLCore = window.TLPLCore;

  /* A stale cached core.js paired with this newer app.js is the one
     mismatch that can lose data: a missing helper throws partway
     through loading, and a missing constant can silently drop saved
     values on the boot save. Check every export this file needs
     before touching any state, and stop with a plain reload message
     instead. isIndependentSlot is the one exception: it has a local
     fallback below, so an older core without it still loads. When
     this file starts using a new core export, add it here too. */
  var REQUIRED_CORE_CONSTANTS = [
    'PERSONALITIES', 'TYPE_TO_FAMILY', 'FAMILY_PRIORITY',
    'SWING_INDEPENDENTS_KEY', 'POLL_MIN_PERCENT', 'POLL_MAX_PERCENT',
    'POLL_STEP_PERCENT', 'POLL_DEFAULT_PERCENT', 'IDEOLOGY_LABELS',
    'LIKEABILITY_LABELS', 'CABINET_MIN_PORTFOLIOS',
    'CABINET_MAX_PORTFOLIOS', 'CABINET_DEFAULT_PORTFOLIOS',
    'PORTFOLIO_SUGGESTIONS', 'PRESIDENT_INCUMBENCY_BONUS'
  ];
  var REQUIRED_CORE_FUNCTIONS = [
    'seededRandom', 'findById', 'inkOn', 'relativeLuminance',
    'contrastRatio', 'partyColourPasses', 'chartSafeColour',
    'winningPartyOf', 'referendumStanceFor',
    'referendumIdeologyStanceFor', 'referendumYesChance',
    'tallyReferendumVotes', 'referendumOutcome',
    'referendumOutcomeLabel', 'pollSampleSize',
    'sampleWithoutReplacement', 'normaliseIdeology', 'ideologyLabel',
    'generateIdeology', 'generateIdeologySeeded', 'candidateIdeology',
    'defaultPartyIdeology', 'normaliseLikeability', 'likeabilityLabel',
    'rankedMemberIds', 'scoreCandidateForVoter', 'orderBallotForVoter',
    'swingBonus', 'isFormalBallot', 'titleKeyOf', 'governmentPartyKey',
    'isIndependentPartyKey', 'validateCabinetFormation',
    'countPreferential', 'hypotheticalTcp', 'officeDisplayTitle', 'retirementFor',
    'isOfficeEnded', 'currentHolderForTitle', 'currentLeaderForTitle',
    'countRetirementVacancies', 'transferCandidatesForTitle',
    'listOffices', 'officesFor', 'getCurrentLeaders',
    'buildHistoryTerms', 'currentGovernment', 'buildGovernmentHistory',
    'governmentTransferCandidates', 'governmentPartyMemberIds',
    'isCabinetElection', 'convertLegacyGovernmentElection',
    'isFormedGovernment', 'governmentFormedAt', 'electoralSwing',
    'referendumSwing'
  ];
  var coreMismatch = !TLPLCore ||
    REQUIRED_CORE_CONSTANTS.some(function (name) {
      return typeof TLPLCore[name] === 'undefined';
    }) ||
    REQUIRED_CORE_FUNCTIONS.some(function (name) {
      return typeof TLPLCore[name] !== 'function';
    });
  if (coreMismatch) {
    var mismatchStatus = document.getElementById('dataStatus');
    if (mismatchStatus) {
      mismatchStatus.textContent = 'The site has just updated and this page ' +
        'is holding an older copy of part of it, so it cannot load safely. ' +
        'Reload the page to finish updating. Your island data has not ' +
        'been changed.';
      mismatchStatus.className = 'data-status is-error';
      mismatchStatus.hidden = false;
      var reloadBtn = document.createElement('button');
      reloadBtn.type = 'button';
      reloadBtn.className = 'data-status-dismiss';
      reloadBtn.textContent = 'Reload';
      reloadBtn.addEventListener('click', function () {
        window.location.reload();
      });
      mismatchStatus.appendChild(reloadBtn);
    }
    return;
  }

  var PERSONALITIES = TLPLCore.PERSONALITIES;
  var TYPE_TO_FAMILY = TLPLCore.TYPE_TO_FAMILY;
  var FAMILY_PRIORITY = TLPLCore.FAMILY_PRIORITY;
  var seededRandom = TLPLCore.seededRandom;
  var findById = TLPLCore.findById;
  var inkOn = TLPLCore.inkOn;
  var relativeLuminance = TLPLCore.relativeLuminance;
  var contrastRatio = TLPLCore.contrastRatio;
  var partyColourPasses = TLPLCore.partyColourPasses;
  var chartSafeColour = TLPLCore.chartSafeColour;
  var SWING_INDEPENDENTS_KEY = TLPLCore.SWING_INDEPENDENTS_KEY;
  var winningPartyOf = TLPLCore.winningPartyOf;
  var referendumStanceFor = TLPLCore.referendumStanceFor;
  var referendumIdeologyStanceFor = TLPLCore.referendumIdeologyStanceFor;
  var referendumYesChance = TLPLCore.referendumYesChance;
  var tallyReferendumVotes = TLPLCore.tallyReferendumVotes;
  var referendumOutcome = TLPLCore.referendumOutcome;
  var referendumOutcomeLabel = TLPLCore.referendumOutcomeLabel;
  var POLL_MIN_PERCENT = TLPLCore.POLL_MIN_PERCENT;
  var POLL_MAX_PERCENT = TLPLCore.POLL_MAX_PERCENT;
  var POLL_STEP_PERCENT = TLPLCore.POLL_STEP_PERCENT;
  var POLL_DEFAULT_PERCENT = TLPLCore.POLL_DEFAULT_PERCENT;
  var pollSampleSize = TLPLCore.pollSampleSize;
  var sampleWithoutReplacement = TLPLCore.sampleWithoutReplacement;
  var IDEOLOGY_LABELS = TLPLCore.IDEOLOGY_LABELS;
  var normaliseIdeology = TLPLCore.normaliseIdeology;
  var ideologyLabel = TLPLCore.ideologyLabel;
  var generateIdeology = TLPLCore.generateIdeology;
  var generateIdeologySeeded = TLPLCore.generateIdeologySeeded;
  var candidateIdeology = TLPLCore.candidateIdeology;
  var defaultPartyIdeology = TLPLCore.defaultPartyIdeology;
  var LIKEABILITY_LABELS = TLPLCore.LIKEABILITY_LABELS;
  var normaliseLikeability = TLPLCore.normaliseLikeability;
  var likeabilityLabel = TLPLCore.likeabilityLabel;
  var rankedMemberIds = TLPLCore.rankedMemberIds;
  var scoreCandidateForVoter = TLPLCore.scoreCandidateForVoter;
  var orderBallotForVoter = TLPLCore.orderBallotForVoter;
  var swingBonus = TLPLCore.swingBonus;
  var isFormalBallot = TLPLCore.isFormalBallot;
  var hypotheticalTcp = TLPLCore.hypotheticalTcp;
  var titleKeyOf = TLPLCore.titleKeyOf;
  var CABINET_MIN_PORTFOLIOS = TLPLCore.CABINET_MIN_PORTFOLIOS;
  var CABINET_MAX_PORTFOLIOS = TLPLCore.CABINET_MAX_PORTFOLIOS;
  var CABINET_DEFAULT_PORTFOLIOS = TLPLCore.CABINET_DEFAULT_PORTFOLIOS;
  var PORTFOLIO_SUGGESTIONS = TLPLCore.PORTFOLIO_SUGGESTIONS;
  var PRESIDENT_INCUMBENCY_BONUS = TLPLCore.PRESIDENT_INCUMBENCY_BONUS;
  var governmentPartyKey = TLPLCore.governmentPartyKey;
  var isIndependentPartyKey = TLPLCore.isIndependentPartyKey;
  /* A stale cached core.js must never block loading a save. Keep
     this tiny identity check local as a fallback when an older core
     predates the exported helper; current core.js remains canonical. */
  var isIndependentSlot = typeof TLPLCore.isIndependentSlot === 'function'
    ? TLPLCore.isIndependentSlot
    : function (slot) {
        if (!slot || slot.partyId || slot.partyDeleted) return false;
        return slot.isIndependent === true || slot.name === 'Independent';
      };
  var validateCabinetFormation = TLPLCore.validateCabinetFormation;

  function countPreferential(ballots, candidateIds, tieBreaks, options) {
    return TLPLCore.countPreferential(ballots, candidateIds, tieBreaks, function (id) {
      var person = islanderById(id);
      return person ? person.name : null;
    }, options);
  }
  /* Non-final elimination ties that first preferences cannot break
     are resolved by lot, in real counts and MNN polling alike, so
     several candidates on no votes do not stop a count. The user
     is only asked to decide a tied final two; in a poll that is
     too close to call. Polling draws the lot fresh each time. A
     real count seeds the lot from the ballots themselves, so
     recounting the same votes eliminates the same candidates and
     a final-two choice the user then makes lands on the count
     they were shown. Older saved eliminate choices for non-final
     rounds are ignored on a recount; counted results already
     generated stay as recorded until a recount. */
  var POLL_COUNT_OPTIONS = { eliminationTieByLot: true, randomFn: Math.random };
  function lotCountOptions(ballots, candidateIds) {
    var key = 'lot|' + candidateIds.join(',') + '|' +
      ballots.map(function (ballot) { return ballot.join('>'); }).join(';');
    var draw = 0;
    return {
      eliminationTieByLot: true,
      randomFn: function () {
        draw += 1;
        return seededRandom(key + '|' + draw);
      }
    };
  }
  function countUsedLot(count) {
    return !!(count && (count.notes || []).some(function (note) {
      return note.indexOf('eliminated by lot') !== -1;
    }));
  }
  /* Older counted results stopped distributing preferences when
     a candidate reached a majority, so they can hold no
     two-candidate-preferred result. Reconstruct it for display
     from the stored ballots, without touching the recorded
     winner, rounds, notes, or counted date. The reconstruction
     is only trusted when the ballots still produce the recorded
     formal total, first preferences, and winner; otherwise the
     caller shows a plain unavailable note instead of figures
     that may not belong to the recorded count. */
  function resultWithTcp(result, ballots, candidateIds) {
    if (!result || (result.tcp && result.tcp.candidates &&
        result.tcp.candidates.length === 2)) return result;
    if (!candidateIds || candidateIds.length < 2 ||
        !(Number(result.formal) > 0)) return result;
    var unavailable = Object.assign({}, result, { tcpUnavailable: true });
    var formalBallots = (ballots || []).filter(function (ballot) {
      return isFormalBallot(ballot, candidateIds);
    });
    if (formalBallots.length !== Number(result.formal)) return unavailable;
    var recordedFirst = result.rounds && result.rounds[0] &&
      result.rounds[0].counts;
    if (recordedFirst) {
      var firstPrefs = {};
      candidateIds.forEach(function (id) { firstPrefs[id] = 0; });
      formalBallots.forEach(function (ballot) { firstPrefs[ballot[0]] += 1; });
      var matches = candidateIds.every(function (id) {
        return (recordedFirst[id] || 0) === firstPrefs[id];
      });
      if (!matches) return unavailable;
    }
    var recount = countPreferential(formalBallots, candidateIds, {},
      lotCountOptions(formalBallots, candidateIds));
    if (recount.tcp && recount.winner === result.winner) {
      return Object.assign({}, result, {
        tcp: recount.tcp, tcpComputed: true, tcpUnavailable: false
      });
    }
    if (recount.status === 'tie' && recount.tie && recount.tie.final &&
        recount.tie.candidates.indexOf(result.winner) !== -1) {
      return Object.assign({}, result, {
        tcp: {
          candidates: recount.tie.candidates.slice(),
          counts: Object.assign({}, recount.tie.counts)
        },
        tcpComputed: true, tcpUnavailable: false
      });
    }
    return unavailable;
  }
  function officeDisplayTitle(titleKey, fallbackTitle) {
    return TLPLCore.officeDisplayTitle(state, titleKey, fallbackTitle);
  }
  function retirementFor(termId) { return TLPLCore.retirementFor(state, termId); }
  function isOfficeEnded(titleKey) { return TLPLCore.isOfficeEnded(state, titleKey); }
  function currentHolderForTitle(titleKey) {
    return TLPLCore.currentHolderForTitle(state, titleKey);
  }
  function currentLeaderForTitle(titleKey) {
    return TLPLCore.currentLeaderForTitle(state, titleKey);
  }
  function countRetirementVacancies() { return TLPLCore.countRetirementVacancies(state); }
  function transferCandidatesForTitle(titleKey) {
    return TLPLCore.transferCandidatesForTitle(state, titleKey);
  }
  function listOffices() { return TLPLCore.listOffices(state); }
  function officesFor() { return TLPLCore.officesFor(state); }
  function getCurrentLeaders() { return TLPLCore.getCurrentLeaders(state); }
  function buildHistoryTerms() { return TLPLCore.buildHistoryTerms(state); }
  function currentGovernment(excludeElectionId) {
    return TLPLCore.currentGovernment(state, excludeElectionId);
  }
  function buildGovernmentHistory() { return TLPLCore.buildGovernmentHistory(state); }
  function governmentTransferCandidates(government, role, portfolioId) {
    return TLPLCore.governmentTransferCandidates(state, government, role, portfolioId);
  }
  function governmentPartyMemberIds(government, partyKey) {
    return TLPLCore.governmentPartyMemberIds(state, government, partyKey);
  }
  /* A President and government election: one preferential vote
     for President, then the user forms the government and builds
     the cabinet. It is a government election, not a single
     office, even though its candidates, votes and count reuse
     the single-office machinery. */
  function isCabinetElection(election) {
    return TLPLCore.isCabinetElection(election);
  }
  /* Island names are stored as typed: Sean's is Atrium, the demo
     is Demo Island. Display adds Island only when it is missing,
     so leader wording never doubles it. */
  function islandDisplayName() {
    var name = typeof state.islandName === 'string'
      ? state.islandName.trim() : '';
    if (!name) return 'the island';
    return /\bisland$/i.test(name) ? name : name + ' Island';
  }
  function leaderTitleOf(election) {
    return election && typeof election.winnerTitle === 'string' &&
      election.winnerTitle.trim()
      ? election.winnerTitle.trim() : 'President';
  }
  function leaderElectLabel(election) {
    return leaderTitleOf(election) + '-elect';
  }
  function leaderPossessive(election) {
    var title = leaderTitleOf(election);
    return title + (/s$/i.test(title) ? "'" : "'s");
  }
  /* A counted converted seat election has no presidential field:
     its candidate slots are only the parties needed to carry the
     converted government, so their count must never be presented
     as the number of candidates who ran. The original seat count
     is the accurate context. An uncounted converted election is
     different: its slots are the real field for the new vote. */
  function isConvertedCountedElection(election) {
    return !!(election && election.convertedFromSeats && election.countedAt);
  }
  function convertedSeatCount(election) {
    if (!election) return 0;
    if (Array.isArray(election.convertedSeatResults) &&
        election.convertedSeatResults.length) {
      return election.convertedSeatResults.length;
    }
    if (election.formation && Array.isArray(election.formation.cabinet)) {
      return election.formation.cabinet.length;
    }
    return 0;
  }
  function convertedElectionContext(election) {
    var seats = convertedSeatCount(election);
    return 'converted from seat election' +
      (seats ? ' · ' + seats + (seats === 1 ? ' seat' : ' seats') : '');
  }
  /* The officials summary keeps the government and the single
     offices distinct, so a government in office never reads as a
     contradiction beside a bare zero office count. A government
     also means several officials, whatever the leadership mode. */
  function officialsTitle(government) {
    return multiLeadershipMode || government
      ? 'Manage officials' : 'Manage official';
  }
  function officialsSummary(officeCount, vacantCount, government, hasPastGovernment) {
    var offices = officeCount === 0
      ? 'no single offices'
      : officeCount + (officeCount === 1 ? ' single office' : ' single offices') +
        (vacantCount > 0 ? ', ' + vacantCount + ' vacant' : '');
    if (government) {
      return 'Government in office · ' + offices +
        (government.president.holder ? ''
          : (government.president.terms.length === 0
            ? ' · leader to be appointed'
            : ' · ' + government.leaderTitle + ' vacant'));
    }
    if (hasPastGovernment) {
      return (officeCount === 0 ? 'No single offices' : offices) +
        ' · No government in office';
    }
    return officeCount === 0 ? 'No single offices yet' : offices;
  }
  /* Slogan as a quoted tagline, key policy labelled as the
     commitment, so the two never read as the same thing. */
  function appendPartySloganPolicy(container, party) {
    if (!party) return;
    if (party.slogan) {
      var tagline = document.createElement('div');
      tagline.className = 'party-tagline';
      tagline.textContent = '"' + party.slogan + '"';
      container.appendChild(tagline);
    }
    if (party.policy) {
      var policyLine = document.createElement('div');
      policyLine.className = 'party-key-policy';
      var policyLabel = document.createElement('span');
      policyLabel.className = 'party-key-policy-label';
      policyLabel.textContent = 'Key policy: ';
      policyLine.appendChild(policyLabel);
      policyLine.appendChild(document.createTextNode(party.policy));
      container.appendChild(policyLine);
    }
  }
  var STORAGE_KEY = 'tlpl-v1';
  var THEME_KEY = 'tlpl-theme';
  var MULTI_LEADERSHIP_KEY = 'tlpl-multi-leadership';
  var multiLeadershipMode = false;
  try { multiLeadershipMode = localStorage.getItem(MULTI_LEADERSHIP_KEY) === 'true'; } catch (e) {}

  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var DEFAULT_CANDIDATE_COUNT = 4;
  var MIN_CANDIDATE_COUNT = 2;
  /* A slogan is the short tagline people remember; a key policy
     is the specific commitment, so it gets the longer limit.
     Existing saved text over a limit is grandfathered: it loads
     and saves unchanged, and maxlength only limits new typing. */
  var SLOGAN_MAX_LENGTH = 48;
  var POLICY_MAX_LENGTH = 140;
  /* Above this many candidates, a plain note warns that ranking
     everyone by hand will take a while. It never blocks anything. */
  var LARGE_FIELD_THRESHOLD = 8;
  var state = { formatVersion: 1, islandName: '', islanders: [], parties: [], elections: [], referendums: [], polls: [], retirements: [], endedOffices: [], officialNotes: {}, officeRenames: {}, transfers: [], appointments: [], governmentTransfers: [], governmentRetirements: [], dissolvedGovernments: [], activeElectionId: null, createdAt: null, islandFlagId: null };
  var generatedSvgCounter = 0;
  var editingPartyLogoId = 0;
  var editingElectionId = null;
  var electionEditMode = false;
  /* Main-page Elections and Referendums each show the newest
     two votes first. Older votes stay behind a SEE MORE button
     so a long island history does not bury polling below it.
     Each section remembers its own open state across rerenders;
     a fresh page load starts collapsed again. */
  var showOlderElections = false;
  var showOlderReferendums = false;
  /* Unsaved election names typed in Manage elections, keyed by
     election id, so rebuilding the list for another election does
     not wipe them. Cleared when a name is saved or deleted. */
  var electionRenameDrafts = {};
  var editingReferendumId = null;
  var pendingDeleteElectionId = null;
  /* MNN polling selection and share live outside island state.
     Each conducted poll is saved as a snapshot record in
     state.polls, so sentiment can be shown over time, but a poll
     never changes an election's votes or result. */
  var pollSelection = null;
  var pollPercent = POLL_DEFAULT_PERCENT;
  var lastPoll = null;
  var pendingDeletePollId = null;
  var pendingClearPolls = false;
  var pendingDeletePollGroupKey = null;
  var selectedPollHistoryKey = null;
  var showPollChartData = false;
  var pollingHistoryGraphMode = 'first-preferences';
  var showSavedPolls = false;
  var editingPartyId = null;
  var addingFamily = null;
  var editingResidentId = null;
  var partyFormPreviousLeaderId = '';
  /* The member ranking being edited in the party form, leader
     first. Reconciled with the member checkboxes as they change,
     and saved back as the party's ordered memberIds. */
  var partyFormRanking = [];
  var miiWarningFor = '';
  var returnToElectionAfterPartyPage = false;
  /* Where Back from a results or referendum page goes. Most
     entries come from the main page, so Back goes home. A result
     opened from polling history or from its election page
     returns there instead, with the scroll position it was
     opened from, the same way Manage parties returns to the
     election it was opened from. Null means home. */
  var resultsReturn = null;
  var referendumReturn = null;
  /* A Manual to Generate switch waiting on the draft-votes
     confirmation. Confirming a draft alone keeps Manual mode
     with generated votes to edit; confirming the switch also
     moves the referendum to Generate. */
  var pendingReferendumGenerateSwitch = false;
  var pendingElectionGenerateSwitch = false;
  /* A single-office election needs at least 2 candidates and has
     no maximum. The practical limit is the islanders available,
     since each candidate must be a different islander. */
  /* Slogan and policy for display: a snapshot that carries its
     own text keeps it (result reports stay as counted), but an
     empty snapshot field falls back to the election slot, then
     to the current party record. Converted legacy governments
     and slots copied before a party filled these in otherwise
     hide text that is present in the save. */
  function partyInfoWithFallback(snapshot, election) {
    var info = {};
    Object.keys(snapshot || {}).forEach(function (key) { info[key] = snapshot[key]; });
    var partyId = info.partyId || (info.key && !isIndependentPartyKey(info.key) ? info.key : '');
    var slot = null;
    if (election && partyId) {
      (election.parties || []).forEach(function (entry) {
        if (entry.partyId === partyId) slot = entry;
      });
    }
    var party = partyId ? partyById(partyId) : null;
    ['slogan', 'policy'].forEach(function (field) {
      if (!info[field] && slot && slot[field]) info[field] = slot[field];
      if (!info[field] && party && party[field]) info[field] = party[field];
      if (typeof info[field] !== 'string') info[field] = '';
    });
    return info;
  }

  function isValidCandidateCount(count) {
    return Number.isInteger(count) && count >= MIN_CANDIDATE_COUNT;
  }
  /* Election party cards are collapsed by default; this tracks which
     slot indexes are open, so re-rendering keeps them open. */
  var expandedPartySlots = {};
  var countTimerId = null;
  var countState = null;

  /* Names shared by two or more residents need their personality
     type shown beside them so the two people can be told apart.
     Unique names are shown on their own. */
  /* The duplicate-name set is rebuilt only when the islanders change:
     displayName runs inside render loops, so rebuilding it on every
     call made those renders quadratic. The set is keyed on the
     islanders array itself: every add, remove or load replaces the
     array (or its length), and an in-place rename clears the cache. */
  var dupesCache = null;
  var dupesCacheIslanders = null;
  var dupesCacheLength = -1;
  function duplicateNameSet() {
    if (dupesCache && dupesCacheIslanders === state.islanders && dupesCacheLength === state.islanders.length) return dupesCache;
    var counts = Object.create(null);
    state.islanders.forEach(function (islander) {
      counts[islander.name] = (counts[islander.name] || 0) + 1;
    });
    var dupes = Object.create(null);
    Object.keys(counts).forEach(function (name) {
      if (counts[name] > 1) dupes[name] = true;
    });
    dupesCache = dupes;
    dupesCacheIslanders = state.islanders;
    dupesCacheLength = state.islanders.length;
    return dupes;
  }
  function displayName(person) {
    if (!person) return '';
    var dupes = duplicateNameSet();
    return dupes[person.name] && person.type ? person.name + ' \u00b7 ' + person.type : person.name;
  }
  function displayNameForId(id) {
    var person = islanderById(id);
    return person ? displayName(person) : '';
  }

  /* A counted election snapshots each candidate's name on their
     slot (slot.candidateName) at count time, the same way the
     winner's name is kept on the election. Deleting any named
     candidate afterwards, winner or not, leaves the counted
     result standing with the recorded name, so display code
     reads the live islander first and falls back to the
     snapshot instead of showing a blank or a raw id. Older
     counted saves gain the snapshot on load while the candidate
     still exists. */
  function recordedCandidateName(election, candidateId) {
    if (!election || !candidateId) return '';
    var found = '';
    (election.parties || []).forEach(function (slot) {
      if (slot && slot.leaderId === candidateId &&
          typeof slot.candidateName === 'string' &&
          slot.candidateName.trim()) {
        found = slot.candidateName.trim();
      }
    });
    if (found) return found;
    if (candidateId === election.winnerId && election.winnerName) {
      return election.winnerName;
    }
    return '';
  }
  function candidateNameForElection(election, candidateId) {
    var person = islanderById(candidateId);
    if (person) return displayName(person);
    return recordedCandidateName(election, candidateId);
  }
  function candidatePersonForElection(election, candidateId) {
    var person = islanderById(candidateId);
    if (person) return person;
    var name = recordedCandidateName(election, candidateId);
    return name ? { id: candidateId, name: name } : null;
  }
  function snapshotCountedCandidateNames(election) {
    (election.parties || []).forEach(function (slot) {
      var person = slot && slot.leaderId
        ? islanderById(slot.leaderId) : null;
      if (person) slot.candidateName = person.name;
    });
  }

  /* A specific independent is always named, as Independent
     (Name), so two independents never read as the same party in
     a coalition, tally, chart or history record. Generic
     references to independents as a group stay generic. */
  function independentDisplayName(name) {
    var clean = String(name || '').trim();
    return clean ? 'Independent (' + clean + ')' : 'Independent';
  }
  function partyDisplayName(party, personName) {
    if (!party) return independentDisplayName(personName);
    var raw = String(party.partyName || party.name || '').trim();
    var key = String(party.key || party.partyKey || '');
    var independent = !!party.isIndependent ||
      key.indexOf('independent:') === 0 || raw === 'Independent' ||
      (!party.partyId && !raw);
    if (!independent) return raw || 'Unnamed party';
    var name = personName || party.candidateName || party.winnerName || '';
    if (!name && key.indexOf('independent:') === 0) {
      name = displayNameForId(key.slice('independent:'.length));
    }
    if (!name && party.leaderId) name = displayNameForId(party.leaderId);
    if (!name && Array.isArray(party.memberIds) && party.memberIds.length === 1) {
      name = displayNameForId(party.memberIds[0]);
    }
    if (!name && Array.isArray(party.winnerIds) && party.winnerIds.length === 1) {
      name = displayNameForId(party.winnerIds[0]);
    }
    return independentDisplayName(name);
  }
  function slotPartyDisplayName(slot, personName) {
    var recorded = slot && typeof slot.candidateName === 'string'
      ? slot.candidateName : '';
    if (isIndependentSlot(slot)) {
      return independentDisplayName(personName || recorded ||
        (slot.leaderId ? displayNameForId(slot.leaderId) : ''));
    }
    if (slot && slot.name && slot.name !== 'Independent') return slot.name;
    return independentDisplayName(personName || recorded ||
      (slot && slot.leaderId ? displayNameForId(slot.leaderId) : ''));
  }
  function governingPartyDisplayName(government, party) {
    if (!party) return 'Independent';
    var personName = party.candidateName || party.winnerName || '';
    if (!personName && government) {
      var terms = (government.president ? government.president.terms : [])
        .concat((government.cabinet || []).reduce(function (all, entry) {
          return all.concat(entry.terms || []);
        }, []));
      terms.forEach(function (term) {
        if (!personName && term.partyKey === party.key) {
          personName = term.holderName || '';
        }
      });
      if (!personName && government.election && government.election.formation) {
        (government.election.formation.cabinet || []).forEach(function (entry) {
          if (!personName && entry.ministerPartyKey === party.key) {
            personName = entry.ministerName || '';
          }
        });
      }
    }
    return partyDisplayName(party, personName);
  }

  var onboardingEl = $('onboarding');
  var mainPageEl = $('mainPage');
  var residentPageEl = $('residentPage');
  var partyPageEl = $('partyPage');
  var electionPageEl = $('electionPage');
  var referendumPageEl = $('referendumPage');
  var pollingHistoryPageEl = $('pollingHistoryPage');
  var resultsPageEl = $('resultsPage');
  var historyPageEl = $('historyPage');
  var officialsPageEl = $('officialsPage');
  var resultsElectionId = null;
  /* Whether the results vote breakdown is expanded, and which voter
     cards inside it are open. Captured from the page before each
     in-place rerender so a policy or formation control does not
     collapse it; reset when the results page is opened afresh. */
  var resultsVotesState = { electionId: null, open: false, openVoters: {} };
  var resultsVotesResetPending = false;
  var pageIslandEl = $('pageIsland');
  var pageIslandersEl = $('pageIslanders');
  var progressFill = $('progressFill');
  var progressText = $('progressText');
  var islandNameInput = $('islandName');
  var islandNameError = $('islandNameError');
  var islanderNameInput = $('islanderName');
  var islanderPersonalitySelect = $('islanderPersonality');
  var islanderForm = $('islanderForm');
  var islanderFormError = $('islanderFormError');
  var islanderListEl = $('islanderList');
  var islanderHintEl = $('islanderHint');
  var finishBtn = $('finishSetup');

  function $(id) { return document.getElementById(id); }

  /* In-place renders rebuild lists and whole page sections. Clearing
     a container can collapse the document height for a moment, so the
     browser clamps the scroll position towards the top and the rebuilt
     page stays there. That made picking a minister, a candidate, a
     polling tab or almost any other control throw the user back to the
     top of the page. Every page and section renderer below is wrapped
     in preserveScrollPosition: it captures the window scroll, every
     nested scroll container that is actually scrolled, and the active
     control before rendering, then restores them synchronously after
     the new layout exists. The active control is also used as an
     anchor, so content growing or shrinking above it does not shift
     it in the viewport. Intentional page navigation still goes to the
     top and focuses the page title after the render. */
  var scrollPreserveDepth = 0;

  function focusWithoutScroll(element) {
    if (!element || typeof element.focus !== 'function') return;
    try {
      element.focus({ preventScroll: true });
    } catch (error) {
      element.focus();
    }
  }

  function scrollToPageTop() {
    var root = document.documentElement;
    var previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previous;
  }

  function normalisedScrollClass(element) {
    return String(element.className || '').split(/\s+/).filter(function (name) {
      return name && ['is-selected', 'selected', 'is-open', 'open',
        'is-expanded', 'expanded', 'active', 'is-editing'].indexOf(name) === -1;
    }).sort().join(' ');
  }

  function scrollDataSignature(element) {
    if (!element || !element.attributes) return '';
    var parts = [];
    Array.prototype.forEach.call(element.attributes, function (attr) {
      if (attr.name.indexOf('data-') !== 0) return;
      if (attr.name === 'data-party-colour') return;
      parts.push(attr.name + '=' + attr.value);
    });
    return parts.sort().join('|');
  }

  function scrollElementSignature(element) {
    if (!element) return '';
    var parts = [element.tagName, normalisedScrollClass(element),
      scrollDataSignature(element)];
    var ariaLabel = element.getAttribute && element.getAttribute('aria-label');
    if (ariaLabel) parts.push('aria-label=' + ariaLabel);
    if (element.getAttribute && element.getAttribute('name')) {
      parts.push('name=' + element.getAttribute('name'));
    }
    if (element.getAttribute && element.getAttribute('type')) {
      parts.push('type=' + element.getAttribute('type'));
    }
    if ((element.tagName === 'INPUT' || element.tagName === 'SELECT' ||
        element.tagName === 'TEXTAREA' || element.tagName === 'BUTTON') &&
        typeof element.value === 'string') {
      parts.push('value=' + element.value);
    }
    var ancestor = element.parentElement;
    while (ancestor && ancestor !== document.body) {
      var ancestorData = scrollDataSignature(ancestor);
      if (ancestor.id || ancestorData) {
        parts.push('ancestor=' + ancestor.tagName + '|' +
          (ancestor.id || '') + '|' + normalisedScrollClass(ancestor) +
          '|' + ancestorData);
        break;
      }
      ancestor = ancestor.parentElement;
    }
    return parts.join('||');
  }

  function scrollElementPath(element) {
    var path = [];
    var current = element;
    while (current && current !== document.body) {
      if (current.id && current !== element) {
        return { rootId: current.id, path: path.reverse() };
      }
      var parent = current.parentElement;
      if (!parent) break;
      path.push(Array.prototype.indexOf.call(parent.children, current));
      current = parent;
    }
    return { rootId: '', path: path.reverse() };
  }

  function elementAtScrollPath(identity) {
    var current = identity.rootId ? document.getElementById(identity.rootId)
      : document.body;
    if (!current) return null;
    for (var i = 0; i < identity.path.length; i++) {
      current = current.children[identity.path[i]];
      if (!current) return null;
    }
    return current;
  }

  function captureFocusIdentity(element) {
    if (!element || element === document.body ||
        element === document.documentElement) return null;
    var rect = element.getBoundingClientRect ?
      element.getBoundingClientRect() : null;
    var visible = !!(rect && (rect.width > 0 || rect.height > 0) &&
      element.getClientRects && element.getClientRects().length > 0);
    var signature = scrollElementSignature(element);
    var matches = Array.prototype.filter.call(
      document.querySelectorAll(element.tagName.toLowerCase()),
      function (candidate) {
        return scrollElementSignature(candidate) === signature;
      });
    var selectionStart = null;
    var selectionEnd = null;
    try {
      if (typeof element.selectionStart === 'number') {
        selectionStart = element.selectionStart;
        selectionEnd = element.selectionEnd;
      }
    } catch (error) { /* Some input types do not expose a selection. */ }
    return {
      element: element,
      id: element.id || '',
      signature: signature,
      index: Math.max(0, matches.indexOf(element)),
      path: scrollElementPath(element),
      rectTop: rect ? rect.top : 0,
      rectLeft: rect ? rect.left : 0,
      visible: visible,
      selectionStart: selectionStart,
      selectionEnd: selectionEnd
    };
  }

  function findFocusEquivalent(identity) {
    if (!identity) return null;
    if (identity.element && identity.element.isConnected) {
      return identity.element;
    }
    if (identity.id) {
      var byId = document.getElementById(identity.id);
      if (byId) return byId;
    }
    var byPath = elementAtScrollPath(identity.path);
    if (byPath && scrollElementSignature(byPath) === identity.signature) {
      return byPath;
    }
    var matches = Array.prototype.filter.call(
      document.querySelectorAll(identity.element.tagName.toLowerCase()),
      function (candidate) {
        return scrollElementSignature(candidate) === identity.signature;
      });
    return matches[Math.min(identity.index, matches.length - 1)] || null;
  }

  function scrollContainerKey(element) {
    if (element.id) return '#' + element.id;
    var path = scrollElementPath(element);
    return scrollElementSignature(element) + '||path=' +
      (path.rootId || 'body') + ':' + path.path.join('.');
  }

  function captureScrollState() {
    var containers = [];
    Array.prototype.forEach.call(document.querySelectorAll('*'), function (el) {
      if (el === document.documentElement || el === document.body) return;
      if (el.scrollTop || el.scrollLeft) {
        containers.push({
          key: scrollContainerKey(el),
          top: el.scrollTop || 0,
          left: el.scrollLeft || 0
        });
      }
    });
    return {
      x: window.scrollX || window.pageXOffset || 0,
      y: window.scrollY || window.pageYOffset || 0,
      containers: containers,
      focus: captureFocusIdentity(document.activeElement)
    };
  }

  function restoreScrollState(state) {
    var root = document.documentElement;
    var previousBehaviour = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    try {
      /* Force the rebuilt layout before measuring or restoring. */
      void root.scrollHeight;

      if (state.containers.length) {
        var byKey = {};
        Array.prototype.forEach.call(document.querySelectorAll('*'), function (el) {
          if (el === root || el === document.body) return;
          var key = scrollContainerKey(el);
          if (!byKey[key]) byKey[key] = [];
          byKey[key].push(el);
        });
        state.containers.forEach(function (saved) {
          var queue = byKey[saved.key];
          var el = queue && queue.shift();
          if (!el) return;
          el.scrollTop = saved.top;
          el.scrollLeft = saved.left;
        });
      }

      window.scrollTo(state.x, state.y);

      var equivalent = findFocusEquivalent(state.focus);
      if (equivalent && state.focus && state.focus.visible) {
        var rect = equivalent.getBoundingClientRect ?
          equivalent.getBoundingClientRect() : null;
        var visible = !!(rect && (rect.width > 0 || rect.height > 0) &&
          equivalent.getClientRects &&
          equivalent.getClientRects().length > 0);
        if (visible) {
          var deltaY = rect.top - state.focus.rectTop;
          if (deltaY) {
            window.scrollTo(state.x, state.y + deltaY);
          }
        }
        if (equivalent !== state.focus.element &&
            document.activeElement !== equivalent) {
          focusWithoutScroll(equivalent);
          if (state.focus.selectionStart !== null &&
              typeof equivalent.setSelectionRange === 'function') {
            try {
              equivalent.setSelectionRange(state.focus.selectionStart,
                state.focus.selectionEnd);
            } catch (error) { /* Selection is best effort only. */ }
          }
        }
      }
    } finally {
      root.style.scrollBehavior = previousBehaviour;
    }
  }

  /* Closing an in-place form removes a tall block above the item
     being edited. Keep that item at the same place in the viewport
     and return focus to its edit or add button, instead of leaving
     the page scrolled past where the form was. */
  function keepAnchorInPlace(anchor, change, focusTarget) {
    if (!anchor || !anchor.getBoundingClientRect) {
      change();
      if (focusTarget) focusWithoutScroll(focusTarget);
      return;
    }
    var before = anchor.getBoundingClientRect();
    change();
    var after = anchor.getBoundingClientRect();
    var delta = after.top - before.top;
    if (delta) {
      var root = document.documentElement;
      var previousBehaviour = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      try {
        window.scrollTo(window.scrollX || 0,
          Math.max(0, (window.scrollY || 0) + delta));
      } finally {
        root.style.scrollBehavior = previousBehaviour;
      }
    }
    if (focusTarget) focusWithoutScroll(focusTarget);
  }

  /* Reveal a newly added or invalid control without the smooth
     scroll animation travelling across the page. */
  function revealElement(element) {
    if (!element || !element.scrollIntoView) return;
    var root = document.documentElement;
    var previousBehaviour = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    try {
      element.scrollIntoView({ block: 'nearest' });
    } finally {
      root.style.scrollBehavior = previousBehaviour;
    }
  }

  function preserveScrollPosition(render) {
    return function () {
      if (scrollPreserveDepth > 0) {
        return render.apply(this, arguments);
      }
      var state = captureScrollState();
      scrollPreserveDepth += 1;
      try {
        return render.apply(this, arguments);
      } finally {
        scrollPreserveDepth -= 1;
        restoreScrollState(state);
      }
    };
  }

  /* Wrap the renderers once, before any event handler can capture a
     reference to one. Pure builders that return an element, such as a
     count round or a share image, are deliberately left alone. */
  renderCandidateSlots = preserveScrollPosition(renderCandidateSlots);
  renderConvertedCabinetResults = preserveScrollPosition(renderConvertedCabinetResults);
  renderCountArea = preserveScrollPosition(renderCountArea);
  renderElectionPage = preserveScrollPosition(renderElectionPage);
  renderElections = preserveScrollPosition(renderElections);
  renderHistoryPage = preserveScrollPosition(renderHistoryPage);
  renderIslandFlagOptions = preserveScrollPosition(renderIslandFlagOptions);
  renderIslanders = preserveScrollPosition(renderIslanders);
  renderMainPage = preserveScrollPosition(renderMainPage);
  renderManualVotes = preserveScrollPosition(renderManualVotes);
  renderOfficialsList = preserveScrollPosition(renderOfficialsList);
  renderOfficialsPage = preserveScrollPosition(renderOfficialsPage);
  renderOnboardingCandidateCount = preserveScrollPosition(renderOnboardingCandidateCount);
  renderParties = preserveScrollPosition(renderParties);
  renderPartyLogoOptions = preserveScrollPosition(renderPartyLogoOptions);
  renderPartyPage = preserveScrollPosition(renderPartyPage);
  renderPartyRanking = preserveScrollPosition(renderPartyRanking);
  renderPartyVisualiser = preserveScrollPosition(renderPartyVisualiser);
  renderPollResult = preserveScrollPosition(renderPollResult);
  renderPolling = preserveScrollPosition(renderPolling);
  renderPollingHistory = preserveScrollPosition(renderPollingHistory);
  renderPollingHistoryEntry = preserveScrollPosition(renderPollingHistoryEntry);
  renderReferendumCountArea = preserveScrollPosition(renderReferendumCountArea);
  renderReferendumIdeologyStances = preserveScrollPosition(renderReferendumIdeologyStances);
  renderReferendumManualVotes = preserveScrollPosition(renderReferendumManualVotes);
  renderReferendumPage = preserveScrollPosition(renderReferendumPage);
  renderReferendumStances = preserveScrollPosition(renderReferendumStances);
  renderReferendumVoteMode = preserveScrollPosition(renderReferendumVoteMode);
  renderReferendums = preserveScrollPosition(renderReferendums);
  renderResidentPage = preserveScrollPosition(renderResidentPage);
  renderResultsPage = preserveScrollPosition(renderResultsPage);
  renderVoteMode = preserveScrollPosition(renderVoteMode);

  /* One inline delete-style confirm: text, a Cancel button and a
     danger button. The caller wires what Cancel and the danger
     button do; the block itself only builds the markup. */
  function confirmBlock(text, dangerLabel, onConfirm, onCancel) {
    var confirm = document.createElement('div');
    confirm.className = 'delete-confirm';
    var confirmText = document.createElement('p');
    confirmText.textContent = text;
    confirm.appendChild(confirmText);
    var actions = document.createElement('div');
    actions.className = 'form-actions';
    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', onCancel);
    var dangerBtn = document.createElement('button');
    dangerBtn.type = 'button';
    dangerBtn.className = 'btn btn-danger';
    dangerBtn.textContent = dangerLabel;
    dangerBtn.addEventListener('click', onConfirm);
    actions.appendChild(cancelBtn);
    actions.appendChild(dangerBtn);
    confirm.appendChild(actions);
    return confirm;
  }

  /* Icons use the hand-coded SVG sprite in index.html, not Material Symbols.
     icon-back is a left
     chevron; pass 'icon-flip' for right, 'icon-up' for up and
     'icon-down' for down. Every icon carries its own viewBox and
     24x24 size, so it has a definite 1:1 intrinsic ratio even if a
     stylesheet fails to load: without them an SVG with no viewBox
     falls back to a 300x150 ratio, and the glyph inside can render
     far smaller than the CSS box (seen on iPhone, where the hamburger
     rendered about a third of its intended size). The CSS sizes below
     still win over these attributes wherever they apply. */
  function svgIcon(name, extraClass) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#icon-' + name);
    svg.appendChild(use);
    return svg;
  }

  function uid(prefix) {
    return (prefix || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function islanderById(id) { return findById(state.islanders, id); }

  function electionById(id) { return findById(state.elections, id); }

  function partyById(id) { return findById(state.parties, id); }

  /* Party colours, matching the main site's defaults. A party's colour
     is stored on the party and copied into an election slot when the
     party is picked, so a past election keeps its colours as history. */
  var DEFAULT_PARTY_COLOURS = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];

  function partyColour(party) {
    if (party && typeof party.colour === 'string' && party.colour) return party.colour;
    return DEFAULT_PARTY_COLOURS[0];
  }

  function personalityColour(family) {
    var tokens = {
      'Confident': '--family-confident',
      'Energetic': '--family-energetic',
      'Easy-going': '--family-easy-going',
      'Reserved': '--family-reserved'
    };
    var token = tokens[family];
    return token ? getComputedStyle(document.documentElement).getPropertyValue(token).trim() : '';
  }

  function partyColourForPerson(person) {
    if (!person || !person.id) return '';
    for (var i = 0; i < state.parties.length; i++) {
      var party = state.parties[i];
      if (party.leaderId === person.id || (party.memberIds || []).indexOf(person.id) !== -1) return partyColour(party);
    }
    return '';
  }

  /* An ideology badge: the outlook label on a tinted pill. The
     label carries the meaning; the tint only separates the five
     points on the scale. Colours are in app.css and pass WCAG AA
     in both themes. */
  function ideologyBadge(value) {
    var badge = document.createElement('span');
    badge.className = 'ideology-badge';
    var clean = normaliseIdeology(value);
    if (clean === null) {
      badge.textContent = 'No ideology set';
      return badge;
    }
    badge.setAttribute('data-ideology', String(clean));
    badge.textContent = ideologyLabel(clean);
    return badge;
  }

  /* Fill a select with the five ideology options, Progressive to
     Traditional. With a placeholder, the empty option comes first
     and must be replaced by a real choice before saving; without
     one, the given value is selected. */
  function fillIdeologyOptions(select, value, placeholder) {
    select.innerHTML = '';
    if (placeholder) {
      var none = document.createElement('option');
      none.value = '';
      none.textContent = placeholder;
      select.appendChild(none);
    }
    IDEOLOGY_LABELS.forEach(function (label, index) {
      var opt = document.createElement('option');
      opt.value = String(index - 2);
      opt.textContent = label;
      if (normaliseIdeology(value) === index - 2) opt.selected = true;
      select.appendChild(opt);
    });
    if (placeholder && normaliseIdeology(value) === null) select.value = '';
  }

  /* A leader likeability badge for the party list: the rating
     label on a tinted pill, prefixed so it reads as the leader's
     rating rather than a party outlook. */
  function likeabilityBadge(value) {
    var badge = document.createElement('span');
    badge.className = 'likeability-badge';
    var clean = normaliseLikeability(value);
    if (clean === null) clean = 0;
    badge.setAttribute('data-likeability', String(clean));
    badge.textContent = 'Leader: ' + likeabilityLabel(clean);
    return badge;
  }

  /* Fill a select with the five leader likeability options, Very
     disliked to Very liked. Neutral is the default for a new
     party and for parties from older saves. */
  function fillLikeabilityOptions(select, value) {
    select.innerHTML = '';
    var clean = normaliseLikeability(value);
    if (clean === null) clean = 0;
    LIKEABILITY_LABELS.forEach(function (label, index) {
      var opt = document.createElement('option');
      opt.value = String(index - 2);
      opt.textContent = label;
      if (clean === index - 2) opt.selected = true;
      select.appendChild(opt);
    });
    select.value = String(clean);
  }

  function parseTomodachiShareMiiUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    var url;
    try { url = new URL(value.trim()); } catch (e) { return null; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

    var match;
    if (url.hostname === 'tomodachishare.com') {
      match = url.pathname.match(/^\/mii\/([0-9]+)\/?$/);
      if (!match) return null;
      var pageUrl = 'https://tomodachishare.com/mii/' + match[1];
      return {
        value: pageUrl,
        imageUrl: 'https://api.tomodachishare.com/mii/' + match[1] + '/image?type=mii'
      };
    }
    if (url.hostname === 'api.tomodachishare.com') {
      match = url.pathname.match(/^\/mii\/([0-9]+)\/image\/?$/);
      var params = Array.from(url.searchParams.entries());
      if (!match || params.length !== 1 || params[0][0] !== 'type' || params[0][1] !== 'mii') return null;
      var imageUrl = 'https://api.tomodachishare.com/mii/' + match[1] + '/image?type=mii';
      return { value: imageUrl, imageUrl: imageUrl };
    }
    return null;
  }

  function createTemplateAvatar(person, size, preferredColour) {
    var name = person && person.name ? person.name : '?';
    /* Send only a stable hash of the local ID to DiceBear, never resident details. */
    var id = String((person && person.id) || 'resident');
    var background = preferredColour || partyColourForPerson(person) || personalityColour(person && person.family);
    background = /^#[0-9a-f]{6}$/i.test(background) ? background.slice(1) : 'e5eaff';
    var hash = 2166136261;
    for (var i = 0; i < id.length; i++) {
      hash ^= id.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    var avatar = document.createElement('span');
    avatar.className = 'template-avatar template-avatar-' + (size || 'regular');
    avatar.style.backgroundColor = '#' + background;
    var image = document.createElement('img');
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    var micahUrl = 'https://api.dicebear.com/11.x/micah/svg?seed=resident-' + (hash >>> 0).toString(36) + '&backgroundColor=' + background;
    var shareMii = person && person.miiShareUrl ? parseTomodachiShareMiiUrl(person.miiShareUrl) : null;
    var usingShareMii = !!shareMii;
    if (usingShareMii) {
      /* Linked TomodachiShare images bring their own background,
         so the party or family colour cannot sit behind the
         portrait. A story-style ring carries it instead, in the
         same colour the generated background would have used,
         chart-safe in light and dark. */
      avatar.classList.add('template-avatar-external');
      setChartColourVars(avatar, '#' + background);
    }
    image.src = shareMii ? shareMii.imageUrl : micahUrl;
    image.addEventListener('error', function () {
      if (usingShareMii) {
        usingShareMii = false;
        avatar.classList.remove('template-avatar-external');
        image.src = micahUrl;
        return;
      }
      avatar.classList.add('template-avatar-unavailable');
    });

    var fallback = document.createElement('span');
    fallback.className = 'template-avatar-fallback';
    fallback.style.color = inkOn('#' + background);
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = name.trim().charAt(0).toUpperCase() || '?';
    avatar.appendChild(image);
    avatar.appendChild(fallback);
    return avatar;
  }

  function createIslandFlag(flagIndex) {
    var ns = 'http://www.w3.org/2000/svg';
    var palettes = [
      ['#234e70', '#f4d35e', '#f7f4e8'],
      ['#2d6a4f', '#f6bd60', '#f1f5e9'],
      ['#5a3e85', '#eabf9f', '#f5f0e8'],
      ['#b23a48', '#f6bd60', '#f7ede2'],
      ['#15616d', '#ffe1a8', '#f8f4e3'],
      ['#3d405b', '#e07a5f', '#f4f1de'],
      ['#006d77', '#83c5be', '#edf6f9'],
      ['#354f52', '#cad2c5', '#f6bd60']
    ];
    var index = Number.isInteger(flagIndex) && flagIndex >= 0 && flagIndex < 30 ? flagIndex : 0;
    function makeElement(tag, attributes, parent) {
      var element = document.createElementNS(ns, tag);
      Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
      if (parent) parent.appendChild(element);
      return element;
    }
    var palette = palettes[Math.floor(index / 6) % palettes.length];
    var design = index % 6;
    var clipId = 'island-flag-clip-' + (++generatedSvgCounter);
    var svg = makeElement('svg', { viewBox: '0 0 96 64', focusable: 'false', 'aria-hidden': 'true' });
    var defs = makeElement('defs', {}, svg);
    var clip = makeElement('clipPath', { id: clipId }, defs);
    makeElement('rect', { x: 0, y: 0, width: 96, height: 64, rx: 9 }, clip);
    var field = makeElement('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    makeElement('rect', { width: 96, height: 64, fill: palette[0] }, field);

    if (design === 0) {
      makeElement('rect', { y: 21, width: 96, height: 22, fill: palette[1] }, field);
      makeElement('rect', { y: 43, width: 96, height: 21, fill: palette[2] }, field);
    } else if (design === 1) {
      makeElement('rect', { x: 32, width: 32, height: 64, fill: palette[1] }, field);
      makeElement('rect', { x: 64, width: 32, height: 64, fill: palette[2] }, field);
    } else if (design === 2) {
      makeElement('path', { d: 'M0 0H96L0 64Z', fill: palette[1] }, field);
      makeElement('path', { d: 'M96 0V64H0Z', fill: palette[2] }, field);
    } else if (design === 3) {
      makeElement('path', { d: 'M0 0H36L96 64H60Z', fill: palette[1] }, field);
      makeElement('path', { d: 'M0 64H36L96 0H60Z', fill: palette[2] }, field);
    } else if (design === 4) {
      makeElement('rect', { width: 38, height: 30, fill: palette[1] }, field);
      makeElement('path', { d: 'M38 0H96V64H0V30H38Z', fill: palette[2] }, field);
    } else {
      makeElement('rect', { y: 24, width: 96, height: 16, fill: palette[1] }, field);
      makeElement('rect', { x: 40, width: 16, height: 64, fill: palette[1] }, field);
      makeElement('rect', { y: 28, width: 96, height: 8, fill: palette[2] }, field);
      makeElement('rect', { x: 44, width: 8, height: 64, fill: palette[2] }, field);
    }

    var emblem = Math.floor(index / 4) % 3;
    if (emblem === 0) {
      makeElement('circle', { cx: 48, cy: 32, r: 10, fill: palette[2], stroke: palette[1], 'stroke-width': 3 }, field);
    } else if (emblem === 1) {
      makeElement('path', { d: 'M48 18 61 32 48 46 35 32Z', fill: palette[2], stroke: palette[1], 'stroke-width': 3, 'stroke-linejoin': 'round' }, field);
    } else {
      makeElement('path', { d: 'M48 18 52 27 62 28 54 35 56 45 48 40 40 45 42 35 34 28 44 27Z', fill: palette[2], stroke: palette[1], 'stroke-width': 2, 'stroke-linejoin': 'round' }, field);
    }
    makeElement('rect', { x: 1, y: 1, width: 94, height: 62, rx: 8, fill: 'none', stroke: '#000000', 'stroke-opacity': 0.18, 'stroke-width': 2 }, svg);
    return svg;
  }

  /* Party emblems: 12 icons x 8 background patterns = 96 emblems.
     The index splits as pattern = index % 8, emblem = index / 8.
     Older saves used 6 icons x 5 patterns (30 emblems); those ids are
     migrated to the new scheme in normaliseState so a saved logo keeps
     the same icon and pattern. */
  var PARTY_LOGO_PATTERNS = 8;
  var PARTY_LOGO_EMBLEMS = 12;
  var PARTY_LOGO_COUNT = PARTY_LOGO_PATTERNS * PARTY_LOGO_EMBLEMS;
  var PARTY_LOGO_EMBLEM_NAMES = ['Star', 'Shield', 'Sun', 'Leaf', 'Skull', 'Cross', 'Heart', 'Bolt', 'Moon', 'Crown', 'Diamond', 'Flower'];
  var PARTY_LOGO_PATTERN_NAMES = ['Plain', 'Bottom band', 'Right band', 'Diagonal top left', 'Vertical stripe', 'Top band', 'Horizontal stripe', 'Diagonal bottom right'];

  function defaultPartyLogoId(partyId) {
    var value = String(partyId || 'party');
    var hash = 2166136261;
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % PARTY_LOGO_COUNT;
  }

  /* An independent gets their own colour and logo, seeded from
     the candidate so every surface agrees and a converted party
     slot never keeps that party identity. The colour reuses the
     polling seed, so polling and the final result match the
     slot exactly. With no candidate yet, the election and slot
     seed a placeholder identity instead of a blank colour.
     independentIdentityAuto is true while that seeded identity
     is untouched, false once the colour is edited by hand, and
     absent on older independent slots, whose recorded colour
     and logo are kept exactly as they are. */
  function assignIndependentIdentity(slot, election, slotIndex) {
    var seed = slot.leaderId ||
      ((election && election.id ? election.id : 'election') +
        '-slot-' + slotIndex);
    slot.colour = pollIndependentColour(seed, '');
    slot.logoId = defaultPartyLogoId('independent:' + seed);
    slot.independentIdentityAuto = true;
  }

  function clearIndependentIdentity(slot) {
    if (slot) delete slot.independentIdentityAuto;
  }

  /* The colour to show for an independent record. A record with
     the auto flag, true or false, carries its exact colour, so
     a hand-picked default teal stays teal. Older records with
     no flag keep the seeded fallback for a blank or default
     colour, as before. */
  function independentColourForRecord(record, candidateId, colour) {
    if (record && typeof record.independentIdentityAuto === 'boolean' &&
        colour) return colour;
    return pollIndependentColour(candidateId, colour);
  }

  function createPartyLogo(colour, logoIndex, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var base = /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_PARTY_COLOURS[0];
    var ink = inkOn(base);
    var index = Number.isInteger(logoIndex) && logoIndex >= 0 && logoIndex < PARTY_LOGO_COUNT ? logoIndex : 0;
    var pattern = index % PARTY_LOGO_PATTERNS;
    var emblem = Math.floor(index / PARTY_LOGO_PATTERNS);
    function makeElement(tag, attributes, parent) {
      var element = document.createElementNS(ns, tag);
      Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
      if (parent) parent.appendChild(element);
      return element;
    }
    var svg = makeElement('svg', {
      viewBox: '0 0 64 64',
      focusable: 'false',
      'aria-hidden': 'true',
      'class': 'party-logo' + (size ? ' party-logo-size-' + size : '')
    });
    var clipId = 'party-logo-clip-' + (++generatedSvgCounter);
    var defs = makeElement('defs', {}, svg);
    var clip = makeElement('clipPath', { id: clipId }, defs);
    makeElement('rect', { x: 2, y: 2, width: 60, height: 60, rx: 12 }, clip);
    var field = makeElement('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    makeElement('rect', { x: 2, y: 2, width: 60, height: 60, rx: 12, fill: base }, field);

    if (pattern === 1) {
      makeElement('rect', { x: 2, y: 33, width: 60, height: 29, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 2) {
      makeElement('rect', { x: 33, y: 2, width: 29, height: 60, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 3) {
      makeElement('path', { d: 'M2 2H62L2 62Z', fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 4) {
      makeElement('rect', { x: 25, y: 2, width: 14, height: 60, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 5) {
      makeElement('rect', { x: 2, y: 2, width: 60, height: 29, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 6) {
      makeElement('rect', { x: 2, y: 25, width: 60, height: 14, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 7) {
      makeElement('path', { d: 'M62 62 H2 L62 2 Z', fill: ink, 'fill-opacity': 0.18 }, field);
    }

    if (emblem === 0) {
      makeElement('path', { d: 'M32 14 36.5 26 49 26.5 39.5 34 43 46 32 39 21 46 24.5 34 15 26.5 27.5 26Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 1) {
      makeElement('path', { d: 'M32 12 49 19V31C49 40 42 47 32 52 22 47 15 40 15 31V19Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 2) {
      makeElement('path', { d: 'M32 13V18M32 46V51M13 32H18M46 32H51M18.5 18.5 22 22M42 42 45.5 45.5M45.5 18.5 42 22M22 42 18.5 45.5', fill: 'none', stroke: ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, field);
      makeElement('circle', { cx: 32, cy: 32, r: 10, fill: ink }, field);
    } else if (emblem === 3) {
      makeElement('path', { d: 'M17 43C17 28 29 18 48 17 47 36 37 48 22 48Z', fill: ink }, field);
      makeElement('path', { d: 'M21 45 40 26', fill: 'none', stroke: base, 'stroke-width': 2.5, 'stroke-linecap': 'round' }, field);
    } else if (emblem === 4) {
      makeElement('path', { d: 'M32 13C22 13 16 21 16 30 16 37 19 41 23 43V49H41V43C45 41 48 37 48 30 48 21 42 13 32 13Z', fill: ink }, field);
      makeElement('circle', { cx: 26, cy: 30, r: 4, fill: base }, field);
      makeElement('circle', { cx: 38, cy: 30, r: 4, fill: base }, field);
      makeElement('path', { d: 'M32 34 28 39H36Z', fill: base }, field);
    } else if (emblem === 6) {
      makeElement('circle', { cx: 23, cy: 24, r: 10, fill: ink }, field);
      makeElement('circle', { cx: 41, cy: 24, r: 10, fill: ink }, field);
      makeElement('path', { d: 'M14 30 L50 30 L32 50 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 7) {
      makeElement('path', { d: 'M37 12 L18 36 H29 L26 52 L46 28 H35 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 8) {
      makeElement('circle', { cx: 30, cy: 32, r: 17, fill: ink }, field);
      makeElement('circle', { cx: 39, cy: 27, r: 14, fill: base }, field);
    } else if (emblem === 9) {
      makeElement('path', { d: 'M15 46 V24 L23 32 L32 16 L41 32 L49 24 V46 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 10) {
      makeElement('path', { d: 'M32 12 L50 30 L32 52 L14 30 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
      makeElement('path', { d: 'M14 30 H50', fill: 'none', stroke: base, 'stroke-width': 2, 'stroke-linecap': 'round' }, field);
    } else if (emblem === 11) {
      makeElement('circle', { cx: 32, cy: 20, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 44, cy: 32, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 32, cy: 44, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 20, cy: 32, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 32, cy: 32, r: 6, fill: base }, field);
    } else {
      makeElement('path', { d: 'M27 14H37V27H50V37H37V50H27V37H14V27H27Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    }
    makeElement('rect', { x: 2, y: 2, width: 60, height: 60, rx: 12, fill: 'none', stroke: ink, 'stroke-opacity': 0.36, 'stroke-width': 2 }, svg);
    return svg;
  }

  function renderPartyLogoPreview() {
    var preview = $('partyLogoPreview');
    while (preview.firstChild) preview.removeChild(preview.firstChild);
    preview.appendChild(createPartyLogo($('partyColour').value, editingPartyLogoId, 'preview'));
  }

  function renderPartyLogoOptions() {
    var options = $('partyLogoOptions');
    while (options.firstChild) options.removeChild(options.firstChild);
    var selectedIndex = editingPartyLogoId;
    var colour = $('partyColour').value;
    Array.from({ length: PARTY_LOGO_COUNT }, function (_, index) { return index; }).forEach(function (logoIndex) {
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'party-logo-option';
      option.setAttribute('aria-label', 'Party emblem ' + (logoIndex + 1) + ', ' + PARTY_LOGO_EMBLEM_NAMES[Math.floor(logoIndex / PARTY_LOGO_PATTERNS)] + ', ' + PARTY_LOGO_PATTERN_NAMES[logoIndex % PARTY_LOGO_PATTERNS]);
      option.setAttribute('aria-pressed', String(logoIndex === selectedIndex));
      option.appendChild(createPartyLogo(colour, logoIndex, 'option'));
      var label = document.createElement('span');
      label.className = 'party-logo-option-label';
      label.textContent = 'Emblem ' + (logoIndex + 1);
      option.appendChild(label);
      option.addEventListener('click', function () {
        editingPartyLogoId = logoIndex;
        renderPartyLogoPreview();
        $('partyLogoDialog').close();
      });
      options.appendChild(option);
    });
  }

  function getIslandFlagIndex() {
    if (Number.isInteger(state.islandFlagId) && state.islandFlagId >= 0 && state.islandFlagId < 30) return state.islandFlagId;
    return (Number(state.createdAt) >>> 0) % 30;
  }

  function renderIslandFlagOptions() {
    var options = $('islandFlagOptions');
    while (options.firstChild) options.removeChild(options.firstChild);
    var selectedIndex = getIslandFlagIndex();
    Array.from({ length: 30 }, function (_, index) { return index; }).forEach(function (flagIndex) {
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'island-flag-option';
      option.setAttribute('aria-label', 'Flag ' + (flagIndex + 1));
      option.setAttribute('aria-pressed', String(flagIndex === selectedIndex));
      option.appendChild(createIslandFlag(flagIndex));
      var label = document.createElement('span');
      label.className = 'island-flag-option-label';
      label.textContent = 'Flag ' + (flagIndex + 1);
      option.appendChild(label);
      option.addEventListener('click', function () {
        state.islandFlagId = flagIndex;
        save();
        renderMainPage();
        $('islandFlagDialog').close();
      });
      options.appendChild(option);
    });
  }

  /* Blend party colours into the active theme's surface so their
     overlaid text remains legible in both light and dark modes. */
  function tintColour(colour, lightMix) {
    var c = (colour || '').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.substr(0, 2), 16);
    var g = parseInt(c.substr(2, 2), 16);
    var b = parseInt(c.substr(4, 2), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return '#eef2ee';
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var target = dark ? 0 : 255;
    var amount = dark ? 0.55 : lightMix;
    function mix(v) { return Math.round(v + (target - v) * amount); }
    function hex(v) { var h = v.toString(16); return h.length === 1 ? '0' + h : h; }
    return '#' + hex(mix(r)) + hex(mix(g)) + hex(mix(b));
  }

  /* Chart-safe display colours for party-colour bars, segments,
     dots, swatches, bands and winner accents. A white party fill
     is invisible on a light card or track and a near-black party
     vanishes on a dark one, so each visual carries CSS variables:
     the party colour adjusted to pass 4.5:1 against the light
     card and against the dark card, hue preserved, plus the ink
     to write on each adjusted colour. CSS picks the variable for
     the active theme, so toggling the theme updates every visual
     without a re-render. The polling variable names are set too,
     as aliases for the polling chart rules. Party identity
     surfaces that carry their own contrasting emblem or ink,
     such as party logos and full-colour leader cards, keep the
     exact colour. */
  var CHART_CARD_LIGHT = '#ffffff';
  var CHART_CARD_DARK = '#24292e';
  function setChartColourVars(element, colour) {
    var light = chartSafeColour(colour, CHART_CARD_LIGHT, 4.5);
    var dark = chartSafeColour(colour, CHART_CARD_DARK, 4.5);
    element.style.setProperty('--chart-colour', light);
    element.style.setProperty('--chart-colour-dark', dark);
    element.style.setProperty('--chart-ink', inkOn(light));
    element.style.setProperty('--chart-ink-dark', inkOn(dark));
    element.style.setProperty('--poll-colour', light);
    element.style.setProperty('--poll-colour-dark', dark);
    return element;
  }

  function refreshTintedSurfaces() {
    Array.prototype.forEach.call(document.querySelectorAll('.party-card[data-party-colour]'), function (el) {
      var colour = el.dataset.partyColour;
      var toggle = el.querySelector('.party-card-toggle');
      el.style.background = toggle && toggle.getAttribute('aria-expanded') === 'true'
        ? ''
        : tintColour(colour, 0.85);
    });
  }

  function getEditingElection() { return electionById(editingElectionId); }

  /* ---------- Storage ---------- */

  var dataStatusTimer = null;
  function setDataStatus(message, isError) {
    var status = $('dataStatus');
    status.textContent = message;
    status.className = 'data-status' + (isError ? ' is-error' : '');
    status.hidden = !message;
    if (dataStatusTimer) clearTimeout(dataStatusTimer);
    /* Errors stay until the user dismisses them, so a data-loss
       notice cannot vanish unread. Only success messages hide. */
    if (message && !isError) {
      dataStatusTimer = setTimeout(function () { status.hidden = true; }, 6000);
    }
    var dismiss = status.querySelector('.data-status-dismiss');
    if (dismiss) dismiss.remove();
    if (message && isError) {
      var dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'data-status-dismiss';
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.addEventListener('click', function () { status.hidden = true; });
      status.appendChild(dismissBtn);
    }
  }

  /* The raw text of a save that could not be read, kept so the
     user can download it before anything overwrites it. Null when
     the stored save is fine or there is none. */
  var corruptSaveRaw = null;
  var corruptSaveAcknowledged = false;

  /* The exact stored text this tab last read or wrote. If the
     stored text no longer matches, another tab (or an older build
     still open) saved in between, and this tab writing its older
     in-memory island would silently undo that save. save() checks
     this and refuses, unless the user has just confirmed replacing
     the island outright, as Load data and the demo do. */
  var lastKnownStoredRaw = null;
  var saveBlockedByOtherTab = false;

  /* A wizard draft, saved as the user types, so a reload or a
     closed tab does not lose an island that has not been finished
     yet. Only used when no saved island exists. */
  var WIZARD_DRAFT_KEY = 'tlpl-wizard-draft';

  function onboardingCandidateCount() {
    var input = $('onboardingCandidateCount');
    var count = input ? Number(input.value) : NaN;
    if (!isFinite(count)) return DEFAULT_CANDIDATE_COUNT;
    return Math.max(MIN_CANDIDATE_COUNT, Math.floor(count));
  }

  /* Keep the onboarding stepper honest: the minus button stops at
     the minimum of 2, there is no maximum, and a field of more
     than 8 shows the large-field note. */
  function renderOnboardingCandidateCount() {
    var input = $('onboardingCandidateCount');
    if (!input) return;
    var count = onboardingCandidateCount();
    var minus = $('onboardingCandidateMinus');
    if (minus) minus.disabled = count <= MIN_CANDIDATE_COUNT;
    var note = $('onboardingLargeFieldNote');
    if (note) note.hidden = count <= LARGE_FIELD_THRESHOLD;
  }

  function setOnboardingCandidateCount(count) {
    var input = $('onboardingCandidateCount');
    if (!input) return;
    input.value = String(isValidCandidateCount(count) ? count : DEFAULT_CANDIDATE_COUNT);
    renderOnboardingCandidateCount();
  }

  function saveWizardDraft() {
    try {
      localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify({
        islandName: islandNameInput.value.trim() || state.islandName || '',
        candidateCount: onboardingCandidateCount(),
        islanders: state.islanders
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearWizardDraft() {
    try { localStorage.removeItem(WIZARD_DRAFT_KEY); } catch (e) {}
  }

  function loadWizardDraft() {
    try {
      var raw = localStorage.getItem(WIZARD_DRAFT_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || !Array.isArray(data.islanders)) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function showCorruptSaveNotice() {
    var notice = $('corruptSaveNotice');
    if (notice) notice.hidden = false;
  }

  /* Load errors the user can act on, in plain words. Designed
     messages pass through; anything else (a raw TypeError from a
     mismatched build, say) becomes one honest sentence instead of
     code-speak. */
  function friendlyLoadMessage(error) {
    var message = error && error.message ? error.message : '';
    if (/newer version of the app/.test(message)) {
      return 'This island was saved by a newer version of the app. ' +
        'Reload the page to update, then it should load. Nothing ' +
        'has been changed.';
    }
    if (/^(The selected file|That file does not look|The data file|Saved data must)/.test(message)) {
      return message;
    }
    return 'The island data could not be read safely, so nothing ' +
      'has been changed. Reload the page and try again.';
  }

  /* A stored save this build cannot load, for any reason, gets the
     same protection as a damaged one: setup shows, but finishing
     setup cannot replace the stored island until the user downloads
     a copy or discards it on purpose. */
  function protectStoredSave(raw, heading) {
    corruptSaveRaw = raw;
    corruptSaveAcknowledged = false;
    lastKnownStoredRaw = raw;
    var notice = $('corruptSaveNotice');
    if (notice) {
      var text = notice.querySelector('p');
      if (text) {
        text.textContent = heading + ' Setup is showing instead. ' +
          'Download a copy before you finish setup, or it will be replaced.';
      }
      $('downloadCorruptSaveBtn').textContent = 'Download a copy';
      $('discardCorruptSaveBtn').textContent = 'Discard it';
      notice.hidden = false;
    }
  }

  $('downloadCorruptSaveBtn').addEventListener('click', function () {
    if (!corruptSaveRaw) return;
    download('tomodachi-political-dream-damaged-' + saveFileTimestamp(new Date()) + '.json', corruptSaveRaw);
    /* A downloaded copy is safe, so finishing setup may now
       replace the damaged save. */
    corruptSaveAcknowledged = true;
    setDataStatus('Copy downloaded. You can finish setup now; the stored island is safe in the download.', false);
  });
  $('discardCorruptSaveBtn').addEventListener('click', function () {
    corruptSaveRaw = null;
    corruptSaveAcknowledged = true;
    $('corruptSaveNotice').hidden = true;
    setDataStatus('Stored island discarded. Finishing setup will start a fresh island.', false);
  });

  function loadSaved() {
    var raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      setDataStatus('Browser storage is unavailable. Use Save data to download a backup.', true);
      return null;
    }
    lastKnownStoredRaw = raw || null;
    if (!raw) return null;
    try {
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Saved data must be a JSON object.');
      return data;
    } catch (e) {
      /* Keep the raw text: finishing setup would otherwise
         overwrite the only copy. */
      protectStoredSave(raw, 'Your saved island data looks damaged.');
      setDataStatus('Saved data could not be read safely, so nothing ' +
        'has been changed.', true);
      return null;
    }
  }

  function looksLikeIslandData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (typeof data.islandName === 'string' && data.islandName.trim()) return true;
    return Array.isArray(data.islanders);
  }

  /* Anything worth keeping: a named island, residents, parties or
     elections. Used to decide whether replacing or clearing the
     island needs a confirm first. */
  function hasSavedIsland() {
    return !!(state.islandName || state.islanders.length || state.parties.length || state.elections.length);
  }

  /* Download the current island as a backup file, in the same
     format as Save data. Only Clear data does this automatically,
     because it deletes the island; Load data and the demo replace
     the island after a confirm, with no automatic download.
     Returns false when the download could not be started. */
  function downloadBackup() {
    try {
      normaliseState();
      download('tomodachi-political-dream-backup-' + saveFileTimestamp(new Date()) + '.json', JSON.stringify(state, null, 2));
      return true;
    } catch (e) {
      return false;
    }
  }

  function save(force) {
    saveBlockedByOtherTab = false;
    try {
      if (!force && localStorage.getItem(STORAGE_KEY) !== lastKnownStoredRaw) {
        saveBlockedByOtherTab = true;
        setDataStatus('Your island was changed in another tab, so this ' +
          'tab has not saved over it. Reload this page to see the ' +
          'latest island before making more changes.', true);
        return false;
      }
      normaliseState();
      var raw = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, raw);
      lastKnownStoredRaw = raw;
      return true;
    } catch (e) {
      setDataStatus('Changes could not be saved in this browser: ' + e.message, true);
      return false;
    }
  }

  /* ---------- Elections ---------- */

  /* One empty candidate slot: a party card with no party or leader
     chosen yet. Slots are added and removed on the election page,
     so the field can grow or shrink without a fixed maximum. */
  function blankCandidateSlot(index) {
    return { partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: index % PARTY_LOGO_COUNT, swing: {}, ideology: null, leaderLikeability: 0, isIndependent: false, isDraft: false };
  }

  function createElection(candidateCount, name) {
    if (!isValidCandidateCount(candidateCount)) candidateCount = DEFAULT_CANDIDATE_COUNT;
    var parties = [];
    for (var i = 0; i < candidateCount; i++) {
      parties.push(blankCandidateSlot(i));
    }
    return {
      id: uid('e'),
      kind: 'office',
      name: name || ('Election ' + (state.elections.length + 1)),
      candidateCount: candidateCount,
      createdAt: Date.now(),
      countedAt: null,
      winnerName: null,
      winnerTitle: 'Mayor',
      parties: parties,
      voteMode: 'auto',
      votes: {},
      tieBreaks: {},
      countResult: null
    };
  }

/* A candidate slot linked to a saved party, as picking that
     party in the election page fills it. Until the election is
     counted the slot mirrors Manage parties; counting locks it. */
  function slotFromParty(party) {
    return {
      partyId: party.id,
      name: party.name,
      leaderId: party.leaderId,
      partyLeaderId: party.leaderId,
      candidateExplicit: false,
      partyDeleted: false,
      deletedPartyId: '',
      slogan: party.slogan || '',
      policy: party.policy || '',
      memberIds: (party.memberIds || []).slice(),
      colour: partyColour(party),
      logoId: party.logoId,
      swing: Object.assign({}, party.swing || {}),
      ideology: normaliseIdeology(party.ideology),
      leaderLikeability: normaliseLikeability(party.leaderLikeability) === null
        ? 0 : normaliseLikeability(party.leaderLikeability),
      isIndependent: false,
      isDraft: false
    };
  }

  /* A President and government election. Candidates, votes and
     the count are the single-office machinery; the difference is
     what happens after the count, when the user forms the
     government and builds the cabinet. Parties with a leader are
     prefilled as candidates, up to four, so the race is ready to
     adjust rather than blank. The President title defaults to
     President and is editable like any winner title. */
  function createCabinetElection(name) {
    var standing = state.parties.filter(function (party) {
      return !!islanderById(party.leaderId);
    }).slice(0, DEFAULT_CANDIDATE_COUNT);
    var candidateCount = Math.max(MIN_CANDIDATE_COUNT, standing.length);
    var election = createElection(candidateCount, name);
    election.kind = 'cabinet';
    election.winnerTitle = 'President';
    election.formation = null;
    election.resultStale = false;
    standing.forEach(function (party, index) {
      election.parties[index] = slotFromParty(party);
    });
    if (standing.length === candidateCount && candidateCount >= MIN_CANDIDATE_COUNT) {
      setElectionVotes(election, generateVotes(election), 'generated');
    }
    return election;
  }

  /* The governing party snapshot stored at formation, so the
     announcement, banner and History keep the party as it was
     even if the party record is later edited or deleted. An
     independent is stored under their own key and named. */
  function governingSnapshotFor(partyKey, election) {
    if (isIndependentPartyKey(partyKey)) {
      var personId = partyKey.slice('independent:'.length);
      var person = islanderById(personId);
      var slot = null;
      (election && election.parties || []).forEach(function (entry) {
        if (entry.leaderId === personId && isIndependentSlot(entry)) slot = entry;
      });
      var snapshot = {
        key: partyKey,
        partyId: '',
        name: 'Independent',
        colour: slot ? partyColour(slot) : '',
        logoId: slot && typeof slot.logoId === 'number' ? slot.logoId : null,
        isIndependent: true,
        leaderId: personId,
        memberIds: [personId],
        slogan: '',
        policy: '',
        candidateName: person ? person.name :
          (slot && typeof slot.candidateName === 'string'
            ? slot.candidateName : '')
      };
      if (slot && typeof slot.independentIdentityAuto === 'boolean') {
        snapshot.independentIdentityAuto = slot.independentIdentityAuto;
      }
      return snapshot;
    }
    var party = partyById(partyKey);
    var electionSlot = null;
    (election && election.parties || []).forEach(function (entry) {
      if (entry.partyId === partyKey || entry.deletedPartyId === partyKey ||
          governmentPartyKey(entry) === partyKey) electionSlot = entry;
    });
    if (party) {
      return {
        key: partyKey,
        partyId: partyKey,
        name: party.name,
        colour: partyColour(party),
        logoId: party.logoId,
        isIndependent: false,
        leaderId: party.leaderId,
        memberIds: rankedMemberIds(party.memberIds || [], party.leaderId),
        slogan: (electionSlot && electionSlot.slogan) || party.slogan || '',
        policy: (electionSlot && electionSlot.policy) || party.policy || '',
        candidateName: electionSlot &&
          typeof electionSlot.candidateName === 'string'
          ? electionSlot.candidateName : ''
      };
    }
    return {
      key: partyKey,
      partyId: electionSlot ? (electionSlot.partyId ||
        electionSlot.deletedPartyId || '') : partyKey,
      name: electionSlot ? electionSlot.name : 'Party',
      colour: electionSlot ? partyColour(electionSlot) : '',
      logoId: electionSlot ? electionSlot.logoId : null,
      isIndependent: false,
      leaderId: electionSlot ? electionSlot.leaderId : '',
      memberIds: electionSlot ? (electionSlot.memberIds || []).slice() : [],
      slogan: electionSlot ? (electionSlot.slogan || '') : '',
      policy: electionSlot ? (electionSlot.policy || '') : '',
      candidateName: electionSlot &&
        typeof electionSlot.candidateName === 'string'
        ? electionSlot.candidateName : ''
    };
  }

  /* Which party a person belongs to for cabinet purposes: their
     saved party, or Independent (Name) when they are in none. */
  function ministerPartyKeyFor(personId) {
    var party = partyForIslander(personId);
    return party ? party.id : 'independent:' + personId;
  }

  /* ---------- Referendums ---------- */

  /* A referendum is a Yes/No vote on a question, just for the
     record. Each party and each ideology group takes a stance
     (Yes, Maybe or No); Maybe means no position has been taken.
     The result never
     creates, changes or ends an office, a leader, a transfer or a
     retirement, and never appears in the History of officials. */
  function createReferendum(question) {
    return {
      id: uid('r'),
      question: question || ('Referendum ' + (state.referendums.length + 1)),
      createdAt: Date.now(),
      countedAt: null,
      stances: {},
      ideologyStances: {},
      voteMode: 'auto',
      votes: {},
      result: null
    };
  }

  function referendumById(id) { return findById(state.referendums, id); }

  /* The electorate for a vote is the islanders who could vote when
     its ballots were generated, when its manual ballot set was
     started, or when it was counted. Later arrivals do not join
     that vote and later departures do not shrink its denominator,
     so ballots cast and turnout describe the vote that happened,
     not the island as it stands now. The snapshot keeps voter ids
     even after an islander is deleted. Deleting a voter removes
     their live ballot from an uncounted vote; a counted result,
     its cast totals and its denominator stay as recorded. Polling is separate: each poll
     already snapshots the electorate it sampled. */
  function electorateSnapshotFromIds(voterIds, source, capturedAt) {
    var ids = [];
    (voterIds || []).forEach(function (id) {
      if (typeof id === 'string' && id && ids.indexOf(id) === -1) ids.push(id);
    });
    if (ids.length === 0) return null;
    return {
      voterIds: ids,
      size: ids.length,
      capturedAt: typeof capturedAt === 'number' && isFinite(capturedAt) &&
        capturedAt > 0 ? capturedAt : null,
      source: ['generated', 'manual', 'counted', 'derived'].indexOf(source) !== -1
        ? source : 'derived'
    };
  }

  function currentElectorateSnapshot(source) {
    return electorateSnapshotFromIds(
      state.islanders.map(function (islander) { return islander.id; }),
      source, Date.now());
  }

  function cleanElectorateSnapshot(value, fallbackIds, fallbackSize,
      fallbackAt, fallbackSource) {
    var record = value && typeof value === 'object' && !Array.isArray(value)
      ? value : null;
    var ids = [];
    ((record && Array.isArray(record.voterIds)) ? record.voterIds
      : (fallbackIds || [])).forEach(function (id) {
      if (typeof id === 'string' && id && ids.indexOf(id) === -1) ids.push(id);
    });
    var storedSize = record && typeof record.size === 'number' &&
      isFinite(record.size) ? Math.max(0, Math.floor(record.size)) : 0;
    var size = Math.max(ids.length, storedSize,
      record ? 0 : Math.max(0, Math.floor(Number(fallbackSize) || 0)));
    if (size === 0) return null;
    var capturedAt = record && typeof record.capturedAt === 'number' &&
      isFinite(record.capturedAt) && record.capturedAt > 0
      ? record.capturedAt
      : (typeof fallbackAt === 'number' && isFinite(fallbackAt) &&
        fallbackAt > 0 ? fallbackAt : null);
    var source = record && ['generated', 'manual', 'counted', 'derived']
      .indexOf(record.source) !== -1 ? record.source
      : (['generated', 'manual', 'counted', 'derived']
        .indexOf(fallbackSource) !== -1 ? fallbackSource : 'derived');
    return {
      voterIds: ids,
      size: size,
      capturedAt: capturedAt,
      source: source
    };
  }

  /* Older saves have no snapshot. Derive the smallest honest
     denominator from what was stored: the recorded ballots, or
     formal plus informal for a counted election and Yes plus No
     for a counted referendum. That is why a counted 49-ballot
     result on a now-51 islander island reads 49 of 49, rather
     than inventing two abstentions by people who arrived later. */
  function electorateSnapshotFor(item, cast) {
    if (!item) return null;
    var voteIds = Object.keys(item.votes || {});
    var snapshot = cleanElectorateSnapshot(item.electorateSnapshot,
      voteIds, cast, item.countedAt || null, 'derived');
    if (!snapshot) return null;
    var castCount = Math.max(0, Math.floor(Number(cast) || 0));
    if (snapshot.size < castCount) snapshot.size = castCount;
    return snapshot;
  }

  function electorateSizeFor(item, cast) {
    var snapshot = electorateSnapshotFor(item, cast);
    return snapshot ? snapshot.size : Math.max(0, Math.floor(Number(cast) || 0));
  }

  function eligibleVoterIdsFor(item) {
    var snapshot = electorateSnapshotFor(item, 0);
    return snapshot ? snapshot.voterIds.slice() : [];
  }

  function eligibleVoterIdSet(item) {
    var set = Object.create(null);
    eligibleVoterIdsFor(item).forEach(function (id) { set[id] = true; });
    return set;
  }

  function electionBallots(election) {
    var votes = election && election.votes ? election.votes : {};
    return eligibleVoterIdsFor(election)
      .map(function (voterId) { return votes[voterId]; })
      .filter(function (ballot) { return Array.isArray(ballot); });
  }

  function referendumVotesForElectorate(ref) {
    var eligible = eligibleVoterIdSet(ref);
    var votes = {};
    Object.keys((ref && ref.votes) || {}).forEach(function (voterId) {
      if (eligible[voterId] &&
          (ref.votes[voterId] === 'yes' || ref.votes[voterId] === 'no')) {
        votes[voterId] = ref.votes[voterId];
      }
    });
    return votes;
  }

  function tallyReferendumVotesForElectorate(ref) {
    return tallyReferendumVotes({ votes: referendumVotesForElectorate(ref) });
  }

  function setElectionVotes(election, votes, source) {
    election.votes = votes;
    election.electorateSnapshot = currentElectorateSnapshot(source || 'generated');
    if (!election.electorateSnapshot) delete election.electorateSnapshot;
    return votes;
  }

  function setReferendumVotes(ref, votes, source) {
    ref.votes = votes;
    ref.electorateSnapshot = currentElectorateSnapshot(source || 'generated');
    if (!ref.electorateSnapshot) delete ref.electorateSnapshot;
    return votes;
  }

  /* Starting manual votes fixes the eligible set. Switching from
     generated votes keeps the generated set, because those are the
     ballots being edited. An older manual save has no snapshot and
     abstainers may have no stored ballot, so its set is captured
     from the islanders present when manual votes are next opened. */
  function ensureManualElectorateSnapshot(item) {
    if (!item) return null;
    var existing = cleanElectorateSnapshot(item.electorateSnapshot,
      [], 0, null, 'manual');
    if (existing) {
      item.electorateSnapshot = existing;
      return existing;
    }
    item.electorateSnapshot = currentElectorateSnapshot('manual');
    if (!item.electorateSnapshot) delete item.electorateSnapshot;
    else save();
    return item.electorateSnapshot || null;
  }

  function lockElectorateSnapshotForCount(item, cast, countedAt) {
    if (!item) return null;
    var snapshot = electorateSnapshotFor(item, cast);
    if (!snapshot) {
      snapshot = cleanElectorateSnapshot(null, Object.keys(item.votes || {}),
        cast, countedAt, 'counted');
    }
    if (snapshot) {
      if (!snapshot.capturedAt) snapshot.capturedAt = countedAt || Date.now();
      item.electorateSnapshot = snapshot;
    }
    return snapshot;
  }

  function normaliseElectorateSnapshot(item, cast, countedAt) {
    var snapshot = electorateSnapshotFor(item, cast);
    if (snapshot) {
      if (countedAt && !snapshot.capturedAt) snapshot.capturedAt = countedAt;
      item.electorateSnapshot = snapshot;
    } else {
      delete item.electorateSnapshot;
    }
    return snapshot;
  }


  function getEditingReferendum() { return referendumById(editingReferendumId); }

  /* The demo island for "Try a demo election" on the first setup
     screen. It mirrors the main site demo: 12 residents, four
     candidates and parties, one election with votes already
     generated so the count can run straight away, a counted
     President and government election with a formed ministry,
     and a counted referendum. Loading it replaces the current
     island, so it is only offered on the first screen before any
     island is set up. */
  function loadDemo() {
    var demoIslanders = [
      { id: 'demo-maya', name: 'Maya', type: 'Leader', family: 'Confident', ideology: -1 },
      { id: 'demo-leo', name: 'Leo', type: 'Charmer', family: 'Energetic', ideology: 0 },
      { id: 'demo-ruby', name: 'Ruby', type: 'Carer', family: 'Easy-going', ideology: -2 },
      { id: 'demo-finn', name: 'Finn', type: 'Thinker', family: 'Reserved', ideology: 1 },
      { id: 'demo-sam', name: 'Sam', type: 'Dreamer', family: 'Easy-going', ideology: -2 },
      { id: 'demo-alex', name: 'Alex', type: 'Bubbly', family: 'Energetic', ideology: -1 },
      { id: 'demo-priya', name: 'Priya', type: 'Busy Bee', family: 'Confident', ideology: 1 },
      { id: 'demo-tom', name: 'Tom', type: 'Introvert', family: 'Reserved', ideology: 0 },
      { id: 'demo-jess', name: 'Jess', type: 'Optimist', family: 'Easy-going', ideology: -1 },
      { id: 'demo-max', name: 'Max', type: 'Adventurer', family: 'Energetic', ideology: 0 },
      { id: 'demo-zoe', name: 'Zoe', type: 'Headstrong', family: 'Confident', ideology: 2 },
      { id: 'demo-eli', name: 'Eli', type: 'Patient', family: 'Reserved', ideology: -1 }
    ];
    /* Member lists are rankings: the leader first, then the other
       members in order. Priya is in no party. */
    var demoParties = [
      { id: 'demo-p1', name: 'The Big Plans Party', leaderId: 'demo-maya', slogan: 'Let us build it properly.', policy: 'Free community hall upgrades for everyone', memberIds: ['demo-maya', 'demo-jess', 'demo-sam'], colour: '#0f766e', ideology: -1, leaderLikeability: 1 },
      { id: 'demo-p2', name: 'The Fun Party', leaderId: 'demo-leo', slogan: 'More fun, less fuss.', policy: 'Free pizza for everyone on Fridays', memberIds: ['demo-leo', 'demo-max', 'demo-alex'], colour: '#ff6b5e', ideology: 0, leaderLikeability: 2 },
      { id: 'demo-p3', name: 'The Kind Island Party', leaderId: 'demo-ruby', slogan: 'Look after each other.', policy: 'Free warm fuzzies for every neighbour', memberIds: ['demo-ruby', 'demo-eli'], colour: '#fbbf24', ideology: -2, leaderLikeability: 2 },
      { id: 'demo-p4', name: 'The Quiet Ideas Party', leaderId: 'demo-finn', slogan: 'Think first, then act.', policy: 'A new library corner in every home', memberIds: ['demo-finn', 'demo-zoe', 'demo-tom'], colour: '#7c5cbf', ideology: 1, leaderLikeability: 0 }
    ];
    var election = createElection(4, 'Demo Election');
    election.parties = demoParties.map(function (p) {
      return { partyId: p.id, name: p.name, leaderId: p.leaderId, slogan: p.slogan, policy: p.policy, memberIds: p.memberIds.slice(), colour: p.colour, logoId: defaultPartyLogoId(p.id), ideology: p.ideology, leaderLikeability: normaliseLikeability(p.leaderLikeability) || 0 };
    });
    state = {
      islandName: 'Demo Island',
      islanders: demoIslanders,
      parties: demoParties,
      elections: [election],
      polls: [],
      activeElectionId: election.id,
      createdAt: Date.now(),
      islandFlagId: null
    };
    /* Votes are generated after the demo islanders are in state,
       since generateVotes ranks a candidate for every islander. */
    setElectionVotes(election, generateVotes(election), 'generated');
    /* A demo referendum, already counted, so the feature is visible
       in the demo: the Big Plans and Fun parties back the beach,
       the Kind Island party is undecided, and the Quiet Ideas
       party is against it. */
    var demoReferendum = createReferendum('Should Demo Island build a new beach?');
    demoReferendum.stances = { 'demo-p1': 'yes', 'demo-p2': 'yes', 'demo-p3': 'maybe', 'demo-p4': 'no' };
    demoReferendum.ideologyStances = { '-2': 'yes', '-1': 'yes', '0': 'maybe', '1': 'no', '2': 'no' };
    setReferendumVotes(demoReferendum, generateReferendumVotes(demoReferendum), 'counted');
    demoReferendum.result = tallyReferendumVotesForElectorate(demoReferendum);
    demoReferendum.countedAt = Date.now();
    demoReferendum.ideologyBreakdown = referendumIdeologyBreakdown(demoReferendum);
    demoReferendum.partyBreakdown = referendumPartyBreakdown(demoReferendum);
    state.referendums = [demoReferendum];
    /* A demo President and government election, already counted
       and formed, so the ministry announcement is visible
       straight away. Maya wins the presidency for The Big Plans
       Party and governs in coalition with The Kind Island Party.
       The example portfolios mix realistic and whimsical ones:
       Deputy President, Treasurer and Minister for Health beside
       Minister for Beaches, Minister for Snacks and Minister for
       Naps. The ballots are set by hand so Maya wins every time. */
    var demoCabinetElection = createCabinetElection('Demo Presidential Election');
    demoCabinetElection.parties = demoParties.map(function (p) {
      return { partyId: p.id, name: p.name, leaderId: p.leaderId, slogan: p.slogan, policy: p.policy, memberIds: p.memberIds.slice(), colour: p.colour, logoId: defaultPartyLogoId(p.id), ideology: p.ideology, leaderLikeability: normaliseLikeability(p.leaderLikeability) || 0, swing: {}, isDraft: false };
    });
    demoCabinetElection.candidateCount = demoCabinetElection.parties.length;
    var demoRankings = {
      'demo-maya': ['demo-maya', 'demo-ruby', 'demo-leo', 'demo-finn'],
      'demo-leo': ['demo-leo', 'demo-maya', 'demo-ruby', 'demo-finn'],
      'demo-ruby': ['demo-ruby', 'demo-maya', 'demo-leo', 'demo-finn'],
      'demo-finn': ['demo-finn', 'demo-maya', 'demo-ruby', 'demo-leo'],
      'demo-sam': ['demo-maya', 'demo-ruby', 'demo-leo', 'demo-finn'],
      'demo-alex': ['demo-leo', 'demo-maya', 'demo-finn', 'demo-ruby'],
      'demo-priya': ['demo-maya', 'demo-finn', 'demo-ruby', 'demo-leo'],
      'demo-tom': ['demo-finn', 'demo-maya', 'demo-leo', 'demo-ruby'],
      'demo-jess': ['demo-maya', 'demo-leo', 'demo-ruby', 'demo-finn'],
      'demo-max': ['demo-leo', 'demo-maya', 'demo-ruby', 'demo-finn'],
      'demo-zoe': ['demo-finn', 'demo-leo', 'demo-maya', 'demo-ruby'],
      'demo-eli': ['demo-ruby', 'demo-maya', 'demo-finn', 'demo-leo']
    };
    setElectionVotes(demoCabinetElection, demoRankings, 'counted');
    var demoCount = countPreferential(
      Object.keys(demoRankings).map(function (id) { return demoRankings[id]; }),
      ['demo-maya', 'demo-leo', 'demo-ruby', 'demo-finn'], {},
      lotCountOptions(Object.keys(demoRankings).map(function (id) { return demoRankings[id]; }),
        ['demo-maya', 'demo-leo', 'demo-ruby', 'demo-finn']));
    demoCabinetElection.countResult = demoCount;
    demoCabinetElection.countedAt = Date.now();
    demoCabinetElection.winnerId = demoCount.winner;
    var demoWinner = islanderById(demoCount.winner);
    demoCabinetElection.winnerName = demoWinner ? demoWinner.name : '';
    function demoPortfolio(id, title, ministerId) {
      var minister = islanderById(ministerId);
      var partyKey = ministerPartyKeyFor(ministerId);
      var snapshot = governingSnapshotFor(partyKey, demoCabinetElection);
      return {
        id: id, title: title, displayTitle: title,
        ministerId: ministerId,
        ministerName: minister ? minister.name : '',
        ministerPartyKey: partyKey,
        ministerPartyName: snapshot.isIndependent ? 'Independent' : snapshot.name,
        colour: snapshot.colour,
        logoId: snapshot.logoId
      };
    }
    demoCabinetElection.formation = {
      formedAt: Date.now(),
      partyKeys: ['demo-p1', 'demo-p3'],
      governingParties: [
        governingSnapshotFor('demo-p1', demoCabinetElection),
        governingSnapshotFor('demo-p3', demoCabinetElection)
      ],
      presidentId: 'demo-maya',
      presidentName: 'Maya',
      presidentPartyKey: 'demo-p1',
      cabinet: [
        demoPortfolio('demo-portfolio-deputy', 'Deputy President', 'demo-ruby'),
        demoPortfolio('demo-portfolio-treasurer', 'Treasurer', 'demo-priya'),
        demoPortfolio('demo-portfolio-health', 'Minister for Health', 'demo-eli'),
        demoPortfolio('demo-portfolio-beaches', 'Minister for Beaches', 'demo-sam'),
        demoPortfolio('demo-portfolio-snacks', 'Minister for Snacks', 'demo-alex'),
        demoPortfolio('demo-portfolio-naps', 'Minister for Naps', 'demo-tom')
      ]
    };
    state.elections.push(demoCabinetElection);
    normaliseState();
    /* Replacing the island was confirmed, or there was none. */
    save(true);
    clearWizardDraft();
    showMainPage();
  }

  /* If building the demo fails partway, put the previous island
     back in memory and in storage, the same as a failed load. */
  function tryLoadDemo() {
    var previousState = state;
    var previousStoredRaw = null;
    try { previousStoredRaw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    try {
      loadDemo();
    } catch (e) {
      state = previousState;
      try {
        if (localStorage.getItem(STORAGE_KEY) !== previousStoredRaw) {
          if (previousStoredRaw === null) localStorage.removeItem(STORAGE_KEY);
          else localStorage.setItem(STORAGE_KEY, previousStoredRaw);
        }
        lastKnownStoredRaw = previousStoredRaw;
      } catch (restoreError) { /* The message below still stands. */ }
      setDataStatus('The demo island could not be loaded. ' +
        friendlyLoadMessage(e), true);
    }
  }

  /* Warnings collected while cleaning a loaded file, so the load
     can report what was dropped or reset instead of failing. */
  var normaliseWarnings = [];

  /* Derive an entry's title key from its title, keeping the key
     lowercased. The title is already checked to be a non-empty
     string at each call site. */
  function normaliseTitleKey(entry) {
    if (typeof entry.titleKey !== 'string' || !entry.titleKey.trim()) entry.titleKey = entry.title.toLocaleLowerCase();
    entry.titleKey = entry.titleKey.trim().toLocaleLowerCase();
  }

  /* One dropped-items warning, shared by the residents, parties,
     elections and referendums clean-ups. */
  function droppedWarning(count, singular, plural) {
    return count + (count === 1 ? ' ' + singular : ' ' + plural) + ' could not be read, so ' + (count === 1 ? 'it was' : 'they were') + ' left out.';
  }

  /* Drop bad values from a string map keyed by a cleaned key,
     keeping the first value when two keys clean to the same one. */
  function cleanStringMap(map, lowercaseKeys, trimValues) {
    Object.keys(map).forEach(function (key) {
      var value = map[key];
      if (typeof value !== 'string' || (trimValues && !value.trim())) { delete map[key]; return; }
      var cleanKey = lowercaseKeys ? key.trim().toLocaleLowerCase() : key.trim();
      if (!cleanKey) { delete map[key]; return; }
      if (cleanKey !== key) {
        if (typeof map[cleanKey] !== 'string') map[cleanKey] = trimValues ? value.trim() : value;
        delete map[key];
      } else if (trimValues) {
        map[key] = value.trim();
      }
    });
  }

  /* Clean the formation on a President and government election
     from a loaded save. The formation only survives when the
     election is counted and the President is the count winner
     (or a converted legacy government still to appoint one).
     Cabinet entries keep their minister name and party snapshots
     even after that islander or party is deleted, so the
     announced ministry still renders; a portfolio whose minister
     is gone can be filled by appointing a replacement. Repairs
     are quiet where the intent is clear (a missing governing
     snapshot is rebuilt, a duplicate minister leaves the later
     portfolio vacant) and a formation that cannot be read is
     dropped with a warning, leaving a President-elect result. */
  function normaliseCabinetFormation(election, islanderIds) {
    function isRecord(value) {
      return !!value && typeof value === 'object' && !Array.isArray(value);
    }
    function validColour(colour) {
      return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour);
    }
    election.convertedFromSeats = election.convertedFromSeats === true;
    if (Array.isArray(election.convertedSeatResults)) {
      election.convertedSeatResults = election.convertedSeatResults
        .filter(isRecord).slice(0, CABINET_MAX_PORTFOLIOS).map(function (entry) {
          var candidates = (Array.isArray(entry.candidates) ? entry.candidates : [])
            .filter(isRecord).slice(0, 100).map(function (candidate) {
              return {
                candidateId: typeof candidate.candidateId === 'string' ? candidate.candidateId : '',
                candidateName: typeof candidate.candidateName === 'string' ? candidate.candidateName : '',
                partyId: typeof candidate.partyId === 'string' ? candidate.partyId : '',
                partyKey: typeof candidate.partyKey === 'string' ? candidate.partyKey : '',
                partyName: typeof candidate.partyName === 'string' ? candidate.partyName : '',
                colour: validColour(candidate.colour) ? candidate.colour : '',
                logoId: typeof candidate.logoId === 'number' ? candidate.logoId : null,
                isIndependent: candidate.isIndependent === true
              };
            }).filter(function (candidate) { return candidate.candidateId; });
          var candidateIds = candidates.map(function (candidate) {
            return candidate.candidateId;
          });
          var votes = {};
          if (isRecord(entry.votes)) {
            Object.keys(entry.votes).slice(0, 1000).forEach(function (voterId) {
              if (Array.isArray(entry.votes[voterId])) {
                votes[voterId] = entry.votes[voterId].filter(function (id) {
                  return typeof id === 'string' && candidateIds.indexOf(id) !== -1;
                });
              }
            });
          }
          var countResult = null;
          if (isRecord(entry.countResult) &&
              Array.isArray(entry.countResult.rounds) &&
              typeof entry.countResult.formal === 'number' &&
              isFinite(entry.countResult.formal) &&
              typeof entry.countResult.informal === 'number' &&
              isFinite(entry.countResult.informal)) {
            countResult = {
              status: typeof entry.countResult.status === 'string'
                ? entry.countResult.status : 'done',
              formal: Math.max(0, Math.floor(entry.countResult.formal)),
              informal: Math.max(0, Math.floor(entry.countResult.informal)),
              winner: typeof entry.countResult.winner === 'string'
                ? entry.countResult.winner : '',
              rounds: entry.countResult.rounds.filter(isRecord)
                .slice(0, 100).map(function (round) {
                  var counts = {};
                  if (isRecord(round.counts)) {
                    Object.keys(round.counts).forEach(function (id) {
                      if (candidateIds.indexOf(id) !== -1 &&
                          typeof round.counts[id] === 'number' &&
                          isFinite(round.counts[id])) {
                        counts[id] = Math.max(0, Math.floor(round.counts[id]));
                      }
                    });
                  }
                  return {
                    round: typeof round.round === 'number' && isFinite(round.round)
                      ? Math.max(1, Math.floor(round.round)) : 1,
                    counts: counts,
                    total: typeof round.total === 'number' && isFinite(round.total)
                      ? Math.max(0, Math.floor(round.total)) : 0,
                    remaining: (Array.isArray(round.remaining) ? round.remaining : [])
                      .filter(function (id) { return candidateIds.indexOf(id) !== -1; }),
                    eliminated: typeof round.eliminated === 'string' &&
                      candidateIds.indexOf(round.eliminated) !== -1
                      ? round.eliminated : null,
                    winner: typeof round.winner === 'string' &&
                      candidateIds.indexOf(round.winner) !== -1
                      ? round.winner : null,
                    majority: typeof round.majority === 'string' &&
                      candidateIds.indexOf(round.majority) !== -1
                      ? round.majority : null
                  };
                }),
              tcp: null,
              notes: (Array.isArray(entry.countResult.notes)
                ? entry.countResult.notes : [])
                .filter(function (note) { return typeof note === 'string'; })
                .slice(0, 100),
              tie: null
            };
            if (isRecord(entry.countResult.tcp) &&
                Array.isArray(entry.countResult.tcp.candidates) &&
                entry.countResult.tcp.candidates.length === 2 &&
                entry.countResult.tcp.candidates.every(function (id) {
                  return candidateIds.indexOf(id) !== -1;
                }) && isRecord(entry.countResult.tcp.counts)) {
              var tcpCounts = {};
              entry.countResult.tcp.candidates.forEach(function (id) {
                var value = entry.countResult.tcp.counts[id];
                tcpCounts[id] = typeof value === 'number' && isFinite(value)
                  ? Math.max(0, Math.floor(value)) : 0;
              });
              countResult.tcp = {
                candidates: entry.countResult.tcp.candidates.slice(),
                counts: tcpCounts
              };
            }
          }
          return {
            seatName: typeof entry.seatName === 'string' ? entry.seatName : '',
            winnerId: typeof entry.winnerId === 'string' ? entry.winnerId : '',
            winnerName: typeof entry.winnerName === 'string' ? entry.winnerName : '',
            partyName: typeof entry.partyName === 'string' ? entry.partyName : '',
            partyKey: typeof entry.partyKey === 'string' ? entry.partyKey : '',
            families: (Array.isArray(entry.families) ? entry.families : [])
              .filter(function (family) { return typeof family === 'string'; })
              .slice(0, 4),
            electorateSize: Math.max(
              typeof entry.electorateSize === 'number' &&
                isFinite(entry.electorateSize)
                ? Math.max(0, Math.floor(entry.electorateSize)) : 0,
              Object.keys(votes).length,
              countResult ? countResult.formal + countResult.informal : 0),
            candidates: candidates,
            votes: votes,
            countResult: countResult
          };
        });
    } else {
      delete election.convertedSeatResults;
    }
    var formation = isRecord(election.formation) ? election.formation : null;
    if (!formation || !election.countedAt) {
      election.formation = null;
      return;
    }
    var partyKeys = [];
    (Array.isArray(formation.partyKeys) ? formation.partyKeys : []).forEach(function (key) {
      if (typeof key === 'string' && key && partyKeys.indexOf(key) === -1) {
        partyKeys.push(key);
      }
    });
    var presidentId = typeof formation.presidentId === 'string'
      ? formation.presidentId : '';
    var presidentOk = presidentId
      ? presidentId === election.winnerId
      : election.convertedFromSeats;
    if (!presidentOk || partyKeys.length === 0 ||
        !Array.isArray(formation.cabinet) || formation.cabinet.length === 0) {
      normaliseWarnings.push('The government formed from ' + election.name +
        ' could not be read, so it was left unformed. The election result is unchanged.');
      election.formation = null;
      return;
    }
    var winnerSlot = null;
    (election.parties || []).forEach(function (slot) {
      if (slot.leaderId === presidentId) winnerSlot = slot;
    });
    var presidentPartyKey = typeof formation.presidentPartyKey === 'string' &&
      formation.presidentPartyKey
      ? formation.presidentPartyKey
      : (winnerSlot ? governmentPartyKey(winnerSlot) : partyKeys[0]);
    if (partyKeys.indexOf(presidentPartyKey) === -1) {
      partyKeys.unshift(presidentPartyKey);
    }
    var snapshotsByKey = Object.create(null);
    (Array.isArray(formation.governingParties)
      ? formation.governingParties : []).forEach(function (snapshot) {
      if (!isRecord(snapshot) || typeof snapshot.key !== 'string' ||
          !snapshot.key || snapshotsByKey[snapshot.key]) return;
      snapshotsByKey[snapshot.key] = {
        key: snapshot.key,
        partyId: typeof snapshot.partyId === 'string' ? snapshot.partyId : '',
        name: typeof snapshot.name === 'string' && snapshot.name
          ? snapshot.name : 'Independent',
        colour: validColour(snapshot.colour) ? snapshot.colour : '',
        logoId: Number.isInteger(snapshot.logoId) && snapshot.logoId >= 0 &&
          snapshot.logoId < PARTY_LOGO_COUNT ? snapshot.logoId : null,
        isIndependent: snapshot.isIndependent === true ||
          isIndependentPartyKey(snapshot.key),
        leaderId: typeof snapshot.leaderId === 'string' ? snapshot.leaderId : '',
        memberIds: Array.isArray(snapshot.memberIds)
          ? snapshot.memberIds.filter(function (id) {
              return typeof id === 'string' && !!islanderIds[id];
            }) : [],
        slogan: typeof snapshot.slogan === 'string' ? snapshot.slogan : '',
        policy: typeof snapshot.policy === 'string' ? snapshot.policy : '',
        candidateName: typeof snapshot.candidateName === 'string'
          ? snapshot.candidateName : ''
      };
      if (typeof snapshot.independentIdentityAuto === 'boolean') {
        snapshotsByKey[snapshot.key].independentIdentityAuto =
          snapshot.independentIdentityAuto;
      }
    });
    var governingParties = partyKeys.map(function (key) {
      return partyInfoWithFallback(
        snapshotsByKey[key] || governingSnapshotFor(key, election), election);
    });

    var usedPortfolioIds = Object.create(null);
    var usedTitles = Object.create(null);
    var usedMinisters = Object.create(null);
    var cabinet = formation.cabinet.slice(0, CABINET_MAX_PORTFOLIOS)
      .filter(isRecord).map(function (entry, index) {
        var id = typeof entry.id === 'string' ? entry.id.trim() : '';
        if (!id || usedPortfolioIds[id]) id = 'portfolio-' + (index + 1);
        while (usedPortfolioIds[id]) id = id + '-2';
        usedPortfolioIds[id] = true;
        var title = typeof entry.title === 'string'
          ? entry.title.trim().slice(0, 60) : '';
        if (!title) title = 'Portfolio ' + (index + 1);
        var baseTitle = title;
        var suffix = 2;
        while (usedTitles[title.toLocaleLowerCase()]) {
          title = baseTitle + ' ' + suffix;
          suffix += 1;
        }
        usedTitles[title.toLocaleLowerCase()] = true;
        var displayTitle = typeof entry.displayTitle === 'string' &&
          entry.displayTitle.trim()
          ? entry.displayTitle.trim().slice(0, 60) : title;
        var ministerId = typeof entry.ministerId === 'string'
          ? entry.ministerId : '';
        var minister = ministerId ? islanderById(ministerId) : null;
        var ministerName = minister ? minister.name
          : (typeof entry.ministerName === 'string' ? entry.ministerName : '');
        if (ministerId && !minister && !ministerName) ministerId = '';
        if (ministerId && usedMinisters[ministerId]) {
          ministerId = '';
          ministerName = '';
          minister = null;
        }
        if (ministerId && ministerId === presidentId &&
            !election.convertedFromSeats) {
          ministerId = '';
          ministerName = '';
          minister = null;
        }
        if (ministerId) usedMinisters[ministerId] = true;
        var ministerPartyKey = '';
        var ministerPartyName = '';
        var colour = validColour(entry.colour) ? entry.colour : '';
        var logoId = Number.isInteger(entry.logoId) && entry.logoId >= 0 &&
          entry.logoId < PARTY_LOGO_COUNT ? entry.logoId : null;
        if (ministerId) {
          ministerPartyKey = typeof entry.ministerPartyKey === 'string' &&
            entry.ministerPartyKey
            ? entry.ministerPartyKey
            : (minister ? ministerPartyKeyFor(ministerId)
              : 'independent:' + ministerId);
          var snapshot = governingSnapshotFor(ministerPartyKey, election);
          ministerPartyName = typeof entry.ministerPartyName === 'string' &&
            entry.ministerPartyName
            ? entry.ministerPartyName
            : (snapshot.isIndependent ? 'Independent' : snapshot.name);
          if (!colour) colour = snapshot.colour;
          if (logoId === null) logoId = snapshot.logoId;
        }
        return {
          id: id,
          title: title,
          displayTitle: displayTitle,
          ministerId: ministerId,
          ministerName: ministerName,
          ministerPartyKey: ministerPartyKey,
          ministerPartyName: ministerPartyName,
          colour: colour,
          logoId: logoId
        };
      });
    if (cabinet.length === 0) {
      normaliseWarnings.push('The government formed from ' + election.name +
        ' could not be read, so it was left unformed. The election result is unchanged.');
      election.formation = null;
      return;
    }
    election.formation = {
      formedAt: typeof formation.formedAt === 'number' &&
        isFinite(formation.formedAt) && formation.formedAt > 0
        ? formation.formedAt : election.countedAt,
      partyKeys: partyKeys,
      governingParties: governingParties,
      presidentId: presidentId,
      presidentName: typeof formation.presidentName === 'string' &&
        formation.presidentName
        ? formation.presidentName : (election.winnerName || ''),
      presidentPartyKey: presidentPartyKey,
      cabinet: cabinet
    };
  }

  /* Make sure the state has a first-used date and a valid active
     election. Used after loading a save and on Finish. */
  function normaliseState() {
    normaliseWarnings = [];
    function isRecord(value) {
      return !!value && typeof value === 'object' && !Array.isArray(value);
    }
    function ensureArray(record, key, label) {
      if (typeof record[key] === 'undefined' || record[key] === null) record[key] = [];
      if (!Array.isArray(record[key])) {
        normaliseWarnings.push(label + ' was not a list, so it was reset.');
        record[key] = [];
      }
      return record[key];
    }
    function setUniqueId(record, prefix, seen) {
      if (typeof record.id !== 'string' || !record.id || seen[record.id]) record.id = uid(prefix);
      seen[record.id] = true;
    }
    function validColour(colour) {
      return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour);
    }
    /* Party logos: older saves used 6 icons x 5 patterns (30 emblems).
       The picker now has 12 icons x 8 patterns (96 emblems), so an old
       id means a different emblem under the new scheme. Convert each
       old id to the new index with the same icon and pattern, once,
       and remember that the save is on the new scheme. */
    function migratePartyLogoIds() {
      if (state.partyLogoScheme === 2) return;
      function convertLogoId(oldId) {
        if (!Number.isInteger(oldId) || oldId < 0 || oldId >= 30) return oldId;
        return Math.floor(oldId / 5) * PARTY_LOGO_PATTERNS + (oldId % 5);
      }
      state.parties.forEach(function (party) {
        if (isRecord(party)) party.logoId = convertLogoId(party.logoId);
      });
      state.elections.forEach(function (election) {
        if (!isRecord(election)) return;
        if (Array.isArray(election.parties)) {
          election.parties.forEach(function (slot) {
            if (isRecord(slot)) slot.logoId = convertLogoId(slot.logoId);
          });
        } else if (isRecord(election.parties)) {
          Object.keys(election.parties).forEach(function (key) {
            var slot = election.parties[key];
            if (isRecord(slot)) slot.logoId = convertLogoId(slot.logoId);
          });
        }
        /* Legacy seat candidates convert to cabinet portfolios
           below, so their logos convert first. */
        if (Array.isArray(election.seats)) {
          election.seats.forEach(function (seat) {
            if (!isRecord(seat) || !Array.isArray(seat.candidates)) return;
            seat.candidates.forEach(function (candidate) {
              if (isRecord(candidate)) candidate.logoId = convertLogoId(candidate.logoId);
            });
          });
        }
        if (isRecord(election.formation)) {
          (election.formation.governingParties || []).forEach(function (party) {
            if (isRecord(party)) party.logoId = convertLogoId(party.logoId);
          });
          (election.formation.cabinet || []).forEach(function (entry) {
            if (isRecord(entry)) entry.logoId = convertLogoId(entry.logoId);
          });
        }
      });
      state.partyLogoScheme = 2;
    }

    if (!isRecord(state)) throw new Error('The data file must contain a JSON object.');
    if (Number(state.formatVersion) > 1) throw new Error('This data file was made by a newer version of the app.');
    /* Same downgrade guard for the logo scheme: a newer scheme
       means logo ids this build would remap wrongly and then stamp
       back down, so refuse the save instead of rewriting it. */
    if (Number(state.partyLogoScheme) > 2) throw new Error('This data file was made by a newer version of the app.');
    state.formatVersion = 1;
    if (typeof state.islandName !== 'string') state.islandName = '';
    if (typeof state.createdAt !== 'number' || !isFinite(state.createdAt) || state.createdAt <= 0) state.createdAt = Date.now();
    if (!Number.isInteger(state.islandFlagId) || state.islandFlagId < 0 || state.islandFlagId >= 30) state.islandFlagId = null;
    if (typeof state.activeElectionId !== 'string') state.activeElectionId = null;
    ensureArray(state, 'islanders', 'Islanders');
    ensureArray(state, 'parties', 'Parties');
    ensureArray(state, 'elections', 'Elections');
    ensureArray(state, 'referendums', 'Referendums');
    /* Migrate old party logo ids before any logo validation runs, so a
       saved logo keeps the same icon and pattern under the new scheme. */
    migratePartyLogoIds();
    /* Appointments: an official the user appointed rather than
       elected. The party or independent affiliation is recorded
       with the appointment, so deleting the resident or party
       later does not rewrite the term. */
    ensureArray(state, 'appointments', 'Appointments');
    var appointmentIds = Object.create(null);
    state.appointments = state.appointments.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.id !== 'string' || !entry.id || appointmentIds[entry.id]) return false;
      appointmentIds[entry.id] = true;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (typeof entry.personId !== 'string') entry.personId = '';
      if (typeof entry.personName !== 'string' || !entry.personName.trim()) return false;
      entry.personName = entry.personName.trim();
      if (typeof entry.appointedAt !== 'number' || !isFinite(entry.appointedAt) || entry.appointedAt <= 0) return false;
      if (!isRecord(entry.party)) entry.party = null;
      if (entry.party) {
        if (typeof entry.party.name !== 'string') entry.party.name = '';
        if (typeof entry.party.colour !== 'string') entry.party.colour = '#757575';
        if (!Number.isInteger(entry.party.logoId)) entry.party.logoId = 0;
        entry.party.isIndependent = !!entry.party.isIndependent;
        entry.party.leaderId = entry.personId;
        if (!Array.isArray(entry.party.memberIds)) entry.party.memberIds = entry.personId ? [entry.personId] : [];
      }
      return true;
    });
    ensureArray(state, 'retirements', 'Retirements');
    /* A retirement applies to one occupier (one term), not to the
       office title. It keeps the term id, the office title, the
       holder, and the date the occupier retired. Entries without a
       term id or a title are dropped, and a term can only be
       retired once. */
    var retirementKeys = Object.create(null);
    state.retirements = state.retirements.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.termId !== 'string' || !entry.termId.trim()) return false;
      entry.termId = entry.termId.trim();
      if (retirementKeys[entry.termId]) return false;
      retirementKeys[entry.termId] = true;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (typeof entry.holderId !== 'string') entry.holderId = '';
      if (typeof entry.holderName !== 'string') entry.holderName = '';
      if (typeof entry.retiredAt !== 'number' || !isFinite(entry.retiredAt) || entry.retiredAt <= 0) entry.retiredAt = Date.now();
      return true;
    });

    /* Official notes: a free-text note per official (per term), keyed
       by the term id ('election:<id>' or 'transfer:<id>'). Anything
       that is not a string is dropped, so an old or hand-edited save
       cannot break the history page. */
    if (!isRecord(state.officialNotes) || Array.isArray(state.officialNotes)) state.officialNotes = {};
    cleanStringMap(state.officialNotes, false, false);

    /* Office renames: a display name per office, keyed by the
       lowercased original title. The original title stays the
       office's identity, so a rename only changes what the office is
       called going forward; history and stored records keep the
       original. Bad values are dropped. */
    if (!isRecord(state.officeRenames) || Array.isArray(state.officeRenames)) state.officeRenames = {};
    cleanStringMap(state.officeRenames, true, true);

    /* Transfers: a position handed from one party member to another.
       Each entry keeps the office title, both people, the time of the
       transfer and the election that put the first person in office.
       Entries without a title or a valid time are dropped, and each
       transfer id can only appear once. */
    ensureArray(state, 'transfers', 'Transfers');
    var transferIds = Object.create(null);
    state.transfers = state.transfers.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.id !== 'string' || !entry.id || transferIds[entry.id]) return false;
      transferIds[entry.id] = true;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (typeof entry.fromId !== 'string') entry.fromId = '';
      if (typeof entry.fromName !== 'string') entry.fromName = '';
      if (typeof entry.toId !== 'string') entry.toId = '';
      if (typeof entry.toName !== 'string') entry.toName = '';
      if (typeof entry.transferredAt !== 'number' || !isFinite(entry.transferredAt) || entry.transferredAt <= 0) return false;
      if (typeof entry.electionId !== 'string') entry.electionId = '';
      if (typeof entry.appointmentId !== 'string') entry.appointmentId = '';
      if (!isRecord(entry.party)) entry.party = null;
      if (entry.party) {
        if (typeof entry.party.name !== 'string') entry.party.name = '';
        if (typeof entry.party.colour !== 'string') entry.party.colour = '#757575';
        if (!Number.isInteger(entry.party.logoId)) entry.party.logoId = 0;
        entry.party.isIndependent = !!entry.party.isIndependent;
        entry.party.leaderId = entry.toId;
        if (!Array.isArray(entry.party.memberIds)) entry.party.memberIds = entry.toId ? [entry.toId] : [];
      }
      return true;
    });

    var islanderIds = Object.create(null);
    var droppedResidents = 0;
    state.islanders = state.islanders.filter(function (islander) {
      if (!isRecord(islander)) { droppedResidents++; return false; }
      if (typeof islander.name !== 'string' || !islander.name.trim()) { droppedResidents++; return false; }
      if (typeof islander.type !== 'string' || !TYPE_TO_FAMILY[islander.type]) { droppedResidents++; return false; }
      return true;
    });
    if (droppedResidents > 0) normaliseWarnings.push(droppedWarning(droppedResidents, 'resident', 'residents'));
    state.islanders.forEach(function (islander, index) {
      islander.name = islander.name.trim();
      islander.family = TYPE_TO_FAMILY[islander.type];
      setUniqueId(islander, 'm', islanderIds);
      /* Ideology always has a value. An islander from an older
         save gets a seeded outlook from their personality type,
         stable for their id and name, and it is stored from then
         on. */
      if (normaliseIdeology(islander.ideology) === null) {
        islander.ideology = generateIdeologySeeded(islander.type, islander.id + '|' + islander.name);
      } else {
        islander.ideology = normaliseIdeology(islander.ideology);
      }
      if (typeof islander.miiShareUrl !== 'string') islander.miiShareUrl = '';
      islander.miiShareUrl = islander.miiShareUrl.trim();
      if (islander.miiShareUrl) {
        var miiShare = parseTomodachiShareMiiUrl(islander.miiShareUrl);
        if (!miiShare) {
          normaliseWarnings.push(islander.name + ' had an invalid Tomodachi Share Mii URL, so the link was removed.');
          islander.miiShareUrl = '';
        } else {
          islander.miiShareUrl = miiShare.value;
        }
      }
    });

    var partyIds = Object.create(null);
    var droppedParties = 0;
    state.parties = state.parties.filter(function (party) {
      if (!isRecord(party)) { droppedParties++; return false; }
      return true;
    });
    if (droppedParties > 0) normaliseWarnings.push(droppedWarning(droppedParties, 'party', 'parties'));
    state.parties.forEach(function (party, index) {
      setUniqueId(party, 'p', partyIds);
      if (typeof party.name !== 'string') party.name = '';
      if (typeof party.leaderId !== 'string' || !islanderIds[party.leaderId]) party.leaderId = '';
      if (typeof party.slogan !== 'string') party.slogan = '';
      if (typeof party.policy !== 'string') party.policy = '';
      ensureArray(party, 'memberIds', 'Party members');
      party.memberIds = party.memberIds.filter(function (id, memberIndex, members) {
        return typeof id === 'string' && !!islanderIds[id] && members.indexOf(id) === memberIndex;
      });
      /* memberIds is the member ranking, leader first. An older
         save keeps its member order behind the leader. */
      party.memberIds = rankedMemberIds(party.memberIds, party.leaderId);
      /* A party from an older save takes the average outlook of
         its members. A party made in the app always has the
         ideology chosen in the form. */
      if (normaliseIdeology(party.ideology) === null) {
        party.ideology = defaultPartyIdeology(party.memberIds.map(islanderById));
      } else {
        party.ideology = normaliseIdeology(party.ideology);
      }
      if (!isRecord(party.swing)) party.swing = {};
      /* Leader likeability defaults to Neutral for a party from
         an older save, so existing leaders are neither liked nor
         disliked until the rating is set in Manage parties. */
      party.leaderLikeability = normaliseLikeability(party.leaderLikeability) === null
        ? 0 : normaliseLikeability(party.leaderLikeability);
      if (!validColour(party.colour) || !partyColourPasses(party.colour)) {
        if (validColour(party.colour)) normaliseWarnings.push((party.name || 'A party') + ' had a colour without enough contrast for its text, so it was replaced.');
        party.colour = DEFAULT_PARTY_COLOURS[index % DEFAULT_PARTY_COLOURS.length];
      }
      if (!Number.isInteger(party.logoId) || party.logoId < 0 || party.logoId >= PARTY_LOGO_COUNT) party.logoId = defaultPartyLogoId(party.id);
    });

    /* A deleted party still standing in an election keeps its
       identity on that slot, so swing toward it stays in effect
       and must survive saving. Counted slots keep their recorded
       party id the same way. Collect those targets before any
       swing map is filtered, or the save after a party deletion
       would silently drop the swing while the stored ballots
       were generated with it. */
    var standingSwingTargetIds = Object.create(null);
    state.elections.forEach(function (election) {
      if (!isRecord(election) || !Array.isArray(election.parties)) return;
      election.parties.forEach(function (slot) {
        if (!isRecord(slot)) return;
        if (typeof slot.deletedPartyId === 'string' && slot.deletedPartyId) {
          standingSwingTargetIds[slot.deletedPartyId] = true;
        }
        if ((election.countResult || election.countedAt) &&
            typeof slot.partyId === 'string' && slot.partyId) {
          standingSwingTargetIds[slot.partyId] = true;
        }
      });
    });
    state.parties.forEach(function (party) {
      var swing = {};
      Object.keys(party.swing).forEach(function (targetId) {
        if (!partyIds[targetId] && !standingSwingTargetIds[targetId] &&
            targetId !== SWING_INDEPENDENTS_KEY) return;
        var value = Number(party.swing[targetId]);
        if (!isFinite(value)) return;
        swing[targetId] = Math.max(-2, Math.min(2, Math.round(value)));
      });
      party.swing = swing;
    });

    /* The recorded name for a counted candidate who is no
       longer an islander, from wherever this save still holds
       it: the winner name, a formation snapshot or cabinet
       entry, converted seat results, or a saved poll row.
       Nothing is invented when the save holds no name. */
    function recoveredCandidateName(election, candidateId) {
      if (!candidateId) return '';
      if (candidateId === election.winnerId && election.winnerName) {
        return election.winnerName;
      }
      if (isRecord(election.countResult) &&
          election.countResult.winner === candidateId &&
          election.winnerName) {
        return election.winnerName;
      }
      var formation = isRecord(election.formation)
        ? election.formation : null;
      if (formation) {
        if (formation.presidentId === candidateId &&
            formation.presidentName) return formation.presidentName;
        var fromFormation = '';
        (Array.isArray(formation.cabinet) ? formation.cabinet : [])
          .forEach(function (entry) {
            if (!fromFormation && isRecord(entry) &&
                entry.ministerId === candidateId &&
                entry.ministerName) fromFormation = entry.ministerName;
          });
        (Array.isArray(formation.governingParties)
          ? formation.governingParties : []).forEach(function (party) {
          if (!fromFormation && isRecord(party) &&
              party.leaderId === candidateId &&
              party.candidateName) fromFormation = party.candidateName;
        });
        if (fromFormation) return fromFormation;
      }
      var fromSeats = '';
      (Array.isArray(election.convertedSeatResults)
        ? election.convertedSeatResults : []).forEach(function (seat) {
        if (!isRecord(seat)) return;
        if (!fromSeats && seat.winnerId === candidateId &&
            seat.winnerName) fromSeats = seat.winnerName;
        (Array.isArray(seat.candidates) ? seat.candidates : [])
          .forEach(function (candidate) {
            if (!fromSeats && isRecord(candidate) &&
                candidate.candidateId === candidateId &&
                candidate.candidateName) {
              fromSeats = candidate.candidateName;
            }
          });
      });
      if (fromSeats) return fromSeats;
      var fromPolls = '';
      (Array.isArray(state.polls) ? state.polls : [])
        .forEach(function (poll) {
          if (!isRecord(poll) || poll.itemId !== election.id) return;
          ['candidates', 'partyShares', 'tcpShares',
            'hypotheticalTcp'].forEach(function (key) {
            var rows = Array.isArray(poll[key]) ? poll[key] : [];
            rows.forEach(function (row) {
              var shareRows = isRecord(row) && Array.isArray(row.rows)
                ? row.rows : [row];
              shareRows.forEach(function (shareRow) {
                if (isRecord(shareRow) &&
                    shareRow.candidateId === candidateId &&
                    shareRow.candidateName) {
                  fromPolls = shareRow.candidateName;
                }
              });
            });
          });
        });
      return fromPolls;
    }

    var electionIds = Object.create(null);
    var droppedElections = 0;
    state.elections = state.elections.filter(function (election) {
      if (!isRecord(election)) { droppedElections++; return false; }
      /* An election kind this build does not know (a newer save
         opened in an older build, or a hand-edited file) is left
         out with a warning rather than crashing the load. Older
         elections have no kind and are single-office elections. */
      if (typeof election.kind === 'string' && election.kind &&
          election.kind !== 'office' && election.kind !== 'cabinet' &&
          election.kind !== 'government') {
        droppedElections++;
        return false;
      }
      return true;
    });
    if (droppedElections > 0) normaliseWarnings.push(droppedWarning(droppedElections, 'election', 'elections'));
    state.elections.forEach(function (election, electionIndex) {
      setUniqueId(election, 'e', electionIds);
      if (typeof election.name !== 'string' || !election.name.trim()) election.name = 'Election ' + (electionIndex + 1);
      /* A legacy government seat election converts to a President
         and government election on load, preserving its President,
         coalition, dates and seat winners as the initial cabinet.
         The seat record itself is then gone for good. */
      if (election.kind === 'government') {
        var conversion = TLPLCore.convertLegacyGovernmentElection(
          election, state.parties, state.islanders);
        conversion.warnings.forEach(function (warning) {
          normaliseWarnings.push(warning);
        });
        var convertedId = election.id;
        Object.keys(election).forEach(function (key) { delete election[key]; });
        Object.keys(conversion.election).forEach(function (key) {
          election[key] = conversion.election[key];
        });
        election.id = convertedId;
      }
      if (!isValidCandidateCount(election.candidateCount)) election.candidateCount = DEFAULT_CANDIDATE_COUNT;
      if (typeof election.createdAt !== 'number' || !isFinite(election.createdAt) || election.createdAt <= 0) election.createdAt = state.createdAt;
      if (typeof election.countedAt !== 'number' || !isFinite(election.countedAt) || election.countedAt <= 0) election.countedAt = null;
      if (typeof election.winnerTitle !== 'string') election.winnerTitle = '';
      if (typeof election.voteMode !== 'string' || (election.voteMode !== 'manual' && election.voteMode !== 'auto')) election.voteMode = 'auto';
      /* Older elections have no kind: they are single-office
         elections. A President and government election reuses the
         candidate, vote and count cleaning below, then has its
         formation cleaned. */
      election.kind = election.kind === 'cabinet' ? 'cabinet' : 'office';
      if (!election.winnerTitle) {
        election.winnerTitle = election.kind === 'cabinet' ? 'President' : 'Mayor';
      }
      /* Old saves stored election parties as an object keyed by
         candidate id. Migrate it to a list instead of rejecting
         the whole file. */
      if (isRecord(election.parties)) {
        var migratedParties = [];
        Object.keys(election.parties).forEach(function (key) {
          if (isRecord(election.parties[key])) migratedParties.push(election.parties[key]);
        });
        election.parties = migratedParties;
        normaliseWarnings.push('An older election stored its parties in an old format, so it was converted.');
      }
      ensureArray(election, 'parties', 'Election parties');
      while (election.parties.length < election.candidateCount) {
        election.parties.push({ partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: election.parties.length % PARTY_LOGO_COUNT, swing: {}, ideology: null, leaderLikeability: 0, isIndependent: false, isDraft: false });
      }
      if (election.parties.length > election.candidateCount) election.parties.length = election.candidateCount;

      var candidateIds = [];
      var usedPartyIds = Object.create(null);
      var usedLeaderIds = Object.create(null);
      election.parties.forEach(function (slot, index) {
        if (!isRecord(slot)) {
          normaliseWarnings.push('A party slot in ' + election.name + ' could not be read, so it was reset.');
          election.parties[index] = { partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: index % PARTY_LOGO_COUNT, swing: {}, ideology: null, leaderLikeability: 0, isIndependent: false, isDraft: false };
          slot = election.parties[index];
        }
        var slotCounted = !!(election.countResult || election.countedAt);
        if (typeof slot.partyId !== 'string') slot.partyId = '';
        if (slot.partyId && !partyIds[slot.partyId] && !slotCounted) {
          /* The Manage parties record is gone. Keep the last party
             details on the slot and say so in the card. */
          slot.partyDeleted = true;
          slot.deletedPartyId = slot.partyId;
          slot.partyId = '';
        }
        if (slot.partyId && usedPartyIds[slot.partyId]) slot.partyId = '';
        if (slot.partyId) usedPartyIds[slot.partyId] = true;
        if (typeof slot.name !== 'string') slot.name = '';
        if (!slot.name && slot.partyId) {
          var linkedName = partyById(slot.partyId);
          if (linkedName) slot.name = linkedName.name;
        }
        if (typeof slot.slogan !== 'string') slot.slogan = '';
        if (typeof slot.policy !== 'string') slot.policy = '';
        if (!election.countedAt && slot.partyId) {
          var linkedParty = partyById(slot.partyId);
          if (linkedParty) {
            if (!slot.slogan && linkedParty.slogan) slot.slogan = linkedParty.slogan;
            if (!slot.policy && linkedParty.policy) slot.policy = linkedParty.policy;
          }
        }
        /* A counted election is fully historical: every named
           candidate keeps their slot after that islander is
           deleted, winner, runner-up, eliminated, independent
           or party candidate alike. The slot keeps the id so
           the stored rounds, totals and two-candidate-preferred
           figures still match, and candidateName keeps the
           recorded name for display. An older counted save with
           no snapshot gains one here while the candidate still
           exists; a candidate already gone keeps whatever name
           the save recorded elsewhere (winner name, formation,
           converted seat results or saved polls). Uncounted
           slots stay live: a deleted candidate clears the slot
           and no snapshot is kept. */
        if (typeof slot.leaderId !== 'string' ||
            (!islanderIds[slot.leaderId] && !slotCounted) ||
            usedLeaderIds[slot.leaderId]) slot.leaderId = '';
        if (slot.leaderId) {
          usedLeaderIds[slot.leaderId] = true;
          candidateIds.push(slot.leaderId);
        }
        if (slotCounted && slot.leaderId) {
          var countedCandidate = islanderById(slot.leaderId);
          if (countedCandidate) {
            slot.candidateName = countedCandidate.name;
          } else if (typeof slot.candidateName !== 'string' ||
              !slot.candidateName.trim()) {
            slot.candidateName = recoveredCandidateName(
              election, slot.leaderId);
            if (!slot.candidateName) delete slot.candidateName;
          } else {
            slot.candidateName = slot.candidateName.trim();
          }
        } else {
          delete slot.candidateName;
        }
        ensureArray(slot, 'memberIds', 'Election party members');
        slot.memberIds = slot.memberIds.filter(function (id, memberIndex, members) {
          return typeof id === 'string' && !!id &&
            (slotCounted || !!islanderIds[id]) &&
            members.indexOf(id) === memberIndex;
        });
        if (typeof slot.candidateExplicit !== 'boolean') {
          var explicitParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.candidateExplicit = !!(explicitParty && slot.leaderId &&
            slot.leaderId !== explicitParty.leaderId);
        }
        if (typeof slot.partyDeleted !== 'boolean') slot.partyDeleted = false;
        if (typeof slot.deletedPartyId !== 'string') slot.deletedPartyId = '';
        if (slot.partyId) slot.deletedPartyId = '';
        /* Independent candidacy is explicit on new slots. Older
           slots recorded it as no party id plus the name
           Independent. Canonicalise that shape without touching
           a counted slot's recorded detail beyond the flag and
           name. An uncounted independent has no party slogan,
           policy, ideology, likeability or swing of their own:
           voters judge their personal outlook, and parties use
           their Independents (all) swing towards them. */
        slot.isIndependent = isIndependentSlot(slot);
        /* Keep the auto flag only on an independent slot, and
           only as a real boolean. Older independent slots have
           no flag and keep their recorded colour and logo;
           counted slots are never reseeded here. */
        if (!slot.isIndependent ||
            typeof slot.independentIdentityAuto !== 'boolean') {
          delete slot.independentIdentityAuto;
        }
        if (slot.isIndependent) {
          slot.name = 'Independent';
          slot.partyDeleted = false;
          slot.deletedPartyId = '';
          slot.candidateExplicit = false;
          slot.partyLeaderId = '';
          if (!slotCounted) {
            slot.slogan = '';
            slot.policy = '';
            slot.memberIds = slot.leaderId ? [slot.leaderId] : [];
            slot.ideology = null;
            slot.leaderLikeability = 0;
            slot.swing = {};
          }
        }
        if (typeof slot.partyLeaderId !== 'string') {
          var leaderParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.partyLeaderId = leaderParty ? leaderParty.leaderId : slot.leaderId;
        }
        slot.memberIds = rankedMemberIds(slot.memberIds,
          slot.partyId ? slot.partyLeaderId : slot.leaderId);
        /* The slot keeps its own copy of the party ideology, like
           the name and colour. An older slot linked to a party
           takes that party's ideology. A draft party with no
           ideology chosen yet stays unset, so saving it still asks
           for a choice; its candidate is judged on their personal
           ideology until then. */
        if (normaliseIdeology(slot.ideology) === null) {
          var linkedIdeologyParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.ideology = linkedIdeologyParty ? normaliseIdeology(linkedIdeologyParty.ideology) : null;
        } else {
          slot.ideology = normaliseIdeology(slot.ideology);
        }
        /* The slot keeps its own copy of the leader likeability,
           like the ideology. An older slot linked to a party
           takes that party's rating; a draft defaults to Neutral. */
        if (normaliseLikeability(slot.leaderLikeability) === null) {
          var linkedLikeabilityParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.leaderLikeability = linkedLikeabilityParty &&
            normaliseLikeability(linkedLikeabilityParty.leaderLikeability) !== null
            ? normaliseLikeability(linkedLikeabilityParty.leaderLikeability) : 0;
        } else {
          slot.leaderLikeability = normaliseLikeability(slot.leaderLikeability);
        }
        if (!isRecord(slot.swing)) slot.swing = {};
        var slotSwing = {};
        Object.keys(slot.swing).forEach(function (targetId) {
          if (!slotCounted && !partyIds[targetId] &&
              !standingSwingTargetIds[targetId] &&
              targetId !== SWING_INDEPENDENTS_KEY) return;
          var value = Number(slot.swing[targetId]);
          if (!isFinite(value)) return;
          slotSwing[targetId] = Math.max(-2, Math.min(2, Math.round(value)));
        });
        slot.swing = slotSwing;
        var linked = slot.partyId ? partyById(slot.partyId) : null;
        if (!validColour(slot.colour) || !partyColourPasses(slot.colour)) slot.colour = linked ? partyColour(linked) : DEFAULT_PARTY_COLOURS[index % DEFAULT_PARTY_COLOURS.length];
        if (!Number.isInteger(slot.logoId) || slot.logoId < 0 || slot.logoId >= PARTY_LOGO_COUNT) {
          slot.logoId = linked ? linked.logoId : defaultPartyLogoId(election.id + '-' + index);
        }
        if (typeof slot.isDraft !== 'boolean') {
          slot.isDraft = !slot.partyId && !!(slot.name || slot.leaderId || slot.slogan || slot.policy || slot.memberIds.length);
        }
        if (slot.partyId || slot.isIndependent) slot.isDraft = false;
      });

      /* An older save may hold a counted result whose candidate
         slot was already cleared when that candidate was
         deleted under the old rules, while the rounds still
         name them. When exactly one candidate is missing and
         exactly one slot is empty, the pairing is unambiguous:
         restore that candidate to the empty slot so the result
         stands, with their name recovered where the save still
         holds it. Anything more ambiguous is left to the
         result validation below, as before. */
      if (isRecord(election.countResult) &&
          Array.isArray(election.countResult.rounds)) {
        var missingCandidateIds = [];
        election.countResult.rounds.forEach(function (round) {
          (isRecord(round) && Array.isArray(round.remaining)
            ? round.remaining : []).forEach(function (id) {
            if (typeof id === 'string' && id &&
                candidateIds.indexOf(id) === -1 &&
                missingCandidateIds.indexOf(id) === -1) {
              missingCandidateIds.push(id);
            }
          });
        });
        if (typeof election.countResult.winner === 'string' &&
            election.countResult.winner &&
            candidateIds.indexOf(election.countResult.winner) === -1 &&
            missingCandidateIds.indexOf(election.countResult.winner) === -1) {
          missingCandidateIds.push(election.countResult.winner);
        }
        var emptySlots = election.parties.filter(function (slot) {
          return !slot.leaderId;
        });
        if (missingCandidateIds.length === 1 && emptySlots.length === 1) {
          var restoredSlot = emptySlots[0];
          restoredSlot.leaderId = missingCandidateIds[0];
          candidateIds.push(restoredSlot.leaderId);
          var restoredName = recoveredCandidateName(
            election, restoredSlot.leaderId);
          if (restoredName) restoredSlot.candidateName = restoredName;
          restoredSlot.memberIds = rankedMemberIds(
            restoredSlot.memberIds,
            restoredSlot.partyId ? restoredSlot.partyLeaderId
              : restoredSlot.leaderId);
          restoredSlot.isIndependent = isIndependentSlot(restoredSlot);
          if (restoredSlot.isIndependent) {
            restoredSlot.name = 'Independent';
          }
        }
      }

      if (!isRecord(election.votes)) election.votes = {};
      var electionCounted = !!(election.countResult || election.countedAt);
      var normalizedVotes = {};
      Object.keys(election.votes).forEach(function (voterId) {
        /* Counted ballots are historical: a deleted voter's
           ballot and rankings naming a deleted candidate stay
           as recorded, so turnout, breakdowns and preference
           flow describe the count that happened. Uncounted
           ballots stay live and lose deleted voters. */
        if ((!electionCounted && !islanderIds[voterId]) ||
            !Array.isArray(election.votes[voterId])) return;
        normalizedVotes[voterId] = election.votes[voterId].slice(0, election.candidateCount).map(function (id) {
          return typeof id === 'string' && candidateIds.indexOf(id) !== -1 ? id : '';
        });
      });
      election.votes = normalizedVotes;
      if (!isRecord(election.tieBreaks)) election.tieBreaks = {};
      var savedResult = election.countResult;
      if (!isRecord(savedResult) || typeof savedResult.winner !== 'string' ||
          candidateIds.indexOf(savedResult.winner) === -1 ||
          !Array.isArray(savedResult.rounds) || savedResult.rounds.length === 0 ||
          typeof savedResult.formal !== 'number' || !isFinite(savedResult.formal) ||
          typeof savedResult.informal !== 'number' || !isFinite(savedResult.informal)) {
        election.countResult = null;
      } else {
        var validResult = savedResult.rounds.every(function (round) {
          return isRecord(round) && Array.isArray(round.remaining) && isRecord(round.counts) &&
            typeof round.round === 'number' && isFinite(round.round) &&
            round.remaining.every(function (id) {
              return candidateIds.indexOf(id) !== -1 && typeof round.counts[id] === 'number' && isFinite(round.counts[id]);
            });
        });
        if (validResult && savedResult.tcp) {
          validResult = isRecord(savedResult.tcp) && Array.isArray(savedResult.tcp.candidates) &&
            savedResult.tcp.candidates.length === 2 && isRecord(savedResult.tcp.counts) &&
            savedResult.tcp.candidates.every(function (id) {
              return candidateIds.indexOf(id) !== -1 && typeof savedResult.tcp.counts[id] === 'number' && isFinite(savedResult.tcp.counts[id]);
            });
        }
        if (!validResult) election.countResult = null;
      }
      if (election.countResult) {
        if (!Array.isArray(election.countResult.notes)) election.countResult.notes = [];
        else election.countResult.notes = election.countResult.notes.filter(function (note) { return typeof note === 'string'; });
        election.winnerId = election.countResult.winner;
        var winner = islanderById(election.winnerId);
        /* The winner may be a former islander (deleted after
           winning); the stored name is kept so the result and
           history still name them. */
        election.winnerName = winner ? winner.name : (election.winnerName || '');
        if (!election.countedAt) election.countedAt = Date.now();
      } else if (election.kind === 'cabinet' && election.convertedFromSeats &&
          election.countedAt && (election.winnerId || election.formation)) {
        /* A converted legacy government has no presidential count
           to validate: no votes are invented for it. Its counted
           date, President and formation stand as converted. */
        election.countResult = null;
        var convertedWinner = election.winnerId
          ? islanderById(election.winnerId) : null;
        if (convertedWinner) election.winnerName = convertedWinner.name;
        election.resultStale = false;
      } else {
        election.winnerId = null;
        election.winnerName = null;
        election.countedAt = null;
        /* A result that did not survive leaves no preserved
           candidate: any slot leader who is no longer an
           islander is cleared so the lineup can be rebuilt,
           and no counted name snapshot is kept. */
        election.parties.forEach(function (slot) {
          if (slot.leaderId && !islanderIds[slot.leaderId]) slot.leaderId = '';
          delete slot.candidateName;
        });
      }
      if (!election.countResult) election.resultStale = false;
      else if (typeof election.resultStale !== 'boolean') election.resultStale = false;
      if (election.kind === 'cabinet' && election.convertedFromSeats &&
          !election.countResult) {
        /* No single presidential vote was cast, so there is no
           presidential electorate to snapshot. Each converted seat
           keeps its own recorded electorate size. */
        delete election.electorateSnapshot;
      } else if (!election.countResult && election.voteMode === 'manual' &&
          !election.electorateSnapshot) {
        /* Manual abstainers may have no stored ballot in an older
           save, so do not derive eligibility from ballot keys. The
           set is captured when manual votes are next opened. */
        delete election.electorateSnapshot;
      } else {
        normaliseElectorateSnapshot(election,
          election.countResult
            ? (Number(election.countResult.formal) || 0) +
              (Number(election.countResult.informal) || 0)
            : Object.keys(election.votes || {}).length,
          election.countedAt);
      }
      /* Policy tracker snapshot for this election only. It keeps
         its own copy of the counted policy, so party edits or
         deletion do not move it. */
      if (isRecord(election.policyTracker) &&
          ['not-started', 'in-progress', 'delivered', 'broken']
            .indexOf(election.policyTracker.status) !== -1 &&
          typeof election.policyTracker.policy === 'string' &&
          election.policyTracker.policy) {
        election.policyTracker = {
          status: election.policyTracker.status,
          policy: election.policyTracker.policy,
          partyName: typeof election.policyTracker.partyName === 'string'
            ? election.policyTracker.partyName : '',
          winnerId: typeof election.policyTracker.winnerId === 'string'
            ? election.policyTracker.winnerId : '',
          winnerName: typeof election.policyTracker.winnerName === 'string'
            ? election.policyTracker.winnerName : '',
          updatedAt: typeof election.policyTracker.updatedAt === 'number' &&
            isFinite(election.policyTracker.updatedAt)
            ? election.policyTracker.updatedAt : null
        };
      } else {
        delete election.policyTracker;
      }
      if (election.kind === 'cabinet') {
        normaliseCabinetFormation(election, islanderIds);
      } else {
        delete election.formation;
        delete election.convertedFromSeats;
        delete election.convertedSeatResults;
      }
    });
    if (!electionById(state.activeElectionId)) {
      state.activeElectionId = state.elections.length > 0 ? state.elections[0].id : null;
    }

    /* Referendums: a Yes/No vote on a question, just for the
       record. Party stances name a real party and ideology
       stances name one of the five ideology points; both are Yes,
       No or Maybe, anything else is Maybe, and older saves with
       no ideology stances load as all Maybe. Votes name a real
       islander and are
       Yes or No. A counted referendum keeps its recorded result
       exactly; later resident deletion does not rewrite history. */
    var referendumIds = Object.create(null);
    var droppedReferendums = 0;
    state.referendums = state.referendums.filter(function (ref) {
      if (!isRecord(ref)) { droppedReferendums++; return false; }
      return true;
    });
    if (droppedReferendums > 0) normaliseWarnings.push(droppedWarning(droppedReferendums, 'referendum', 'referendums'));
    state.referendums.forEach(function (ref, refIndex) {
      setUniqueId(ref, 'r', referendumIds);
      if (typeof ref.question !== 'string' || !ref.question.trim()) ref.question = 'Referendum ' + (refIndex + 1);
      ref.question = ref.question.trim().slice(0, 120);
      if (typeof ref.createdAt !== 'number' || !isFinite(ref.createdAt) || ref.createdAt <= 0) ref.createdAt = state.createdAt;
      if (typeof ref.countedAt !== 'number' || !isFinite(ref.countedAt) || ref.countedAt <= 0) ref.countedAt = null;
      if (typeof ref.voteMode !== 'string' || (ref.voteMode !== 'manual' && ref.voteMode !== 'auto')) ref.voteMode = 'auto';
      if (!isRecord(ref.stances)) ref.stances = {};
      var cleanStances = {};
      Object.keys(ref.stances).forEach(function (partyId) {
        if (!partyIds[partyId] && !(ref.countedAt || ref.result)) return;
        var stance = ref.stances[partyId];
        cleanStances[partyId] = stance === 'yes' || stance === 'no' ? stance : 'maybe';
      });
      ref.stances = cleanStances;
      if (!isRecord(ref.ideologyStances)) ref.ideologyStances = {};
      var cleanIdeologyStances = {};
      Object.keys(ref.ideologyStances).forEach(function (key) {
        var ideology = normaliseIdeology(Number(key));
        if (ideology === null || String(ideology) !== key) return;
        var stance = ref.ideologyStances[key];
        cleanIdeologyStances[key] = stance === 'yes' || stance === 'no' ? stance : 'maybe';
      });
      ref.ideologyStances = cleanIdeologyStances;
      if (!isRecord(ref.votes)) ref.votes = {};
      var cleanVotes = {};
      Object.keys(ref.votes).forEach(function (voterId) {
        if (!islanderIds[voterId]) return;
        if (ref.votes[voterId] === 'yes' || ref.votes[voterId] === 'no') cleanVotes[voterId] = ref.votes[voterId];
      });
      ref.votes = cleanVotes;
      if (isRecord(ref.result) && isFinite(ref.result.yes) && isFinite(ref.result.no)) {
        ref.result = {
          yes: Math.max(0, Math.round(ref.result.yes)),
          no: Math.max(0, Math.round(ref.result.no))
        };
        if (!ref.countedAt) ref.countedAt = Date.now();
        /* The ideology breakdown as counted, so later ideology
           edits do not rewrite a counted result. Older counted
           referendums have none and derive it once from the
           votes and islanders that remain. */
        if (Array.isArray(ref.ideologyBreakdown)) {
          ref.ideologyBreakdown = ref.ideologyBreakdown.filter(function (row) {
            return isRecord(row) && normaliseIdeology(row.ideology) !== null &&
              isFinite(row.yes) && isFinite(row.no);
          }).map(function (row) {
            return {
              ideology: normaliseIdeology(row.ideology),
              stance: row.stance === 'yes' || row.stance === 'no' ? row.stance : 'maybe',
              yes: Math.max(0, Math.round(row.yes)),
              no: Math.max(0, Math.round(row.no))
            };
          });
          if (ref.ideologyBreakdown.length === 0) delete ref.ideologyBreakdown;
        } else {
          ref.ideologyBreakdown = referendumIdeologyBreakdown(ref);
          if (ref.ideologyBreakdown.length === 0) delete ref.ideologyBreakdown;
        }
        /* The party breakdown as counted, with each party identity
           and voter assignment snapshotted. Older counted
           referendums have none, so derive it once from the parties
           and votes that remain; after that, renaming, recolouring,
           deleting a party or moving members cannot rewrite it. */
        /* The ballots as counted, snapshotted by voter id. The
           live votes map loses a resident when they are deleted,
           but the counted result and History leader vote stay as
           recorded. Older counted referendums derive the snapshot
           once from the votes and recorded party assignments that
           remain, without inventing ballots already gone. */
        var countedVotes = {};
        if (isRecord(ref.countedVotes)) {
          Object.keys(ref.countedVotes).forEach(function (voterId) {
            if (ref.countedVotes[voterId] === 'yes' ||
                ref.countedVotes[voterId] === 'no') {
              countedVotes[voterId] = ref.countedVotes[voterId];
            }
          });
        }
        (Array.isArray(ref.partyBreakdown) ? ref.partyBreakdown : [])
          .forEach(function (row) {
            ((row && row.voterIds) || []).forEach(function (voterId) {
              if (!countedVotes[voterId] &&
                  (ref.votes[voterId] === 'yes' ||
                   ref.votes[voterId] === 'no')) {
                countedVotes[voterId] = ref.votes[voterId];
              }
            });
          });
        Object.keys(ref.votes).forEach(function (voterId) {
          if (!countedVotes[voterId]) countedVotes[voterId] = ref.votes[voterId];
        });
        ref.countedVotes = countedVotes;
        ref.partyBreakdown = normaliseReferendumPartyBreakdown(ref);
      } else {
        ref.result = null;
        ref.countedAt = null;
        delete ref.ideologyBreakdown;
        delete ref.partyBreakdown;
        delete ref.countedVotes;
      }
      if (!ref.result && ref.voteMode === 'manual' &&
          !ref.electorateSnapshot) {
        delete ref.electorateSnapshot;
      } else {
        normaliseElectorateSnapshot(ref,
          ref.result ? ref.result.yes + ref.result.no
            : Object.keys(ref.votes || {}).length,
          ref.countedAt);
      }
    });

    /* MNN polling history: snapshot records saved when a poll is
       conducted, so sentiment can be shown over time even after
       the polled item, a party or a resident is deleted or
       renamed. Older saves have no list and gain an empty one.
       Records are cleaned field by field but never pruned for
       naming an item that no longer exists. */
    ensureArray(state, 'polls', 'Polling history');
    function pollNumber(value) {
      var number = Number(value);
      return isFinite(number) && number > 0 ? number : 0;
    }
    function pollText(value) {
      return typeof value === 'string' ? value : '';
    }
    function cleanPollShareRows(rows) {
      if (!Array.isArray(rows)) return [];
      return rows.filter(isRecord).map(function (row) {
        var clean = {
          partyKey: pollText(row.partyKey),
          partyId: pollText(row.partyId),
          partyName: pollText(row.partyName) || 'Independent',
          candidateId: pollText(row.candidateId),
          candidateName: pollText(row.candidateName),
          isIndependent: row.isIndependent === true,
          colour: validColour(row.colour) ? row.colour : DEFAULT_PARTY_COLOURS[0],
          logoId: Number.isInteger(row.logoId) && row.logoId >= 0 &&
            row.logoId < PARTY_LOGO_COUNT ? row.logoId : null,
          firstPrefs: pollNumber(row.firstPrefs),
          share: pollNumber(row.share)
        };
        if (row.votes !== undefined) clean.votes = pollNumber(row.votes);
        if (typeof row.independentIdentityAuto === 'boolean') {
          clean.independentIdentityAuto = row.independentIdentityAuto;
        }
        return clean;
      });
    }
    function cleanPollPreferenceFlow(matrix) {
      if (!isRecord(matrix)) return {};
      var clean = {};
      Object.keys(matrix).slice(0, 40).forEach(function (fromKey) {
        if (!isRecord(matrix[fromKey])) return;
        var row = {};
        Object.keys(matrix[fromKey]).slice(0, 40).forEach(function (toKey) {
          var count = pollNumber(matrix[fromKey][toKey]);
          if (count > 0 && toKey !== fromKey) row[toKey] = count;
        });
        if (Object.keys(row).length) clean[fromKey] = row;
      });
      return clean;
    }
    function cleanPollHypotheticalTcp(pairs) {
      if (!Array.isArray(pairs)) return [];
      return pairs.filter(isRecord).map(function (pair) {
        var rows = cleanPollShareRows(pair.rows);
        if (rows.length !== 2) return null;
        return {
          rows: rows,
          exhausted: pollNumber(pair.exhausted),
          informal: pollNumber(pair.informal),
          total: pollNumber(pair.total)
        };
      }).filter(function (pair) { return !!pair; }).slice(0, 12);
    }
    var pollIds = Object.create(null);
    var droppedPolls = 0;
    state.polls = state.polls.filter(function (poll) {
      if (!isRecord(poll)) { droppedPolls++; return false; }
      if (poll.kind !== 'office' && poll.kind !== 'cabinet' &&
          poll.kind !== 'government' && poll.kind !== 'referendum') {
        droppedPolls++;
        return false;
      }
      return true;
    });
    if (droppedPolls > 0) normaliseWarnings.push(droppedWarning(droppedPolls, 'saved poll', 'saved polls'));
    state.polls.forEach(function (poll) {
      /* A saved government seat poll becomes a President and
         government snapshot: its party shares and outcome text
         are kept exactly as recorded, and the per-seat detail
         goes with the seat system. It still renders in polling
         history beside newer cabinet polls of the same election. */
      if (poll.kind === 'government') {
        poll.kind = 'cabinet';
        poll.convertedFromSeats = true;
      } else {
        poll.convertedFromSeats = poll.convertedFromSeats === true;
      }
      delete poll.seats;
      delete poll.totalSeats;
      setUniqueId(poll, 'poll', pollIds);
      if (typeof poll.conductedAt !== 'number' || !isFinite(poll.conductedAt) || poll.conductedAt <= 0) {
        poll.conductedAt = state.createdAt;
      }
      poll.itemId = pollText(poll.itemId);
      poll.itemName = pollText(poll.itemName) || 'Untitled vote';
      poll.percent = Math.max(POLL_MIN_PERCENT, Math.min(POLL_MAX_PERCENT,
        pollNumber(poll.percent) || POLL_DEFAULT_PERCENT));
      poll.sampleSize = pollNumber(poll.sampleSize);
      poll.electorateSize = pollNumber(poll.electorateSize);
      poll.manual = poll.manual === true;
      poll.outcomeText = pollText(poll.outcomeText);
      poll.projectedWinnerId = pollText(poll.projectedWinnerId) || null;
      poll.projectedWinnerName = pollText(poll.projectedWinnerName);
      poll.projectedWinnerPartyName = pollText(poll.projectedWinnerPartyName);
      poll.candidates = Array.isArray(poll.candidates)
        ? poll.candidates.filter(isRecord).map(function (candidate) {
          var cleanCandidate = {
            candidateId: pollText(candidate.candidateId),
            candidateName: pollText(candidate.candidateName),
            partyId: pollText(candidate.partyId),
            partyKey: pollText(candidate.partyKey),
            partyName: pollText(candidate.partyName) || 'Independent',
            isIndependent: candidate.isIndependent === true,
            colour: validColour(candidate.colour) ? candidate.colour : DEFAULT_PARTY_COLOURS[0],
            logoId: Number.isInteger(candidate.logoId) && candidate.logoId >= 0 &&
              candidate.logoId < PARTY_LOGO_COUNT ? candidate.logoId : null,
            firstPrefs: pollNumber(candidate.firstPrefs),
            share: pollNumber(candidate.share)
          };
          if (typeof candidate.independentIdentityAuto === 'boolean') {
            cleanCandidate.independentIdentityAuto =
              candidate.independentIdentityAuto;
          }
          return cleanCandidate;
        })
        : [];
      poll.partyShares = cleanPollShareRows(poll.partyShares);
      /* Two-candidate-preferred shares recorded from the sampled
         count. Polls saved before this was recorded have none,
         and stay honestly empty rather than being reconstructed
         from first preferences. */
      poll.tcpShares = cleanPollShareRows(poll.tcpShares);
      /* Hypothetical pairings are recorded only from the sampled
         ballots of polls conducted after this was added. Older
         polls stay empty: pairings are never reconstructed from
         first-preference or final-two shares. */
      poll.hypotheticalTcp = cleanPollHypotheticalTcp(poll.hypotheticalTcp);
      /* Inbound preference flow is recorded only from the sampled
         ballots of polls conducted after this was added. Older
         polls stay empty: next preferences are never reconstructed
         from first-preference or final-two shares. */
      poll.preferenceFlow = cleanPollPreferenceFlow(poll.preferenceFlow);
      poll.yes = pollNumber(poll.yes);
      poll.no = pollNumber(poll.no);
      poll.yesShare = pollNumber(poll.yesShare);
      poll.noShare = pollNumber(poll.noShare);
    });

    /* Migrate the old per-title retired offices onto the latest term
       of each title. The person stays retired, but the title is free
       for future elections. An office with no counted election has
       no term to retire, so its entry is dropped. */
    if (Array.isArray(state.retiredOffices)) {
      var oldRetired = state.retiredOffices;
      var migratedKeys = Object.create(null);
      state.retirements.forEach(function (entry) { migratedKeys[entry.termId] = true; });
      oldRetired.forEach(function (entry) {
        if (!isRecord(entry)) return;
        var titleKey = typeof entry.titleKey === 'string' && entry.titleKey.trim() ? entry.titleKey.trim().toLocaleLowerCase() : titleKeyOf(entry.title);
        if (!titleKey) return;
        var holder = currentHolderForTitle(titleKey);
        if (!holder) return;
        var termId = holder.termId;
        if (migratedKeys[termId]) return;
        migratedKeys[termId] = true;
        var title = typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : String((holder.election && holder.election.winnerTitle) || titleKey || 'Mayor').trim();
        state.retirements.push({
          termId: termId,
          title: title,
          titleKey: titleKey,
          holderId: holder.winnerId || '',
          holderName: holder.winnerName || '',
          retiredAt: typeof entry.retiredAt === 'number' && isFinite(entry.retiredAt) && entry.retiredAt > 0 ? entry.retiredAt : Date.now()
        });
      });
      delete state.retiredOffices;
    }

    /* Migrate the short-lived per-office notes onto the latest term of
       each office, then drop the old field. A note is only kept when
       the office has a term to attach it to. */
    if (isRecord(state.officeNotes)) {
      var oldOfficeNotes = state.officeNotes;
      var migrationWings = buildHistoryTerms();
      Object.keys(oldOfficeNotes).forEach(function (oldKey) {
        var oldNote = oldOfficeNotes[oldKey];
        if (typeof oldNote !== 'string' || !oldNote.trim()) return;
        for (var i = 0; i < migrationWings.length; i++) {
          if (migrationWings[i].titleKey === oldKey.trim().toLocaleLowerCase()) {
            var latestTerm = migrationWings[i].terms[0];
            if (latestTerm) state.officialNotes[latestTerm.termId] = oldNote;
            break;
          }
        }
      });
      delete state.officeNotes;
    }

    /* Repair appointments made through a renamed office's display
       title by an older build: they were stored under the display
       title as a duplicate office instead of filling the renamed
       vacant office. Map them, and their transfers and retirements,
       back to the original title identity. A separate election using
       the display title as its own winner title is left alone. */
    Object.keys(state.officeRenames || {}).forEach(function (originalKey) {
      var displayTitle = state.officeRenames[originalKey];
      var displayKey = displayTitle.toLocaleLowerCase();
      if (!displayKey || displayKey === originalKey) return;
      var originalTitle = '';
      state.elections.forEach(function (election) {
        if (election.kind === 'office' && titleKeyOf(election.winnerTitle) === originalKey) {
          originalTitle = election.winnerTitle;
        }
      });
      if (!originalTitle) {
        (state.appointments || []).forEach(function (appointment) {
          if (appointment.titleKey === originalKey) originalTitle = appointment.title;
        });
      }
      if (!originalTitle) return;
      var separateOffice = state.elections.some(function (election) {
        return election.kind === 'office' && titleKeyOf(election.winnerTitle) === displayKey;
      });
      if (separateOffice) return;
      [state.appointments, state.transfers, state.retirements].forEach(function (records) {
        (records || []).forEach(function (entry) {
          if (entry.titleKey === displayKey &&
              String(entry.title || '').trim().toLocaleLowerCase() === displayKey) {
            entry.title = originalTitle;
            entry.titleKey = originalKey;
          }
        });
      });
    });

    /* Ended offices: a role ended permanently with End role. The
       office card is deleted from the Manage officials page, past
       history is not changed, and the title stays free. A title can
       only be ended once. An entry is dropped when a later counted
       election for that title rebuilds the office. */
    ensureArray(state, 'endedOffices', 'Ended offices');
    var endedOfficeKeys = Object.create(null);
    state.endedOffices = state.endedOffices.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (endedOfficeKeys[entry.titleKey]) return false;
      endedOfficeKeys[entry.titleKey] = true;
      if (typeof entry.endedAt !== 'number' || !isFinite(entry.endedAt) || entry.endedAt <= 0) entry.endedAt = Date.now();
      if (typeof entry.lastHolderId !== 'string') entry.lastHolderId = '';
      if (typeof entry.lastHolderName !== 'string') entry.lastHolderName = '';
      if (typeof entry.lastTermId !== 'string') entry.lastTermId = '';
      /* A counted election after the ending rebuilds the office, so
         the entry is stale and can go. */
      var rebuilt = state.elections.some(function (election) {
        return election.kind === 'office' && election.countedAt && election.winnerName &&
          titleKeyOf(election.winnerTitle) === entry.titleKey &&
          election.countedAt > entry.endedAt;
      }) || (state.appointments || []).some(function (appointment) {
        return appointment.titleKey === entry.titleKey &&
          appointment.appointedAt > entry.endedAt;
      });
      return !rebuilt;
    });

    /* Government lifecycle records: transfers and appointments of
       the President and ministers, retirements from those roles,
       and early dissolutions. Each record belongs to one formed
       government, named by its election and formedAt, so a record
       left behind by a cleared, re-run or deleted government is
       dropped here instead of attaching to a later one. Older
       saves have none of these lists and simply gain empty ones. */
    ensureArray(state, 'governmentTransfers', 'Government transfers');
    ensureArray(state, 'governmentRetirements', 'Government retirements');
    ensureArray(state, 'dissolvedGovernments', 'Dissolved governments');
    var formedGovernments = Object.create(null);
    state.elections.forEach(function (election) {
      if (TLPLCore.isFormedGovernment(election)) formedGovernments[election.id] = election;
    });
    function cleanGovernmentRecord(entry, seenIds) {
      if (!isRecord(entry)) return false;
      var election = typeof entry.electionId === 'string' ? formedGovernments[entry.electionId] : null;
      if (!election) return false;
      var formedAt = TLPLCore.governmentFormedAt(election);
      if (typeof entry.formedAt === 'number' && isFinite(entry.formedAt) &&
          entry.formedAt > 0 && entry.formedAt !== formedAt) return false;
      entry.formedAt = formedAt;
      if (typeof entry.id !== 'string' || !entry.id || seenIds[entry.id]) entry.id = uid('g');
      seenIds[entry.id] = true;
      return true;
    }
    /* Legacy lifecycle records named the leader prime-minister
       and each minister a seat. They convert with the government:
       the role becomes president or portfolio, and the seat id
       becomes the portfolio id, which conversion kept stable.
       Note keys convert the same way below. */
    function migrateGovernmentRole(entry) {
      if (entry.role === 'prime-minister') entry.role = 'president';
      if (entry.role === 'seat') {
        entry.role = 'portfolio';
        if (!entry.portfolioId) entry.portfolioId = entry.seatId;
      }
      delete entry.seatId;
      if (typeof entry.termId === 'string') {
        entry.termId = entry.termId
          .replace(/^government-pm:/, 'government-president:')
          .replace(/^government-seat:/, 'government-portfolio:');
      }
    }
    function portfolioKnown(entry) {
      var election = formedGovernments[entry.electionId];
      return !!(election && election.formation &&
        (election.formation.cabinet || []).some(function (portfolio) {
          return portfolio.id === entry.portfolioId;
        }));
    }
    var govTransferIds = Object.create(null);
    state.governmentTransfers = state.governmentTransfers.filter(function (entry) {
      if (!cleanGovernmentRecord(entry, govTransferIds)) return false;
      migrateGovernmentRole(entry);
      if (entry.role !== 'president' && entry.role !== 'portfolio') return false;
      if (entry.role === 'portfolio') {
        if (!portfolioKnown(entry)) return false;
      } else {
        entry.portfolioId = null;
      }
      if (typeof entry.fromId !== 'string') entry.fromId = '';
      if (typeof entry.fromName !== 'string') entry.fromName = '';
      if (typeof entry.toId !== 'string' || !entry.toId) return false;
      if (typeof entry.toName !== 'string') entry.toName = '';
      if (typeof entry.partyKey !== 'string') entry.partyKey = '';
      entry.appointment = entry.appointment === true;
      if (typeof entry.transferredAt !== 'number' || !isFinite(entry.transferredAt) ||
          entry.transferredAt <= 0) return false;
      return true;
    });
    var govRetirementIds = Object.create(null);
    var govRetirementTerms = Object.create(null);
    state.governmentRetirements = state.governmentRetirements.filter(function (entry) {
      if (!cleanGovernmentRecord(entry, govRetirementIds)) return false;
      migrateGovernmentRole(entry);
      if (entry.role !== 'president' && entry.role !== 'portfolio') return false;
      if (entry.role === 'portfolio') {
        if (!portfolioKnown(entry)) return false;
      } else {
        entry.portfolioId = null;
      }
      if (typeof entry.termId !== 'string') entry.termId = '';
      if (entry.termId && govRetirementTerms[entry.termId]) return false;
      if (entry.termId) govRetirementTerms[entry.termId] = true;
      if (typeof entry.holderId !== 'string') entry.holderId = '';
      if (typeof entry.holderName !== 'string') entry.holderName = '';
      if (typeof entry.partyKey !== 'string') entry.partyKey = '';
      if (typeof entry.retiredAt !== 'number' || !isFinite(entry.retiredAt) ||
          entry.retiredAt <= 0) return false;
      return true;
    });
    var dissolvedIds = Object.create(null);
    var dissolvedElections = Object.create(null);
    state.dissolvedGovernments = state.dissolvedGovernments.filter(function (entry) {
      if (!cleanGovernmentRecord(entry, dissolvedIds)) return false;
      if (dissolvedElections[entry.electionId]) return false;
      if (typeof entry.dissolvedAt !== 'number' || !isFinite(entry.dissolvedAt) ||
          entry.dissolvedAt <= 0) return false;
      dissolvedElections[entry.electionId] = true;
      if (typeof entry.presidentId !== 'string') {
        entry.presidentId = typeof entry.primeMinisterId === 'string'
          ? entry.primeMinisterId : '';
      }
      if (typeof entry.presidentName !== 'string') {
        entry.presidentName = typeof entry.primeMinisterName === 'string'
          ? entry.primeMinisterName : '';
      }
      delete entry.primeMinisterId;
      delete entry.primeMinisterName;
      return true;
    });

    /* Prune retirements and notes whose term no longer exists (the
       election was deleted, or its result was lost when a candidate
       was removed). Otherwise orphaned records pile up in the save
       and can never be reached again. President and portfolio
       terms count as live while their government is in history.
       Legacy government note keys convert to the new term ids. */
    Object.keys(state.officialNotes).forEach(function (key) {
      var migrated = key
        .replace(/^government-pm:/, 'government-president:')
        .replace(/^government-seat:/, 'government-portfolio:');
      if (migrated !== key) {
        if (typeof state.officialNotes[migrated] !== 'string') {
          state.officialNotes[migrated] = state.officialNotes[key];
        }
        delete state.officialNotes[key];
      }
    });
    var liveTermIds = Object.create(null);
    state.elections.forEach(function (election) {
      if (election.kind === 'office' && election.countedAt && election.winnerName) liveTermIds['election:' + election.id] = true;
    });
    (state.transfers || []).forEach(function (transfer) {
      if (transfer.id) liveTermIds['transfer:' + transfer.id] = true;
    });
    (state.appointments || []).forEach(function (appointment) {
      liveTermIds['appointment:' + appointment.id] = true;
    });
    buildGovernmentHistory().forEach(function (government) {
      government.president.terms.forEach(function (term) { liveTermIds[term.termId] = true; });
      government.cabinet.forEach(function (entry) {
        entry.terms.forEach(function (term) { liveTermIds[term.termId] = true; });
      });
    });
    state.retirements = state.retirements.filter(function (entry) {
      return liveTermIds[entry.termId];
    });
    Object.keys(state.officialNotes).forEach(function (key) {
      if (!liveTermIds[key]) delete state.officialNotes[key];
    });
  }

  function formatMonthYear(ts) {
    var d = new Date(ts);
    return MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  function formatShortDate(ts) {
    var d = new Date(ts);
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* Rebuild an ended office when an election for its title is
     counted: drop the ended entry so the office reappears with the
     new winner. Called from the count finalisation paths. */
  function rebuildOfficeIfEnded(election) {
    if (!election || election.kind !== 'office') return;
    var key = titleKeyOf(election.winnerTitle);
    if (!isOfficeEnded(key)) return;
    state.endedOffices = (state.endedOffices || []).filter(function (entry) { return entry.titleKey !== key; });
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
    state.appointments = state.appointments || [];
    state.appointments.push({
      id: uid('a'), title: title, titleKey: titleKey,
      personId: person.id, personName: person.name,
      party: affiliationSnapshot(person), appointedAt: Date.now()
    });
    appointFormOpen = false;
    appointFormTitle = '';
    appointFormPersonId = '';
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
    state.transfers.push({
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
    });
    pendingEndRoleTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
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
    state.governmentTransfers.push({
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
    });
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
          renderOfficialsList();
        });
        picker.appendChild(candidateBtn);
      });
      var selected = pending.candidateId ? islanderById(pending.candidateId) : null;
      var pickerActions = document.createElement('div');
      pickerActions.className = 'transfer-confirm';
      if (selected) {
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-primary gov-transfer-confirm-btn';
        confirmBtn.textContent = (pending.type === 'appoint' ? 'Appoint ' : 'Transfer to ') + selected.name;
        confirmBtn.addEventListener('click', function () {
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
    });
    personLabel.appendChild(personSelect);
    form.appendChild(personLabel);
    var error = document.createElement('p');
    error.className = 'field-error appoint-official-error';
    error.hidden = true;
    form.appendChild(error);
    var actions = document.createElement('div');
    actions.className = 'form-actions';
    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = 'Appoint';
    saveBtn.addEventListener('click', function () {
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
              renderOfficialsList();
            });
            picker.appendChild(candidateBtn);
          });
          var selected = pendingTransferCandidateId ? islanderById(pendingTransferCandidateId) : null;
          if (selected) {
            var confirmRow = document.createElement('div');
            confirmRow.className = 'transfer-confirm';
            var confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'btn btn-primary';
            confirmBtn.textContent = 'Transfer to ' + selected.name;
            confirmBtn.addEventListener('click', function () { transferOffice(office.titleKey, selected.id); });
            var pickerCancel = document.createElement('button');
            pickerCancel.type = 'button';
            pickerCancel.className = 'btn btn-secondary';
            pickerCancel.textContent = 'Cancel';
            pickerCancel.addEventListener('click', function () {
              pendingTransferTitleKey = null;
              pendingTransferCandidateId = null;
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
        var slotLeaderId = slot && !isIndependentSlot(slot)
          ? (slot.partyLeaderId ||
            (!slot.partyId && !slot.partyDeleted ? slot.leaderId : ''))
          : '';
        scoreByCandidate[cand.id] =
          scoreCandidateForVoter(cand, voter, {
            candidateIdeology: candidateIdeology(cand, slot),
            /* Leaderless parties have no likeability effect, even
               when an explicit candidate still stands for one. */
            leaderLikeability: slotLeaderId ? slot.leaderLikeability : null,
            candidateIsLeader: !!slotLeaderId && slotLeaderId === cand.id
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
     name, colour, logo, slogan, key policy, ideology, leader
     likeability, swing and members in ranking order. The slot
     candidate follows the party leader unless the user explicitly
     chose a non-leader candidate in the election, in which case
     that person stays while the party details around them update.
     Counted elections are locked snapshots and never sync. */
  function electionIsCounted(election) {
    return !!(election && (election.countResult || election.countedAt));
  }

  function syncSlotFromManagedParty(election, slot, party, previousLeaderId) {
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
    if (typeof slot.candidateExplicit !== 'boolean') {
      slot.candidateExplicit = !!(slot.leaderId && party.leaderId &&
        slot.leaderId !== party.leaderId && slot.leaderId !== previousLeaderId);
    }
    if (previousLeaderId && slot.leaderId === previousLeaderId &&
        party.leaderId && party.leaderId !== previousLeaderId) {
      slot.candidateExplicit = false;
    }
    set('partyLeaderId', party.leaderId || '', true);
    set('name', party.name || '', false);
    set('colour', partyColour(party), false);
    set('logoId', party.logoId, false);
    set('slogan', party.slogan || '', false);
    set('policy', party.policy || '', false);
    var rankedMembers = rankedMemberIds(party.memberIds || [], party.leaderId);
    /* Ranking order alone does not shape votes, so a pure reorder
       updates the slot without reshuffling stored auto ballots.
       Only a change to who is a member does that. */
    set('memberIds', rankedMembers, !sameMemberSet(slot.memberIds, rankedMembers));
    set('swing', party.swing || {}, true);
    set('ideology', normaliseIdeology(party.ideology), true);
    var likeability = normaliseLikeability(party.leaderLikeability);
    set('leaderLikeability', likeability === null ? 0 : likeability, true);
    if (slot.partyDeleted) { slot.partyDeleted = false; slot.deletedPartyId = ''; result.changed = true; }
    if (slot.isDraft) { slot.isDraft = false; result.changed = true; }
    if (slot.isIndependent) { slot.isIndependent = false; result.changed = true; }
    if (typeof slot.independentIdentityAuto === 'boolean') {
      clearIndependentIdentity(slot);
      result.changed = true;
    }
    if (!slot.candidateExplicit && party.leaderId &&
        slot.leaderId !== party.leaderId) {
      var duplicate = election.parties.some(function (other) {
        return other !== slot && other.leaderId === party.leaderId;
      });
      if (!duplicate) {
        result.candidateFrom = slot.leaderId || '';
        result.candidateTo = party.leaderId;
        slot.leaderId = party.leaderId;
        result.changed = true;
        result.voteChanged = true;
      }
    }
    if (slot.candidateExplicit && slot.leaderId === party.leaderId) {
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
      var previousLeaderId = previousLeaders && previousLeaders[party.id];
      var synced = syncSlotFromManagedParty(election, slot, party, previousLeaderId);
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

  /* Tracked policy for an ended government or office term, for
     History. Current terms keep their tracker on the results
     page only, so History does not duplicate it early. The
     snapshot and status belong to the election, so they survive
     party edits, party deletion and save/load, and the status
     can be corrected from History. */
  function buildHistoryPolicy(electionId, context) {
    if (!electionId) return null;
    var election = electionById(electionId);
    if (!election) return null;
    return buildPolicyTracker(election,
      { history: true, context: context });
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
      if (!government.isCurrent) {
        var govPolicy = buildHistoryPolicy(government.electionId,
          governmentEndOutcome(government) === 'lost'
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
          policyTitle.textContent = 'Tracked policy';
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
        if (term.endReason && term.endReason !== 'transferred') {
          var termPolicy = buildHistoryPolicy(term.electionId,
            term.endReason === 'retired'
              ? 'This term ended when ' + term.winnerName +
                ' retired on ' + formatShortDate(term.endAt) + '.'
              : 'This term ended on ' + formatShortDate(term.endAt) +
                (term.replacedBy ? ', replaced by ' + term.replacedBy : '') +
                '.');
          if (termPolicy) card.appendChild(termPolicy);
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

  /* Ballot insights: add a line here for each new factual reaction.
     The results page shows six insights, picked from a pool built
     from the real count: candidate finishes, first preferences, and
     ballots that transferred to the winner. The finalists always
     appear; transfer insights are prioritized in the remaining slots.
     To add a new reaction, add a small function to REACTION_LINES
     below, then use it where the pool is built in renderResultsPage
     (search for REACTION_LINES). Each function takes the people and
     numbers it needs and returns one plain sentence. Keep it factual
     and grounded in the count: no made-up quotes, and no emojis. */
  var REACTION_LINES = {
    /* The winner, e.g. "Melinda takes the win with 14 of 25 votes." */
    won: function (cand, votes, formal) {
      return cand.name + ' takes the win with ' + votes + ' of ' + formal + ' votes.';
    },
    /* The runner-up, e.g. "Josef finished second, 11 votes to Melinda's 14." */
    second: function (cand, votes, winName, winVotes) {
      return cand.name + ' finished second, ' + votes + ' votes to ' + winName + (winVotes ? "'s " + winVotes : '') + '.';
    },
    /* A candidate eliminated in a round, e.g. "Kaos was eliminated in round 1 with 4 votes." */
    eliminated: function (cand, round, votes) {
      return cand.name + ' was eliminated in round ' + round + ' with ' + votes + ' votes.';
    },
    /* A resident whose first preference won, e.g. "Wanda backed Melinda from the start." */
    backedWinner: function (voter, pick) {
      return voter.name + ' backed ' + pick.name + ' from the start.';
    },
    /* A resident whose first preference did not win, e.g. "Larry voted for Josef first." */
    votedFirst: function (voter, pick) {
      return voter.name + ' voted for ' + pick.name + ' first.';
    },
    transferred: function (voter, firstPick, winner, runner) {
      return 'After ranking ' + firstPick.name + ' first, ' + voter.name + "'s ballot transferred to " + winner.name + ' ahead of ' + runner.name + '.';
    }
  };

  var resultsTie = null;

  function escapeShareText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character];
    });
  }

  /* Share text always wraps in full. Key information such as
     slogans, policies, names and portfolios is never cut off
     with an ellipsis; layouts grow to fit the wrapped lines,
     and a single very long word is broken across lines. */
  function wrapShareText(value, maxChars) {
    var limit = Math.max(4, maxChars || 40);
    var words = String(value || '').trim().split(/\s+/).filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      while (word.length > limit) {
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, limit));
        word = word.slice(limit);
      }
      var next = line ? line + ' ' + word : word;
      if (next.length > limit && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    if (!lines.length) lines.push('');
    return lines;
  }

  function shareLineHeight(fontSize) {
    return Math.round(fontSize * 1.18);
  }

  function shareSvgTextLines(lines, x, y, fontSize, fill, weight, anchor) {
    var tspans = lines.map(function (line, index) {
      return '<tspan x="' + x + '" dy="' + (index ? shareLineHeight(fontSize) : 0) + '">' + escapeShareText(line) + '</tspan>';
    }).join('');
    return '<text x="' + x + '" y="' + y + '" fill="' + fill + '" font-family="Arial, Helvetica, sans-serif" font-size="' + fontSize + '" font-weight="' + weight + '" text-anchor="' + (anchor || 'start') + '">' + tspans + '</text>';
  }

  function shareSvgText(value, x, y, fontSize, fill, weight, maxChars, maxLines, anchor) {
    return shareSvgTextLines(wrapShareText(value, maxChars), x, y, fontSize, fill, weight, anchor);
  }

  function shareSvgAsset(svg, x, y, width, height) {
    svg.setAttribute('x', String(x));
    svg.setAttribute('y', String(y));
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    return new XMLSerializer().serializeToString(svg);
  }

  /* Share images sit on a white card, so bars, stripes and party
     text use the chart-safe colour for white. Party logos keep
     the exact colour, as their emblem carries contrasting ink. */
  function shareSafeColour(colour) {
    return chartSafeColour(
      /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_PARTY_COLOURS[0],
      CHART_CARD_LIGHT, 4.5);
  }

  /* The MNN reporter for a counted result. The reporter is chosen
     once, when the result is first shown or shared, then stored on
     the result record (reporterId, reporterName and the countedAt
     it belongs to), so reopening, rerendering, save and load, and
     sharing always show the same Mii. Editing parties or residents
     afterwards cannot change the byline, and a recount (a new
     countedAt) picks afresh. Older counted results with no stored
     reporter settle on one the first time they are shown. The
     choice itself is deterministic: eligible islanders (not a
     candidate, and not in a party where possible) sorted by id,
     picked by a hash of the item id, so islander order in the save
     does not matter either. */
  function reporterForResult(item, candidateIds) {
    if (!item || !item.countedAt) return null;
    if (item.reporterName && item.reporterCountedAt === item.countedAt) {
      return {
        id: item.reporterId || '',
        name: item.reporterName,
        person: item.reporterId ? islanderById(item.reporterId) : null
      };
    }
    var candidates = candidateIds || [];
    var partyAffiliates = Object.create(null);
    (item.parties || []).concat(state.parties || []).forEach(function (party) {
      if (party.leaderId) partyAffiliates[party.leaderId] = true;
      (party.memberIds || []).forEach(function (id) {
        partyAffiliates[id] = true;
      });
    });
    var byIdOrder = function (a, b) {
      return String(a.id).localeCompare(String(b.id));
    };
    var pool = state.islanders.filter(function (islander) {
      return candidates.indexOf(islander.id) === -1 &&
        !partyAffiliates[islander.id];
    }).sort(byIdOrder);
    if (!pool.length) {
      pool = state.islanders.filter(function (islander) {
        return candidates.indexOf(islander.id) === -1;
      }).sort(byIdOrder);
    }
    if (!pool.length) pool = state.islanders.slice().sort(byIdOrder);
    if (!pool.length) return null;
    var seed = String(item.id || item.name || item.question || 'result');
    var hash = 0;
    for (var i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    var chosen = pool[hash % pool.length];
    item.reporterId = chosen.id;
    item.reporterName = displayName(chosen);
    item.reporterCountedAt = item.countedAt;
    save();
    return { id: chosen.id, name: item.reporterName, person: chosen };
  }

  function reporterForElection(election) {
    return reporterForResult(election, getCandidateIds(election));
  }

  /* A "Reported by" byline element, or null when there is no
     reporter (no islanders). The name is the stored snapshot, so
     it survives the reporter being renamed or removed. */
  function reporterByline(item, candidateIds) {
    var reporter = candidateIds
      ? reporterForResult(item, candidateIds)
      : reporterForElection(item);
    if (!reporter) return null;
    var byline = document.createElement('div');
    byline.className = 'mnn-reporter';
    if (reporter.person) {
      byline.appendChild(createTemplateAvatar(reporter.person, 'small'));
    }
    var text = document.createElement('span');
    text.textContent = 'Reported by ' + reporter.name;
    byline.appendChild(text);
    return byline;
  }

  /* Cabinet share image: the ministry is the point, so every
     portfolio and minister is listed in two columns and the
     image grows with the cabinet instead of dropping anyone.
     Before formation it says President-elect and cabinet to be
     announced; a converted government lists its ministry with
     no invented vote figures. */
  function cabinetShareInfoLines(election) {
    var snapshots = election && election.formation
      ? (election.formation.governingParties || [])
      : [presidentSlotOf(election) || {}];
    var lines = [];
    snapshots.forEach(function (snapshot) {
      var party = partyInfoWithFallback(snapshot, election);
      if (party.isIndependent || (!party.slogan && !party.policy)) return;
      var partyName = party.name ||
        slotPartyDisplayName(presidentSlotOf(election), election.winnerName);
      if (party.slogan) lines.push(partyName + ': "' + party.slogan + '"');
      if (party.policy) lines.push('Key policy: ' + party.policy);
    });
    var tracker = policyTrackerState(election);
    if (tracker && tracker.recorded) {
      lines.push('Policy status: ' + policyStatusLabel(tracker.status));
    }
    return lines;
  }

  function cabinetShareEntries(election) {
    var formation = election.formation || null;
    if (!formation) return [];
    var record = governmentRecordFor(election);
    return (formation.cabinet || []).map(function (entry) {
      var current = null;
      if (record) {
        record.cabinet.forEach(function (cabinetEntry) {
          if (cabinetEntry.portfolioId === entry.id) current = cabinetEntry;
        });
      }
      var holder = current ? current.holder : null;
      var displayHolder = holder || (record && record.endReason && current ? current.lastHolder : null);
      var ministerName = displayHolder ? displayHolder.holderName : 'Vacant';
      var partyName = displayHolder
        ? partyDisplayName(displayHolder.party, displayHolder.holderName)
        : '';
      return {
        title: entry.title,
        ministerLine: ministerName + (partyName ? ' · ' + partyName : ''),
        colour: shareSafeColour(displayHolder ? partyColour(displayHolder.party) : entry.colour),
        titleLines: wrapShareText(entry.title, 50),
        ministerLines: wrapShareText(
          ministerName + (partyName ? ' · ' + partyName : ''), 44)
      };
    });
  }

  /* Cabinet share layout is measured from the wrapped text, so
     the image is exactly as tall as its content: full slogan
     and policy lines, every portfolio, then the footer, with
     no blank bottom half. */
  function cabinetShareModel(election) {
    var formation = election.formation || null;
    var record = formation ? governmentRecordFor(election) : null;
    var presidentName = formation
      ? (formation.presidentName || election.winnerName || leaderTitleOf(election) + ' to be appointed')
      : (election.winnerName || leaderElectLabel(election));
    var presidentParty = null;
    if (formation) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) presidentParty = party;
      });
    } else {
      var slot = presidentSlotOf(election);
      presidentParty = slot ? {
        name: slotPartyDisplayName(slot, presidentName),
        colour: partyColour(slot), logoId: slot.logoId,
        isIndependent: isIndependentSlot(slot)
      } : null;
    }
    var presidentPartyName = presidentParty
      ? partyDisplayName(presidentParty, presidentName)
      : independentDisplayName(presidentName);
    var governingNames = record ? governingPartyNames(record) : [];
    var headline = formation
      ? joinNames(governingNames) + (governingNames.length > 1 ? ' form government' : ' forms government')
      : presidentName + ' elected ' + (election.winnerTitle || 'President');
    var headlineLines = wrapShareText(headline, 42);
    var presidentLines = wrapShareText(
      (election.winnerTitle || 'President') + ': ' + presidentName +
      ' (' + presidentPartyName + ')', 80);
    var infoBlocks = cabinetShareInfoLines(election).map(function (line) {
      return wrapShareText(line, 96);
    });
    var result = election.countResult;
    var cabinetSwingLine = swingSummaryLine(electoralSwingFor(election));
    var resultText = result && result.formal
      ? result.formal + ' formal votes in ' + election.name +
        ' · ' + (result.formal + (Number(result.informal) || 0)) + ' of ' +
        electorateSizeFor(election,
          result.formal + (Number(result.informal) || 0)) + ' ballots cast' +
        (cabinetSwingLine ? '. ' + cabinetSwingLine : '')
      : election.convertedFromSeats
        ? 'Converted from the seat results of ' + election.name +
          '. The seat winners became the cabinet, with portfolios named ' +
          'from their seats, so the government carried on without a new vote.'
        : '';
    var resultLines = resultText ? wrapShareText(resultText, 96) : [];
    var y = 282;
    var headlineY = y;
    y += headlineLines.length * shareLineHeight(36) + 18;
    var presidentY = y;
    y += presidentLines.length * shareLineHeight(20) + 12;
    var infoYs = infoBlocks.map(function (lines) {
      var blockY = y;
      y += lines.length * shareLineHeight(17) + 8;
      return blockY;
    });
    var resultY = resultLines.length ? y : 0;
    if (resultLines.length) y += resultLines.length * shareLineHeight(17) + 8;
    var ministryTitleY = y + 28;
    var entries = cabinetShareEntries(election);
    var rowHeights = [];
    for (var i = 0; i < entries.length; i += 2) {
      var pair = entries.slice(i, i + 2);
      rowHeights.push(Math.max.apply(null, pair.map(function (entry) {
        return 30 + entry.titleLines.length * shareLineHeight(17) +
          entry.ministerLines.length * shareLineHeight(20);
      })));
    }
    var ministryTop = ministryTitleY + 24;
    var ministryBottom = formation
      ? ministryTop + rowHeights.reduce(function (sum, h) { return sum + h; }, 0)
      : ministryTitleY + 64;
    var footerY = ministryBottom + 52;
    return {
      formation: formation, record: record,
      presidentName: presidentName, presidentParty: presidentParty,
      headlineLines: headlineLines, headlineY: headlineY,
      presidentLines: presidentLines, presidentY: presidentY,
      infoBlocks: infoBlocks, infoYs: infoYs,
      resultLines: resultLines, resultY: resultY,
      ministryTitleY: ministryTitleY, ministryTop: ministryTop,
      entries: entries, rowHeights: rowHeights,
      footerY: footerY, height: footerY + 72
    };
  }

  function cabinetShareHeight(election) {
    return cabinetShareModel(election).height;
  }

  function createCabinetShareSvg(election) {
    var model = cabinetShareModel(election);
    var height = model.height;
    var formation = model.formation;
    var presidentParty = model.presidentParty;
    var presidentColour = shareSafeColour(presidentParty ? partyColour(presidentParty) : '');
    var counted = election.countedAt ? new Date(election.countedAt) : new Date();
    var dateLabel = counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    var islandLabel = state.islandName || 'Your island';
    var islandLines = wrapShareText(islandLabel, 22);
    var reporter = reporterForElection(election);
    var reporterLines = reporter
      ? wrapShareText('Reported by ' + reporter.name + ', MNN', 52) : [];
    var footerIslandLines = wrapShareText('Mii News Network · ' + islandLabel, 52);
    var presidentLogo = presidentParty && !presidentParty.isIndependent
      ? shareSvgAsset(createPartyLogo(partyColour(presidentParty), presidentParty.logoId), 88, 215, 72, 72) : '';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1070, 20, 86, 58);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="share-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8eef8"/><stop offset="1" stop-color="#f8fafc"/></linearGradient></defs>',
      '<rect width="1200" height="' + height + '" fill="url(#share-bg)"/>',
      '<rect width="1200" height="102" fill="#1565c0"/>',
      shareSvgText('Mii News', 58, 64, 40, '#ffffff', 800, 18),
      '<rect x="260" y="34" width="74" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 297, 57, 18, '#ffffff', 800, 6, 1, 'middle'),
      shareSvgTextLines(islandLines, 1045,
        islandLines.length > 1 ? 42 : 58, 19, '#ffffff', 700, 'end'),
      islandFlag,
      '<rect y="102" width="1200" height="44" fill="#c62828"/>',
      shareSvgText('OFFICIAL ELECTION RESULT', 58, 131, 16, '#ffffff', 800, 28),
      shareSvgText(dateLabel, 1140, 131, 16, '#ffffff', 700, 24, 1, 'end'),
      '<rect x="52" y="174" width="1096" height="' + (height - 220) + '" rx="24" fill="#ffffff"/>',
      '<rect x="52" y="174" width="10" height="' + (height - 220) + '" rx="5" fill="' + presidentColour + '"/>',
      presidentLogo,
      shareSvgText(formation ? 'NEW GOVERNMENT' : 'PRESIDENT-ELECT', 180, 236, 15, presidentColour, 800, 24),
      shareSvgTextLines(model.headlineLines, 180, model.headlineY, 36, '#142033', 800),
      shareSvgTextLines(model.presidentLines, 180, model.presidentY, 20, '#536174', 600)
    ];
    model.infoBlocks.forEach(function (lines, index) {
      parts.push(shareSvgTextLines(lines, 180, model.infoYs[index], 17, '#536174', 600));
    });
    if (model.resultLines.length) {
      parts.push(shareSvgTextLines(model.resultLines, 180, model.resultY, 17, '#536174', 600));
    }
    parts.push(shareSvgText('THE NEW MINISTRY', 88, model.ministryTitleY, 16, presidentColour, 800, 24));
    if (!formation) {
      parts.push(shareSvgText('Cabinet to be announced', 88, model.ministryTitleY + 52, 24, '#142033', 700, 40));
    } else {
      var rowY = model.ministryTop;
      model.entries.forEach(function (entry, index) {
        var column = index % 2;
        var row = Math.floor(index / 2);
        var x = 88 + column * 540;
        var y = model.ministryTop + model.rowHeights.slice(0, row)
          .reduce(function (sum, h) { return sum + h; }, 0);
        parts.push('<rect x="' + x + '" y="' + y + '" width="8" height="' +
          (model.rowHeights[row] - 18) + '" rx="4" fill="' + entry.colour + '"/>');
        parts.push(shareSvgTextLines(entry.titleLines, x + 24, y + 24, 17, entry.colour, 800));
        parts.push(shareSvgTextLines(entry.ministerLines, x + 24,
          y + 24 + entry.titleLines.length * shareLineHeight(17) + 10,
          20, '#142033', 700));
      });
    }
    if (reporter) {
      parts.push(shareSvgTextLines(reporterLines, 88, model.footerY, 16, '#536174', 600));
    }
    parts.push(shareSvgTextLines(footerIslandLines, 1140, model.footerY, 16, '#536174', 600, 'end'));
    parts.push('</svg>');
    return parts.join('');
  }

  function mnnShareModel(election) {
    var result = election && election.countResult;
    if (!result || !result.winner) throw new Error('Election results are not available.');
    result = resultWithTcp(result, electionBallots(election),
      getCandidateIds(election));
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || 'Winner');
    var winnerParty = election.parties.filter(function (party) { return party.leaderId === result.winner; })[0] || null;
    var resultRounds = Array.isArray(result.rounds) ? result.rounds : [];
    var firstCounts = resultRounds[0] && resultRounds[0].counts ? resultRounds[0].counts : {};
    var totalVotes = Number(result.formal) || 0;
    var ranked = getCandidateIds(election).map(function (id) {
      var person = islanderById(id);
      var name = person ? person.name
        : (recordedCandidateName(election, id) || 'Candidate');
      return { id: id, name: name, nameLines: wrapShareText(name, 62),
        votes: Number(firstCounts[id]) || 0,
        party: election.parties.filter(function (slot) { return slot.leaderId === id; })[0] || null };
    }).sort(function (a, b) { return b.votes - a.votes; }).slice(0, 3);
    var islandLabel = state.islandName || 'Your island';
    var winnerTitle = election.winnerTitle || 'Mayor';
    var reporter = reporterForElection(election);
    var winnerLines = wrapShareText(winnerName, 28);
    var electedLines = wrapShareText(
      'Elected ' + (winnerTitle ? 'as ' + winnerTitle : '') + ' of ' + islandLabel, 56);
    var shareTracker = policyTrackerState(election);
    var partyLines = wrapShareText(slotPartyDisplayName(winnerParty, winnerName) +
      (shareTracker && shareTracker.recorded
        ? ' · Policy: ' + policyStatusLabel(shareTracker.status) : ''), 56);
    var reporterLines = reporter
      ? wrapShareText('MNN REPORTER · ' + reporter.name, 58) : [];
    var y = 282;
    var winnerY = y;
    y += winnerLines.length * shareLineHeight(38) + 14;
    var electedY = y;
    y += electedLines.length * shareLineHeight(19) + 8;
    var partyY = y;
    y += partyLines.length * shareLineHeight(18) + 14;
    var reporterY = reporter ? y + 6 : 0;
    if (reporter) y += reporterLines.length * shareLineHeight(14) + 16;
    var leadersTitleY = Math.max(436, y + 18);
    var rowY = leadersTitleY + 30;
    ranked.forEach(function (candidate) {
      candidate.y = rowY;
      rowY += candidate.nameLines.length * shareLineHeight(17) + 42;
    });
    var leftBottom = rowY;
    var finalists = result.tcp && Array.isArray(result.tcp.candidates) ? result.tcp.candidates : [];
    var tcp = null;
    if (finalists.length === 2) {
      var tcpA = finalists[0] === result.winner ? finalists[0] : finalists[1];
      var tcpB = tcpA === finalists[0] ? finalists[1] : finalists[0];
      var personA = islanderById(tcpA);
      var personB = islanderById(tcpB);
      tcp = {
        a: tcpA, b: tcpB,
        votesA: Number(result.tcp.counts[tcpA]) || 0,
        votesB: Number(result.tcp.counts[tcpB]) || 0,
        nameALines: wrapShareText(personA ? personA.name
          : (recordedCandidateName(election, tcpA) || 'Winner'), 34),
        nameBLines: wrapShareText(personB ? personB.name
          : (recordedCandidateName(election, tcpB) || 'Runner-up'), 34),
        partyA: election.parties.filter(function (party) { return party.leaderId === tcpA; })[0],
        partyB: election.parties.filter(function (party) { return party.leaderId === tcpB; })[0]
      };
      tcp.total = tcp.votesA + tcp.votesB;
      tcp.shareA = tcp.total ? tcp.votesA / tcp.total * 100 : 50;
      tcp.namesHeight = Math.max(tcp.nameALines.length, tcp.nameBLines.length) *
        shareLineHeight(12);
    }
    var snapshotBottom = tcp ? 548 + tcp.namesHeight + 62 : 520;
    var swingLine = swingSummaryLine(electoralSwingFor(election));
    var swingLines = swingLine ? wrapShareText(swingLine, 88) : [];
    var swingY = Math.max(leftBottom, snapshotBottom) + 28;
    var footerY = swingY + swingLines.length * shareLineHeight(15) + 36;
    return {
      result: result, winnerName: winnerName, winnerParty: winnerParty,
      winnerColour: shareSafeColour(partyColour(winnerParty)),
      resultRounds: resultRounds, totalVotes: totalVotes, ranked: ranked,
      islandLabel: islandLabel, islandLines: wrapShareText(islandLabel, 22),
      reporter: reporter, winnerLines: winnerLines, winnerY: winnerY,
      electedLines: electedLines, electedY: electedY,
      partyLines: partyLines, partyY: partyY,
      reporterLines: reporterLines, reporterY: reporterY,
      leadersTitleY: leadersTitleY, tcp: tcp,
      snapshotBottom: snapshotBottom, swingLines: swingLines, swingY: swingY, footerY: footerY,
      height: footerY + 68
    };
  }

  function mnnShareHeight(election) {
    return isCabinetElection(election)
      ? cabinetShareHeight(election)
      : mnnShareModel(election).height;
  }

  function mnnShareModel(election) {
    var result = election && election.countResult;
    if (!result || !result.winner) throw new Error('Election results are not available.');
    result = resultWithTcp(result, electionBallots(election),
      getCandidateIds(election));
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || 'Winner');
    var winnerParty = election.parties.filter(function (party) { return party.leaderId === result.winner; })[0] || null;
    var resultRounds = Array.isArray(result.rounds) ? result.rounds : [];
    var firstCounts = resultRounds[0] && resultRounds[0].counts ? resultRounds[0].counts : {};
    var totalVotes = Number(result.formal) || 0;
    var ranked = getCandidateIds(election).map(function (id) {
      var person = islanderById(id);
      var name = person ? person.name
        : (recordedCandidateName(election, id) || 'Candidate');
      return { id: id, name: name, nameLines: wrapShareText(name, 62),
        votes: Number(firstCounts[id]) || 0,
        party: election.parties.filter(function (slot) { return slot.leaderId === id; })[0] || null };
    }).sort(function (a, b) { return b.votes - a.votes; }).slice(0, 3);
    var islandLabel = state.islandName || 'Your island';
    var winnerTitle = election.winnerTitle || 'Mayor';
    var reporter = reporterForElection(election);
    var winnerLines = wrapShareText(winnerName, 28);
    var electedLines = wrapShareText(
      'Elected ' + (winnerTitle ? 'as ' + winnerTitle : '') + ' of ' + islandLabel, 56);
    var shareTracker = policyTrackerState(election);
    var partyLines = wrapShareText(slotPartyDisplayName(winnerParty, winnerName) +
      (shareTracker && shareTracker.recorded
        ? ' · Policy: ' + policyStatusLabel(shareTracker.status) : ''), 56);
    var reporterLines = reporter
      ? wrapShareText('MNN REPORTER · ' + reporter.name, 58) : [];
    var y = 282;
    var winnerY = y;
    y += winnerLines.length * shareLineHeight(38) + 14;
    var electedY = y;
    y += electedLines.length * shareLineHeight(19) + 8;
    var partyY = y;
    y += partyLines.length * shareLineHeight(18) + 14;
    var reporterY = reporter ? y + 6 : 0;
    if (reporter) y += reporterLines.length * shareLineHeight(14) + 16;
    var leadersTitleY = Math.max(436, y + 18);
    var rowY = leadersTitleY + 30;
    ranked.forEach(function (candidate) {
      candidate.y = rowY;
      rowY += candidate.nameLines.length * shareLineHeight(17) + 42;
    });
    var leftBottom = rowY;
    var finalists = result.tcp && Array.isArray(result.tcp.candidates) ? result.tcp.candidates : [];
    var tcp = null;
    if (finalists.length === 2) {
      var tcpA = finalists[0] === result.winner ? finalists[0] : finalists[1];
      var tcpB = tcpA === finalists[0] ? finalists[1] : finalists[0];
      var personA = islanderById(tcpA);
      var personB = islanderById(tcpB);
      tcp = {
        a: tcpA, b: tcpB,
        votesA: Number(result.tcp.counts[tcpA]) || 0,
        votesB: Number(result.tcp.counts[tcpB]) || 0,
        nameALines: wrapShareText(personA ? personA.name
          : (recordedCandidateName(election, tcpA) || 'Winner'), 34),
        nameBLines: wrapShareText(personB ? personB.name
          : (recordedCandidateName(election, tcpB) || 'Runner-up'), 34),
        partyA: election.parties.filter(function (party) { return party.leaderId === tcpA; })[0],
        partyB: election.parties.filter(function (party) { return party.leaderId === tcpB; })[0]
      };
      tcp.total = tcp.votesA + tcp.votesB;
      tcp.shareA = tcp.total ? tcp.votesA / tcp.total * 100 : 50;
      tcp.namesHeight = Math.max(tcp.nameALines.length, tcp.nameBLines.length) *
        shareLineHeight(12);
    }
    var snapshotBottom = tcp ? 548 + tcp.namesHeight + 62 : 520;
    var swingLine = swingSummaryLine(electoralSwingFor(election));
    var swingLines = swingLine ? wrapShareText(swingLine, 88) : [];
    var swingY = Math.max(leftBottom, snapshotBottom) + 28;
    var footerY = swingY + swingLines.length * shareLineHeight(15) + 36;
    return {
      result: result, winnerName: winnerName, winnerParty: winnerParty,
      winnerColour: shareSafeColour(partyColour(winnerParty)),
      resultRounds: resultRounds, totalVotes: totalVotes, ranked: ranked,
      islandLabel: islandLabel, islandLines: wrapShareText(islandLabel, 22),
      reporter: reporter, winnerLines: winnerLines, winnerY: winnerY,
      electedLines: electedLines, electedY: electedY,
      partyLines: partyLines, partyY: partyY,
      reporterLines: reporterLines, reporterY: reporterY,
      leadersTitleY: leadersTitleY, tcp: tcp,
      snapshotBottom: snapshotBottom, swingLines: swingLines, swingY: swingY, footerY: footerY,
      height: footerY + 40
    };
  }

  function mnnShareHeight(election) {
    return isCabinetElection(election)
      ? cabinetShareHeight(election)
      : mnnShareModel(election).height;
  }

  function createMnnShareSvg(election) {
    if (election && isCabinetElection(election)) {
      return createCabinetShareSvg(election);
    }
    var model = mnnShareModel(election);
    var height = model.height;
    var counted = election.countedAt ? new Date(election.countedAt) : new Date();
    var dateLabel = counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    var winnerLogo = model.winnerParty ? shareSvgAsset(createPartyLogo(partyColour(model.winnerParty), model.winnerParty.logoId), 88, 215, 72, 72) : '';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1070, 20, 86, 58);
    var tcpBarY = model.tcp ? 548 + model.tcp.namesHeight + 10 : 0;
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="share-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8eef8"/><stop offset="1" stop-color="#f8fafc"/></linearGradient>' +
        (model.tcp ? '<clipPath id="tcp-share-clip"><rect x="835" y="' + tcpBarY + '" width="250" height="14" rx="7"/></clipPath>' : '') + '</defs>',
      '<rect width="1200" height="' + height + '" fill="url(#share-bg)"/>',
      '<rect width="1200" height="102" fill="#1565c0"/>',
      shareSvgText('Mii News', 58, 64, 40, '#ffffff', 800, 18),
      '<rect x="260" y="34" width="74" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 297, 57, 18, '#ffffff', 800, 6, 1, 'middle'),
      shareSvgTextLines(model.islandLines, 1045,
        model.islandLines.length > 1 ? 42 : 58, 19, '#ffffff', 700, 'end'),
      islandFlag,
      '<rect y="102" width="1200" height="44" fill="#c62828"/>',
      shareSvgText('OFFICIAL ELECTION RESULT', 58, 131, 16, '#ffffff', 800, 28),
      shareSvgText(dateLabel, 1140, 131, 16, '#ffffff', 700, 24, 1, 'end'),
      '<rect x="52" y="174" width="1096" height="' + (height - 220) + '" rx="24" fill="#ffffff"/>',
      '<rect x="52" y="174" width="10" height="' + (height - 220) + '" rx="5" fill="' + model.winnerColour + '"/>',
      winnerLogo,
      shareSvgText('ELECTION WINNER', 180, 236, 15, model.winnerColour, 800, 24),
      shareSvgTextLines(model.winnerLines, 180, model.winnerY, 38, '#142033', 800),
      shareSvgTextLines(model.electedLines, 180, model.electedY, 19, '#536174', 600),
      shareSvgTextLines(model.partyLines, 180, model.partyY, 18, model.winnerColour, 700),
      model.reporter ? '<circle cx="98" cy="' + (model.reporterY - 6) + '" r="15" fill="' + model.winnerColour + '"/>' : '',
      model.reporter ? shareSvgText(model.reporter.name.trim().charAt(0).toUpperCase(), 98, model.reporterY, 16, inkOn(model.winnerColour), 800, 1, 1, 'middle') : '',
      model.reporter ? shareSvgTextLines(model.reporterLines, 122, model.reporterY, 14, '#536174', 700) : '',
      shareSvgText('FIRST-PREFERENCE LEADERS', 88, model.leadersTitleY, 14, '#536174', 800, 28),
      '<rect x="805" y="210" width="310" height="' + (model.snapshotBottom - 186) + '" rx="20" fill="#f3f6fb"/>',
      shareSvgText('COUNT SNAPSHOT', 835, 246, 14, '#536174', 800, 24)
    ];
    model.ranked.forEach(function (candidate) {
      var percentage = model.totalVotes ? candidate.votes / model.totalVotes * 100 : 0;
      var colour = shareSafeColour(partyColour(candidate.party));
      var barWidth = Math.max(0, Math.min(640, 640 * percentage / 100));
      var barY = candidate.y + candidate.nameLines.length * shareLineHeight(17) + 6;
      parts.push(shareSvgTextLines(candidate.nameLines, 88, candidate.y, 17, '#142033', 700));
      parts.push(shareSvgText(candidate.votes + ' · ' + percentage.toFixed(1) + '%', 760, candidate.y, 16, '#536174', 700, 18, 1, 'end'));
      parts.push('<rect x="88" y="' + barY + '" width="640" height="12" rx="6" fill="#e7edf5"/>');
      parts.push('<rect x="88" y="' + barY + '" width="' + barWidth.toFixed(1) + '" height="12" rx="6" fill="' + colour + '"/>');
    });
    [
      { y: 282, value: String(model.totalVotes), label: 'FORMAL VOTES' },
      { y: 366, value: String(getCandidateIds(election).length), label: 'CANDIDATES' },
      { y: 450, value: String(model.resultRounds.length), label: 'COUNT ROUNDS' }
    ].forEach(function (stat) {
      parts.push('<rect x="835" y="' + (stat.y - 20) + '" width="250" height="66" rx="14" fill="#ffffff"/>');
      parts.push(shareSvgText(stat.label, 855, stat.y, 12, '#68778d', 800, 20));
      parts.push(shareSvgText(stat.value, 855, stat.y + 28, 24, '#142033', 800, 12));
    });
    if (model.tcp) {
      var tcp = model.tcp;
      parts.push(shareSvgText('TWO-CANDIDATE PREFERRED', 835, 524, 12, '#68778d', 800, 30));
      parts.push(shareSvgTextLines(tcp.nameALines, 835, 548, 12, '#142033', 700));
      parts.push(shareSvgTextLines(tcp.nameBLines, 1085, 548, 12, '#142033', 700, 'end'));
      parts.push('<rect x="835" y="' + tcpBarY + '" width="250" height="14" rx="7" fill="#e7edf5"/>');
      parts.push('<g clip-path="url(#tcp-share-clip)">');
      parts.push('<rect x="835" y="' + tcpBarY + '" width="' + (250 * tcp.shareA / 100).toFixed(1) + '" height="14" fill="' + shareSafeColour(partyColour(tcp.partyA)) + '"/>');
      parts.push('<rect x="' + (835 + 250 * tcp.shareA / 100).toFixed(1) + '" y="' + tcpBarY + '" width="' + (250 * (100 - tcp.shareA) / 100).toFixed(1) + '" height="14" fill="' + shareSafeColour(partyColour(tcp.partyB)) + '"/>');
      parts.push('</g>');
      parts.push(shareSvgText(tcp.votesA + ' votes · ' + tcp.shareA.toFixed(1) + '%', 835, tcpBarY + 38, 11, '#536174', 700, 22));
      parts.push(shareSvgText(tcp.votesB + ' votes · ' + (100 - tcp.shareA).toFixed(1) + '%', 1085, tcpBarY + 38, 11, '#536174', 700, 22, 1, 'end'));
    }
    if (model.swingLines && model.swingLines.length) {
      parts.push(shareSvgTextLines(model.swingLines, 88, model.swingY, 15, '#536174', 600));
    }
    parts.push(shareSvgText('Mii News Network · The Political Dream', 600, model.footerY, 13, '#68778d', 600, 42, 1, 'middle'));
    parts.push('</svg>');
    return parts.join('');
  }

  function lineupShareModel(election) {
    var candidates = election.parties.slice(0, election.candidateCount).map(function (party, index) {
      var leader = islanderById(party.leaderId);
      var name = leader ? leader.name
        : (party.candidateName || 'Candidate');
      var partyName = slotPartyDisplayName(party, leader ? leader.name : name);
      return {
        number: index + 1, name: name, partyName: partyName,
        nameLines: wrapShareText(name, 26),
        partyLines: wrapShareText(partyName, 34),
        colour: partyColour(party),
        safeColour: shareSafeColour(partyColour(party)),
        logoId: party.logoId
      };
    });
    var nameLines = wrapShareText(election.name, 52);
    var metaLines = wrapShareText(
      (election.winnerTitle || 'Mayor') + ' · ' + candidates.length + ' candidates', 44);
    var islandLines = wrapShareText(state.islandName || 'Your island', 30);
    var headerHeight = Math.max(
      nameLines.length * shareLineHeight(22),
      metaLines.length * shareLineHeight(15)) + 24;
    var cardTop = 176 + headerHeight + 28;
    var rowHeights = [];
    for (var i = 0; i < candidates.length; i += 2) {
      rowHeights.push(Math.max.apply(null, candidates.slice(i, i + 2).map(function (candidate) {
        return 82 + candidate.nameLines.length * shareLineHeight(27) +
          candidate.partyLines.length * shareLineHeight(17);
      })));
    }
    var cardsBottom = cardTop + rowHeights.reduce(function (sum, h) { return sum + h; }, 0) +
      Math.max(0, rowHeights.length - 1) * 18;
    return {
      candidates: candidates, nameLines: nameLines, metaLines: metaLines,
      islandLines: islandLines, headerHeight: headerHeight, cardTop: cardTop,
      rowHeights: rowHeights, height: cardsBottom + 82
    };
  }

  function lineupShareHeight(election) {
    return lineupShareModel(election).height;
  }

  function createLineupShareSvg(election) {
    if (!election || isConvertedCountedElection(election) ||
        !hasCompleteCandidateLineup(election)) {
      throw new Error('The candidate lineup is incomplete.');
    }
    var model = lineupShareModel(election);
    var height = model.height;
    var electionDate = election.countedAt || election.createdAt;
    var dateLabel = electionDate
      ? new Date(electionDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Date not recorded';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1076, 14, 72, 48);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="lineup-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#101e42"/><stop offset="1" stop-color="#172b55"/></linearGradient></defs>',
      '<rect width="1200" height="' + height + '" fill="#eef2f8"/>',
      '<rect width="1200" height="76" fill="#1565c0"/>',
      shareSvgText('Mii News', 52, 50, 33, '#ffffff', 800, 18),
      '<rect x="239" y="21" width="66" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 272, 44, 17, '#ffffff', 800, 6, 1, 'middle'),
      islandFlag,
      shareSvgTextLines(model.islandLines, 1060,
        model.islandLines.length > 1 ? 34 : 52, 16, '#ffffff', 700, 'end'),
      '<rect y="76" width="1200" height="40" fill="#c62828"/>',
      shareSvgText('ELECTION PREVIEW · CANDIDATE LINEUP', 52, 102, 15, '#ffffff', 800, 50),
      shareSvgText('ELECTION DATE · ' + dateLabel, 1148, 102, 15, '#ffffff', 700, 30, 1, 'end'),
      '<rect y="116" width="1200" height="' + (60 + model.headerHeight) + '" fill="url(#lineup-bg)"/>',
      shareSvgText('THE RACE IS ON', 52, 164, 40, '#ffffff', 800, 28),
      shareSvgTextLines(model.nameLines, 52, 201, 22, '#dbe7ff', 700),
      shareSvgTextLines(model.metaLines, 1148, 199, 15, '#9fc5ff', 700, 'end')
    ];
    model.candidates.forEach(function (candidate, index) {
      var column = index % 2;
      var row = Math.floor(index / 2);
      var x = 52 + column * 560;
      var y = model.cardTop + model.rowHeights.slice(0, row)
        .reduce(function (sum, h) { return sum + h + 18; }, 0);
      var rowHeight = model.rowHeights[row];
      var candidateNumber = String(candidate.number).padStart(2, '0');
      var logo = shareSvgAsset(createPartyLogo(candidate.colour, candidate.logoId),
        x + 50, y + Math.round((rowHeight - 76) / 2), 76, 76);
      parts.push('<rect x="' + x + '" y="' + y + '" width="536" height="' + rowHeight + '" rx="18" fill="#ffffff" stroke="#dbe3ef"/>');
      parts.push('<path d="M' + (x + 18) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + 18) + 'V' + (y + rowHeight - 18) + 'Q' + x + ' ' + (y + rowHeight) + ' ' + (x + 18) + ' ' + (y + rowHeight) + 'Z" fill="' + candidate.safeColour + '"/>');
      parts.push('<text x="' + (x + 506) + '" y="' + (y + rowHeight - 24) + '" fill="' + candidate.safeColour + '" fill-opacity="0.09" font-family="Arial, Helvetica, sans-serif" font-size="58" font-weight="800" text-anchor="end">' + candidateNumber + '</text>');
      parts.push(logo);
      parts.push(shareSvgText('CANDIDATE ' + candidateNumber, x + 150, y + 34, 12, candidate.safeColour, 800, 18));
      parts.push(shareSvgTextLines(candidate.nameLines, x + 150, y + 70, 27, '#172033', 800));
      parts.push(shareSvgTextLines(candidate.partyLines, x + 150,
        y + 70 + candidate.nameLines.length * shareLineHeight(27) + 17,
        17, '#58677d', 700));
    });
    parts.push('<line x1="52" y1="' + (height - 43) + '" x2="1148" y2="' + (height - 43) + '" stroke="#d7dfeb" stroke-width="2"/>');
    parts.push(shareSvgText('MII NEWS NETWORK · THE POLITICAL DREAM', 600, height - 18, 12, '#52627a', 700, 42, 1, 'middle'));
    parts.push('</svg>');
    return parts.join('');
  }

  function renderShareSvgToPng(svgMarkup, width, height) {
    return new Promise(function (resolve, reject) {
      var svgUrl = URL.createObjectURL(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }));
      var image = new Image();
      var settled = false;
      var timeoutId = setTimeout(function () {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(svgUrl);
        reject(new Error('Share image rendering timed out.'));
      }, 12000);
      image.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        URL.revokeObjectURL(svgUrl);
        var canvas = document.createElement('canvas');
        var scale = 2;
        canvas.width = width * scale;
        canvas.height = height * scale;
        try {
          var context = canvas.getContext('2d');
          if (!context) throw new Error('Canvas is unavailable.');
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(function (blob) {
            if (blob) resolve(blob);
            else reject(new Error('Share image could not be rendered.'));
          }, 'image/png');
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        URL.revokeObjectURL(svgUrl);
        reject(new Error('Share image could not be rendered.'));
      };
      image.src = svgUrl;
    });
  }

  function downloadSharePng(blob, fileName) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  function safeShareFileName(value) {
    var name = String(value || 'election').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return name || 'election';
  }

  function isMobileDevice() {
    if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') {
      return navigator.userAgentData.mobile;
    }
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function shareSvgImage(svgMarkup, width, height, fileName, title, caption) {
    setDataStatus('Preparing share image…', false);
    renderShareSvgToPng(svgMarkup, width, height).then(function (blob) {
      if (isMobileDevice() && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
        setDataStatus('Opening share options…', false);
        var file = new File([blob], fileName, { type: 'image/png' });
        var canShareFile = false;
        try {
          canShareFile = navigator.canShare({ files: [file] });
        } catch (error) {
          console.error(error);
        }
        if (canShareFile) {
          return navigator.share({ files: [file], title: title, text: caption }).then(function () {
            setDataStatus('Share image ready.', false);
          }, function (error) {
            if (error && error.name === 'AbortError') return;
            console.error(error);
            downloadSharePng(blob, fileName);
            setDataStatus('Sharing was unavailable; the PNG was downloaded instead.', false);
          });
        }
      }
      downloadSharePng(blob, fileName);
      setDataStatus('PNG downloaded. Attach it to your post.', false);
    }).catch(function (error) {
      if (error && error.name === 'AbortError') return;
      console.error(error);
      setDataStatus('Could not create or share the image. Try again.', true);
    });
  }

  /* ---------- Formation and the new ministry ----------

     After a President and government count, the election is in a
     President-elect state: the sitting government stays in
     office until the new government is formed here. Formation
     is one screen: tick the governing parties (the President's
     party always governs, coalition partners are the user's
     choice with no majority rule), then build the cabinet by
     naming portfolios and picking a minister for each. The
     draft lives outside island state until Form government is
     pressed, so re-rendering the host page keeps the choices. */
  var formationDrafts = {};

  function presidentSlotOf(election) {
    var slot = null;
    (election.parties || []).forEach(function (entry) {
      if (entry.leaderId === election.winnerId) slot = entry;
    });
    return slot;
  }

  function presidentPartyKeyOf(election) {
    if (election.formation && election.formation.presidentPartyKey) {
      return election.formation.presidentPartyKey;
    }
    var slot = presidentSlotOf(election);
    return slot ? governmentPartyKey(slot) : '';
  }

  function formationDraftFor(election) {
    var draft = formationDrafts[election.id];
    if (!draft) {
      draft = {
        partyKeys: [presidentPartyKeyOf(election)],
        cabinet: []
      };
      for (var i = 0; i < CABINET_DEFAULT_PORTFOLIOS; i++) {
        draft.cabinet.push({ title: '', ministerId: '' });
      }
      formationDrafts[election.id] = draft;
    }
    return draft;
  }

  /* Coalition choices: every saved party (a leaderless party can
     still join a coalition and supply ministers) and each
     independent who stood. The President's party is always in. */
  function coalitionOptionsFor(election) {
    var options = [];
    var seen = {};
    function add(key, label, colour, logoId, isIndependent, slogan, policy) {
      if (!key || seen[key]) return;
      seen[key] = true;
      options.push({
        key: key, label: label, colour: colour || '',
        logoId: typeof logoId === 'number' ? logoId : null,
        isIndependent: !!isIndependent,
        slogan: slogan || '', policy: policy || ''
      });
    }
    var presidentKey = presidentPartyKeyOf(election);
    var presidentSlot = presidentSlotOf(election);
    if (presidentKey) {
      add(presidentKey,
        slotPartyDisplayName(presidentSlot, election.winnerName),
        presidentSlot ? partyColour(presidentSlot) : '',
        presidentSlot ? presidentSlot.logoId : null,
        isIndependentPartyKey(presidentKey),
        presidentSlot ? partyInfoWithFallback(presidentSlot, election).slogan : '',
        presidentSlot ? partyInfoWithFallback(presidentSlot, election).policy : '');
    }
    state.parties.forEach(function (party) {
      add(party.id, party.name, partyColour(party), party.logoId, false, party.slogan, party.policy);
    });
    (election.parties || []).forEach(function (slot) {
      if (slot.partyId || !slot.leaderId) return;
      var person = islanderById(slot.leaderId);
      add(governmentPartyKey(slot),
        slotPartyDisplayName(slot, person ? person.name : ''),
        partyColour(slot), slot.logoId, isIndependentSlot(slot),
        slot.slogan, slot.policy);
    });
    return options;
  }

  /* Minister picker order: governing party members first, in
     party ranking order (leader rank 1), then everyone else in
     name order. Party ranking is kept for this ordering. */
  function cabinetPickerOrder(election, partyKeys) {
    var ordered = [];
    var seen = {};
    function add(id) {
      if (!id || seen[id] || id === election.winnerId) return;
      var person = islanderById(id);
      if (!person) return;
      seen[id] = true;
      ordered.push(person);
    }
    partyKeys.forEach(function (partyKey) {
      if (isIndependentPartyKey(partyKey)) {
        add(partyKey.slice('independent:'.length));
        return;
      }
      var party = partyById(partyKey);
      if (party) {
        rankedMemberIds(party.memberIds || [], party.leaderId).forEach(add);
      } else {
        (election.parties || []).forEach(function (slot) {
          if (governmentPartyKey(slot) === partyKey) {
            rankedMemberIds(slot.memberIds || [], slot.leaderId).forEach(add);
          }
        });
      }
    });
    state.islanders.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
    }).forEach(function (person) { add(person.id); });
    return ordered;
  }

  function ministerOptionLabel(person) {
    return islanderPickerLabel(person);
  }

  function formGovernment(election, draft) {
    var presidentBefore = sittingPresidentId();
    var check = validateCabinetFormation({
      presidentId: election.winnerId,
      presidentPartyKey: presidentPartyKeyOf(election),
      partyKeys: draft.partyKeys,
      cabinet: draft.cabinet
    });
    if (!check.ok) return check;
    election.formation = {
      formedAt: Date.now(),
      partyKeys: check.partyKeys,
      governingParties: check.partyKeys.map(function (partyKey) {
        return governingSnapshotFor(partyKey, election);
      }),
      presidentId: election.winnerId,
      presidentName: election.winnerName || '',
      presidentPartyKey: presidentPartyKeyOf(election),
      cabinet: draft.cabinet.map(function (entry, index) {
        var minister = islanderById(entry.ministerId);
        var partyKey = ministerPartyKeyFor(entry.ministerId);
        var snapshot = governingSnapshotFor(partyKey, election);
        return {
          id: 'portfolio-' + (index + 1) + '-' + uid('pf'),
          title: entry.title.trim(),
          displayTitle: entry.title.trim(),
          ministerId: entry.ministerId,
          ministerName: minister ? minister.name : '',
          ministerPartyKey: partyKey,
          ministerPartyName: snapshot.isIndependent ? 'Independent' : snapshot.name,
          colour: snapshot.colour,
          logoId: snapshot.logoId
        };
      })
    };
    delete formationDrafts[election.id];
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    return check;
  }

  function buildFormationUI(election, rerender) {
    var draft = formationDraftFor(election);
    var presidentKey = presidentPartyKeyOf(election);
    var wrap = document.createElement('div');
    wrap.className = 'gov-formation cabinet-formation';
    var title = document.createElement('h4');
    title.className = 'gov-formation-title';
    title.textContent = 'Form the government';
    wrap.appendChild(title);
    var intro = document.createElement('p');
    intro.className = 'field-hint';
    intro.textContent = (election.winnerName || 'The ' + leaderElectLabel(election)) +
      ' is the ' + leaderElectLabel(election) +
      '-elect. Choose who governs with them and build the cabinet. ' +
      'The current government stays in office until this government is formed.';
    wrap.appendChild(intro);

    var partiesField = document.createElement('fieldset');
    partiesField.className = 'gov-formation-parties';
    var partiesLegend = document.createElement('legend');
    partiesLegend.textContent = 'Governing parties';
    partiesField.appendChild(partiesLegend);
    var partiesHint = document.createElement('p');
    partiesHint.className = 'field-hint';
    partiesHint.textContent = 'Tick any parties or independents joining a coalition. Governing alone is fine too.';
    partiesField.appendChild(partiesHint);
    coalitionOptionsFor(election).forEach(function (option) {
      var label = document.createElement('label');
      label.className = 'gov-formation-party';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.className = 'gov-formation-party-input';
      input.value = option.key;
      input.checked = draft.partyKeys.indexOf(option.key) !== -1;
      input.disabled = option.key === presidentKey;
      input.setAttribute('aria-label', option.label +
        (option.key === presidentKey ? ' (the ' + leaderPossessive(election) + ' party, always in government)' : ''));
      input.addEventListener('change', function () {
        if (input.checked) {
          if (draft.partyKeys.indexOf(option.key) === -1) {
            draft.partyKeys.push(option.key);
          }
        } else {
          draft.partyKeys = draft.partyKeys.filter(function (key) {
            return key !== option.key;
          });
        }
        rerender();
      });
      label.appendChild(input);
      if (!option.isIndependent && option.colour) {
        label.appendChild(createPartyLogo(option.colour, option.logoId, 'small'));
      }
      var labelText = document.createElement('span');
      labelText.className = 'gov-formation-party-name';
      labelText.textContent = option.label +
        (option.key === presidentKey ? ' · ' + leaderPossessive(election) + ' party' : '');
      var labelCopy = document.createElement('span');
      labelCopy.className = 'gov-formation-party-copy';
      labelCopy.appendChild(labelText);
      appendPartySloganPolicy(labelCopy, option);
      label.appendChild(labelCopy);
      partiesField.appendChild(label);
    });
    wrap.appendChild(partiesField);

    var cabinetField = document.createElement('fieldset');
    cabinetField.className = 'cabinet-builder';
    var cabinetLegend = document.createElement('legend');
    cabinetLegend.textContent = 'Cabinet';
    cabinetField.appendChild(cabinetLegend);
    var cabinetHint = document.createElement('p');
    cabinetHint.className = 'field-hint';
    cabinetHint.textContent = 'Name each portfolio and pick a minister. Any islander can be a minister; someone from outside the coalition is flagged, not blocked. Between ' +
      CABINET_MIN_PORTFOLIOS + ' and ' + CABINET_MAX_PORTFOLIOS + ' portfolios.';
    cabinetField.appendChild(cabinetHint);

    var datalist = document.createElement('datalist');
    datalist.id = 'portfolioSuggestions-' + election.id;
    PORTFOLIO_SUGGESTIONS.forEach(function (suggestion) {
      var option = document.createElement('option');
      option.value = suggestion;
      datalist.appendChild(option);
    });
    cabinetField.appendChild(datalist);

    var pickerOrder = cabinetPickerOrder(election, draft.partyKeys);
    draft.cabinet.forEach(function (entry, index) {
      var row = document.createElement('div');
      row.className = 'cabinet-builder-row';
      row.setAttribute('data-portfolio-index', String(index));
      var titleField = document.createElement('div');
      titleField.className = 'field cabinet-portfolio-field';
      var titleLabel = document.createElement('label');
      var titleInputId = 'cabinetPortfolio-' + election.id + '-' + index;
      titleLabel.setAttribute('for', titleInputId);
      titleLabel.textContent = 'Portfolio ' + (index + 1);
      titleField.appendChild(titleLabel);
      var titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.id = titleInputId;
      titleInput.className = 'cabinet-portfolio-input';
      titleInput.maxLength = 60;
      titleInput.placeholder = 'e.g. Minister for Beaches';
      titleInput.value = entry.title;
      titleInput.setAttribute('list', datalist.id);
      titleInput.addEventListener('input', function () {
        entry.title = titleInput.value;
      });
      titleInput.addEventListener('change', function () {
        entry.title = titleInput.value.trim();
        titleInput.value = entry.title;
      });
      titleField.appendChild(titleInput);
      row.appendChild(titleField);

      var ministerField = document.createElement('div');
      ministerField.className = 'field cabinet-minister-field';
      var ministerLabel = document.createElement('label');
      var ministerSelectId = 'cabinetMinister-' + election.id + '-' + index;
      ministerLabel.setAttribute('for', ministerSelectId);
      ministerLabel.textContent = 'Minister';
      ministerField.appendChild(ministerLabel);
      var ministerSelect = document.createElement('select');
      ministerSelect.id = ministerSelectId;
      ministerSelect.className = 'cabinet-minister-select';
      var none = document.createElement('option');
      none.value = '';
      none.textContent = 'Choose a minister';
      ministerSelect.appendChild(none);
      var chosenElsewhere = {};
      draft.cabinet.forEach(function (other, otherIndex) {
        if (otherIndex !== index && other.ministerId) {
          chosenElsewhere[other.ministerId] = true;
        }
      });
      pickerOrder.forEach(function (person) {
        var option = document.createElement('option');
        option.value = person.id;
        option.textContent = ministerOptionLabel(person);
        option.selected = entry.ministerId === person.id;
        option.disabled = !!chosenElsewhere[person.id];
        ministerSelect.appendChild(option);
      });
      ministerSelect.addEventListener('change', function () {
        entry.ministerId = ministerSelect.value;
        rerender();
      });
      ministerField.appendChild(ministerSelect);
      row.appendChild(ministerField);

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-secondary cabinet-portfolio-remove';
      removeBtn.textContent = 'Remove';
      removeBtn.disabled = draft.cabinet.length <= CABINET_MIN_PORTFOLIOS;
      removeBtn.setAttribute('aria-label', 'Remove portfolio ' + (index + 1) +
        (entry.title ? ' (' + entry.title + ')' : ''));
      removeBtn.addEventListener('click', function () {
        draft.cabinet.splice(index, 1);
        rerender();
      });
      row.appendChild(removeBtn);

      if (entry.ministerId) {
        var ministerPartyKey = ministerPartyKeyFor(entry.ministerId);
        if (draft.partyKeys.indexOf(ministerPartyKey) === -1) {
          var flag = document.createElement('p');
          flag.className = 'field-hint cabinet-outside-flag';
          var minister = islanderById(entry.ministerId);
          flag.textContent = (minister ? displayName(minister) : 'This minister') +
            ' is outside the coalition.';
          row.appendChild(flag);
        }
      }
      cabinetField.appendChild(row);
    });

    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-secondary cabinet-portfolio-add';
    addBtn.textContent = 'Add a portfolio';
    addBtn.disabled = draft.cabinet.length >= CABINET_MAX_PORTFOLIOS;
    addBtn.addEventListener('click', function () {
      draft.cabinet.push({ title: '', ministerId: '' });
      rerender();
      var inputs = document.querySelectorAll('.cabinet-portfolio-input');
      var last = inputs[inputs.length - 1];
      if (last) focusWithoutScroll(last);
    });
    cabinetField.appendChild(addBtn);
    wrap.appendChild(cabinetField);

    var error = document.createElement('div');
    error.className = 'field-error gov-formation-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    wrap.appendChild(error);

    var actions = document.createElement('div');
    actions.className = 'form-actions';
    var formBtn = document.createElement('button');
    formBtn.type = 'button';
    formBtn.className = 'btn btn-primary gov-form-btn';
    formBtn.textContent = 'Form government';
    formBtn.addEventListener('click', function () {
      draft.cabinet.forEach(function (entry) {
        entry.title = String(entry.title || '').trim();
      });
      var check = formGovernment(election, draft);
      if (!check.ok) {
        error.innerHTML = '';
        check.errors.forEach(function (message) {
          var line = document.createElement('p');
          line.textContent = message;
          error.appendChild(line);
        });
        error.hidden = false;
        revealElement(error);
        return;
      }
      rerender();
      renderMainPage();
    });
    actions.appendChild(formBtn);
    wrap.appendChild(actions);
    return wrap;
  }

  /* What happened to a formed government after the announcement:
     a handover, a vacancy, a dissolution or a newer government.
     The ministry grid keeps the announced portfolios and adds
     this line, so the two never disagree. */
  function governmentStatusLine(election) {
    if (!election.formation) return '';
    var record = null;
    buildGovernmentHistory().forEach(function (entry) {
      if (entry.electionId === election.id) record = entry;
    });
    if (!record) return '';
    if (record.endReason === 'dissolved') {
      return 'This government was dissolved on ' + formatShortDate(record.endAt) + '.';
    }
    if (record.endReason === 'superseded') {
      if (governmentEndOutcome(record) === 'lost') {
        return 'This government lost the election and left office on ' +
          formatShortDate(record.endAt) + '.';
      }
      if (governmentEndOutcome(record) === 'returned') {
        return 'This government was re-elected and formed again on ' +
          formatShortDate(record.endAt) + '.';
      }
      return 'This government was replaced by a new government on ' +
        formatShortDate(record.endAt) + '.';
    }
    var president = record.president.holder;
    if (!president) {
      return record.president.terms.length === 0
        ? 'Leader to be appointed. Appoint a ' + record.leaderTitle +
          ' from Manage officials.'
        : 'The ' + record.leaderTitle + ' role is vacant. ' +
          'Appoint a replacement from Manage officials.';
    }
    if (president.holderId !== election.formation.presidentId) {
      return president.holderName + ' is now ' + record.leaderTitle + ', since ' +
        formatShortDate(president.startedAt) + '.';
    }
    return '';
  }

  function governmentRecordFor(election) {
    var record = null;
    buildGovernmentHistory().forEach(function (entry) {
      if (entry.electionId === election.id) record = entry;
    });
    return record;
  }

  /* The new ministry: the centrepiece of the results page. The
     President first and largest, then cabinet cards in a
     responsive grid, portrait, portfolio, minister and party on
     each, with party colour accents so coalition balance reads
     at a glance. Vacant portfolios are small. Before formation
     this is the cabinet to be announced state with the formation
     screen. Announced portfolio names are kept here even after
     a rename in Manage government. */
  function buildMinistrySection(election, rerender) {
    var section = document.createElement('section');
    section.className = 'mnn-ministry';
    section.setAttribute('aria-label', 'The new ministry');
    var heading = document.createElement('h3');
    heading.className = 'mnn-ministry-title';
    heading.textContent = 'The new ministry';
    section.appendChild(heading);

    if (!election.formation) {
      section.classList.add('is-pending');
      var pending = document.createElement('p');
      pending.className = 'mnn-ministry-pending';
      pending.textContent = 'Cabinet to be announced. ' +
        (election.winnerName || 'The ' + leaderElectLabel(election)) +
        ' has been elected ' + leaderTitleOf(election) +
        ', and the government is still to be formed.';
      section.appendChild(pending);
      section.appendChild(buildFormationUI(election, rerender));
      return section;
    }

    var record = governmentRecordFor(election);
    var formation = election.formation;
    var presidentHolder = record
      ? (record.president.holder || record.president.lastHolder) : null;
    var presidentName = presidentHolder
      ? presidentHolder.holderName : formation.presidentName;
    var presidentPerson = presidentHolder && presidentHolder.islander
      ? presidentHolder.islander
      : (formation.presidentId ? islanderById(formation.presidentId) : null);
    var presidentParty = presidentHolder ? presidentHolder.party : null;
    if (!presidentParty) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) presidentParty = party;
      });
    }
    var presidentColour = presidentParty ? partyColour(presidentParty) : DEFAULT_PARTY_COLOURS[0];

    var presidentCard = document.createElement('div');
    presidentCard.className = 'ministry-president';
    setChartColourVars(presidentCard, presidentColour);
    presidentCard.style.removeProperty('background');
    presidentCard.style.removeProperty('color');
    setChartColourVars(presidentCard, presidentColour);
    if (presidentPerson) {
      presidentCard.appendChild(createTemplateAvatar(presidentPerson, 'large', presidentColour));
    }
    var presidentCopy = document.createElement('div');
    presidentCopy.className = 'ministry-president-copy';
    var presidentTitle = document.createElement('p');
    presidentTitle.className = 'ministry-president-title';
    presidentTitle.textContent = election.winnerTitle || 'President';
    presidentCopy.appendChild(presidentTitle);
    var presidentNameEl = document.createElement('p');
    presidentNameEl.className = 'ministry-president-name';
    presidentNameEl.textContent = presidentName ||
      (election.winnerTitle || 'President') + ' to be appointed';
    presidentCopy.appendChild(presidentNameEl);
    var presidentPartyLine = document.createElement('p');
    presidentPartyLine.className = 'ministry-president-party';
    if (presidentParty && !presidentParty.isIndependent) {
      presidentPartyLine.appendChild(createPartyLogo(presidentColour, presidentParty.logoId, 'small'));
    }
    presidentPartyLine.appendChild(document.createTextNode(
      (presidentParty && !presidentParty.isIndependent ? ' ' : '') +
      (presidentParty
        ? partyDisplayName(presidentParty, presidentName)
        : independentDisplayName(presidentName))));
    presidentCopy.appendChild(presidentPartyLine);
    if (record && record.isCoalition) {
      var coalitionLine = document.createElement('p');
      coalitionLine.className = 'ministry-coalition-line';
      coalitionLine.textContent = 'In coalition: ' +
        joinNames(governingPartyNames(record)) + '.';
      presidentCopy.appendChild(coalitionLine);
    }
    presidentCard.appendChild(presidentCopy);
    section.appendChild(presidentCard);

    var grid = document.createElement('div');
    grid.className = 'ministry-grid';
    (formation.cabinet || []).forEach(function (announced) {
      var current = null;
      if (record) {
        record.cabinet.forEach(function (entry) {
          if (entry.portfolioId === announced.id) current = entry;
        });
      }
      var holder = current ? current.holder : null;
      var ended = record && record.endReason;
      var displayHolder = holder || (ended && current ? current.lastHolder : null);
      var card = document.createElement('div');
      card.className = 'ministry-card' + (displayHolder ? '' : ' is-vacant');
      card.setAttribute('data-portfolio-id', announced.id);
      var colour = displayHolder ? partyColour(displayHolder.party)
        : (announced.colour || DEFAULT_PARTY_COLOURS[0]);
      setChartColourVars(card, colour);
      var portfolioEl = document.createElement('p');
      portfolioEl.className = 'ministry-portfolio';
      portfolioEl.textContent = announced.title;
      card.appendChild(portfolioEl);
      if (displayHolder) {
        if (displayHolder.islander) {
          card.appendChild(createTemplateAvatar(displayHolder.islander, 'large', colour));
        }
        var ministerEl = document.createElement('p');
        ministerEl.className = 'ministry-minister';
        ministerEl.textContent = displayHolder.islander
          ? displayName(displayHolder.islander) : displayHolder.holderName;
        card.appendChild(ministerEl);
        var partyLine = document.createElement('p');
        partyLine.className = 'ministry-party';
        if (displayHolder.party && !displayHolder.party.isIndependent) {
          partyLine.appendChild(createPartyLogo(colour, displayHolder.party.logoId, 'small'));
        }
        partyLine.appendChild(document.createTextNode(
          (displayHolder.party && !displayHolder.party.isIndependent ? ' ' : '') +
          partyDisplayName(displayHolder.party, displayHolder.holderName)));
        card.appendChild(partyLine);
        if (displayHolder.holderId !== announced.ministerId) {
          var announcedLine = document.createElement('p');
          announcedLine.className = 'ministry-announced';
          announcedLine.textContent = 'Announced: ' + announced.ministerName + '.';
          card.appendChild(announcedLine);
        }
      } else {
        var vacantEl = document.createElement('p');
        vacantEl.className = 'ministry-vacant';
        vacantEl.textContent = 'Vacant';
        card.appendChild(vacantEl);
        if (announced.ministerName) {
          var wasLine = document.createElement('p');
          wasLine.className = 'ministry-announced';
          wasLine.textContent = 'Announced: ' + announced.ministerName + '.';
          card.appendChild(wasLine);
        }
      }
      grid.appendChild(card);
    });
    section.appendChild(grid);

    if (election.convertedFromSeats) {
      var convertedNote = document.createElement('p');
      convertedNote.className = 'ministry-converted-note';
      convertedNote.textContent = 'Converted from the seat results of ' +
        election.name + '. The seat winners became the cabinet, ' +
        'with portfolios named from their seats, so the government ' +
        'carried on without a new vote.';
      section.appendChild(convertedNote);
    }
    var statusLine = governmentStatusLine(election);
    if (statusLine) {
      var status = document.createElement('p');
      status.className = 'ministry-status-line';
      status.textContent = statusLine;
      section.appendChild(status);
    }
    return section;
  }

  /* Shared vote statistics for single-office, President and
     government, and converted original seat results: summary,
     first preferences, two-candidate preferred with preference
     flow, and the round-by-round count. Candidate metadata is
     supplied by the caller so converted seats can use their
     stored candidate snapshots. */
  function buildVoteSummary(result, electorateSize, candidateCount) {
    var formal = Number(result.formal) || 0;
    var informal = Number(result.informal) || 0;
    var cast = formal + informal;
    var electorate = Math.max(cast, Math.floor(Number(electorateSize) || 0));
    var turnout = electorate > 0 ? (cast / electorate * 100) : 0;
    var summary = document.createElement('div');
    summary.className = 'mnn-story-stats vote-count-summary';
    [
      { icon: 'ballot', value: formal, label: 'formal votes' },
      { icon: 'close', value: informal, label: 'informal votes' },
      { icon: 'users', value: cast + ' of ' + electorate, label: 'ballots cast' },
      { icon: 'chart', value: turnout.toFixed(1) + '%', label: 'turnout' },
      { icon: 'users', value: candidateCount, label: candidateCount === 1 ? 'candidate' : 'candidates' },
      { icon: 'list', value: (result.rounds || []).length, label: (result.rounds || []).length === 1 ? 'count round' : 'count rounds' }
    ].forEach(function (stat) {
      var statItem = document.createElement('div');
      statItem.className = 'mnn-story-stat';
      statItem.appendChild(svgIcon(stat.icon, 'icon-small'));
      var statText = document.createElement('span');
      statText.textContent = stat.value + ' ' + stat.label;
      statItem.appendChild(statText);
      summary.appendChild(statItem);
    });
    return summary;
  }

  function formatSwing(swing) {
    if (swing === null || swing === undefined) return '';
    var arrow = swing > 0.05 ? '\u25b2 ' : (swing < -0.05 ? '\u25bc ' : '');
    return arrow + (swing >= 0 ? '+' : '') + swing.toFixed(1) + ' pp';
  }
  function electoralSwingFor(election) {
    return TLPLCore.electoralSwing(state, election);
  }
  function swingSummaryLine(swingData) {
    if (!swingData) return '';
    if (!swingData.comparable) return swingData.note || '';
    var parts = swingData.rows.filter(function (row) { return row.status === 'stood'; })
      .map(function (row) { return row.label + ' ' + formatSwing(row.swing); });
    return 'Electoral swing since ' + swingData.previous.name + ': ' +
      (parts.length ? parts.join(', ') : 'no party or independent stood both times') + '.';
  }

  function buildVoteStatistics(options) {
    var candidates = options.candidates || [];
    var candidateIds = candidates.map(function (candidate) { return candidate.id; });
    var result = resultWithTcp(options.result, options.ballots || [], candidateIds);
    var firstCounts = (result.rounds[0] && result.rounds[0].counts) || {};
    var ballots = options.ballots || [];
    var swingData = options.swingData || null;
    var swingByCandidate = {};
    if (swingData && swingData.comparable) {
      swingData.rows.forEach(function (row) {
        if (row.currentShare !== null) swingByCandidate[row.candidateId] = row;
      });
    }
    var swingFor = swingData && swingData.comparable ? function (id) {
      var row = swingByCandidate[id];
      return row ? row.swing : null;
    } : null;
    var metaById = {};
    candidates.forEach(function (candidate) { metaById[candidate.id] = candidate; });
    function candidateMeta(id) {
      return metaById[id] || {
        id: id,
        name: candidateNameForElection(options.election, id) || id,
        partyName: 'Independent',
        colour: DEFAULT_PARTY_COLOURS[0], person: islanderById(id)
      };
    }
    var articleResults = document.createElement('div');
    articleResults.className = 'mnn-article-results';
    var articleResultsTitle = document.createElement('h3');
    articleResultsTitle.className = 'mnn-article-results-title';
    articleResultsTitle.textContent = options.title || 'How the vote landed';
    articleResults.appendChild(articleResultsTitle);

    /* First preferences, as bar cards in the style of a broadcast
       results graphic: each row is the candidate's party colour,
       filled to their vote share, with the Mii name and party on the
       bar and the vote and swing on the right. */
    var ordered = candidateIds.slice().sort(function (a, b) { return (firstCounts[b] || 0) - (firstCounts[a] || 0); });
    var tableCard = document.createElement('div');
    tableCard.className = 'results-card results-first-preferences' + (result.tcp ? '' : ' results-full');
    var tableTitle = document.createElement('h3');
    tableTitle.className = 'results-card-title';
    tableTitle.appendChild(svgIcon('chart', 'icon-small'));
    tableTitle.appendChild(document.createTextNode(' First preferences'));
    tableCard.appendChild(tableTitle);
    var fpHead = document.createElement('div');
    fpHead.className = 'fp-head';
    var fpHeadCandidate = document.createElement('span');
    fpHeadCandidate.className = 'fp-head-candidate';
    fpHeadCandidate.textContent = 'Candidate';
    fpHead.appendChild(fpHeadCandidate);
    var fpHeadVote = document.createElement('span');
    fpHeadVote.className = 'fp-head-vote';
    fpHeadVote.textContent = 'Vote';
    fpHead.appendChild(fpHeadVote);
    if (swingFor) {
      var fpHeadSwing = document.createElement('span');
      fpHeadSwing.className = 'fp-head-swing';
      fpHeadSwing.textContent = 'Electoral swing';
      fpHead.appendChild(fpHeadSwing);
    }
    tableCard.appendChild(fpHead);
    var fpList = document.createElement('div');
    fpList.className = 'fp-list';
    ordered.forEach(function (id) {
      var meta = candidateMeta(id);
      var cand = meta.person;
      var votes = firstCounts[id] || 0;
      var share = result.formal > 0 ? (votes / result.formal * 100) : 0;
      var colour = meta.colour || DEFAULT_PARTY_COLOURS[0];
      var partyName = meta.partyName;
      var swing = swingFor ? swingFor(id) : null;
      var row = document.createElement('div');
      row.className = 'fp-row';
      /* The bar fills to the vote share in a theme-matched party tint,
         with a solid stripe of the full colour at the left. */
      var bar = document.createElement('div');
      bar.className = 'fp-bar';
      bar.dataset.partyColour = colour;
      bar.style.width = Math.max(share, 0) + '%';
      setChartColourVars(bar, colour);
      row.appendChild(bar);
      var body = document.createElement('div');
      body.className = 'fp-body';
      if (cand) body.appendChild(createTemplateAvatar(cand, 'small', colour));
      var names = document.createElement('div');
      names.className = 'fp-names';
      var candName = document.createElement('div');
      candName.className = 'fp-candidate';
      candName.textContent = meta.name;
      if (id === result.winner) {
        var tag = document.createElement('span');
        tag.className = 'results-winner-tag';
        tag.textContent = 'Elected';
        candName.appendChild(document.createTextNode(' '));
        candName.appendChild(tag);
      }
      names.appendChild(candName);
      var partyLine = document.createElement('div');
      partyLine.className = 'fp-party';
      partyLine.textContent = partyName;
      names.appendChild(partyLine);
      body.appendChild(names);
      var nums = document.createElement('div');
      nums.className = 'fp-nums';
      var voteCol = document.createElement('div');
      voteCol.className = 'fp-vote';
      var pct = document.createElement('div');
      pct.className = 'fp-pct';
      pct.textContent = share.toFixed(1) + '%';
      voteCol.appendChild(pct);
      var count = document.createElement('div');
      count.className = 'fp-count';
      count.textContent = ' · ' + votes + (votes === 1 ? ' vote' : ' votes');
      voteCol.appendChild(count);
      nums.appendChild(voteCol);
      if (swingFor) {
        var swingCol = document.createElement('div');
        swingCol.className = 'fp-swing';
        swingCol.textContent = swing === null ? 'New' : formatSwing(swing);
        nums.appendChild(swingCol);
      }
      body.appendChild(nums);
      row.appendChild(body);
      fpList.appendChild(row);
    });
    tableCard.appendChild(fpList);
    articleResults.appendChild(tableCard);
    if (swingData) {
      var swingCard = document.createElement('div');
      swingCard.className = 'results-card electoral-swing';
      var swingTitle = document.createElement('h3');
      swingTitle.className = 'results-card-title';
      swingTitle.appendChild(svgIcon('chart', 'icon-small'));
      swingTitle.appendChild(document.createTextNode(' Electoral swing'));
      swingCard.appendChild(swingTitle);
      var swingNote = document.createElement('p');
      swingNote.className = 'count-detail';
      swingNote.textContent = swingData.comparable
        ? 'First-preference share change since ' + swingData.previous.name +
          ' (' + formatShortDate(swingData.previous.countedAt) + '), in percentage points. This is electoral swing, not party relationship swing.'
        : swingData.note;
      swingCard.appendChild(swingNote);
      if (swingData.comparable) {
        var swingList = document.createElement('div');
        swingList.className = 'electoral-swing-list';
        swingData.rows.forEach(function (row) {
          var line = document.createElement('div');
          line.className = 'electoral-swing-row';
          var swatch = document.createElement('span');
          swatch.className = 'party-swatch';
          setChartColourVars(swatch, row.colour);
          swatch.setAttribute('aria-hidden', 'true');
          line.appendChild(swatch);
          var label = document.createElement('span');
          label.className = 'electoral-swing-label';
          label.textContent = row.label;
          line.appendChild(label);
          var value = document.createElement('span');
          value.className = 'electoral-swing-value';
          value.textContent = row.status === 'new' ? 'New'
            : row.status === 'did-not-stand' ? 'Did not stand'
            : formatSwing(row.swing) + ' (' + row.previousShare.toFixed(1) +
              '% to ' + row.currentShare.toFixed(1) + '%)';
          line.appendChild(value);
          swingList.appendChild(line);
        });
        swingCard.appendChild(swingList);
        if (swingData.tcpSwing) {
          var tcpLine = document.createElement('p');
          tcpLine.className = 'count-detail electoral-swing-tcp';
          tcpLine.textContent = 'Two-candidate-preferred swing: ' +
            swingData.tcpSwing.map(function (row) {
              return row.label + ' ' + formatSwing(row.swing);
            }).join(', ') + '.';
          swingCard.appendChild(tcpLine);
        }
      }
      articleResults.appendChild(swingCard);
    }

    /* Two-candidate-preferred bar, when there is a final two. */
    if (result.tcp && result.tcp.candidates && result.tcp.candidates.length === 2) {
      var tcpCard = document.createElement('div');
      tcpCard.className = 'results-card results-tcp';
      var tcpTitle = document.createElement('h3');
      tcpTitle.className = 'results-card-title';
      tcpTitle.appendChild(svgIcon('vote', 'icon-small'));
      tcpTitle.appendChild(document.createTextNode(' Two-candidate preferred'));
      tcpCard.appendChild(tcpTitle);
      var a = result.tcp.candidates[0];
      var b = result.tcp.candidates[1];
      var ca = result.tcp.counts[a] || 0;
      var cb = result.tcp.counts[b] || 0;
      var total = ca + cb;
      var pa = total > 0 ? (ca / total * 100) : 50;
      var metaA = candidateMeta(a);
      var metaB = candidateMeta(b);
      var bar = document.createElement('div');
      bar.className = 'tcp-bar';
      var segA = document.createElement('div');
      segA.className = 'tcp-seg';
      segA.style.width = pa + '%';
      setChartColourVars(segA, metaA.colour);
      bar.appendChild(segA);
      var segB = document.createElement('div');
      segB.className = 'tcp-seg';
      segB.style.width = (100 - pa) + '%';
      setChartColourVars(segB, metaB.colour);
      bar.appendChild(segB);
      tcpCard.appendChild(bar);
      var candA = metaA.person;
      var candB = metaB.person;
      var tcpCandidates = document.createElement('div');
      tcpCandidates.className = 'tcp-candidates';
      [
        { person: candA, id: a, votes: ca, share: pa, meta: metaA },
        { person: candB, id: b, votes: cb, share: 100 - pa, meta: metaB }
      ].forEach(function (candidate) {
        var candidateLabel = document.createElement('div');
        candidateLabel.className = 'tcp-candidate';
        if (candidate.person) candidateLabel.appendChild(createTemplateAvatar(candidate.person, 'small', candidate.meta.colour));
        var candidateCopy = document.createElement('div');
        candidateCopy.className = 'tcp-candidate-copy';
        var candidateName = document.createElement('strong');
        candidateName.textContent = candidate.meta.name;
        var candidateVotes = document.createElement('span');
        candidateVotes.textContent = candidate.votes + ' votes · ' + candidate.share.toFixed(1) + '%';
        candidateCopy.appendChild(candidateName);
        var candidateParty = document.createElement('span');
        candidateParty.textContent = candidate.meta.partyName;
        candidateCopy.appendChild(candidateParty);
        candidateCopy.appendChild(candidateVotes);
        candidateLabel.appendChild(candidateCopy);
        tcpCandidates.appendChild(candidateLabel);
      });
      tcpCard.appendChild(tcpCandidates);
      if (result.tcpComputed) {
        var tcpNote = document.createElement('p');
        tcpNote.className = 'count-detail';
        tcpNote.textContent = 'Calculated from the stored ballots. Preference distribution continued after the majority was reached.';
        tcpCard.appendChild(tcpNote);
      }
      var firstPreferenceFlow = Object.create(null);
      candidateIds.forEach(function (id) {
        firstPreferenceFlow[id] = { a: 0, b: 0, total: 0 };
      });
      ballots.forEach(function (ballot) {
        if (!isFormalBallot(ballot, candidateIds)) return;
        var firstChoice = ballot[0];
        var flow = firstPreferenceFlow[firstChoice];
        if (!flow) return;
        flow.total += 1;
        if (ballot.indexOf(a) < ballot.indexOf(b)) flow.a += 1;
        else flow.b += 1;
      });
      var transferFirstChoices = candidateIds.filter(function (id) {
        return id !== a && id !== b && firstPreferenceFlow[id].total > 0;
      }).sort(function (left, right) {
        return (firstCounts[right] || 0) - (firstCounts[left] || 0);
      });
      if (transferFirstChoices.length) {
        var flowTitle = document.createElement('h4');
        flowTitle.className = 'tcp-flow-title';
        flowTitle.textContent = "Eliminated candidates' first preferences";
        tcpCard.appendChild(flowTitle);
        var flowLegend = document.createElement('div');
        flowLegend.className = 'tcp-flow-legend';
        [metaA, metaB].forEach(function (candidate) {
          var legendItem = document.createElement('span');
          var swatch = document.createElement('i');
          setChartColourVars(swatch, candidate.colour);
          swatch.setAttribute('aria-hidden', 'true');
          legendItem.appendChild(swatch);
          legendItem.appendChild(document.createTextNode(candidate.name));
          flowLegend.appendChild(legendItem);
        });
        tcpCard.appendChild(flowLegend);
        var flowList = document.createElement('div');
        flowList.className = 'tcp-flow-list';
        transferFirstChoices.forEach(function (firstChoice) {
          var flow = firstPreferenceFlow[firstChoice];
          var firstChoiceMeta = candidateMeta(firstChoice);
          var aShare = flow.a / flow.total * 100;
          var flowRow = document.createElement('div');
          flowRow.className = 'tcp-flow-row';
          var flowHeading = document.createElement('div');
          flowHeading.className = 'tcp-flow-heading';
          var flowName = document.createElement('strong');
          flowName.textContent = firstChoiceMeta.name;
          flowHeading.appendChild(flowName);
          var partyLabel = document.createElement('span');
          partyLabel.className = 'tcp-flow-party';
          var partySwatch = document.createElement('i');
          setChartColourVars(partySwatch, firstChoiceMeta.colour);
          partySwatch.setAttribute('aria-hidden', 'true');
          partyLabel.appendChild(partySwatch);
          partyLabel.appendChild(document.createTextNode(firstChoiceMeta.partyName));
          flowHeading.appendChild(partyLabel);
          var flowTotal = document.createElement('span');
          flowTotal.textContent = flow.total + ' first preference' + (flow.total === 1 ? '' : 's');
          flowHeading.appendChild(flowTotal);
          flowRow.appendChild(flowHeading);
          var flowBar = document.createElement('div');
          flowBar.className = 'tcp-flow-bar';
          var flowA = document.createElement('span');
          flowA.style.width = aShare + '%';
          setChartColourVars(flowA, metaA.colour);
          flowBar.appendChild(flowA);
          var flowB = document.createElement('span');
          flowB.style.width = (100 - aShare) + '%';
          setChartColourVars(flowB, metaB.colour);
          flowBar.appendChild(flowB);
          flowRow.appendChild(flowBar);
          var flowCounts = document.createElement('div');
          flowCounts.className = 'tcp-flow-counts';
          var flowCountA = document.createElement('span');
          flowCountA.textContent = flow.a + ' to ' + metaA.name;
          var flowCountB = document.createElement('span');
          flowCountB.textContent = flow.b + ' to ' + metaB.name;
          flowCounts.appendChild(flowCountA);
          flowCounts.appendChild(flowCountB);
          flowRow.appendChild(flowCounts);
          flowList.appendChild(flowRow);
        });
        tcpCard.appendChild(flowList);
      }
      articleResults.insertBefore(tcpCard, tableCard);
    } else if (candidateIds.length >= 2 && Number(result.formal) > 0) {
      var tcpUnavailableCard = document.createElement('div');
      tcpUnavailableCard.className = 'results-card results-tcp';
      var tcpUnavailableTitle = document.createElement('h3');
      tcpUnavailableTitle.className = 'results-card-title';
      tcpUnavailableTitle.appendChild(svgIcon('vote', 'icon-small'));
      tcpUnavailableTitle.appendChild(document.createTextNode(' Two-candidate preferred'));
      tcpUnavailableCard.appendChild(tcpUnavailableTitle);
      var tcpUnavailableNote = document.createElement('p');
      tcpUnavailableNote.className = 'count-detail';
      tcpUnavailableNote.textContent = 'Two-candidate-preferred figures are unavailable because the stored ballots do not reproduce this recorded count.';
      tcpUnavailableCard.appendChild(tcpUnavailableNote);
      articleResults.insertBefore(tcpUnavailableCard, tableCard);
    }
    options.articleParent.appendChild(articleResults);

    /* Round by round: every round of the preferential count. */
    var roundsCard = document.createElement('div');
    roundsCard.className = 'results-card results-rounds';
    var roundsTitle = document.createElement('h3');
    roundsTitle.className = 'results-card-title';
    roundsTitle.appendChild(svgIcon('list', 'icon-small'));
    roundsTitle.appendChild(document.createTextNode(' Round by round'));
    roundsCard.appendChild(roundsTitle);
    var roundsTable = document.createElement('table');
    roundsTable.className = 'results-table';
    var roundsHead = document.createElement('thead');
    var rhead = document.createElement('tr');
    var rh0 = document.createElement('th');
    rh0.setAttribute('scope', 'col');
    rh0.textContent = 'Round';
    rhead.appendChild(rh0);
    ordered.forEach(function (id) {
      var th = document.createElement('th');
      th.setAttribute('scope', 'col');
      th.className = 'num';
      th.textContent = candidateMeta(id).name;
      rhead.appendChild(th);
    });
    var rhE = document.createElement('th');
    rhE.setAttribute('scope', 'col');
    rhE.textContent = 'Eliminated';
    rhead.appendChild(rhE);
    roundsHead.appendChild(rhead);
    roundsTable.appendChild(roundsHead);
    var roundsBody = document.createElement('tbody');
    result.rounds.forEach(function (round) {
      var tr = document.createElement('tr');
      var rd = document.createElement('td');
      rd.textContent = String(round.round);
      tr.appendChild(rd);
      ordered.forEach(function (id) {
        var td = document.createElement('td');
        td.className = 'num';
        td.textContent = round.remaining.indexOf(id) === -1 ? '-' : String(round.counts[id] || 0);
        tr.appendChild(td);
      });
      var ed = document.createElement('td');
      ed.textContent = round.eliminated ? candidateMeta(round.eliminated).name : (round.winner ? 'Winner' : '');
      tr.appendChild(ed);
      roundsBody.appendChild(tr);
    });
    roundsTable.appendChild(roundsBody);
    var roundsHint = document.createElement('p');
    roundsHint.className = 'results-table-hint';
    roundsHint.textContent = 'Scroll sideways to see every candidate.';
    roundsCard.appendChild(roundsHint);
    var roundsWrap = document.createElement('div');
    roundsWrap.className = 'results-table-wrap';
    roundsWrap.setAttribute('tabindex', '0');
    roundsWrap.setAttribute('role', 'region');
    roundsWrap.setAttribute('aria-label', options.roundsLabel || 'Round by round results');
    roundsWrap.appendChild(roundsTable);
    roundsCard.appendChild(roundsWrap);
    var majorityRound = null;
    result.rounds.forEach(function (round) {
      if (round.majority && !majorityRound) majorityRound = round;
    });
    if (majorityRound) {
      var majorityNote = document.createElement('p');
      majorityNote.className = 'count-detail';
      majorityNote.textContent = candidateMeta(majorityRound.majority).name + ' reached a majority in round ' + majorityRound.round + '.';
      roundsCard.appendChild(majorityNote);
    }
    (result.notes || []).forEach(function (note) {
      var n = document.createElement('p');
      n.className = 'count-detail';
      n.textContent = note;
      roundsCard.appendChild(n);
    });
    options.roundsParent.appendChild(roundsCard);

    return ordered;
  }

  /* A converted legacy government has no presidential count to
     report: the seat winners became the cabinet. The MNN page
     still announces the ministry as the centrepiece, explains
     the conversion, and lists the original seat results. No
     vote figures are invented. */
  /* Policy tracker for one counted election. The key policy is
     the winning party's policy as counted in that election, and
     the status belongs to that election only: a later election,
     a party edit, or deleting the party does not move it. The
     tracker stores its own snapshot of the policy, party and
     winner, so it survives party edits and deletion. A recount
     that changes the winner or policy starts a fresh tracker. */
  var POLICY_STATUSES = [
    ['not-started', 'Not started'],
    ['in-progress', 'In progress'],
    ['delivered', 'Delivered'],
    ['broken', 'Broken']
  ];
  function policyStatusLabel(status) {
    var found = 'Not started';
    POLICY_STATUSES.forEach(function (entry) {
      if (entry[0] === status) found = entry[1];
    });
    return found;
  }
  function winningPolicySnapshot(election) {
    var slot = null;
    if (isCabinetElection(election) && election.formation) {
      var governing = election.formation.governingParties || [];
      governing.forEach(function (party) {
        if (party.key === election.formation.presidentPartyKey) slot = party;
      });
      if (!slot) slot = presidentSlotOf(election);
    } else {
      (election.parties || []).forEach(function (party) {
        if (party.leaderId && party.leaderId === election.winnerId) {
          slot = party;
        }
      });
      if (!slot && isCabinetElection(election)) {
        slot = presidentSlotOf(election);
      }
    }
    if (!slot) return null;
    var info = partyInfoWithFallback(slot, election);
    if (info.isIndependent || !info.policy) return null;
    return {
      policy: info.policy,
      partyName: info.name ||
        slotPartyDisplayName(slot, election.winnerName),
      winnerId: election.winnerId || '',
      winnerName: election.winnerName || '',
      colour: partyColour(slot)
    };
  }
  function policyTrackerState(election) {
    var snapshot = winningPolicySnapshot(election);
    if (!snapshot) return null;
    var tracker = election.policyTracker &&
      typeof election.policyTracker === 'object'
      ? election.policyTracker : null;
    var matches = tracker && tracker.policy === snapshot.policy &&
      tracker.winnerId === snapshot.winnerId;
    return {
      snapshot: snapshot,
      status: matches ? tracker.status : 'not-started',
      updatedAt: matches ? tracker.updatedAt : null,
      recorded: !!matches
    };
  }
  /* Options: history true renders the ended-term version for
     History, with a status badge and correction controls that
     rerender History; context names how the term ended. */
  function buildPolicyTracker(election, options) {
    options = options || {};
    var trackerState = policyTrackerState(election);
    if (!trackerState) return null;
    var snapshot = trackerState.snapshot;
    var card = document.createElement('section');
    card.className = (options.history
      ? 'history-policy-tracker' : 'results-card') + ' policy-tracker';
    card.dataset.electionId = election.id;
    setChartColourVars(card, snapshot.colour);
    var title = document.createElement(options.history ? 'h5' : 'h3');
    title.className = options.history
      ? 'gov-history-subtitle history-policy-title' : 'results-card-title';
    title.appendChild(svgIcon('book', 'icon-small'));
    title.appendChild(document.createTextNode(
      options.history ? ' Tracked policy' : ' Policy tracker'));
    card.appendChild(title);
    if (options.history) {
      var badge = document.createElement('span');
      badge.className = 'policy-status-badge policy-status-' +
        trackerState.status;
      badge.dataset.status = trackerState.status;
      badge.textContent = policyStatusLabel(trackerState.status);
      card.appendChild(badge);
    }
    var policyLine = document.createElement('p');
    policyLine.className = 'policy-tracker-policy';
    var policyLabel = document.createElement('span');
    policyLabel.className = 'party-key-policy-label';
    policyLabel.textContent = snapshot.partyName + ' key policy: ';
    policyLine.appendChild(policyLabel);
    policyLine.appendChild(document.createTextNode(snapshot.policy));
    card.appendChild(policyLine);
    var note = document.createElement('p');
    note.className = 'field-hint policy-tracker-note';
    note.textContent = options.history
      ? (options.context ? options.context + ' ' : '') +
        'Policy from ' + election.name + ', as counted in that election. ' +
        'Correct the final status here if it needs changing.' +
        (trackerState.updatedAt
          ? ' Last updated ' + formatShortDate(trackerState.updatedAt) + '.'
          : '')
      : 'This tracker is for ' + election.name +
        ' only, using the policy as counted in this election.' +
        (trackerState.updatedAt
          ? ' Last updated ' + formatShortDate(trackerState.updatedAt) + '.'
          : '');
    card.appendChild(note);
    var controls = document.createElement('div');
    controls.className = 'policy-tracker-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label',
      'Policy status for ' + election.name);
    POLICY_STATUSES.forEach(function (entry) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'policy-status-btn' +
        (trackerState.status === entry[0] ? ' is-selected' : '');
      button.dataset.status = entry[0];
      button.setAttribute('aria-pressed',
        String(trackerState.status === entry[0]));
      button.textContent = entry[1];
      button.addEventListener('click', function () {
        election.policyTracker = {
          status: entry[0],
          policy: snapshot.policy,
          partyName: snapshot.partyName,
          winnerId: snapshot.winnerId,
          winnerName: snapshot.winnerName,
          updatedAt: Date.now()
        };
        save();
        if (options.history) renderHistoryPage();
        else renderResultsPage();
        var selected = document.querySelector(
          '.policy-tracker[data-election-id="' + election.id +
          '"] .policy-status-btn.is-selected');
        if (selected) focusWithoutScroll(selected);
      });
      controls.appendChild(button);
    });
    card.appendChild(controls);
    return card;
  }

  function renderConvertedCabinetResults(election, content) {
    var reporter = reporterForElection(election);
    var record = governmentRecordFor(election);
    var formation = election.formation;
    var broadcastHeader = document.createElement('div');
    broadcastHeader.className = 'mnn-broadcast-header';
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
    var clock = document.createElement('div');
    clock.className = 'mnn-clock';
    var counted = election.countedAt ? new Date(election.countedAt) : null;
    clock.textContent = counted
      ? counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) +
        ' · ' + counted.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })
      : '';
    masthead.appendChild(clock);
    broadcastHeader.appendChild(masthead);
    var breaking = document.createElement('div');
    breaking.className = 'mnn-breaking';
    breaking.appendChild(svgIcon('zap', 'icon-small'));
    breaking.appendChild(document.createTextNode(' Official election result'));
    broadcastHeader.appendChild(breaking);
    content.appendChild(broadcastHeader);

    var article = document.createElement('article');
    article.className = 'mnn-article';
    var story = document.createElement('div');
    story.className = 'mnn-story';
    var presidentColour = DEFAULT_PARTY_COLOURS[0];
    if (formation) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) {
          presidentColour = partyColour(party);
        }
      });
    }
    setChartColourVars(story, presidentColour);
    var storyHeading = document.createElement('div');
    storyHeading.className = 'mnn-story-heading';
    var winnerMark = document.createElement('span');
    winnerMark.className = 'mnn-winner-mark';
    setChartColourVars(winnerMark, presidentColour);
    winnerMark.appendChild(svgIcon('trophy'));
    storyHeading.appendChild(winnerMark);
    var presidentPerson = formation && formation.presidentId
      ? islanderById(formation.presidentId) : null;
    if (presidentPerson) {
      storyHeading.appendChild(createTemplateAvatar(presidentPerson, 'large', presidentColour));
    }
    var storyHeadingCopy = document.createElement('div');
    storyHeadingCopy.className = 'mnn-story-heading-copy';
    var headline = document.createElement('h3');
    headline.className = 'mnn-headline';
    var governingNames = record ? governingPartyNames(record) : [];
    var headlineWinner = document.createElement('span');
    headlineWinner.className = 'mnn-headline-winner';
    if (formation && governingNames.length) {
      headlineWinner.textContent = joinNames(governingNames);
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        governingNames.length > 1 ? ' form government' : ' forms government'));
    } else {
      headlineWinner.textContent = election.winnerName || leaderElectLabel(election);
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        ' elected ' + (election.winnerTitle || 'President')));
    }
    storyHeadingCopy.appendChild(headline);
    storyHeading.appendChild(storyHeadingCopy);
    story.appendChild(storyHeading);
    var standfirst = document.createElement('p');
    standfirst.className = 'mnn-standfirst';
    var lede = formation
      ? joinNames(governingNames) + ' formed the government from ' + election.name +
        ', led by ' + (formation.presidentName || 'a ' + leaderTitleOf(election) + ' to be appointed') +
        ' as ' + (election.winnerTitle || 'President') + '.'
      : (election.winnerName || 'The ' + leaderElectLabel(election)) + ' was elected ' +
        (election.winnerTitle || 'President') + ' in ' + election.name +
        '. Cabinet to be announced.';
    var campaignParties = formation
      ? (formation.governingParties || [])
      : [presidentSlotOf(election) || {}];
    var details = [];
    campaignParties.forEach(function (snapshot) {
      var party = partyInfoWithFallback(snapshot, election);
      if (party.isIndependent || (!party.slogan && !party.policy)) return;
      var partyName = party.name ||
        slotPartyDisplayName(presidentSlotOf(election), election.winnerName);
      if (party.slogan) details.push(partyName + ' under the slogan "' + party.slogan + '"');
      if (party.policy) details.push(partyName + ' with the key policy commitment "' + party.policy + '"');
    });
    if (details.length) {
      lede += (formation ? ' The government campaigned with ' : ' The winning campaign ran ') +
        details.join(', and ') + '.';
    }
    standfirst.textContent = lede;
    story.appendChild(standfirst);
    if (reporter) {
      var byline = reporterByline(election);
      if (byline) story.appendChild(byline);
    }
    article.appendChild(story);
    article.appendChild(buildMinistrySection(election, renderResultsPage));
    content.appendChild(article);
    var convertedTracker = buildPolicyTracker(election);
    if (convertedTracker) content.appendChild(convertedTracker);

    if ((election.convertedSeatResults || []).length) {
      var seatsCard = document.createElement('div');
      seatsCard.className = 'results-card converted-seat-results';
      var seatsTitle = document.createElement('h3');
      seatsTitle.className = 'results-card-title';
      seatsTitle.appendChild(svgIcon('list', 'icon-small'));
      seatsTitle.appendChild(document.createTextNode(' Original seat vote statistics'));
      seatsCard.appendChild(seatsTitle);
      var seatsNote = document.createElement('p');
      seatsNote.className = 'count-detail';
      seatsNote.textContent = 'This government was first counted seat by seat, so there was no single presidential vote. The original seat counts are shown in full below, and those winners are the cabinet above.';
      seatsCard.appendChild(seatsNote);
      election.convertedSeatResults.forEach(function (seat) {
        var seatSection = document.createElement('section');
        seatSection.className = 'converted-seat-section';
        var seatHeading = document.createElement('h4');
        seatHeading.className = 'converted-seat-heading';
        var winnerLabel = seat.partyName === 'Independent' && seat.winnerName
          ? independentDisplayName(seat.winnerName)
          : (seat.winnerName || 'Vacant') +
            (seat.partyName ? ' (' + seat.partyName + ')' : '');
        seatHeading.textContent = seat.seatName + ': ' + winnerLabel;
        seatSection.appendChild(seatHeading);
        if (seat.families && seat.families.length) {
          var electorateLine = document.createElement('p');
          electorateLine.className = 'count-detail converted-seat-electorate';
          electorateLine.textContent = seat.families.length === 4
            ? 'Every islander could vote for this seat.'
            : joinNames(seat.families) + ' islanders could vote for this seat.';
          seatSection.appendChild(electorateLine);
        }
        if (seat.countResult && seat.candidates && seat.candidates.length) {
          seatSection.appendChild(buildVoteSummary(
            seat.countResult, seat.electorateSize, seat.candidates.length));
          var statsParent = document.createElement('div');
          statsParent.className = 'converted-seat-statistics';
          seatSection.appendChild(statsParent);
          buildVoteStatistics({
            title: seat.seatName + ': how the vote landed',
            roundsLabel: seat.seatName + ' round by round results',
            result: seat.countResult,
            candidates: seat.candidates.map(function (candidate) {
              var person = islanderById(candidate.candidateId);
              return {
                id: candidate.candidateId,
                name: person ? displayName(person) : candidate.candidateName,
                partyName: candidate.isIndependent
                  ? independentDisplayName(candidate.candidateName)
                  : candidate.partyName,
                colour: candidate.colour || DEFAULT_PARTY_COLOURS[0],
                person: person
              };
            }),
            ballots: Object.keys(seat.votes || {}).map(function (voterId) {
              return seat.votes[voterId] || [];
            }),
            swingData: null,
            articleParent: statsParent,
            roundsParent: statsParent
          });
        } else {
          var unavailable = document.createElement('p');
          unavailable.className = 'count-detail';
          unavailable.textContent = 'Detailed vote statistics for this seat were not preserved when this save was converted. Loading the original seat-election save will restore them.';
          seatSection.appendChild(unavailable);
        }
        seatsCard.appendChild(seatSection);
      });
      content.appendChild(seatsCard);
    }

    var signoff = document.createElement('p');
    signoff.className = 'mnn-signoff';
    signoff.appendChild(svgIcon('news', 'icon-small'));
    signoff.appendChild(document.createTextNode(' Thanks for watching! This has been Mii News Network.'));
    content.appendChild(signoff);
    var shareResultsButton = document.createElement('button');
    shareResultsButton.type = 'button';
    shareResultsButton.className = 'btn btn-secondary share-image-button';
    shareResultsButton.appendChild(svgIcon('share', 'icon-small'));
    shareResultsButton.appendChild(document.createTextNode(
      isMobileDevice() ? ' Share MNN report' : ' Download MNN report'));
    shareResultsButton.addEventListener('click', function () {
      try {
        shareSvgImage(
          createMnnShareSvg(election),
          1200,
          cabinetShareHeight(election),
          safeShareFileName(election.name) + '-mnn-results.png',
          'MNN results: ' + election.name,
          (election.winnerName || 'The President') + ' leads the government from ' +
            election.name + ' on ' + (state.islandName || 'the island') + '.'
        );
      } catch (error) {
        console.error(error);
        setDataStatus('Could not prepare the MNN report image.', true);
      }
    });
    content.appendChild(shareResultsButton);

    var danger = document.createElement('div');
    danger.className = 'danger-zone';
    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger';
    delBtn.appendChild(svgIcon('trash', 'icon-small'));
    delBtn.appendChild(document.createTextNode(' Delete election'));
    var delConfirm = confirmBlock(
      'Delete this election? Its government, results and history entries will disappear too. This cannot be undone.',
      'Delete', function () {
        deleteElection(election.id);
        showMainPage();
      }, function () { delConfirm.hidden = true; delBtn.hidden = false; });
    delConfirm.hidden = true;
    var delConfirmBtn = delConfirm.querySelector('.btn-danger');
    delConfirmBtn.insertBefore(svgIcon('trash', 'icon-small'), delConfirmBtn.firstChild);
    danger.appendChild(delBtn);
    danger.appendChild(delConfirm);
    content.appendChild(danger);
    delBtn.addEventListener('click', function () {
      delConfirm.hidden = false;
      delBtn.hidden = true;
    });
  }

  function renderResultsPage() {
    var election = electionById(resultsElectionId);
    var content = $('resultsContent');
    /* Keep the vote breakdown as the user left it across in-place
       rerenders (policy status, formation choices). Opening the
       page afresh, or for a different election, starts collapsed. */
    if (resultsVotesResetPending ||
        resultsVotesState.electionId !== resultsElectionId) {
      resultsVotesState = { electionId: resultsElectionId,
        open: false, openVoters: {} };
      resultsVotesResetPending = false;
    } else {
      var previousToggle = content.querySelector('.results-votes-toggle');
      if (previousToggle) {
        resultsVotesState.open =
          previousToggle.getAttribute('aria-expanded') === 'true';
        resultsVotesState.openVoters = {};
        Array.prototype.forEach.call(
          content.querySelectorAll('.results-votes-list .manual-voter-card[open]'),
          function (card) {
            resultsVotesState.openVoters[card.dataset.voterId] = true;
          });
      }
    }
    content.innerHTML = '';
    if (!election) { showMainPage(); return; }
    $('resultsPageTitle').textContent = election.name + ' results';
    updateResultsTooltip(election);
    if (isCabinetElection(election) && !election.countResult &&
        (election.formation || election.winnerName)) {
      renderConvertedCabinetResults(election, content);
      return;
    }
    var result = election.countResult;
    if (!result || !election.winnerName) {
      var none = document.createElement('p');
      none.className = 'page-sub';
      none.textContent = 'This election has not been counted yet.';
      content.appendChild(none);
      return;
    }
    var staleBanner = document.createElement('p');
    staleBanner.id = 'resultsStaleBanner';
    staleBanner.className = 'stale-result-note';
    staleBanner.textContent = 'Votes changed since this result was counted. Regenerate the votes from the election page to run it again.';
    staleBanner.hidden = !election.resultStale;
    content.appendChild(staleBanner);
    var candidateIds = getCandidateIds(election);
    result = resultWithTcp(result, electionBallots(election), candidateIds);
    var reporter = reporterForElection(election);
    var winner = islanderById(result.winner);
    var winParty = winningPartyOf(election);
    var winColour = winParty ? partyColour(winParty) : DEFAULT_PARTY_COLOURS[0];
    var winInk = inkOn(winColour);
    var firstCounts = (result.rounds[0] && result.rounds[0].counts) || {};

    /* MNN broadcast: a studio masthead, an editorial winner card,
       then visual summaries of the count. */
    var broadcastHeader = document.createElement('div');
    broadcastHeader.className = 'mnn-broadcast-header';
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
    var clock = document.createElement('div');
    clock.className = 'mnn-clock';
    var counted = election.countedAt ? new Date(election.countedAt) : null;
    var clockText = counted ? counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + counted.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '';
    clock.textContent = clockText;
    masthead.appendChild(clock);
    broadcastHeader.appendChild(masthead);

    var breaking = document.createElement('div');
    breaking.className = 'mnn-breaking';
    breaking.appendChild(svgIcon('zap', 'icon-small'));
    breaking.appendChild(document.createTextNode(' Official election result'));
    broadcastHeader.appendChild(breaking);
    content.appendChild(broadcastHeader);

    /* Top story: the winner as the headline, with a lede built from
       the count and the winning party's slogan. */
    var article = document.createElement('article');
    article.className = 'mnn-article';
    var story = document.createElement('div');
    story.className = 'mnn-story';
    setChartColourVars(story, winColour);
    var storyHeading = document.createElement('div');
    storyHeading.className = 'mnn-story-heading';
    var winnerMark = document.createElement('span');
    winnerMark.className = 'mnn-winner-mark';
    setChartColourVars(winnerMark, winColour);
    winnerMark.appendChild(svgIcon('trophy'));
    storyHeading.appendChild(winnerMark);
    if (winner) storyHeading.appendChild(createTemplateAvatar(winner, 'large', winColour));
    var storyHeadingCopy = document.createElement('div');
    storyHeadingCopy.className = 'mnn-story-heading-copy';
    var headline = document.createElement('h3');
    headline.className = 'mnn-headline';
    var headlineWinner = document.createElement('span');
    headlineWinner.className = 'mnn-headline-winner';
    var cabinetRecord = isCabinetElection(election) && election.formation
      ? governmentRecordFor(election) : null;
    var governingNames = cabinetRecord ? governingPartyNames(cabinetRecord) : [];
    if (isCabinetElection(election) && election.formation && governingNames.length) {
      headlineWinner.textContent = joinNames(governingNames);
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        governingNames.length > 1 ? ' form government' : ' forms government'));
    } else if (isCabinetElection(election)) {
      headlineWinner.textContent = winner ? winner.name : election.winnerName;
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        ' elected ' + (election.winnerTitle || 'President')));
    } else {
      headlineWinner.textContent = winner ? winner.name : election.winnerName;
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(' wins ' + election.name));
    }
    storyHeadingCopy.appendChild(headline);
    storyHeading.appendChild(storyHeadingCopy);
    story.appendChild(storyHeading);
    var standfirst = document.createElement('p');
    standfirst.className = 'mnn-standfirst';
    var winSlot = null;
    election.parties.forEach(function (p) { if (p.leaderId === result.winner) winSlot = p; });
    var storyMeta = document.createElement('p');
    storyMeta.className = 'mnn-story-meta';
    var sw2 = document.createElement('span');
    sw2.className = 'party-swatch';
    setChartColourVars(sw2, winColour);
    sw2.setAttribute('aria-hidden', 'true');
    storyMeta.appendChild(sw2);
    var winPartyName2 = slotPartyDisplayName(winSlot, winner ? winner.name : election.winnerName);
    storyMeta.appendChild(document.createTextNode(' ' + winPartyName2));
    storyHeading.appendChild(storyMeta);
    var runnerId = null;
    if (result.tcp && result.tcp.candidates && result.tcp.candidates.length === 2) {
      runnerId = result.tcp.candidates[0] === result.winner ? result.tcp.candidates[1] : result.tcp.candidates[0];
    }
    var runner = runnerId
      ? candidatePersonForElection(election, runnerId) : null;
    var lede;
    if (isCabinetElection(election) && election.formation) {
      lede = (winner ? winner.name : election.winnerName) + ' has won ' + election.name +
        ' and leads the new government as ' + (election.winnerTitle || 'President') +
        ' of ' + (state.islandName || 'the island') + '. ' +
        joinNames(governingNames) +
        (governingNames.length > 1 ? ' form the government' : ' forms the government') +
        ' with a cabinet of ' + election.formation.cabinet.length +
        (election.formation.cabinet.length === 1 ? ' portfolio.' : ' portfolios.');
    } else if (isCabinetElection(election)) {
      lede = (winner ? winner.name : election.winnerName) + ' has been elected ' +
        (election.winnerTitle || 'President') + ' in ' + election.name +
        '. Cabinet to be announced: the government is still to be formed, ' +
        'and the current government stays in office until then.';
    } else {
      lede = (winner ? winner.name : election.winnerName) + ' has won ' + election.name + ' and will be the ' + election.winnerTitle + ' of ' + (state.islandName || 'the island') + '.';
    }
    if (runner) lede += ' ' + (winner ? winner.name : election.winnerName) + ' finished ahead of ' + runner.name + ' in the final count.';
    if (winSlot) {
      var winPartyName = slotPartyDisplayName(winSlot, winner ? winner.name : election.winnerName);
      var partyDetails = [];
      if (winSlot.slogan) partyDetails.push('under the slogan "' + winSlot.slogan + '"');
      if (winSlot.policy) partyDetails.push('with the key policy commitment "' + winSlot.policy + '"');
      if (partyDetails.length) lede += ' The ' + winPartyName + ' campaigned ' + partyDetails.join(', ') + '.';
    }
    standfirst.textContent = lede;
    story.appendChild(standfirst);
    if (reporter) {
      var byline = reporterByline(election);
      if (byline) story.appendChild(byline);
    }
    story.appendChild(buildVoteSummary(result,
      electorateSizeFor(election,
        (Number(result.formal) || 0) + (Number(result.informal) || 0)),
      candidateIds.length));
    article.appendChild(story);
    if (isCabinetElection(election)) {
      article.appendChild(buildMinistrySection(election, renderResultsPage));
    }
    content.appendChild(article);
    var policyTracker = buildPolicyTracker(election);
    if (policyTracker) content.appendChild(policyTracker);
    /* Electoral swing versus the previous counted election of the
       same type or office, matched by party or independent. */
    var swingData = electoralSwingFor(election);
    var ordered = buildVoteStatistics({
      title: 'How the vote landed',
      election: election,
      result: result,
      candidates: candidateIds.map(function (id) {
        var person = islanderById(id);
        var slot = null;
        election.parties.forEach(function (party) {
          if (party.leaderId === id) slot = party;
        });
        return {
          id: id,
          name: person ? displayName(person)
            : (recordedCandidateName(election, id) || id),
          partyName: slotPartyDisplayName(slot,
            person ? displayName(person)
              : recordedCandidateName(election, id)),
          colour: slot ? partyColour(slot) : DEFAULT_PARTY_COLOURS[0],
          person: person
        };
      }),
      ballots: electionBallots(election),
      swingData: swingData,
      articleParent: article,
      roundsParent: content
    });

    /* Ballot insights, the MNN signoff: candidate finishes and voter
       preferences, including transfers to the final winner. The
       seeded selection keeps each election's stories consistent. */
    var reactCard = document.createElement('div');
    reactCard.className = 'results-card results-reactions';
    var reactTitle = document.createElement('h3');
    reactTitle.className = 'results-card-title';
    reactTitle.appendChild(svgIcon('users', 'icon-small'));
    reactTitle.appendChild(document.createTextNode(' Ballot insights'));
    reactCard.appendChild(reactTitle);
    var reactIntro = document.createElement('p');
    reactIntro.className = 'mnn-reactions-intro';
    reactIntro.textContent = "Residents' preferences show how the final count took shape.";
    reactCard.appendChild(reactIntro);
    var reactList = document.createElement('div');
    reactList.className = 'mnn-reactions';
    /* Where each candidate finished, from the rounds. */
    function candidateFinish(id) {
      if (id === result.winner) return { outcome: 'won', votes: (result.tcp && result.tcp.counts) ? (result.tcp.counts[id] || 0) : (firstCounts[id] || 0) };
      if (runnerId && id === runnerId) return { outcome: 'second', votes: (result.tcp && result.tcp.counts) ? (result.tcp.counts[id] || 0) : (firstCounts[id] || 0) };
      for (var r = 0; r < result.rounds.length; r++) {
        if (result.rounds[r].eliminated === id) {
          return { outcome: 'eliminated', round: result.rounds[r].round, votes: result.rounds[r].counts[id] || 0 };
        }
      }
      return { outcome: 'eliminated', round: result.rounds.length, votes: firstCounts[id] || 0 };
    }
    var reactPool = [];
    candidateIds.forEach(function (id) {
      /* A deleted candidate is kept as a former islander, so
         their reaction still shows with the recorded name. */
      var cand = candidatePersonForElection(election, id);
      if (!cand) return;
      var fin = candidateFinish(id);
      var line;
      if (fin.outcome === 'won') {
        line = REACTION_LINES.won(cand, fin.votes, result.formal);
      } else if (fin.outcome === 'second') {
        var winName = winner ? winner.name : election.winnerName;
        var winVotes = (result.tcp && result.tcp.counts) ? (result.tcp.counts[result.winner] || 0) : 0;
        line = REACTION_LINES.second(cand, fin.votes, winName, winVotes);
      } else {
        line = REACTION_LINES.eliminated(cand, fin.round, fin.votes);
      }
      var reactionParty = election.parties.filter(function (party) { return party.leaderId === id; })[0];
      reactPool.push({
        id: id,
        name: displayName(cand),
        person: cand,
        colour: reactionParty ? partyColour(reactionParty) : '',
        line: line,
        icon: fin.outcome === 'won' ? 'trophy' : fin.outcome === 'second' ? 'chart' : 'close',
        kind: fin.outcome === 'won' ? 'winner' : fin.outcome === 'second' ? 'runner-up' : 'eliminated'
      });
    });
    var eligibleVoters = eligibleVoterIdSet(election);
    state.islanders.forEach(function (voter) {
      if (!eligibleVoters[voter.id]) return;
      if (candidateIds.indexOf(voter.id) !== -1) return;
      var ranking = election.votes[voter.id] || [];
      var pick = ranking[0]
        ? candidatePersonForElection(election, ranking[0]) : null;
      if (!pick) return;
      var winnerRank = ranking.indexOf(result.winner);
      var runnerRank = runnerId ? ranking.indexOf(runnerId) : -1;
      var transferredToWinner = isFormalBallot(ranking, candidateIds) &&
        pick.id !== result.winner &&
        winnerRank !== -1 &&
        runnerRank !== -1 &&
        winnerRank < runnerRank;
      var line2;
      var reactionKind;
      var reactionIcon;
      var winnerPerson = winner ||
        candidatePersonForElection(election, result.winner);
      if (transferredToWinner && winnerPerson && runner) {
        line2 = REACTION_LINES.transferred(voter, pick, winnerPerson, runner);
        reactionKind = 'transfer';
        reactionIcon = 'chart';
      } else {
        line2 = pick.id === result.winner
          ? REACTION_LINES.backedWinner(voter, pick)
          : REACTION_LINES.votedFirst(voter, pick);
        reactionKind = pick.id === result.winner ? 'backed-winner' : 'first-choice';
        reactionIcon = pick.id === result.winner ? 'check' : 'vote';
      }
      reactPool.push({
        id: voter.id,
        name: displayName(voter),
        person: voter,
        line: line2,
        icon: reactionIcon,
        kind: reactionKind
      });
    });
    /* Keep results repeatable, show both finalists, and prioritize
       actual transfers before filling any remaining slots at random. */
    var seedStr = election.id + '|' + (election.countedAt || 0);
    var seed = 0;
    for (var si = 0; si < seedStr.length; si++) seed = ((seed * 31) + seedStr.charCodeAt(si)) >>> 0;
    function seededRandom() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function shuffle(arr) {
      for (var sh = arr.length - 1; sh > 0; sh--) {
        var j = Math.floor(seededRandom() * (sh + 1));
        var tmp = arr[sh];
        arr[sh] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }
    var finalists = reactPool.filter(function (rp) {
      return rp.id === result.winner || (runnerId && rp.id === runnerId);
    });
    var rest = reactPool.filter(function (rp) { return finalists.indexOf(rp) === -1; });
    var transfers = shuffle(rest.filter(function (rp) { return rp.kind === 'transfer'; }));
    var otherReactions = shuffle(rest.filter(function (rp) { return rp.kind !== 'transfer'; }));
    var shown = finalists.concat(transfers.slice(0, 4));
    shown = shown.concat(otherReactions.slice(0, Math.max(0, 6 - shown.length)));
    shown.forEach(function (rp) {
      var row = document.createElement('div');
      row.className = 'mnn-reaction mnn-reaction--' + rp.kind;
      if (rp.person) row.appendChild(createTemplateAvatar(rp.person, 'small', rp.colour));
      else row.appendChild(svgIcon(rp.icon, 'mnn-reaction-icon'));
      var copy = document.createElement('div');
      copy.className = 'mnn-reaction-copy';
      var who = document.createElement('p');
      who.className = 'mnn-reaction-name';
      who.textContent = rp.name;
      copy.appendChild(who);
      var what = document.createElement('p');
      what.className = 'mnn-reaction-text';
      what.textContent = rp.line;
      copy.appendChild(what);
      row.appendChild(copy);
      reactList.appendChild(row);
    });
    reactCard.appendChild(reactList);
    content.appendChild(reactCard);

    /* Signoff, as the broadcast closes. */
    var signoff = document.createElement('p');
    signoff.className = 'mnn-signoff';
    signoff.appendChild(svgIcon('news', 'icon-small'));
    signoff.appendChild(document.createTextNode(' Thanks for watching! This has been Mii News Network.'));
    content.appendChild(signoff);
    var shareResultsButton = document.createElement('button');
    shareResultsButton.type = 'button';
    shareResultsButton.className = 'btn btn-secondary share-image-button';
    shareResultsButton.appendChild(svgIcon('share', 'icon-small'));
    shareResultsButton.appendChild(document.createTextNode(isMobileDevice() ? ' Share MNN report' : ' Download MNN report'));
    shareResultsButton.addEventListener('click', function () {
      try {
        shareSvgImage(
          createMnnShareSvg(election),
          1200,
          mnnShareHeight(election),
          safeShareFileName(election.name) + '-mnn-results.png',
          'MNN results: ' + election.name,
          isCabinetElection(election)
            ? (election.formation
              ? joinNames(governingNames) + ' form government on ' + (state.islandName || 'the island') + '.'
              : (winner ? winner.name : election.winnerName) + ' elected ' +
                (election.winnerTitle || 'President') + ' on ' + (state.islandName || 'the island') + '.')
            : (winner ? winner.name : election.winnerName) + ' wins ' + election.name + ' on ' + (state.islandName || 'the island') + '.'
        );
      } catch (error) {
        console.error(error);
        setDataStatus('Could not prepare the MNN report image.', true);
      }
    });
    content.appendChild(shareResultsButton);

    /* Vote breakdown: minimised by default. Expand it to see and
       change each voter's ranking, then rerun the count. */
    var votesCard = document.createElement('div');
    votesCard.className = 'results-card results-votes';
    var votesToggle = document.createElement('button');
    votesToggle.type = 'button';
    votesToggle.className = 'results-votes-toggle';
    votesToggle.setAttribute('aria-expanded',
      resultsVotesState.open ? 'true' : 'false');
    votesToggle.setAttribute('aria-controls', 'resultsVotesBody');
    var votesToggleText = document.createElement('span');
    votesToggleText.appendChild(svgIcon('ballot', 'icon-small'));
    var votesToggleLabel = document.createElement('span');
    votesToggleLabel.textContent = 'Vote breakdown';
    votesToggleText.appendChild(votesToggleLabel);
    var votesTotal = document.createElement('span');
    votesTotal.className = 'results-votes-total';
    var eligibleCount = electorateSizeFor(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0));
    votesTotal.textContent = eligibleCount +
      (eligibleCount === 1 ? ' eligible voter' : ' eligible voters');
    votesToggleText.appendChild(votesTotal);
    var votesToggleIcon = svgIcon('back',
      resultsVotesState.open ? 'icon-up' : 'icon-down');
    votesToggle.appendChild(votesToggleText);
    votesToggle.appendChild(votesToggleIcon);
    votesCard.appendChild(votesToggle);
    var votesBody = document.createElement('div');
    votesBody.className = 'results-votes-body';
    votesBody.id = 'resultsVotesBody';
    votesBody.hidden = !resultsVotesState.open;
    var votesRendered = false;
    votesToggle.addEventListener('click', function () {
      votesBody.hidden = !votesBody.hidden;
      votesToggle.setAttribute('aria-expanded', votesBody.hidden ? 'false' : 'true');
      votesToggleIcon.setAttribute('class', 'icon ' + (votesBody.hidden ? 'icon-down' : 'icon-up'));
      /* The breakdown is built on first expand, not when the page
         loads, so a long voter list costs nothing until it is
         opened. */
      if (!votesBody.hidden && !votesRendered) {
        votesRendered = true;
        renderManualVotes(election, manual, true, true);
      }
    });
    var votesHint = document.createElement('p');
    votesHint.className = 'results-votes-hint';
    votesHint.appendChild(svgIcon('info', 'icon-small'));
    votesHint.appendChild(document.createTextNode(
      ' The count is locked once the result is generated. Regenerate the votes from the election page to run it again.'));
    votesBody.appendChild(votesHint);
    var manual = document.createElement('div');
    manual.className = 'results-votes-list';
    votesBody.appendChild(manual);
    if (resultsVotesState.open) {
      /* Rebuilt while expanded: build the list now and reopen the
         voter cards that were open, instead of collapsing. */
      votesRendered = true;
      renderManualVotes(election, manual, true, true);
      Array.prototype.forEach.call(
        manual.querySelectorAll('.manual-voter-card'),
        function (card) {
          card.open = !!resultsVotesState.openVoters[card.dataset.voterId];
        });
    }
    var rerunBtn = document.createElement('button');
    rerunBtn.type = 'button';
    rerunBtn.className = 'btn btn-primary';
    rerunBtn.appendChild(svgIcon('reset', 'icon-small'));
    rerunBtn.appendChild(document.createTextNode(' Rerun the count'));
    rerunBtn.addEventListener('click', function () {
      /* A fresh rerun starts from the current votes, so any
         tie-break choice made for earlier votes must not decide
         this one. (A choice made in the tie area below is set
         after this, by that button's own handler.) */
      election.tieBreaks = {};
      save();
      rerunResultsCount();
    });
    /* Counted results are locked in both election types, so no rerun button. */
    /* A rerun that ties is decided here, on the results page:
       the same choice the election page offers, with the rule
       stated, so a counted election never needs a dead end. */
    var rerunTieArea = document.createElement('div');
    rerunTieArea.className = 'tie-break-area';
    rerunTieArea.hidden = !resultsTie;
    var rerunTieText = document.createElement('p');
    rerunTieText.className = 'tie-break-text';
    if (resultsTie) {
      var tieVotes = resultsTie.counts[resultsTie.candidates[0]];
      rerunTieText.textContent =
        'The rerun tied at ' + tieVotes + ' votes each in the final round. Choose the winner. Ties are broken by first preferences, then elimination ties are decided by lot. You only choose when the final two are tied.'
    }
    rerunTieArea.appendChild(rerunTieText);
    var rerunTieOptions = document.createElement('div');
    rerunTieOptions.className = 'tie-break-options';
    if (resultsTie) {
      resultsTie.candidates.forEach(function (id) {
        var cand = islanderById(id);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-secondary';
        btn.textContent =
          (cand ? displayName(cand)
            : (recordedCandidateName(election, id) || id)) + ' wins';
        btn.addEventListener('click', function () {
          if (!election.tieBreaks) election.tieBreaks = {};
          election.tieBreaks[String(resultsTie.round)] = { winner: id };
          resultsTie = null;
          save();
          rerunResultsCount();
        });
        rerunTieOptions.appendChild(btn);
      });
    }
    rerunTieArea.appendChild(rerunTieOptions);
    votesBody.appendChild(rerunTieArea);
    votesCard.appendChild(votesBody);
    content.appendChild(votesCard);
    var regenerateBtn = document.createElement('button');
    regenerateBtn.type = 'button';
    regenerateBtn.className = 'btn btn-secondary';
    regenerateBtn.textContent = 'Regenerate votes';
    regenerateBtn.addEventListener('click', function () { showElectionPage(election.id); });
    content.appendChild(regenerateBtn);

    /* A counted election can be deleted too, from its results page.
       The confirm is inline, as on the election page. */
    var danger = document.createElement('div');
    danger.className = 'danger-zone';
    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger';
    delBtn.appendChild(svgIcon('trash', 'icon-small'));
    delBtn.appendChild(document.createTextNode(' Delete election'));
    var delConfirm = confirmBlock(isCabinetElection(election)
      ? 'Delete this election? Its government, results and history entries will disappear too. This cannot be undone.'
      : 'Delete this election? Its results and history entries will disappear too. This cannot be undone.', 'Delete', function () {
      deleteElection(election.id);
      showMainPage();
    }, function () { delConfirm.hidden = true; delBtn.hidden = false; });
    delConfirm.hidden = true;
    var delConfirmBtn = delConfirm.querySelector('.btn-danger');
    delConfirmBtn.insertBefore(svgIcon('trash', 'icon-small'), delConfirmBtn.firstChild);
    danger.appendChild(delBtn);
    danger.appendChild(delConfirm);
    content.appendChild(danger);
    delBtn.addEventListener('click', function () { delConfirm.hidden = false; delBtn.hidden = true; });
  }

  /* Rerun the count from the results page, without the timer: the
     result is already on screen, so the new count lands at once. */
  function rerunResultsCount() {
    var election = electionById(resultsElectionId);
    if (!election || electionIsCounted(election)) return;
    var candidateIds = getCandidateIds(election);
    if (candidateIds.length !== election.candidateCount) return;
    var ballots = electionBallots(election);
    var result = countPreferential(ballots, candidateIds, election.tieBreaks || {},
      lotCountOptions(ballots, candidateIds));
    if (result.status === 'tie') {
      resultsTie = result.tie;
      renderResultsPage();
      return;
    }
    if (!result.winner) {
      /* No formal votes: the old result no longer describes this
         election, so it is cleared rather than left on display. */
      resultsTie = null;
      if (isCabinetElection(election)) clearGovernmentResult(election);
      election.countResult = null;
      election.countedAt = null;
      election.winnerName = null;
      election.winnerId = null;
      election.resultStale = false;
      election.tieBreaks = {};
      save();
      renderResultsPage();
      renderMainPage();
      setDataStatus('No formal votes. Complete the rankings, then rerun the count.', true);
      return;
    }
    var previousWinnerId = election.winnerId;
    var winner = islanderById(result.winner);
    var cabinetWinnerChanged = isCabinetElection(election) &&
      previousWinnerId && previousWinnerId !== result.winner &&
      !!election.formation;
    if (cabinetWinnerChanged) clearGovernmentResult(election);
    election.countResult = result;
    snapshotCountedCandidateNames(election);
    election.countedAt = Date.now();
    lockElectorateSnapshotForCount(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0),
      election.countedAt);
    election.winnerId = result.winner;
    election.winnerName = winner ? winner.name : (election.winnerName || '');
    election.resultStale = false;
    state.activeElectionId = election.id;
    rebuildOfficeIfEnded(election);
    save();
    renderResultsPage();
    renderMainPage();
    /* A winner change leaves the earlier transfer behind; say so
       rather than quietly dropping it. */
    if (cabinetWinnerChanged) {
      setDataStatus('The winner changed, so the earlier government for this election no longer applies. Form the new government from the results page.', false);
    } else if (previousWinnerId && previousWinnerId !== result.winner) {
      var staleTransfers = (state.transfers || []).filter(function (transfer) { return transfer.electionId === election.id; });
      if (staleTransfers.length) setDataStatus('The winner changed, so the earlier transfer for this election no longer applies.', false);
    }
  }

  $('resultsBack').addEventListener('click', function () { leaveResultsPage(); });

  $('historyBack').addEventListener('click', function () { showMainPage(); });

  $('officialsBack').addEventListener('click', function () { showMainPage(); });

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

  /* The divider button between the newest two main-page votes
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
      ? '- SEE LESS -'
      : '- SEE MORE (' + olderCount + ' older) -';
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

  function renderElections() {
    var list = $('electionList');
    var editButton = $('editElectionsBtn');
    editButton.setAttribute('aria-pressed', String(electionEditMode));
    var editButtonLabel = electionEditMode ? 'Done managing elections' : 'Manage elections';
    editButton.setAttribute('aria-label', editButtonLabel);
    editButton.title = editButtonLabel;
    list.innerHTML = '';
    var sorted = state.elections.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    if (sorted.length < 3) showOlderElections = false;
    var olderElectionCount = Math.max(0, sorted.length - 2);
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
      if (electionIndex === 2) {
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
      if (electionIndex >= 2) {
        li.id = 'olderElectionItem' + (electionIndex - 2);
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

  /* Referendums on the main page, most recent first. A counted
     referendum is locked: no Edit button, just the result and a
     "See result" button. Clicking a row opens the referendum page. */
  function renderReferendums() {
    var list = $('referendumList');
    list.innerHTML = '';
    var sorted = state.referendums.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    if (sorted.length < 3) showOlderReferendums = false;
    var olderReferendumCount = Math.max(0, sorted.length - 2);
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
      if (referendumIndex === 2) {
        list.appendChild(mainListOlderToggle(
          'referendums', olderReferendumCount, showOlderReferendums,
          olderReferendumControls, function () {
            showOlderReferendums = !showOlderReferendums;
            renderReferendums();
          }));
      }
      var li = document.createElement('li');
      li.className = 'election-item';
      if (referendumIndex >= 2) {
        li.id = 'olderReferendumItem' + (referendumIndex - 2);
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
        var namedParty = !!(slot && !independent && slot.name &&
          slot.name !== 'Independent');
        var candidateRow = {
          candidateId: id,
          candidateName: person ? displayName(person)
            : (recordedCandidateName(election, id) || id),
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
        itemId: item.id, itemName: item.name, percent: pollPercent,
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

  /* Polling history page, formatted like a polling aggregator:
     headline latest figures first, then a trend chart for one
     selected vote, then a compact table of saved polls. Detail
     lives in the chart data table, not in slabs of text. */
  function pollHistoryGroups(chronological) {
    var groups = {};
    var order = [];
    chronological.forEach(function (poll) {
      var key = poll.kind + ':' + poll.itemId;
      if (!groups[key]) {
        groups[key] = {
          key: key, kind: poll.kind, itemId: poll.itemId,
          itemName: poll.itemName, polls: []
        };
        order.push(key);
      }
      groups[key].itemName = poll.itemName;
      groups[key].convertedFromSeats = poll.convertedFromSeats === true;
      /* Renamed items show their current name; deleted items keep
         the snapshot name from their latest poll. Grouping is by
         kind and item id, so same-name elections stay separate. */
      var currentElection = poll.kind === 'referendum' ? null : electionById(poll.itemId);
      var currentReferendum = poll.kind === 'referendum'
        ? state.referendums.filter(function (ref) { return ref.id === poll.itemId; })[0]
        : null;
      if (currentElection) groups[key].itemName = currentElection.name;
      if (currentReferendum) groups[key].itemName = currentReferendum.question;
      groups[key].itemDeleted = !currentElection && !currentReferendum;
      groups[key].polls.push(poll);
    });
    return order.map(function (key) { return groups[key]; }).sort(function (a, b) {
      return b.polls[b.polls.length - 1].conductedAt -
        a.polls[a.polls.length - 1].conductedAt;
    });
  }

  function pollRowColour(row) {
    return pollRowIsIndependent(row)
      ? independentColourForRecord(row,
          pollIndependentCandidateId(row), row.colour)
      : row.colour;
  }

  function pollPartyLogo(row) {
    var party = row.partyId ? partyById(row.partyId) : null;
    var logoId = Number.isInteger(row.logoId) ? row.logoId
      : (party ? party.logoId : defaultPartyLogoId(row.partyKey || row.partyName));
    var colour = pollRowIsIndependent(row)
      ? independentColourForRecord(row,
          pollIndependentCandidateId(row), row.colour)
      : row.colour;
    return createPartyLogo(colour, logoId, 'small');
  }

  function pollChangeChip(currentShare, previousShare, options) {
    var chip = document.createElement('span');
    chip.className = 'polling-change-chip';
    if (previousShare === null || previousShare === undefined) {
      chip.classList.add('is-new');
      chip.textContent = options && options.newLabel ? options.newLabel : 'First poll';
      return chip;
    }
    var delta = currentShare - previousShare;
    var iconName = Math.abs(delta) < 0.05 ? 'steady' : (delta > 0 ? 'trend-up' : 'trend-down');
    chip.classList.add(delta > 0.05 ? 'is-up' : (delta < -0.05 ? 'is-down' : 'is-steady'));
    chip.appendChild(svgIcon(iconName, 'polling-change-icon'));
    var text = document.createElement('span');
    text.textContent = Math.abs(delta) < 0.05
      ? 'Steady'
      : (delta > 0 ? '+' : '-') + formatPollPoints(delta).replace(' points', '').replace(' point', '') + ' pts';
    chip.appendChild(text);
    var comparison = options && options.comparison
      ? options.comparison : 'the previous recorded poll';
    chip.setAttribute('aria-label', Math.abs(delta) < 0.05
      ? 'Unchanged since ' + comparison
      : (delta > 0 ? 'Up ' : 'Down ') + formatPollPoints(delta) +
        ' since ' + comparison);
    return chip;
  }

  function formatPollDateShort(ts) {
    return new Date(ts).toLocaleDateString('en-AU', {
      day: 'numeric', month: 'short'
    });
  }

  /* Series for one polled item: one line per party, or Yes and
     No for a referendum. Points carry the poll index so parties
     missing from a poll simply have no dot there. */
  function pollSeriesForGroup(group, field) {
    if (group.kind === 'referendum') {
      return [
        {
          key: 'yes', name: 'Yes', colour: '#0b6e00', logoRow: null,
          points: group.polls.map(function (poll, index) {
            return { index: index, share: poll.yesShare, poll: poll };
          })
        },
        {
          key: 'no', name: 'No', colour: '#b3261e', logoRow: null,
          points: group.polls.map(function (poll, index) {
            return { index: index, share: poll.noShare, poll: poll };
          })
        }
      ];
    }
    var shareField = field || 'partyShares';
    var keys = [];
    group.polls.forEach(function (poll) {
      (poll[shareField] || []).forEach(function (row) {
        if (keys.indexOf(row.partyKey) === -1) keys.push(row.partyKey);
      });
    });
    return keys.map(function (partyKey) {
      var latestRow = null;
      var latestPoll = null;
      var points = [];
      group.polls.forEach(function (poll, index) {
        var row = null;
        (poll[shareField] || []).forEach(function (candidate) {
          if (candidate.partyKey === partyKey) row = candidate;
        });
        if (!row) return;
        latestRow = row;
        latestPoll = poll;
        points.push({
          index: index, share: row.share, poll: poll, row: row,
          name: pollPartyDisplayName(row, poll),
          colour: pollRowColour(row),
          pairKeys: (poll[shareField] || []).map(function (entry) {
            return entry.partyKey;
          }).sort()
        });
      });
      return {
        key: partyKey,
        name: latestRow
          ? pollPartyDisplayName(latestRow, latestPoll) : partyKey,
        colour: latestRow
          ? (pollRowIsIndependent(latestRow)
              ? independentColourForRecord(latestRow,
                  pollIndependentCandidateId(latestRow), latestRow.colour)
              : latestRow.colour)
          : DEFAULT_PARTY_COLOURS[0],
        logoRow: latestRow,
        inLatestPoll: !!latestPoll && latestPoll === group.polls
          .filter(function (poll) {
            return (poll[shareField] || []).length > 0;
          }).pop(),
        points: points
      };
    }).sort(function (a, b) {
      var aLatest = a.points[a.points.length - 1];
      var bLatest = b.points[b.points.length - 1];
      return (bLatest ? bLatest.share : 0) - (aLatest ? aLatest.share : 0);
    });
  }

  function pollTrendChart(group, series, options) {
    var shareKind = options && options.shareKind ? options.shareKind : 'first-preference';
    var ns = 'http://www.w3.org/2000/svg';
    var width = 560, height = 220;
    var left = 34, top = 14, bottom = 32;
    /* Reserve enough room on the right for the longest end label
       at its actual position. Label text is 13px bold in the body
       font, which is wider on some systems than others, so the
       per-character widths below are deliberately generous: a
       five-character label such as 20.8% needs about 44 units,
       plus the 9-unit gap from its dot and 6 units of padding.
       Short labels keep the standard 48-unit reserve, so the plot
       only narrows when a long label would otherwise clip. A
       party absent from the latest poll labels its last recorded
       point, which can sit close to the right edge when there are
       many polls, so its position counts too. */
    function endLabelWidth(text) {
      var labelWidth = 0;
      text.split('').forEach(function (character) {
        labelWidth += character === '%' ? 13.2
          : (character === '.' ? 4.6
            : (character === ' ' ? 4.5 : 8.6));
      });
      return labelWidth;
    }
    var count = group.polls.length;
    var right = 48;
    for (var reservePass = 0; reservePass < 6; reservePass++) {
      var candidatePlotW = width - left - right;
      var worstOverflow = 0;
      var worstFactor = 1;
      series.forEach(function (line) {
        var latest = line.points[line.points.length - 1];
        if (!latest) return;
        var fraction = count === 1 ? 0.5 : latest.index / (count - 1);
        var labelText = line.inLatestPoll === false
          ? formatPollDateShort(latest.poll.conductedAt)
          : formatPollShare(latest.share);
        var labelRight = left + candidatePlotW * fraction + 9 +
          endLabelWidth(labelText) + 6;
        if (labelRight - width > worstOverflow) {
          worstOverflow = labelRight - width;
          worstFactor = Math.max(fraction, 0.25);
        }
      });
      if (worstOverflow <= 0) break;
      right += Math.ceil(worstOverflow / worstFactor);
    }
    var plotW = width - left - right;
    var plotH = height - top - bottom;
    var maxShare = 20;
    series.forEach(function (line) {
      line.points.forEach(function (point) {
        if (point.share > maxShare) maxShare = point.share;
      });
    });
    maxShare = Math.min(100, Math.ceil(maxShare / 10) * 10);
    function xFor(index) {
      return count === 1 ? left + plotW / 2 : left + plotW * index / (count - 1);
    }
    function yFor(share) {
      return top + plotH * (1 - share / maxShare);
    }
    function el(tag, attrs, parent, text) {
      var node = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      if (text !== undefined) node.textContent = text;
      if (parent) parent.appendChild(node);
      return node;
    }
    var svg = el('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      'class': 'polling-trend-chart',
      role: 'img',
      'aria-label': (shareKind === 'two-candidate-preferred' ? 'Two-candidate-preferred trend chart for ' : 'Trend chart for ') + group.itemName + '. ' + series.map(function (line) {
        var latest = line.points[line.points.length - 1];
        return line.name + (line.inLatestPoll === false
          ? ' last recorded ' : ' latest ') +
          (latest ? formatPollShare(latest.share) : 'no polls') +
          (line.inLatestPoll === false
            ? ' on ' + formatPollDateShort(latest.poll.conductedAt) +
              (shareKind === 'two-candidate-preferred'
                ? ', not in latest final two' : ', not in latest poll')
            : '');
      }).join(', ') + '. Full figures are in the chart data table.'
    });
    var tickStep = maxShare <= 60 ? 10 : 20;
    for (var value = 0; value <= maxShare; value += tickStep) {
      var y = yFor(value);
      el('line', {
        x1: left, x2: left + plotW, y1: y, y2: y,
        'class': value === 0 ? 'polling-chart-axis' : 'polling-chart-grid'
      }, svg);
      el('text', {
        x: left - 8, y: y + 4, 'text-anchor': 'end', 'class': 'polling-chart-label'
      }, svg, value + '%');
    }
    var labelIndexes = count === 1 ? [0]
      : (count === 2 ? [0, 1] : [0, Math.floor((count - 1) / 2), count - 1]);
    labelIndexes.forEach(function (index) {
      el('text', {
        x: xFor(index), y: height - 12,
        'text-anchor': index === 0 && count > 1 ? 'start'
          : (index === count - 1 && count > 1 ? 'end' : 'middle'),
        'class': 'polling-chart-label'
      }, svg, formatPollDateShort(group.polls[index].conductedAt));
    });
    var pointButtons = [];
    series.forEach(function (line) {
      /* Join only neighbouring polls. A party absent from a poll
         has no point there, and the line must not imply a share
         across the gap. Each segment and dot keeps the colour
         recorded in its own poll snapshot. */
      var segment = [];
      function drawSegment() {
        if (segment.length < 2) return;
        setChartColourVars(el('polyline', {
          points: segment.map(function (point) {
            return xFor(point.index) + ',' + yFor(point.share);
          }).join(' '),
          fill: 'none', 'stroke-width': 2.5,
          'stroke-linejoin': 'round', 'stroke-linecap': 'round',
          'class': 'polling-chart-line', 'data-party': line.name
        }, svg), segment[0].colour || line.colour);
      }
      line.points.forEach(function (point) {
        if (segment.length &&
            point.index !== segment[segment.length - 1].index + 1) {
          drawSegment();
          segment = [];
        }
        segment.push(point);
      });
      drawSegment();
      line.points.forEach(function (point) {
        var dot = setChartColourVars(el('circle', {
          cx: xFor(point.index), cy: yFor(point.share), r: 4,
          'class': 'polling-chart-dot',
          'data-party': point.name || line.name
        }, svg), point.colour || line.colour);
        el('title', {}, dot, (point.name || line.name) + ': ' +
          formatPollShareExact(point.share) + ' on ' +
          formatPollDateShort(point.poll.conductedAt));
        pointButtons.push({
          line: line, point: point,
          x: xFor(point.index), y: yFor(point.share)
        });
      });
    });
    /* End labels stack apart when parties tie or sit close, so
       every latest share stays readable beside its dot. */
    var endLabels = series.map(function (line) {
      var latest = line.points[line.points.length - 1];
      return latest ? {
        name: line.name, colour: latest.colour || line.colour, share: latest.share,
        historical: line.inLatestPoll === false,
        text: line.inLatestPoll === false
          ? formatPollDateShort(latest.poll.conductedAt)
          : formatPollShare(latest.share),
        x: xFor(latest.index) + 9, y: yFor(latest.share) + 4
      } : null;
    }).filter(function (label) { return !!label; })
      .sort(function (a, b) { return a.y - b.y; });
    var minGap = 16;
    endLabels.forEach(function (label, index) {
      label.y = Math.max(top + 10, label.y);
      if (index > 0 && label.y - endLabels[index - 1].y < minGap) {
        label.y = endLabels[index - 1].y + minGap;
      }
    });
    for (var labelIndex = endLabels.length - 1; labelIndex >= 0; labelIndex--) {
      var maxY = top + plotH + 4;
      if (endLabels[labelIndex].y > maxY) endLabels[labelIndex].y = maxY;
      if (labelIndex > 0 &&
          endLabels[labelIndex].y - endLabels[labelIndex - 1].y < minGap) {
        endLabels[labelIndex - 1].y = endLabels[labelIndex].y - minGap;
      }
    }
    endLabels.forEach(function (label) {
      setChartColourVars(el('text', {
        x: label.x, y: label.y,
        'class': 'polling-chart-endlabel' +
          (label.historical ? ' is-historical' : ''),
        'data-party': label.name
      }, svg, label.text), label.colour);
    });

    /* Hover, tap and keyboard focus on a point show its exact
       recorded share. Transparent 44px buttons sit over the SVG
       dots, so every point, including a removed party's early
       points, is reachable without cluttering the chart. */
    var wrap = document.createElement('div');
    wrap.className = 'polling-trend-chart-wrap';
    wrap.appendChild(svg);
    var tooltip = document.createElement('div');
    tooltip.className = 'polling-point-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    wrap.appendChild(tooltip);
    var pinnedButton = null;
    var activeButton = null;
    var focusedButton = null;
    function pointLabel(entry) {
      var point = entry.point;
      var label = point.name || entry.line.name;
      if (point.row && point.row.candidateName &&
          !pollRowIsIndependent(point.row)) {
        label += ' (' + point.row.candidateName + ')';
      }
      return label;
    }
    function pointDetail(entry) {
      var poll = entry.point.poll;
      return pointLabel(entry) + ': ' +
        formatPollShareExact(entry.point.share) +
        (shareKind === 'two-candidate-preferred'
          ? ' two-candidate-preferred' : '') + ', ' +
        formatPollDateTime(poll.conductedAt) + ', sample ' +
        poll.sampleSize + ' of ' + poll.electorateSize +
        ' islanders (' + poll.percent + '% polled), ' +
        poll.itemName + '.';
    }
    function hideTooltip() {
      tooltip.hidden = true;
      pinnedButton = null;
      activeButton = null;
      wrap.querySelectorAll('.polling-chart-point-btn.is-active')
        .forEach(function (button) { button.classList.remove('is-active'); });
    }
    function showTooltip(button, entry) {
      wrap.querySelectorAll('.polling-chart-point-btn.is-active')
        .forEach(function (other) { other.classList.remove('is-active'); });
      button.classList.add('is-active');
      activeButton = button;
      tooltip.textContent = '';
      var heading = document.createElement('strong');
      heading.className = 'polling-point-tooltip-heading';
      heading.textContent = pointLabel(entry) + ' · ' +
        formatPollShareExact(entry.point.share) +
        (shareKind === 'two-candidate-preferred' ? ' 2PP' : '');
      tooltip.appendChild(heading);
      var meta = document.createElement('span');
      meta.className = 'polling-point-tooltip-meta';
      meta.textContent = formatPollDateTime(entry.point.poll.conductedAt) +
        ' · Sample ' + entry.point.poll.sampleSize + ' of ' +
        entry.point.poll.electorateSize + ' islanders (' +
        entry.point.poll.percent + '% polled)';
      tooltip.appendChild(meta);
      var item = document.createElement('span');
      item.className = 'polling-point-tooltip-meta';
      item.textContent = entry.point.poll.itemName;
      tooltip.appendChild(item);
      tooltip.hidden = false;
      /* Keep the tooltip inside the chart card, and therefore
         inside the viewport, at phone and desktop widths. */
      var wrapWidth = wrap.clientWidth || width;
      var wrapHeight = wrap.clientHeight || height;
      var tipWidth = tooltip.offsetWidth || 220;
      var tipHeight = tooltip.offsetHeight || 84;
      var pointX = entry.x / width * wrapWidth;
      var pointY = entry.y / height * wrapHeight;
      var left = Math.max(8, Math.min(pointX - tipWidth / 2,
        wrapWidth - tipWidth - 8));
      var top = pointY - tipHeight - 14;
      if (top < 8) top = Math.min(pointY + 14,
        Math.max(8, wrapHeight - tipHeight - 8));
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
    }
    pointButtons.forEach(function (entry) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'polling-chart-point-btn';
      button.dataset.party = entry.point.name || entry.line.name;
      button.style.left = (entry.x / width * 100) + '%';
      button.style.top = (entry.y / height * 100) + '%';
      setChartColourVars(button, entry.point.colour || entry.line.colour);
      button.setAttribute('aria-label', pointDetail(entry));
      button.addEventListener('mouseenter', function () {
        /* Keyboard focus wins over a parked mouse when focusing
           scrolls the chart under the pointer. */
        if (focusedButton && focusedButton !== button) return;
        showTooltip(button, entry);
      });
      button.addEventListener('mouseleave', function () {
        if (activeButton === button && pinnedButton !== button &&
            document.activeElement !== button) hideTooltip();
      });
      button.addEventListener('focus', function () {
        focusedButton = button;
        showTooltip(button, entry);
      });
      button.addEventListener('blur', function () {
        if (focusedButton === button) focusedButton = null;
        if (activeButton === button && pinnedButton !== button) hideTooltip();
      });
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        if (pinnedButton === button && !tooltip.hidden) {
          hideTooltip();
        } else {
          pinnedButton = button;
          showTooltip(button, entry);
        }
      });
      button.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
          hideTooltip();
          button.blur();
        }
      });
      wrap.appendChild(button);
    });
    wrap.addEventListener('click', function () { hideTooltip(); });
    document.addEventListener('click', function (event) {
      if (!wrap.isConnected) return;
      if (!wrap.contains(event.target)) hideTooltip();
    });
    return wrap;
  }

  function pollFirstPreferenceLeader(poll) {
    var best = null;
    (poll.partyShares || []).forEach(function (row) {
      if (!best || row.share > best.share) best = row;
    });
    return best;
  }

  function pollProjectedWinnerLabel(poll) {
    if (poll.projectedWinnerPartyName &&
        poll.projectedWinnerPartyName !== 'Independent') {
      return poll.projectedWinnerPartyName;
    }
    if (poll.projectedWinnerName) {
      return 'Independent (' + poll.projectedWinnerName + ')';
    }
    return poll.projectedWinnerPartyName || '';
  }

  function pollLeadingText(poll) {
    if (poll.kind === 'referendum') {
      if (poll.yesShare === poll.noShare) return 'Tied ' + formatPollShare(poll.yesShare);
      return 'Projected outcome: ' +
        (poll.yesShare > poll.noShare ? 'Yes ' : 'No ') +
        formatPollShare(Math.max(poll.yesShare, poll.noShare));
    }
    if (poll.kind === 'cabinet' && !poll.projectedWinnerId) {
      /* A converted seat poll snapshot has no projected
         President, so name only its first-preference leader. */
      var best = pollFirstPreferenceLeader(poll);
      return best
        ? 'First-preference leader: ' + pollPartyDisplayName(best, poll)
        : 'No projection';
    }
    var projected = pollProjectedWinnerLabel(poll);
    return projected ? 'Projected winner: ' + projected : 'Too close to call';
  }


  function pollSavedTime(ts) {
    return new Date(ts).toLocaleTimeString('en-AU', {
      hour: 'numeric', minute: '2-digit'
    });
  }
  function pollSavedDay(ts) {
    return new Date(ts).toLocaleDateString('en-AU', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
  }
  /* Saved polls sit inside one selected vote, so each row only
     carries what the chart points cannot: the sample share and
     the projected winner or outcome. The first-preference leader
     is a small second line only when it differs. */
  function pollSavedOutcome(poll) {
    if (poll.kind === 'referendum') {
      return { label: pollLeadingText(poll), logoRow: null,
        colour: poll.yesShare > poll.noShare ? '#0b6e00'
          : (poll.noShare > poll.yesShare ? '#c0392b' : '#8a8f98'),
        detail: '' };
    }
    var leader = pollFirstPreferenceLeader(poll);
    var projected = pollProjectedWinnerLabel(poll);
    var winnerRow = null;
    (poll.candidates || []).forEach(function (row) {
      if (poll.projectedWinnerId && row.candidateId === poll.projectedWinnerId) winnerRow = row;
    });
    if (!winnerRow && projected) {
      (poll.partyShares || []).forEach(function (row) {
        if (pollPartyDisplayName(row, poll) === projected) winnerRow = row;
      });
    }
    var detail = '';
    if (projected && leader &&
        pollPartyDisplayName(leader, poll) !== projected) {
      detail = 'First preferences: ' + pollPartyDisplayName(leader, poll) +
        ' ' + formatPollShare(leader.share);
    }
    return { label: pollLeadingText(poll),
      logoRow: winnerRow || leader, colour: null, detail: detail };
  }

  /* The graph and lean cards show first preferences. The
     projected winner comes from the preferential count, so it
     can differ from the party leading first preferences. */
  function pollProjectionNote(poll, groupKind) {
    if (groupKind === 'referendum' || poll.kind === 'referendum') {
      return 'Lines show Yes and No shares. The projected outcome is the side with more sampled votes.';
    }
    var leader = pollFirstPreferenceLeader(poll);
    var projected = pollProjectedWinnerLabel(poll);
    var note = 'Lines show first preferences. The projected winner is decided after preferences are distributed.';
    if (leader && projected &&
        pollPartyDisplayName(leader, poll) !== projected) {
      note += ' ' + pollPartyDisplayName(leader, poll) +
        ' leads first preferences, but the latest projected winner is ' +
        projected + '.';
    } else if (projected) {
      note += ' Latest projected winner: ' + projected + '.';
    }
    return note;
  }

  /* Final result for a counted vote with saved polls. This reads
     the locked election slots or formation snapshots, never the
     current Manage parties record, so later party edits do not
     rewrite the outcome being compared with the polls. A deleted
     vote has no current result record, so nothing is invented
     from its poll snapshots. */
  function pollFinalCandidateName(group, election, candidateId) {
    if (candidateId && candidateId === election.winnerId &&
        election.winnerName) return election.winnerName;
    var person = islanderById(candidateId);
    if (person) return displayName(person);
    var recorded = recordedCandidateName(election, candidateId);
    if (recorded) return recorded;
    var found = '';
    (group.polls || []).forEach(function (poll) {
      (poll.candidates || []).concat(poll.partyShares || [],
        poll.tcpShares || []).forEach(function (row) {
        if (row.candidateId === candidateId && row.candidateName) {
          found = row.candidateName;
        }
      });
    });
    return found || 'Former candidate';
  }

  function pollFinalCandidateLabel(group, election, candidateId) {
    var slot = null;
    (election.parties || []).forEach(function (entry) {
      if (entry.leaderId === candidateId) slot = entry;
    });
    var name = pollFinalCandidateName(group, election, candidateId);
    var partyName = slotPartyDisplayName(slot, name);
    return {
      name: name,
      partyName: partyName,
      label: partyName.indexOf('Independent (') === 0
        ? partyName : name + ' (' + partyName + ')',
      slot: slot
    };
  }

  function pollFinalColour(record, candidateId) {
    var colour = record ? partyColour(record)
      : DEFAULT_PARTY_COLOURS[0];
    var independent = record && (record.isIndependent ||
      isIndependentSlot(record) ||
      (!record.partyId && !record.deletedPartyId &&
        (!record.name || record.name === 'Independent')));
    return independent
      ? independentColourForRecord(record, candidateId, colour) : colour;
  }

  function pollFinalLogoRow(candidate, fallbackColour) {
    var slot = candidate && candidate.slot;
    var logoRow = {
      partyKey: slot ? governmentPartyKey(slot) : '',
      partyId: slot ? (slot.partyId || slot.deletedPartyId || '') : '',
      partyName: isIndependentSlot(slot) ? 'Independent'
        : (slot && slot.name ? slot.name : 'Independent'),
      candidateId: slot ? slot.leaderId : '',
      candidateName: candidate ? candidate.name : '',
      isIndependent: !slot || isIndependentSlot(slot),
      colour: slot ? pollFinalColour(slot, slot.leaderId)
        : (fallbackColour || DEFAULT_PARTY_COLOURS[0]),
      logoId: slot && Number.isInteger(slot.logoId) ? slot.logoId : null
    };
    if (slot && typeof slot.independentIdentityAuto === 'boolean') {
      logoRow.independentIdentityAuto = slot.independentIdentityAuto;
    }
    return logoRow;
  }

  function pollFinalResultForGroup(group) {
    if (!group || group.itemDeleted) return null;
    if (group.kind === 'referendum') {
      var ref = state.referendums.filter(function (entry) {
        return entry.id === group.itemId;
      })[0];
      if (!ref || !ref.countedAt || !ref.result) return null;
      var yes = Number(ref.result.yes) || 0;
      var no = Number(ref.result.no) || 0;
      var total = yes + no;
      return {
        outcomeLabel: 'Outcome',
        outcome: yes > no ? 'Passed' : 'Did not pass',
        detail: 'Yes ' + yes + (yes === 1 ? ' vote' : ' votes') +
          ' (' + formatPollShare(pollShareValue(yes, total)) + ') · No ' +
          no + (no === 1 ? ' vote' : ' votes') + ' (' +
          formatPollShare(pollShareValue(no, total)) + ')' +
          (yes === no ? '. Yes needed more than 50% to pass.' : '.'),
        countedAt: ref.countedAt,
        colour: yes > no ? '#0b6e00' : '#b3261e',
        logoRow: null
      };
    }

    var election = electionById(group.itemId);
    if (!election || !election.countedAt) return null;

    if (isConvertedCountedElection(election) && !election.countResult) {
      var formation = election.formation;
      var presidentName = formation && formation.presidentName
        ? formation.presidentName : (election.winnerName || '');
      var presidentParty = null;
      if (formation) {
        (formation.governingParties || []).forEach(function (party) {
          if (party.key === formation.presidentPartyKey) {
            presidentParty = party;
          }
        });
      }
      var presidentSlot = presidentSlotOf(election);
      var partyName = presidentParty
        ? partyDisplayName(presidentParty, presidentName)
        : slotPartyDisplayName(presidentSlot, presidentName);
      var governingNames = formation
        ? (formation.governingParties || []).map(function (party) {
            return partyDisplayName(party,
              party.key === formation.presidentPartyKey
                ? presidentName : (party.candidateName || ''));
          }) : [];
      var convertedDetail = 'Converted from a seat election, so there was no single presidential vote.';
      if (governingNames.length) {
        convertedDetail = joinNames(governingNames) +
          (governingNames.length === 1 ? ' formed' : ' formed') +
          ' government. ' + convertedDetail;
      }
      return {
        outcomeLabel: leaderTitleOf(election),
        outcome: presidentName
          ? (partyName.indexOf('Independent (') === 0
              ? partyName : presidentName + ' (' + partyName + ')')
          : leaderTitleOf(election) + ' to be appointed',
        detail: convertedDetail,
        countedAt: election.countedAt,
        colour: presidentParty
          ? pollFinalColour(presidentParty, election.winnerId)
          : (presidentSlot
              ? pollFinalColour(presidentSlot, election.winnerId)
              : DEFAULT_PARTY_COLOURS[0]),
        logoRow: presidentParty ? {
          partyKey: presidentParty.key,
          partyId: presidentParty.partyId || '',
          partyName: presidentParty.name || 'Independent',
          candidateId: election.winnerId || '',
          candidateName: presidentName,
          isIndependent: !!presidentParty.isIndependent,
          colour: pollFinalColour(presidentParty, election.winnerId),
          logoId: Number.isInteger(presidentParty.logoId)
            ? presidentParty.logoId : null,
          independentIdentityAuto:
            typeof presidentParty.independentIdentityAuto === 'boolean'
              ? presidentParty.independentIdentityAuto : undefined
        } : pollFinalLogoRow({
          name: presidentName, slot: presidentSlot
        })
      };
    }

    if (!election.countResult || !election.winnerName) return null;
    var candidateIds = getCandidateIds(election);
    var ballots = electionBallots(election);
    var result = resultWithTcp(election.countResult, ballots, candidateIds);
    var winner = pollFinalCandidateLabel(group, election, result.winner);
    var detail = '';
    if (result.tcp && Array.isArray(result.tcp.candidates) &&
        result.tcp.candidates.length === 2) {
      var runnerId = result.tcp.candidates[0] === result.winner
        ? result.tcp.candidates[1] : result.tcp.candidates[0];
      var runner = pollFinalCandidateLabel(group, election, runnerId);
      var winnerVotes = Number(result.tcp.counts[result.winner]) || 0;
      var runnerVotes = Number(result.tcp.counts[runnerId]) || 0;
      var tcpTotal = winnerVotes + runnerVotes;
      detail = 'Two-candidate preferred: ' + winner.label + ' ' +
        formatPollShare(pollShareValue(winnerVotes, tcpTotal)) + ' (' +
        winnerVotes + (winnerVotes === 1 ? ' vote' : ' votes') + ') to ' +
        runner.label + ' ' +
        formatPollShare(pollShareValue(runnerVotes, tcpTotal)) + ' (' +
        runnerVotes + (runnerVotes === 1 ? ' vote' : ' votes') + ').';
    } else {
      var firstCounts = result.rounds && result.rounds[0]
        ? (result.rounds[0].counts || {}) : {};
      var firstVotes = Number(firstCounts[result.winner]) || 0;
      detail = 'First preferences: ' + firstVotes +
        (firstVotes === 1 ? ' vote' : ' votes') + ' (' +
        formatPollShare(pollShareValue(firstVotes, Number(result.formal) || 0)) +
        ' of formal votes).';
    }
    if (election.resultStale) {
      detail += ' Votes have changed since this result was counted.';
    }
    return {
      outcomeLabel: election.kind === 'cabinet'
        ? leaderTitleOf(election) : 'Winner',
      outcome: winner.label,
      detail: detail,
      countedAt: election.countedAt,
      colour: winner.slot
        ? pollFinalColour(winner.slot, result.winner)
        : DEFAULT_PARTY_COLOURS[0],
      logoRow: pollFinalLogoRow(winner)
    };
  }

  function pollFinalResultSection(group) {
    var finalResult = pollFinalResultForGroup(group);
    if (!finalResult) return null;
    var section = document.createElement('section');
    section.id = 'pollingFinalResultSection';
    section.className = 'polling-final-result-card';
    section.setAttribute('aria-labelledby',
      'pollingFinalResultTitle');
    setChartColourVars(section, finalResult.colour);
    var titleRow = document.createElement('div');
    titleRow.className = 'polling-final-result-title-row';
    var title = document.createElement('h3');
    title.id = 'pollingFinalResultTitle';
    title.className = 'polling-summary-title polling-final-result-title';
    title.textContent = 'Final result';
    titleRow.appendChild(title);
    /* The whole card opens the counted result. The visible
       button carries the keyboard and screen-reader action, and
       its stretched hit area covers the card for pointer and
       touch users. Recheck the record on activation so a result
       cleared or deleted after rendering cannot be opened. */
    var openResults = document.createElement('button');
    openResults.type = 'button';
    openResults.className = 'polling-final-result-open';
    openResults.setAttribute('aria-label',
      (group.kind === 'referendum'
        ? 'View referendum result for '
        : 'View election results for ') + group.itemName);
    var openLabel = document.createElement('span');
    openLabel.textContent = group.kind === 'referendum'
      ? 'View result' : 'View results';
    openResults.appendChild(openLabel);
    openResults.appendChild(svgIcon('back',
      'icon-flip polling-final-result-chevron'));
    function openFinalResult() {
      if (!pollFinalResultForGroup(group)) {
        renderPollingHistory();
        return;
      }
      if (group.kind === 'referendum') {
        showReferendumPage(group.itemId, 'polling');
      } else {
        showResultsPage(group.itemId, 'polling');
      }
    }
    openResults.addEventListener('click', openFinalResult);
    section.addEventListener('click', function (event) {
      if (!openResults.contains(event.target)) openFinalResult();
    });
    titleRow.appendChild(openResults);
    section.appendChild(titleRow);
    var body = document.createElement('div');
    body.className = 'polling-final-result-body';
    if (finalResult.logoRow) {
      /* Direct locked-snapshot logo: pollPartyLogo can fall back
         to the current party record when a snapshot has no logo. */
      body.appendChild(createPartyLogo(finalResult.logoRow.colour,
        finalResult.logoRow.logoId, 'small'));
    } else {
      var dot = document.createElement('span');
      dot.className = 'polling-final-result-dot';
      setChartColourVars(dot, finalResult.colour);
      dot.setAttribute('aria-hidden', 'true');
      body.appendChild(dot);
    }
    var copy = document.createElement('div');
    copy.className = 'polling-final-result-copy';
    var outcome = document.createElement('p');
    outcome.className = 'polling-final-result-outcome';
    var outcomeLabel = document.createElement('span');
    outcomeLabel.className = 'polling-final-result-label';
    outcomeLabel.textContent = finalResult.outcomeLabel + ': ';
    outcome.appendChild(outcomeLabel);
    outcome.appendChild(document.createTextNode(finalResult.outcome));
    copy.appendChild(outcome);
    var detail = document.createElement('p');
    detail.className = 'polling-final-result-detail';
    detail.textContent = finalResult.detail;
    copy.appendChild(detail);
    var counted = document.createElement('p');
    counted.className = 'polling-final-result-date';
    counted.textContent = 'Counted ' +
      formatPollDateTime(finalResult.countedAt);
    copy.appendChild(counted);
    body.appendChild(copy);
    section.appendChild(body);
    return section;
  }

  /* The main legend is current only. A party absent from the
     latest recorded poll (or latest final two, for 2PP) keeps its
     historical line, but its old share must not sit beside current
     shares as if they were one set adding to 100. Historical
     parties move to a muted last-recorded list with the date, and
     no change chip. For 2PP, a change chip compares only with the
     previous poll where the same two parties made the final two;
     a new pairing is labelled as such instead of implying the
     share moved against a different opponent. */
  function pollChartLegend(series, missingLabel, options) {
    var isTcp = !!(options && options.tcp);
    var wrap = document.createElement('div');
    wrap.className = 'polling-chart-legend-wrap';
    var legend = document.createElement('ul');
    legend.className = 'polling-chart-legend';
    legend.setAttribute('aria-label', isTcp
      ? 'Latest final two' : 'Latest poll');
    var historical = [];
    series.forEach(function (line) {
      if (line.inLatestPoll === false) {
        historical.push(line);
        return;
      }
      var item = document.createElement('li');
      item.className = 'polling-legend-item';
      if (line.logoRow) {
        item.appendChild(pollPartyLogo(line.logoRow));
      } else {
        var swatch = document.createElement('span');
        swatch.className = 'party-swatch polling-legend-swatch';
        setChartColourVars(swatch, line.colour);
        swatch.setAttribute('aria-hidden', 'true');
        item.appendChild(swatch);
      }
      var legendName = document.createElement('span');
      legendName.className = 'polling-legend-name';
      legendName.textContent = line.name;
      legendName.title = line.name;
      item.appendChild(legendName);
      var latestPoint = line.points[line.points.length - 1];
      var previousPoint = null;
      if (latestPoint) {
        for (var i = line.points.length - 2; i >= 0; i--) {
          var candidate = line.points[i];
          if (!isTcp ||
              (candidate.pairKeys && latestPoint.pairKeys &&
                candidate.pairKeys.join('|') ===
                  latestPoint.pairKeys.join('|'))) {
            previousPoint = candidate;
            break;
          }
        }
      }
      var legendShare = document.createElement('span');
      legendShare.className = 'polling-legend-share';
      legendShare.textContent = latestPoint
        ? formatPollShare(latestPoint.share) : '';
      item.appendChild(legendShare);
      item.appendChild(pollChangeChip(
        latestPoint ? latestPoint.share : 0,
        previousPoint ? previousPoint.share : null,
        isTcp ? {
          newLabel: line.points.length > 1
            ? 'New final two' : 'First final two',
          comparison: 'the previous poll with the same final two'
        } : null));
      legend.appendChild(item);
    });
    wrap.appendChild(legend);
    if (historical.length) {
      var history = document.createElement('div');
      history.className = 'polling-legend-history';
      var heading = document.createElement('p');
      heading.className = 'polling-legend-history-heading';
      heading.textContent = isTcp
        ? 'Earlier final-two parties' : 'Earlier in this trend';
      history.appendChild(heading);
      var list = document.createElement('ul');
      list.className = 'polling-legend-history-list';
      historical.forEach(function (line) {
        var latestPoint = line.points[line.points.length - 1];
        var item = document.createElement('li');
        item.className = 'polling-legend-history-item';
        if (line.logoRow) item.appendChild(pollPartyLogo(line.logoRow));
        var text = document.createElement('span');
        text.textContent = line.name + ' last recorded ' +
          (latestPoint ? formatPollShare(latestPoint.share) : '') +
          (latestPoint
            ? ' on ' + formatPollDateShort(latestPoint.poll.conductedAt)
            : '') + ' · ' + (missingLabel ||
              (isTcp ? 'Not in latest final two' : 'Not in latest poll'));
        item.appendChild(text);
        list.appendChild(item);
      });
      history.appendChild(list);
      wrap.appendChild(history);
    }
    return wrap;
  }

  /* Detailed pairings under the 2PP graph. The actual final two
     from the latest recorded 2PP poll comes first, then the
     hypothetical pairings recorded from that same poll's sampled
     ballots. Polls saved before hypothetical pairings were
     recorded show the actual final two and say plainly that the
     other pairings start from the next poll; nothing is derived
     from shares alone. */
  function pollHypotheticalTcpSection(group) {
    var section = document.createElement('section');
    section.className = 'polling-hypothetical-tcp';
    section.setAttribute('aria-label',
      'Hypothetical two-candidate-preferred results');
    var heading = document.createElement('h4');
    heading.className = 'polling-hypothetical-heading';
    heading.textContent = 'Other possible final twos';
    section.appendChild(heading);
    var latestTcpPoll = null;
    var latestHypoPoll = null;
    group.polls.forEach(function (poll) {
      if ((poll.tcpShares || []).length === 2) latestTcpPoll = poll;
      if ((poll.hypotheticalTcp || []).length) latestHypoPoll = poll;
    });
    var detailPoll = latestHypoPoll || latestTcpPoll;
    if (!detailPoll) {
      var none = document.createElement('p');
      none.className = 'field-hint polling-hypothetical-note';
      none.textContent = 'Hypothetical pairings are recorded from the next poll, using the same sampled ballots as the final two.';
      section.appendChild(none);
      return section;
    }
    var meta = document.createElement('p');
    meta.className = 'field-hint polling-hypothetical-note';
    meta.textContent = 'From the poll on ' +
      formatPollDateTime(detailPoll.conductedAt) + ' · Sample ' +
      detailPoll.sampleSize + ' of ' + detailPoll.electorateSize +
      ' islanders. Each pairing adds to 100% before rounding.';
    section.appendChild(meta);
    var cards = document.createElement('div');
    cards.className = 'polling-hypothetical-cards';
    function pairCard(rows, label, pair) {
      var card = document.createElement('article');
      card.className = 'polling-hypothetical-card';
      var cardHead = document.createElement('p');
      cardHead.className = 'polling-hypothetical-card-label';
      cardHead.textContent = label;
      card.appendChild(cardHead);
      var sorted = rows.slice().sort(function (a, b) {
        return b.share - a.share;
      });
      sorted.forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'polling-hypothetical-row';
        line.appendChild(pollPartyLogo(row));
        var name = document.createElement('span');
        name.className = 'polling-hypothetical-name';
        name.textContent = pollPartyDisplayName(row, detailPoll);
        name.title = name.textContent;
        line.appendChild(name);
        var share = document.createElement('span');
        share.className = 'polling-hypothetical-share';
        share.textContent = formatPollShare(row.share);
        line.appendChild(share);
        var bar = document.createElement('span');
        bar.className = 'polling-hypothetical-bar';
        bar.setAttribute('aria-hidden', 'true');
        var fill = document.createElement('span');
        fill.className = 'polling-hypothetical-fill';
        fill.style.width = Math.max(0, Math.min(100, row.share)) + '%';
        setChartColourVars(fill, pollRowColour(row));
        bar.appendChild(fill);
        line.appendChild(bar);
        card.appendChild(line);
      });
      var margin = document.createElement('p');
      margin.className = 'polling-hypothetical-margin';
      var leader = sorted[0];
      var runner = sorted[1];
      if (Math.abs(leader.share - runner.share) < 0.05) {
        margin.textContent = 'Tied ' + formatPollShare(leader.share) +
          ' each.';
      } else {
        margin.textContent = pollPartyDisplayName(leader, detailPoll) +
          ' ahead by ' +
          formatPollPoints(leader.share - runner.share) + '.';
      }
      if (pair && (pair.exhausted || pair.informal)) {
        margin.textContent += ' ' + pair.exhausted +
          ' exhausted, ' + pair.informal + ' informal excluded.';
      }
      card.appendChild(margin);
      return card;
    }
    if ((detailPoll.tcpShares || []).length === 2) {
      cards.appendChild(pairCard(detailPoll.tcpShares,
        'Actual final two', null));
    }
    var hypothetical = detailPoll.hypotheticalTcp || [];
    hypothetical.slice(0, 6).forEach(function (pair) {
      cards.appendChild(pairCard(pair.rows, 'Hypothetical', pair));
    });
    section.appendChild(cards);
    if (!hypothetical.length) {
      var note = document.createElement('p');
      note.className = 'field-hint polling-hypothetical-note';
      note.textContent = 'Other pairings were not recorded for this poll. They are recorded from the next poll, using the same sampled ballots, so no pairing is guessed from these shares.';
      section.appendChild(note);
    } else if (hypothetical.length > 6) {
      var more = document.createElement('p');
      more.className = 'field-hint polling-hypothetical-note';
      more.textContent = 'Showing the six pairings with the strongest combined first preferences. ' +
        hypothetical.length + ' pairings were recorded for this poll.';
      section.appendChild(more);
    }
    return section;
  }

  function renderPollingHistory() {
    var container = $('pollingHistory');
    if (!container) return;
    container.innerHTML = '';
    var polls = sortedPollsNewestFirst();

    /* The polling history is an MNN page: studio masthead and
       red Polling Desk banner, like the MNN results pages. */
    container.appendChild(pollResultHeader('MNN Polling Desk',
      polls.length ? 'Latest ' + formatPollDateShort(polls[0].conductedAt) : 'Polling history'));
    var header = document.createElement('div');
    header.className = 'polling-history-header';
    var summary = document.createElement('p');
    summary.className = 'polling-history-summary';
    summary.textContent = polls.length === 0
      ? 'No saved polls yet'
      : polls.length + (polls.length === 1 ? ' saved poll' : ' saved polls') +
        ' · Latest ' + formatPollDateTime(polls[0].conductedAt);
    header.appendChild(summary);
    container.appendChild(header);
    if (polls.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'polling-history-empty-state';
      empty.appendChild(svgIcon('chart', 'polling-empty-icon'));
      var emptyText = document.createElement('p');
      emptyText.className = 'field-hint polling-history-empty';
      emptyText.textContent = 'No saved polls yet. Conduct an MNN poll and it will be saved here, so sentiment can be followed over time.';
      empty.appendChild(emptyText);
      container.appendChild(empty);
      return;
    }

    var chronological = polls.slice().reverse();
    var groups = pollHistoryGroups(chronological);
    var selectedGroup = null;
    groups.forEach(function (group) {
      if (group.key === selectedPollHistoryKey) selectedGroup = group;
    });
    if (!selectedGroup) {
      selectedGroup = groups[0];
      selectedPollHistoryKey = selectedGroup.key;
    }
    /* Picker order sections elections above referendums. Groups
       arrive latest poll first, so each section keeps that order;
       the default selection above still follows the most recent
       poll overall, whichever section it sits in. */
    var pickerGroups = groups.filter(function (group) {
      return group.kind !== 'referendum';
    }).concat(groups.filter(function (group) {
      return group.kind === 'referendum';
    }));

    /* One vote at a time: a scrollable tab rail at the top,
       below the MNN header, switches the panel below. Each tab
       carries only the vote name and a poll-count badge; kind,
       latest date and deleted state sit in the selected summary
       line, so tabs stay compact however many votes there are.
       Latest lean, trend, chart data and saved polls in the
       panel all belong to the selected vote only. */
    var pickerSection = document.createElement('section');
    pickerSection.id = 'pollingHistoryPicker';
    pickerSection.className = 'polling-history-section polling-history-picker';
    var pickerTitle = document.createElement('h3');
    pickerTitle.className = 'polling-history-subtitle';
    pickerTitle.textContent = 'Election or referendum';
    pickerSection.appendChild(pickerTitle);
    var pickerButton = document.createElement('button');
    pickerButton.type = 'button';
    pickerButton.className = 'polling-picker-button';
    pickerButton.setAttribute('aria-haspopup', 'dialog');
    pickerButton.setAttribute('aria-controls', 'pollingPickerDialog');
    var pickerButtonText = document.createElement('span');
    pickerButtonText.className = 'polling-picker-button-text';
    pickerButtonText.textContent = selectedGroup.itemName;
    pickerButton.appendChild(pickerButtonText);
    var pickerButtonMeta = document.createElement('span');
    pickerButtonMeta.className = 'polling-picker-button-meta';
    pickerButtonMeta.textContent = selectedGroup.polls.length +
      (selectedGroup.polls.length === 1 ? ' poll' : ' polls') +
      ' · Latest ' + formatPollDateShort(
        selectedGroup.polls[selectedGroup.polls.length - 1].conductedAt);
    pickerButton.appendChild(pickerButtonMeta);
    pickerButton.appendChild(svgIcon('back', 'icon-down polling-picker-chevron'));
    pickerSection.appendChild(pickerButton);
    var pickerDialog = document.createElement('dialog');
    pickerDialog.id = 'pollingPickerDialog';
    pickerDialog.className = 'polling-picker-dialog';
    pickerDialog.setAttribute('aria-labelledby', 'pollingPickerDialogTitle');
    var pickerDialogContent = document.createElement('div');
    pickerDialogContent.className = 'polling-picker-dialog-content';
    var pickerDialogHead = document.createElement('div');
    pickerDialogHead.className = 'polling-picker-dialog-head';
    var pickerDialogTitle = document.createElement('h3');
    pickerDialogTitle.id = 'pollingPickerDialogTitle';
    pickerDialogTitle.textContent = 'Choose a vote';
    pickerDialogHead.appendChild(pickerDialogTitle);
    var pickerDialogClose = document.createElement('button');
    pickerDialogClose.type = 'button';
    pickerDialogClose.className = 'polling-picker-dialog-close';
    pickerDialogClose.setAttribute('aria-label', 'Close vote picker');
    pickerDialogClose.textContent = '\u00d7';
    pickerDialogHead.appendChild(pickerDialogClose);
    pickerDialogContent.appendChild(pickerDialogHead);
    var pickerOptions = document.createElement('div');
    pickerOptions.className = 'polling-picker-options';
    pickerDialogContent.appendChild(pickerOptions);
    pickerDialog.appendChild(pickerDialogContent);
    pickerSection.appendChild(pickerDialog);
    function closePollingPicker(returnFocus) {
      if (pickerDialog.open && pickerDialog.close) pickerDialog.close();
      else pickerDialog.removeAttribute('open');
      if (returnFocus) focusWithoutScroll(pickerButton);
    }
    pickerDialogClose.addEventListener('click', function () {
      closePollingPicker(true);
    });
    pickerDialog.addEventListener('click', function (event) {
      if (event.target === pickerDialog) closePollingPicker(true);
    });
    pickerDialog.addEventListener('close', function () {
      if (pickerButton.isConnected) focusWithoutScroll(pickerButton);
    });
    pickerButton.addEventListener('click', function () {
      if (pickerDialog.showModal) pickerDialog.showModal();
      else pickerDialog.setAttribute('open', '');
      var currentOption = pickerOptions.querySelector('[aria-current="true"]') ||
        pickerOptions.querySelector('.polling-picker-option');
      if (currentOption) focusWithoutScroll(currentOption);
    });
    var tabRail = document.createElement('div');
    tabRail.className = 'polling-item-tabs';
    tabRail.setAttribute('role', 'tablist');
    tabRail.setAttribute('aria-label',
      'Choose an election or referendum to show polling history for');
    function selectPollHistoryGroup(group, focusTab) {
      selectedPollHistoryKey = group.key;
      showPollChartData = false;
      showSavedPolls = false;
      if (group.kind === 'referendum') {
        pollingHistoryGraphMode = 'first-preferences';
      }
      renderPollingHistory();
      if (focusTab === 'picker') {
        var nextPicker = document.querySelector('.polling-picker-button');
        if (nextPicker) focusWithoutScroll(nextPicker);
        return;
      }
      var selectedTab = document.querySelector(
        '.polling-item-tab[data-poll-history-key="' + group.key + '"]');
      if (selectedTab && focusTab) focusWithoutScroll(selectedTab);
    }
    var pickerSectionLists = {};
    function pickerListFor(group) {
      var sectionKey = group.kind === 'referendum'
        ? 'referendums' : 'elections';
      if (!pickerSectionLists[sectionKey]) {
        var section = document.createElement('section');
        section.className = 'polling-picker-section';
        section.dataset.pickerSection = sectionKey;
        var heading = document.createElement('h4');
        heading.id = 'pollingPickerSection' +
          (sectionKey === 'referendums' ? 'Referendums' : 'Elections');
        heading.className = 'polling-picker-section-title';
        heading.textContent = sectionKey === 'referendums'
          ? 'Referendums' : 'Elections';
        section.appendChild(heading);
        var list = document.createElement('ul');
        list.className = 'polling-picker-section-list';
        list.setAttribute('aria-labelledby', heading.id);
        section.appendChild(list);
        pickerOptions.appendChild(section);
        pickerSectionLists[sectionKey] = list;
      }
      return pickerSectionLists[sectionKey];
    }
    var tabSectionSeen = {};
    pickerGroups.forEach(function (group, groupIndex) {
      var isSelected = group.key === selectedGroup.key;
      var tabSectionKey = group.kind === 'referendum'
        ? 'referendums' : 'elections';
      if (!tabSectionSeen[tabSectionKey]) {
        tabSectionSeen[tabSectionKey] = true;
        var tabGroupLabel = document.createElement('span');
        tabGroupLabel.className = 'polling-item-tab-group-label';
        tabGroupLabel.dataset.pickerSection = tabSectionKey;
        tabGroupLabel.setAttribute('role', 'presentation');
        tabGroupLabel.setAttribute('aria-hidden', 'true');
        tabGroupLabel.textContent = tabSectionKey === 'referendums'
          ? 'Referendums' : 'Elections';
        tabRail.appendChild(tabGroupLabel);
      }
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.id = 'pollingHistoryTab' + groupIndex;
      tab.className = 'polling-item-tab';
      tab.dataset.pollHistoryKey = group.key;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(isSelected));
      tab.setAttribute('aria-controls', 'pollingHistoryPanel');
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected) tab.classList.add('is-selected');
      tab.setAttribute('aria-label', group.itemName + ', ' +
        pollKindLabel(group.kind, group.convertedFromSeats) + ', ' +
        group.polls.length + (group.polls.length === 1 ? ' poll' : ' polls') +
        ', latest ' + formatPollDateShort(
          group.polls[group.polls.length - 1].conductedAt) +
        (group.itemDeleted ? ', deleted' : ''));
      var tabName = document.createElement('span');
      tabName.className = 'polling-item-tab-name';
      tabName.textContent = group.itemName;
      tabName.title = group.itemName;
      tab.appendChild(tabName);
      var tabBadge = document.createElement('span');
      tabBadge.className = 'polling-item-tab-badge';
      tabBadge.setAttribute('aria-hidden', 'true');
      tabBadge.textContent = String(group.polls.length);
      tab.appendChild(tabBadge);
      tab.addEventListener('click', function (event) {
        /* Keyboard activation (detail 0) keeps focus on the tab;
           a tap or mouse click does not leave a focus ring. */
        selectPollHistoryGroup(group, event.detail === 0);
      });
      tabRail.appendChild(tab);
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'polling-picker-option' +
        (isSelected ? ' is-selected' : '');
      option.dataset.pollHistoryKey = group.key;
      if (isSelected) option.setAttribute('aria-current', 'true');
      var optionMain = document.createElement('span');
      optionMain.className = 'polling-picker-option-main';
      var optionName = document.createElement('span');
      optionName.className = 'polling-picker-option-name';
      optionName.textContent = group.itemName;
      optionMain.appendChild(optionName);
      var optionMeta = document.createElement('span');
      optionMeta.className = 'polling-picker-option-meta';
      optionMeta.textContent =
        pollKindLabel(group.kind, group.convertedFromSeats) + ' · ' +
        group.polls.length + (group.polls.length === 1 ? ' poll' : ' polls') +
        ' · Latest ' + formatPollDateShort(
          group.polls[group.polls.length - 1].conductedAt) +
        (group.itemDeleted ? ' · Deleted' : '');
      optionMain.appendChild(optionMeta);
      option.appendChild(optionMain);
      if (isSelected) {
        var optionMark = document.createElement('span');
        optionMark.className = 'polling-picker-option-mark';
        optionMark.textContent = 'Selected';
        option.appendChild(optionMark);
      }
      option.addEventListener('click', function () {
        closePollingPicker(false);
        selectPollHistoryGroup(group, 'picker');
      });
      var optionItem = document.createElement('li');
      optionItem.className = 'polling-picker-option-item';
      optionItem.appendChild(option);
      pickerListFor(group).appendChild(optionItem);
    });
    /* Roving tabindex with automatic activation: arrows move and
       select, Home and End jump to the ends, Tab leaves the rail. */
    tabRail.addEventListener('keydown', function (event) {
      var keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (keys.indexOf(event.key) === -1) return;
      var tabs = Array.prototype.slice.call(
        tabRail.querySelectorAll('.polling-item-tab'));
      var current = tabs.indexOf(document.activeElement);
      if (current === -1) return;
      event.preventDefault();
      var next = event.key === 'Home' ? 0
        : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) %
          tabs.length;
      selectPollHistoryGroup(pickerGroups[next], true);
    });
    pickerSection.appendChild(tabRail);
    var selectedSummary = document.createElement('p');
    selectedSummary.className = 'polling-item-selected-summary';
    selectedSummary.textContent =
      pollKindLabel(selectedGroup.kind, selectedGroup.convertedFromSeats) +
      ' \u00b7 ' + selectedGroup.polls.length +
      (selectedGroup.polls.length === 1 ? ' poll' : ' polls') +
      ' \u00b7 Latest ' + formatPollDateShort(
        selectedGroup.polls[selectedGroup.polls.length - 1].conductedAt) +
      (selectedGroup.itemDeleted ? ' \u00b7 Deleted' : '');
    pickerSection.appendChild(selectedSummary);
    container.appendChild(pickerSection);
    /* Keep the selected tab visible in the rail without moving
       the page: scroll the rail itself, centred on the tab. */
    var selectedTabEl = tabRail.querySelector('.polling-item-tab.is-selected');
    if (selectedTabEl) {
      tabRail.scrollLeft = Math.max(0, selectedTabEl.offsetLeft -
        (tabRail.clientWidth - selectedTabEl.offsetWidth) / 2);
    }
    var historyPanel = document.createElement('div');
    historyPanel.id = 'pollingHistoryPanel';
    historyPanel.className = 'polling-history-panel';
    historyPanel.setAttribute('role', 'tabpanel');
    historyPanel.setAttribute('aria-labelledby',
      'pollingHistoryTab' + pickerGroups.indexOf(selectedGroup));
    container.appendChild(historyPanel);

    /* Once counted, the final result sits above the latest poll
       summary so the projection can be compared with the actual
       outcome. Uncounted and deleted votes have no such section. */
    var finalResultSection = pollFinalResultSection(selectedGroup);
    if (finalResultSection) historyPanel.appendChild(finalResultSection);

    /* Summary first: the answer from the latest poll, before
       lean cards and graphs. Referendums summarise Yes and No;
       elections separate projected winner from first-preference
       leader because preferences can change the order. */
    var latestSelectedPoll =
      selectedGroup.polls[selectedGroup.polls.length - 1];
    var summaryCard = document.createElement('section');
    summaryCard.className = 'polling-summary-card';
    summaryCard.setAttribute('aria-label', 'Latest poll summary');
    var summaryTitle = document.createElement('h3');
    summaryTitle.className = 'polling-summary-title';
    summaryTitle.textContent = 'Latest poll';
    summaryCard.appendChild(summaryTitle);
    var summaryGrid = document.createElement('dl');
    summaryGrid.className = 'polling-summary-grid';
    function addPollingSummary(label, value) {
      var item = document.createElement('div');
      item.className = 'polling-summary-item';
      var term = document.createElement('dt');
      term.textContent = label;
      var detail = document.createElement('dd');
      detail.textContent = value;
      item.appendChild(term);
      item.appendChild(detail);
      summaryGrid.appendChild(item);
    }
    if (selectedGroup.kind === 'referendum') {
      addPollingSummary('Projected outcome',
        latestSelectedPoll.yesShare === latestSelectedPoll.noShare
          ? 'Tied'
          : (latestSelectedPoll.yesShare > latestSelectedPoll.noShare
              ? 'Yes' : 'No'));
      addPollingSummary('Latest lean',
        'Yes ' + formatPollShare(latestSelectedPoll.yesShare) +
        ' · No ' + formatPollShare(latestSelectedPoll.noShare));
    } else {
      addPollingSummary('Projected winner',
        pollProjectedWinnerLabel(latestSelectedPoll) || 'Too close to call');
      var summaryLeader = pollFirstPreferenceLeader(latestSelectedPoll);
      addPollingSummary('First-preference leader', summaryLeader
        ? pollPartyDisplayName(summaryLeader, latestSelectedPoll) + ' ' +
          formatPollShare(summaryLeader.share)
        : 'Not recorded');
    }
    addPollingSummary('Latest poll date',
      formatPollDateTime(latestSelectedPoll.conductedAt));
    addPollingSummary('Sample', latestSelectedPoll.sampleSize + ' of ' +
      latestSelectedPoll.electorateSize + ' islanders (' +
      latestSelectedPoll.percent + '% polled)');
    summaryCard.appendChild(summaryGrid);
    historyPanel.appendChild(summaryCard);

    /* Latest party lean as headline cards. Each figure is the
       party's latest recorded share, labelled with its source
       vote; shares are never averaged across electorates. */
    var partyEntries = {};
    selectedGroup.polls.forEach(function (poll) {
      (poll.partyShares || []).forEach(function (row) {
        if (!partyEntries[row.partyKey]) partyEntries[row.partyKey] = [];
        partyEntries[row.partyKey].push({ poll: poll, row: row });
      });
    });
    var latestSection = document.createElement('section');
    latestSection.id = 'pollingLatestSection';
    latestSection.className = 'polling-history-section';
    var latestTitle = document.createElement('h3');
    latestTitle.className = 'polling-history-subtitle';
    latestTitle.textContent = selectedGroup.kind === 'referendum'
      ? 'Latest Yes and No lean' : 'Latest party lean';
    latestSection.appendChild(latestTitle);
    if (selectedGroup.kind !== 'referendum') {
      var latestPoll = selectedGroup.polls[selectedGroup.polls.length - 1];
      var leanNote = document.createElement('p');
      leanNote.className = 'field-hint polling-lean-note';
      leanNote.textContent = pollProjectionNote(latestPoll, selectedGroup.kind)
        .replace('Lines show', 'Shares show');
      latestSection.appendChild(leanNote);
    }
    var partyKeys = Object.keys(partyEntries);
    if (selectedGroup.kind === 'referendum') {
      var referendumLean = document.createElement('div');
      referendumLean.className = 'polling-referendum-lean';
      var previousReferendumPoll =
        selectedGroup.polls[selectedGroup.polls.length - 2] || null;
      [
        { name: 'Yes', share: latestSelectedPoll.yesShare,
          previous: previousReferendumPoll
            ? previousReferendumPoll.yesShare : null, colour: '#0b6e00' },
        { name: 'No', share: latestSelectedPoll.noShare,
          previous: previousReferendumPoll
            ? previousReferendumPoll.noShare : null, colour: '#b3261e' }
      ].forEach(function (side) {
        var row = document.createElement('div');
        row.className = 'polling-referendum-lean-row';
        var sideName = document.createElement('span');
        sideName.className = 'polling-referendum-lean-name';
        sideName.textContent = side.name;
        row.appendChild(sideName);
        var track = document.createElement('span');
        track.className = 'polling-referendum-lean-track';
        track.setAttribute('aria-hidden', 'true');
        var fill = document.createElement('span');
        fill.className = 'polling-referendum-lean-fill';
        fill.style.width = Math.max(0, Math.min(100, side.share)) + '%';
        setChartColourVars(fill, side.colour);
        track.appendChild(fill);
        row.appendChild(track);
        var sideShare = document.createElement('span');
        sideShare.className = 'polling-referendum-lean-share';
        sideShare.textContent = formatPollShare(side.share);
        row.appendChild(sideShare);
        row.appendChild(pollChangeChip(side.share, side.previous));
        referendumLean.appendChild(row);
      });
      latestSection.appendChild(referendumLean);
    } else if (partyKeys.length === 0) {
      var noParties = document.createElement('p');
      noParties.className = 'field-hint';
      noParties.textContent = 'No party shares recorded for this vote yet.';
      latestSection.appendChild(noParties);
    } else {
      var cards = document.createElement('div');
      cards.className = 'polling-lean-cards';
      var historicalLean = [];
      partyKeys.map(function (key) {
        var entries = partyEntries[key];
        return {
          key: key,
          latest: entries[entries.length - 1],
          previous: entries[entries.length - 2] || null
        };
      }).sort(function (a, b) {
        return b.latest.row.share - a.latest.row.share ||
          pollPartyDisplayName(a.latest.row, a.latest.poll)
            .localeCompare(pollPartyDisplayName(b.latest.row, b.latest.poll));
      }).forEach(function (entry) {
        var row = entry.latest.row;
        var displayName = pollPartyDisplayName(row, entry.latest.poll);
        var inLatestPoll = entry.latest.poll ===
          selectedGroup.polls[selectedGroup.polls.length - 1];
        if (!inLatestPoll) {
          historicalLean.push(entry);
          return;
        }
        var card = document.createElement('article');
        card.className = 'polling-lean-card' +
          (inLatestPoll ? '' : ' is-not-in-latest');
        card.dataset.partyKey = row.partyKey || '';
        setChartColourVars(card, pollRowColour(row));
        var head = document.createElement('div');
        head.className = 'polling-lean-head';
        head.appendChild(pollPartyLogo(row));
        var name = document.createElement('span');
        name.className = 'polling-lean-name';
        name.textContent = displayName;
        name.title = displayName;
        head.appendChild(name);
        card.appendChild(head);
        var figure = document.createElement('div');
        figure.className = 'polling-lean-figure';
        var share = document.createElement('span');
        share.className = 'polling-lean-share';
        share.textContent = formatPollShare(row.share);
        figure.appendChild(share);
        figure.appendChild(pollChangeChip(
          row.share, entry.previous ? entry.previous.row.share : null));
        card.appendChild(figure);
        var source = document.createElement('p');
        source.className = 'polling-lean-source';
        source.textContent = (inLatestPoll ? 'in ' : 'Last recorded in ') +
          entry.latest.poll.itemName + ' · ' +
          formatPollDateShort(entry.latest.poll.conductedAt) +
          (inLatestPoll ? '' : ' · Not in latest poll');
        source.title = 'Latest recorded share, from ' + entry.latest.poll.itemName +
          ' on ' + formatPollDateTime(entry.latest.poll.conductedAt) +
          (inLatestPoll ? '' : '. This party was not in the latest poll.') +
          ' Different votes have different electorates, so shares are not averaged across them.';
        card.appendChild(source);
        cards.appendChild(card);
      });
      latestSection.appendChild(cards);
      if (historicalLean.length) {
        var leanHistory = document.createElement('div');
        leanHistory.className = 'polling-legend-history';
        var leanHistoryHeading = document.createElement('p');
        leanHistoryHeading.className = 'polling-legend-history-heading';
        leanHistoryHeading.textContent = 'Earlier in this trend';
        leanHistory.appendChild(leanHistoryHeading);
        var leanHistoryList = document.createElement('ul');
        leanHistoryList.className = 'polling-legend-history-list';
        historicalLean.forEach(function (entry) {
          var item = document.createElement('li');
          item.className = 'polling-legend-history-item';
          item.appendChild(pollPartyLogo(entry.latest.row));
          var text = document.createElement('span');
          text.textContent = pollPartyDisplayName(
            entry.latest.row, entry.latest.poll) + ' last recorded ' +
            formatPollShare(entry.latest.row.share) + ' on ' +
            formatPollDateShort(entry.latest.poll.conductedAt) +
            ' · Not in latest poll';
          item.appendChild(text);
          leanHistoryList.appendChild(item);
        });
        leanHistory.appendChild(leanHistoryList);
        latestSection.appendChild(leanHistory);
      }
    }
    historyPanel.appendChild(latestSection);

    /* Trend for one selected vote, switched with chips. */
    var trendSection = document.createElement('section');
    trendSection.id = 'pollingTrendSection';
    trendSection.className = 'polling-history-section';
    var trendTitle = document.createElement('h3');
    trendTitle.className = 'polling-history-subtitle';
    trendTitle.textContent = 'Sentiment over time';
    trendSection.appendChild(trendTitle);
    var graphControls = document.createElement('div');
    graphControls.className = 'polling-graph-controls';
    if (selectedGroup.kind !== 'referendum') {
      var graphSegmented = document.createElement('div');
      graphSegmented.className = 'polling-graph-segmented';
      graphSegmented.setAttribute('role', 'group');
      graphSegmented.setAttribute('aria-label', 'Graph type');
      [
        ['first-preferences', 'First preferences'],
        ['two-candidate-preferred', 'Two-candidate preferred']
      ].forEach(function (choice) {
        var graphButton = document.createElement('button');
        graphButton.type = 'button';
        graphButton.className = 'polling-graph-segment' +
          (pollingHistoryGraphMode === choice[0] ? ' is-selected' : '');
        graphButton.dataset.graphMode = choice[0];
        graphButton.setAttribute('aria-pressed',
          String(pollingHistoryGraphMode === choice[0]));
        graphButton.textContent = choice[1];
        graphButton.addEventListener('click', function () {
          /* Switch in place: a full re-render plus refocus made
             the page jump, because the two graph sections have
             different legend and note heights. The sections sit
             stacked in one grid cell (see .polling-graph-stack),
             so the panel keeps the taller height either way and
             nothing below moves. Focus stays on this button. */
          if (pollingHistoryGraphMode === choice[0]) return;
          pollingHistoryGraphMode = choice[0];
          Array.prototype.slice.call(
            graphSegmented.querySelectorAll('.polling-graph-segment')
          ).forEach(function (segment) {
            var active = segment.dataset.graphMode === choice[0];
            segment.classList.toggle('is-selected', active);
            segment.setAttribute('aria-pressed', String(active));
          });
          var trendEl = document.getElementById('pollingTrendSection');
          if (trendEl) {
            trendEl.hidden = choice[0] === 'two-candidate-preferred';
          }
          var tcpEl = document.getElementById('pollingTcpSection');
          if (tcpEl) {
            tcpEl.hidden = choice[0] !== 'two-candidate-preferred';
          }
        });
        graphSegmented.appendChild(graphButton);
      });
      graphControls.appendChild(graphSegmented);
      historyPanel.appendChild(graphControls);
    }
    /* Both graph sections share one grid cell so switching
       reserves the taller section height and the page below
       does not jump. */
    var graphStack = document.createElement('div');
    graphStack.className = 'polling-graph-stack';
    historyPanel.appendChild(graphStack);
    trendSection.hidden = selectedGroup.kind !== 'referendum' &&
      pollingHistoryGraphMode === 'two-candidate-preferred';
    var trendCard = document.createElement('div');
    trendCard.className = 'polling-trend-card';
    var trendHead = document.createElement('div');
    trendHead.className = 'polling-trend-head';
    var trendName = document.createElement('span');
    trendName.className = 'polling-trend-item-name';
    trendName.textContent = selectedGroup.itemName;
    trendName.title = selectedGroup.itemName;
    trendHead.appendChild(trendName);
    var trendMeta = document.createElement('span');
    trendMeta.className = 'polling-trend-meta';
    trendMeta.textContent = pollKindLabel(
      selectedGroup.kind, selectedGroup.convertedFromSeats) + ' · ' +
      selectedGroup.polls.length +
      (selectedGroup.polls.length === 1 ? ' saved poll' : ' saved polls');
    trendHead.appendChild(trendMeta);
    trendCard.appendChild(trendHead);

    var series = pollSeriesForGroup(selectedGroup);
    trendCard.appendChild(pollTrendChart(selectedGroup, series));
    var trendNote = document.createElement('p');
    trendNote.className = 'field-hint polling-trend-note';
    trendNote.textContent = pollProjectionNote(
      selectedGroup.polls[selectedGroup.polls.length - 1], selectedGroup.kind);
    trendCard.appendChild(trendNote);
    if (selectedGroup.polls.length === 1) {
      var oneNote = document.createElement('p');
      oneNote.className = 'field-hint polling-trend-note';
      oneNote.textContent = 'One poll so far. Poll again later and the trend line will grow.';
      trendCard.appendChild(oneNote);
    }
    trendCard.appendChild(pollChartLegend(series));

    if (selectedGroup.kind === 'referendum') {
      var latestGroupPoll = selectedGroup.polls[selectedGroup.polls.length - 1];
      var refBar = document.createElement('div');
      refBar.className = 'polling-stacked-bar polling-ref-bar';
      refBar.setAttribute('role', 'img');
      refBar.setAttribute('aria-label', 'Latest poll: Yes ' +
        formatPollShare(latestGroupPoll.yesShare) + ', No ' +
        formatPollShare(latestGroupPoll.noShare));
      [['#0b6e00', latestGroupPoll.yesShare], ['#b3261e', latestGroupPoll.noShare]]
        .forEach(function (part) {
          var segment = document.createElement('span');
          segment.className = 'polling-stacked-segment';
          segment.style.width = part[1] + '%';
          setChartColourVars(segment, part[0]);
          refBar.appendChild(segment);
        });
      trendCard.appendChild(refBar);
    }

    /* Accessible figures behind a toggle inside each graph
       card, directly above its table. The old single toggle sat
       above the Sentiment over time heading while its table
       expanded below the graph and legend, out of sight, so a
       tap looked like it did nothing. Each card now carries its
       own toggle; both share one open state, so switching graph
       keeps the figures open on the newly shown graph. */
    function syncChartDataToggles() {
      Array.prototype.slice.call(
        historyPanel.querySelectorAll('.polling-chart-data-btn')
      ).forEach(function (toggle) {
        toggle.setAttribute('aria-expanded', String(showPollChartData));
        toggle.textContent = showPollChartData
          ? 'Hide chart data' : 'Show chart data';
      });
      Array.prototype.slice.call(
        historyPanel.querySelectorAll('.polling-chart-table-wrap')
      ).forEach(function (wrap) {
        wrap.hidden = !showPollChartData;
      });
    }
    function makeChartDataToggle(tableId) {
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn-secondary polling-chart-data-btn';
      toggle.setAttribute('aria-expanded', String(showPollChartData));
      toggle.setAttribute('aria-controls', tableId);
      toggle.textContent = showPollChartData
        ? 'Hide chart data' : 'Show chart data';
      toggle.addEventListener('click', function () {
        /* In place: no re-render, no refocus, focus stays on the
           clicked toggle and the table expands directly below
           it, so the result of the tap is in view. */
        showPollChartData = !showPollChartData;
        syncChartDataToggles();
      });
      return toggle;
    }
    var firstChartDataId = selectedGroup.kind === 'referendum'
      ? 'pollingReferendumChartData'
      : 'pollingFirstPreferenceChartData';
    trendCard.appendChild(makeChartDataToggle(firstChartDataId));
    {
      var tableWrap = document.createElement('div');
      tableWrap.id = firstChartDataId;
      tableWrap.className = 'polling-chart-table-wrap';
      tableWrap.hidden = !showPollChartData;
      var table = document.createElement('table');
      table.className = 'polling-chart-table';
      var caption = document.createElement('caption');
      caption.textContent = 'Poll shares for ' + selectedGroup.itemName;
      table.appendChild(caption);
      var thead = document.createElement('thead');
      var headRow = document.createElement('tr');
      ['Poll date', 'Sample'].concat(series.map(function (line) { return line.name; }))
        .forEach(function (label) {
          var th = document.createElement('th');
          th.scope = 'col';
          th.textContent = label;
          headRow.appendChild(th);
        });
      thead.appendChild(headRow);
      table.appendChild(thead);
      var tbody = document.createElement('tbody');
      selectedGroup.polls.forEach(function (poll, index) {
        var tr = document.createElement('tr');
        var dateCell = document.createElement('th');
        dateCell.scope = 'row';
        dateCell.textContent = formatPollDateTime(poll.conductedAt);
        tr.appendChild(dateCell);
        var sampleCell = document.createElement('td');
        sampleCell.textContent = poll.percent + '% · ' + poll.sampleSize +
          ' of ' + poll.electorateSize;
        tr.appendChild(sampleCell);
        series.forEach(function (line) {
          var td = document.createElement('td');
          var point = null;
          line.points.forEach(function (candidate) {
            if (candidate.index === index) point = candidate;
          });
          td.textContent = point ? formatPollShare(point.share) : 'Not in poll';
          if (point) {
            td.title = (point.name || line.name) +
              (point.row && point.row.candidateName &&
                !pollRowIsIndependent(point.row)
                ? ' (' + point.row.candidateName + ')' : '') +
              ': ' + formatPollShare(point.share) + ' on ' +
              formatPollDateTime(poll.conductedAt);
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      trendCard.appendChild(tableWrap);
    }
    trendSection.appendChild(trendCard);
    graphStack.appendChild(trendSection);

    /* Two-candidate-preferred trend below the first-preference
       graph. Each point is a party that reached the final two in
       that poll's sampled count, so the final two can change
       between polls and lines break where a party was not in the
       final two. Polls saved before 2PP was recorded have no
       points and are named as such, never reconstructed. */
    if (selectedGroup.kind !== 'referendum') {
      var tcpSection = document.createElement('section');
      tcpSection.id = 'pollingTcpSection';
      tcpSection.className = 'polling-history-section';
      var tcpTitle = document.createElement('h3');
      tcpTitle.className = 'polling-history-subtitle';
      tcpTitle.textContent = 'Two-candidate-preferred';
      tcpSection.appendChild(tcpTitle);
      tcpSection.hidden =
        pollingHistoryGraphMode !== 'two-candidate-preferred';
      var tcpCard = document.createElement('div');
      tcpCard.className = 'polling-trend-card polling-tcp-card';
      var tcpSeries = pollSeriesForGroup(selectedGroup, 'tcpShares');
      var tcpPollCount = selectedGroup.polls.filter(function (poll) {
        return (poll.tcpShares || []).length === 2;
      }).length;
      var tcpNote = document.createElement('p');
      tcpNote.className = 'field-hint polling-trend-note';
      if (tcpPollCount === 0) {
        tcpNote.textContent = 'No two-candidate-preferred result was recorded for these polls. Polls conducted from now on record the final two after preferences are distributed.';
        tcpCard.appendChild(tcpNote);
        tcpCard.appendChild(pollHypotheticalTcpSection(selectedGroup));
      } else {
        var tcpHead = document.createElement('div');
        tcpHead.className = 'polling-trend-head';
        var tcpName = document.createElement('span');
        tcpName.className = 'polling-trend-item-name';
        tcpName.textContent = selectedGroup.itemName;
        tcpHead.appendChild(tcpName);
        var tcpMeta = document.createElement('span');
        tcpMeta.className = 'polling-trend-meta';
        tcpMeta.textContent = 'Final two after preferences · ' +
          tcpPollCount + ' of ' + selectedGroup.polls.length +
          (selectedGroup.polls.length === 1 ? ' saved poll' : ' saved polls');
        tcpHead.appendChild(tcpMeta);
        tcpCard.appendChild(tcpHead);
        tcpCard.appendChild(pollTrendChart(selectedGroup, tcpSeries,
          { shareKind: 'two-candidate-preferred' }));
        var latestTcpPoll = selectedGroup.polls.filter(function (poll) {
          return (poll.tcpShares || []).length === 2;
        }).pop();
        var latestTcpText = latestTcpPoll
          ? ' Latest final two: ' + latestTcpPoll.tcpShares.map(function (row) {
              return pollPartyDisplayName(row, latestTcpPoll) + ' ' +
                formatPollShare(row.share);
            }).join(' and ') +
            '. Those two add to 100% before rounding; displayed shares may add to 99.9% or 100.1%.'
          : '';
        tcpNote.textContent = 'Each line is a party that reached the final two in that poll, after preferences were distributed. The final two can change between polls, so a line breaks where a party was not in the final two.' +
          latestTcpText +
          (tcpPollCount < selectedGroup.polls.length
            ? ' ' + (selectedGroup.polls.length - tcpPollCount) +
              (selectedGroup.polls.length - tcpPollCount === 1
                ? ' earlier poll has' : ' earlier polls have') +
              ' no two-candidate-preferred result recorded.'
            : '');
        tcpCard.appendChild(tcpNote);
        tcpCard.appendChild(pollChartLegend(tcpSeries,
          'Not in latest final two', { tcp: true }));
        tcpCard.appendChild(pollHypotheticalTcpSection(selectedGroup));
        tcpCard.appendChild(makeChartDataToggle(
          'pollingTwoCandidateChartData'));
        {
          var tcpTableWrap = document.createElement('div');
          tcpTableWrap.id = 'pollingTwoCandidateChartData';
          tcpTableWrap.className = 'polling-chart-table-wrap';
          tcpTableWrap.hidden = !showPollChartData;
          var tcpTable = document.createElement('table');
          tcpTable.className = 'polling-chart-table';
          var tcpCaption = document.createElement('caption');
          tcpCaption.textContent =
            'Two-candidate-preferred poll shares for ' +
            selectedGroup.itemName;
          tcpTable.appendChild(tcpCaption);
          var tcpThead = document.createElement('thead');
          var tcpHeadRow = document.createElement('tr');
          ['Poll date', 'Sample'].concat(tcpSeries.map(function (line) {
            return line.name;
          })).forEach(function (label) {
            var th = document.createElement('th');
            th.scope = 'col';
            th.textContent = label;
            tcpHeadRow.appendChild(th);
          });
          tcpThead.appendChild(tcpHeadRow);
          tcpTable.appendChild(tcpThead);
          var tcpTbody = document.createElement('tbody');
          selectedGroup.polls.forEach(function (poll, index) {
            var tr = document.createElement('tr');
            var dateCell = document.createElement('th');
            dateCell.scope = 'row';
            dateCell.textContent = formatPollDateTime(poll.conductedAt);
            tr.appendChild(dateCell);
            var sampleCell = document.createElement('td');
            sampleCell.textContent = poll.percent + '% · ' +
              poll.sampleSize + ' of ' + poll.electorateSize;
            tr.appendChild(sampleCell);
            tcpSeries.forEach(function (line) {
              var td = document.createElement('td');
              var point = null;
              line.points.forEach(function (candidate) {
                if (candidate.index === index) point = candidate;
              });
              td.textContent = point ? formatPollShare(point.share)
                : ((poll.tcpShares || []).length === 2
                    ? 'Not in final two' : 'Not recorded');
              tr.appendChild(td);
            });
            tcpTbody.appendChild(tr);
          });
          tcpTable.appendChild(tcpTbody);
          tcpTableWrap.appendChild(tcpTable);
          tcpCard.appendChild(tcpTableWrap);
        }
      }
      tcpSection.appendChild(tcpCard);
      graphStack.appendChild(tcpSection);
    }

    /* Saved polls, compact timeline grouped by day, newest first.
       Snapshots stay even if the polled item is later deleted. */
    var savedSection = document.createElement('section');
    savedSection.id = 'pollingSavedSection';
    savedSection.className = 'polling-history-section';
    var savedTitle = document.createElement('h3');
    savedTitle.className = 'polling-history-subtitle';
    savedTitle.textContent = 'Saved polls';
    savedSection.appendChild(savedTitle);
    var savedOpen = showSavedPolls || !!pendingDeletePollId;
    var savedToggle = document.createElement('button');
    savedToggle.type = 'button';
    savedToggle.className = 'btn btn-secondary polling-saved-toggle';
    savedToggle.setAttribute('aria-expanded', String(savedOpen));
    savedToggle.setAttribute('aria-controls', 'pollingSavedList');
    savedToggle.textContent = (savedOpen ? 'Hide saved polls' : 'Show saved polls') +
      ' (' + selectedGroup.polls.length + ')';
    savedToggle.addEventListener('click', function () {
      showSavedPolls = !savedOpen;
      if (!showSavedPolls && pendingDeletePollId) {
        /* Closing over a pending delete confirmation re-renders
           so the confirmation is cleared, not just hidden. */
        pendingDeletePollId = null;
        renderPollingHistory();
        var nextToggle = document.querySelector('.polling-saved-toggle');
        if (nextToggle) focusWithoutScroll(nextToggle);
        return;
      }
      savedOpen = showSavedPolls;
      savedToggle.setAttribute('aria-expanded', String(savedOpen));
      savedToggle.textContent = (savedOpen
        ? 'Hide saved polls' : 'Show saved polls') +
        ' (' + selectedGroup.polls.length + ')';
      var list = document.getElementById('pollingSavedList');
      if (list) list.hidden = !savedOpen;
    });
    savedSection.appendChild(savedToggle);
    var savedList = document.createElement('div');
    savedList.id = 'pollingSavedList';
    savedList.className = 'polling-saved-list';
    savedList.hidden = !savedOpen;
    var savedDay = '';
    selectedGroup.polls.slice().reverse().forEach(function (poll) {
      var day = pollSavedDay(poll.conductedAt);
      if (day !== savedDay) {
        savedDay = day;
        var dayHeading = document.createElement('h4');
        dayHeading.className = 'polling-saved-day';
        dayHeading.textContent = day;
        savedList.appendChild(dayHeading);
      }
      var row = document.createElement('div');
      row.className = 'polling-saved-row';
      var time = document.createElement('time');
      time.className = 'polling-saved-time';
      time.dateTime = new Date(poll.conductedAt).toISOString();
      time.textContent = pollSavedTime(poll.conductedAt);
      time.title = formatPollDateTime(poll.conductedAt);
      row.appendChild(time);
      var outcome = pollSavedOutcome(poll);
      var outcomeBox = document.createElement('div');
      outcomeBox.className = 'polling-saved-outcome';
      if (outcome.logoRow) {
        outcomeBox.appendChild(pollPartyLogo(outcome.logoRow));
      } else if (outcome.colour) {
        var dot = document.createElement('span');
        dot.className = 'polling-saved-dot';
        setChartColourVars(dot, outcome.colour);
        dot.setAttribute('aria-hidden', 'true');
        outcomeBox.appendChild(dot);
      }
      var outcomeCopy = document.createElement('div');
      outcomeCopy.className = 'polling-saved-outcome-copy';
      var outcomeLabel = document.createElement('span');
      outcomeLabel.className = 'polling-saved-outcome-label';
      outcomeLabel.textContent = outcome.label;
      outcomeLabel.title = poll.outcomeText || outcome.label;
      outcomeCopy.appendChild(outcomeLabel);
      if (outcome.detail || poll.convertedFromSeats) {
        var outcomeDetail = document.createElement('span');
        outcomeDetail.className = 'polling-saved-outcome-detail';
        outcomeDetail.textContent = outcome.detail +
          (outcome.detail && poll.convertedFromSeats ? ' · ' : '') +
          (poll.convertedFromSeats ? 'Converted from seat election' : '');
        outcomeCopy.appendChild(outcomeDetail);
      }
      outcomeBox.appendChild(outcomeCopy);
      row.appendChild(outcomeBox);
      var sample = document.createElement('span');
      sample.className = 'polling-saved-sample';
      sample.appendChild(svgIcon('users', 'polling-inline-icon'));
      var sampleText = document.createElement('span');
      sampleText.textContent = poll.percent + '% · ' + poll.sampleSize;
      sample.appendChild(sampleText);
      sample.title = poll.percent + '% polled, ' + poll.sampleSize +
        ' of ' + poll.electorateSize + ' islanders';
      row.appendChild(sample);
      if (pendingDeletePollId === poll.id) {
        row.appendChild(confirmBlock(
          'Delete this saved poll of ' + poll.itemName + '? This cannot be undone.',
          'Delete poll',
          function () {
            state.polls = (state.polls || []).filter(function (saved) {
              return saved.id !== poll.id;
            });
            pendingDeletePollId = null;
            if (lastPoll && lastPoll.recordId === poll.id) lastPoll.savedToHistory = false;
            save();
            renderPolling();
          },
          function () {
            pendingDeletePollId = null;
            renderPollingHistory();
          }));
      } else {
        var deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'polling-delete-btn';
        deleteBtn.setAttribute('aria-label',
          'Delete saved poll of ' + poll.itemName + ' from ' +
          formatPollDateTime(poll.conductedAt));
        deleteBtn.title = 'Delete saved poll';
        deleteBtn.appendChild(svgIcon('trash', 'polling-delete-icon'));
        deleteBtn.addEventListener('click', function () {
          pendingDeletePollId = poll.id;
          pendingClearPolls = false;
          pendingDeletePollGroupKey = null;
          renderPollingHistory();
        });
        row.appendChild(deleteBtn);
      }
      savedList.appendChild(row);
    });
    savedSection.appendChild(savedList);
    historyPanel.appendChild(savedSection);

    /* Delete every saved poll for the selected vote only, at
       the bottom of its panel. Other votes keep their polling. */
    var deleteGroupSection = document.createElement('section');
    deleteGroupSection.className =
      'polling-history-section polling-delete-group polling-danger-zone';
    var dangerTitle = document.createElement('h3');
    dangerTitle.className = 'polling-history-subtitle';
    dangerTitle.textContent = 'Danger zone';
    deleteGroupSection.appendChild(dangerTitle);
    var dangerNote = document.createElement('p');
    dangerNote.className = 'field-hint polling-danger-note';
    dangerNote.textContent = 'Deleting polling removes saved snapshots only. It does not change elections, referendums or results.';
    deleteGroupSection.appendChild(dangerNote);
    if (pendingDeletePollGroupKey === selectedGroup.key) {
      deleteGroupSection.appendChild(confirmBlock(
        'Delete all ' + selectedGroup.polls.length +
          (selectedGroup.polls.length === 1 ? ' saved poll' : ' saved polls') +
          ' for ' + selectedGroup.itemName +
          '? Polling for other elections and referendums will not be changed. This cannot be undone.',
        'Delete polling',
        function () {
          var deletedIds = {};
          selectedGroup.polls.forEach(function (poll) { deletedIds[poll.id] = true; });
          state.polls = (state.polls || []).filter(function (saved) {
            return !deletedIds[saved.id];
          });
          pendingDeletePollGroupKey = null;
          pendingDeletePollId = null;
          pendingClearPolls = false;
          selectedPollHistoryKey = null;
          if (lastPoll && deletedIds[lastPoll.recordId]) {
            lastPoll.savedToHistory = false;
          }
          save();
          renderPolling();
          var nextTab = document.querySelector('.polling-item-tab.is-selected');
          if (nextTab) focusWithoutScroll(nextTab);
        },
        function () {
          pendingDeletePollGroupKey = null;
          renderPollingHistory();
          var deleteBtn = document.querySelector('.polling-delete-group-btn');
          if (deleteBtn) focusWithoutScroll(deleteBtn);
        }));
    } else {
      var deleteGroupBtn = document.createElement('button');
      deleteGroupBtn.type = 'button';
      deleteGroupBtn.className = 'btn btn-danger polling-delete-group-btn';
      deleteGroupBtn.textContent = 'Delete polling for ' + selectedGroup.itemName;
      deleteGroupBtn.addEventListener('click', function () {
        pendingDeletePollGroupKey = selectedGroup.key;
        pendingDeletePollId = null;
        pendingClearPolls = false;
        renderPollingHistory();
        var confirmBtn = document.querySelector(
          '.polling-delete-group .delete-confirm .btn-secondary');
        if (confirmBtn) focusWithoutScroll(confirmBtn);
      });
      deleteGroupSection.appendChild(deleteGroupBtn);
    }
    if (pendingClearPolls) {
      deleteGroupSection.appendChild(confirmBlock(
        'Clear all saved MNN polls? Sentiment history will be lost. This cannot be undone.',
        'Clear polling history',
        function () {
          state.polls = [];
          pendingClearPolls = false;
          pendingDeletePollId = null;
          pendingDeletePollGroupKey = null;
          selectedPollHistoryKey = null;
          showSavedPolls = false;
          if (lastPoll) lastPoll.savedToHistory = false;
          save();
          renderPolling();
        },
        function () {
          pendingClearPolls = false;
          renderPollingHistory();
          var clearButton = document.querySelector('.polling-history-clear-btn');
          if (clearButton) focusWithoutScroll(clearButton);
        }));
    } else {
      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn-secondary polling-history-clear-btn';
      clearBtn.textContent = 'Clear polling history';
      clearBtn.addEventListener('click', function () {
        pendingClearPolls = true;
        pendingDeletePollId = null;
        pendingDeletePollGroupKey = null;
        renderPollingHistory();
        var cancelButton = document.querySelector(
          '.polling-danger-zone .delete-confirm .btn-secondary');
        if (cancelButton) focusWithoutScroll(cancelButton);
      });
      deleteGroupSection.appendChild(clearBtn);
    }
    historyPanel.appendChild(deleteGroupSection);
  }

  function pollResultHeader(title, clockText) {
    var header = document.createElement('div');
    header.className = 'mnn-broadcast-header polling-result-header';
    var masthead = document.createElement('div');
    masthead.className = 'mnn-masthead';
    var bug = document.createElement('div');
    bug.className = 'mnn-bug';
    bug.appendChild(svgIcon('news', 'mnn-bug-icon'));
    var bugName = document.createElement('span');
    bugName.className = 'mnn-bug-name';
    bugName.textContent = 'Mii News';
    var bugNet = document.createElement('span');
    bugNet.className = 'mnn-bug-net';
    bugNet.textContent = 'MNN';
    bug.appendChild(bugName);
    bug.appendChild(bugNet);
    var clock = document.createElement('div');
    clock.className = 'mnn-clock';
    clock.textContent = clockText || 'MNN Polling';
    masthead.appendChild(bug);
    masthead.appendChild(clock);
    var banner = document.createElement('p');
    banner.className = 'mnn-breaking';
    banner.textContent = title;
    header.appendChild(masthead);
    header.appendChild(banner);
    return header;
  }

  function pollShareRow(label, detail, share, colour) {
    var row = document.createElement('div');
    row.className = 'polling-share-row';
    var head = document.createElement('div');
    head.className = 'polling-share-head';
    var name = document.createElement('span');
    name.className = 'polling-share-name';
    name.textContent = label;
    var value = document.createElement('span');
    value.className = 'polling-share-value';
    value.textContent = detail;
    head.appendChild(name);
    head.appendChild(value);
    var track = document.createElement('div');
    track.className = 'polling-bar';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('div');
    fill.className = 'polling-bar-fill';
    fill.style.width = Math.max(0, Math.min(100, share)) + '%';
    if (colour) setChartColourVars(fill, colour);
    track.appendChild(fill);
    row.appendChild(head);
    row.appendChild(track);
    return row;
  }

  function renderPollResult() {
    var container = $('pollingResult');
    if (!container) return;
    container.innerHTML = '';
    if (!lastPoll || !pollSelection ||
        lastPoll.kind !== pollSelection.kind || lastPoll.id !== pollSelection.id) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    container.appendChild(pollResultHeader('Poll projection: ' + lastPoll.name));
    var body = document.createElement('div');
    body.className = 'polling-result-body';
    var summary = document.createElement('p');
    summary.className = 'polling-summary';
    summary.textContent = 'MNN polled ' + lastPoll.sampleSize + ' of ' +
      lastPoll.electorateSize + ' islanders (' + lastPoll.percent + '%).';
    body.appendChild(summary);
    if (lastPoll.manual) {
      var manualNote = document.createElement('p');
      manualNote.className = 'field-hint polling-manual-note';
      manualNote.textContent = 'This vote uses hand-made votes. MNN polling is a simulation using the usual voting model.';
      body.appendChild(manualNote);
    }

    var savedNote = document.createElement('p');
    savedNote.className = 'field-hint polling-saved-note';
    savedNote.textContent = lastPoll.savedToHistory
      ? 'Saved to polling history.'
      : 'This poll could not be saved to polling history in this browser.';
    body.appendChild(savedNote);
    if (lastPoll.savedToHistory) {
      var viewHistory = document.createElement('button');
      viewHistory.type = 'button';
      viewHistory.className = 'btn btn-secondary polling-view-history-btn';
      viewHistory.textContent = 'View polling history';
      viewHistory.addEventListener('click', function () { showPollingHistoryPage(); });
      body.appendChild(viewHistory);
    }

    if (lastPoll.kind === 'office' || lastPoll.kind === 'cabinet') {
      var election = findById(state.elections, lastPoll.id);
      var rows = lastPoll.candidateIds.map(function (id) {
        var person = islanderById(id);
        var slot = null;
        (election ? election.parties : []).forEach(function (party) {
          if (party.leaderId === id) slot = party;
        });
        return {
          id: id,
          name: person ? displayName(person) : id,
          partyName: slotPartyDisplayName(slot, person ? displayName(person) : id),
          colour: partyColour(slot),
          votes: lastPoll.firstPrefs[id] || 0
        };
      }).sort(function (a, b) { return b.votes - a.votes || a.name.localeCompare(b.name); });
      var shares = document.createElement('div');
      shares.className = 'polling-shares';
      rows.forEach(function (row) {
        shares.appendChild(pollShareRow(
          row.partyName.indexOf('Independent (') === 0
            ? row.partyName : row.name + ' (' + row.partyName + ')',
          pollPercentText(row.votes, lastPoll.sampleSize) + ' first preferences, ' +
            row.votes + ' of ' + lastPoll.sampleSize,
          lastPoll.sampleSize ? row.votes / lastPoll.sampleSize * 100 : 0,
          row.colour));
      });
      body.appendChild(shares);
      var projection = document.createElement('p');
      projection.className = 'polling-projection';
      if (lastPoll.count.winner) {
        var winnerPerson = islanderById(lastPoll.count.winner);
        projection.textContent = 'MNN projection: ' +
          (winnerPerson ? displayName(winnerPerson) : lastPoll.count.winner) +
          (lastPoll.kind === 'cabinet'
            ? ' would be elected ' + leaderTitleOf(election) + ' on these sampled votes.'
            : ' would win on these sampled votes.');
      } else {
        projection.textContent = 'MNN projection: too close to call. The sampled preferential count is tied.';
      }
      if (lastPoll.count.winner && rows.length &&
          rows[0].id !== lastPoll.count.winner) {
        projection.textContent += ' ' + rows[0].partyName +
          ' leads first preferences, but the projected winner is decided after preferences are distributed.';
      }
      if (countUsedLot(lastPoll.count)) {
        projection.textContent +=
          ' Tied candidates were eliminated by lot in this sample.';
      }
      body.appendChild(projection);
    } else {
      var total = lastPoll.yes + lastPoll.no;
      var refShares = document.createElement('div');
      refShares.className = 'polling-shares';
      refShares.appendChild(pollShareRow('Yes',
        pollPercentText(lastPoll.yes, total) + ', ' + lastPoll.yes + ' of ' + total,
        total ? lastPoll.yes / total * 100 : 0, '#0b6e00'));
      refShares.appendChild(pollShareRow('No',
        pollPercentText(lastPoll.no, total) + ', ' + lastPoll.no + ' of ' + total,
        total ? lastPoll.no / total * 100 : 0, '#5b6470'));
      body.appendChild(refShares);
      var refProjection = document.createElement('p');
      refProjection.className = 'polling-projection';
      if (lastPoll.yes > lastPoll.no) {
        refProjection.textContent = 'MNN projection: Yes would win on these sampled votes.';
      } else if (lastPoll.no > lastPoll.yes) {
        refProjection.textContent = 'MNN projection: No would win on these sampled votes.';
      } else {
        refProjection.textContent = 'MNN projection: the sampled votes are tied, so there is no projected winner.';
      }
      body.appendChild(refProjection);
    }

    var reliability = document.createElement('p');
    reliability.className = 'field-hint polling-reliability';
    reliability.textContent = pollReliabilityNote(lastPoll.sampleSize);
    body.appendChild(reliability);
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn btn-secondary polling-again-btn';
    again.textContent = 'Poll again with a new sample';
    again.addEventListener('click', function () { conductPoll(); });
    body.appendChild(again);
    container.appendChild(body);
  }

  function renderReferendumPage() {
    var ref = getEditingReferendum();
    if (!ref) { showMainPage(); return; }
    $('referendumPageTitle').textContent = ref.question;
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
    $('referendumQuestionInput').value = ref.question;
    $('referendumQuestionInput').disabled = !!ref.result;
    renderReferendumStances();
    renderReferendumIdeologyStances();
    renderReferendumVoteMode();
    renderReferendumCountArea();
  }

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

  function refBreakdownRow(name, colour, logoId, yes, no) {
    var row = document.createElement('div');
    row.className = 'ref-breakdown-row';
    var label = document.createElement('span');
    label.className = 'ref-breakdown-party';
    if (colour) label.appendChild(createPartyLogo(colour, logoId, 'small'));
    var nameEl = document.createElement('span');
    nameEl.textContent = name;
    label.appendChild(nameEl);
    row.appendChild(label);
    var counts = document.createElement('span');
    counts.className = 'ref-breakdown-votes';
    counts.textContent = 'Yes ' + yes + ' · No ' + no;
    row.appendChild(counts);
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
    var counts = document.createElement('span');
    counts.className = 'ref-breakdown-votes';
    counts.textContent = 'Yes ' + yes + ' · No ' + no;
    row.appendChild(counts);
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
      if (party.leaderId === id) lines.push(name + ' leads the ' + (party.name || 'Unnamed party') + '.');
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
    /* Clean up any party that used them as a leader or a member. */
    state.parties.forEach(function (party) {
      if (party.leaderId === id) party.leaderId = '';
      party.memberIds = (party.memberIds || []).filter(function (m) { return m !== id; });
    });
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

  /* Leader likeability and preference flow cards in Manage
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
        leader: islanderById(party.leaderId),
        likeability: normaliseLikeability(party.leaderLikeability) || 0,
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

  /* Per-party leader likeability and preference flow cards, in
     Manage parties below the party list. No scatter graph, and
     no duplicate in the polling section. */
  function renderPartyVisualiser() {
    var container = $('partyVisualiser');
    if (!container) return;
    container.innerHTML = '';
    if (!state.parties.length) return;
    var flowData = recentPreferenceFlow();
    visualiserHeading(container, 'Leader likeability and preference flow',
      'Each party with its leader rating, latest recorded polling share, and where preferences flow to it in recent MNN polling. Flow is the share of each other party\'s first-preference voters whose next party preference was this party. A liked leader beside a high share may go together, but polling also moves with ideology, membership, swing and the sample, so this does not show that the leader caused the share.');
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
        ? 'Leader: ' + displayName(entry.leader) : 'No leader';
      headCopy.appendChild(leaderLine);
      head.appendChild(headCopy);
      if (entry.leader) {
        head.appendChild(createTemplateAvatar(
          entry.leader, 'small', partyColour(party)));
      }
      card.appendChild(head);

      var likeRow = document.createElement('div');
      likeRow.className = 'party-visualiser-row';
      var likeLabel = document.createElement('span');
      likeLabel.className = 'party-visualiser-row-label';
      likeLabel.textContent = 'Likeability';
      likeRow.appendChild(likeLabel);
      var scale = document.createElement('span');
      scale.className = 'party-visualiser-scale';
      scale.setAttribute('role', 'img');
      scale.setAttribute('aria-label', entry.leader
        ? displayName(entry.leader) + ' is ' +
          likeabilityLabel(entry.likeability)
        : 'No leader to rate');
      scale.title = LIKEABILITY_LABELS.join(' · ');
      LIKEABILITY_LABELS.forEach(function (label, index) {
        var dot = document.createElement('span');
        dot.className = 'party-visualiser-scale-dot' +
          (entry.leader && index - 2 === entry.likeability
            ? ' is-active' : '');
        dot.title = label;
        scale.appendChild(dot);
      });
      likeRow.appendChild(scale);
      var likeValue = document.createElement('span');
      likeValue.className = 'party-visualiser-row-value';
      likeValue.textContent = entry.leader
        ? likeabilityLabel(entry.likeability) : 'Not rated';
      likeRow.appendChild(likeValue);
      card.appendChild(likeRow);

      var pollRow = document.createElement('div');
      pollRow.className = 'party-visualiser-row';
      var pollLabel = document.createElement('span');
      pollLabel.className = 'party-visualiser-row-label';
      pollLabel.textContent = 'Latest poll';
      pollRow.appendChild(pollLabel);
      if (entry.poll) {
        var bar = document.createElement('span');
        bar.className = 'party-visualiser-bar';
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', 'Latest recorded share ' +
          formatPollShareExact(entry.poll.latest.row.share) + ' in ' +
          entry.poll.latest.poll.itemName);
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
        var pollSource = document.createElement('p');
        pollSource.className = 'field-hint party-visualiser-source';
        pollSource.textContent = entry.poll.latest.poll.itemName + ' · ' +
          formatPollDateShort(entry.poll.latest.poll.conductedAt);
        card.appendChild(pollSource);
      } else {
        var noPoll = document.createElement('span');
        noPoll.className = 'party-visualiser-row-value';
        noPoll.textContent = 'No polling recorded';
        pollRow.appendChild(noPoll);
        card.appendChild(pollRow);
      }

      var flowTitle = document.createElement('p');
      flowTitle.className = 'party-visualiser-flow-title';
      flowTitle.textContent = 'Preferences flow to ' +
        (party.name || 'this party') + ' from';
      flowTitle.title = 'Share of each other party\'s first-preference voters in recent MNN polls whose next party preference was ' + (party.name || 'this party') + '.';
      card.appendChild(flowTitle);
      if (!flowData) {
        var flowEmpty = document.createElement('p');
        flowEmpty.className = 'field-hint party-visualiser-flow-empty';
        flowEmpty.textContent = 'Preference flow starts recording from the next MNN poll. Older polls did not record next preferences.';
        card.appendChild(flowEmpty);
      } else {
        var targetKey = null;
        Object.keys(flowData.targets).forEach(function (key) {
          var target = flowData.targets[key];
          if (target.partyId === party.id || key === party.id) {
            targetKey = key;
          }
        });
        var flowBasis = document.createElement('p');
        flowBasis.className = 'field-hint party-visualiser-flow-basis';
        flowBasis.textContent = 'Last ' + flowData.polls.length +
          (flowData.polls.length === 1 ? ' poll' : ' polls') + ' · ' +
          flowData.itemName + ' · latest ' +
          formatPollDateShort(flowData.latestAt) + ' · ' +
          flowData.sampledBallots + ' sampled ballots';
        card.appendChild(flowBasis);
        if (!targetKey) {
          var flowAbsent = document.createElement('p');
          flowAbsent.className = 'field-hint party-visualiser-flow-empty';
          flowAbsent.textContent = 'This party was not in the recent polls used here.';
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
            flowValue.textContent = formatPollShare(rowData.share) +
              ' · ' + rowData.flow + ' of ' + rowData.voters;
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
      var leader = islanderById(party.leaderId);
      /* Members in ranking order, leader first. */
      var partyMembers = (party.memberIds || []).map(islanderById).filter(function (islander) {
        return !!islander;
      });
      var memberCount = partyMembers.length;
      sub.textContent = (leader ? displayName(leader) : 'No leader') + ' · ' + memberCount + ' member' + (memberCount === 1 ? '' : 's');
      text.appendChild(name);
      text.appendChild(sub);
      appendPartySloganPolicy(text, party);
      text.appendChild(ideologyBadge(party.ideology));
      if (leader) text.appendChild(likeabilityBadge(party.leaderLikeability));
      if (!leader) {
        var noLeaderBadge = document.createElement('span');
        noLeaderBadge.className = 'party-flag-badge';
        noLeaderBadge.textContent = 'No leader';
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

  /* The leader is always a member, so their box is checked and locked
     while they lead. When the leader changes, the ex-leader's box is
     unchecked (see the leader change handler), so they leave the
     party unless they are ticked again. */
  function syncLeaderMember() {
    var leaderId = $('partyLeader').value;
    Array.prototype.forEach.call(
      document.querySelectorAll('#partyMembers input[type="checkbox"]'),
      function (box) {
        if (leaderId && box.value === leaderId) {
          box.checked = true;
          box.disabled = true;
        } else {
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

  /* Keep the ranking in step with the member checkboxes and the
     leader: members who stay keep their ranked place, a newly
     ticked member joins at the end, an unticked member leaves the
     ranking, and the leader is always rank 1. */
  function reconcilePartyFormRanking() {
    var leaderId = $('partyLeader').value;
    var checkedIds = Array.prototype.map.call(
      document.querySelectorAll('#partyMembers input[type="checkbox"]:checked'),
      function (box) { return box.value; }
    );
    var next = partyFormRanking.filter(function (id) {
      return checkedIds.indexOf(id) !== -1;
    });
    checkedIds.forEach(function (id) {
      if (next.indexOf(id) === -1) next.push(id);
    });
    partyFormRanking = rankedMemberIds(next, leaderId);
    renderPartyRanking();
  }

  /* The ranking list in the party form: rank number, portrait,
     name, ideology, and up/down buttons. Rank 1 is the leader:
     moving a member into rank 1 makes them leader, and moving
     the leader down hands leadership to the new rank 1. The
     previous leader stays in the party at their new rank. */
  function updateLeaderLikeabilityLabel() {
    var leader = islanderById($('partyLeader').value);
    var label = document.querySelector('label[for="partyLeaderLikeability"]');
    if (label) label.textContent = leader
      ? 'Leader likeability (' + leader.name + ')' : 'Leader likeability';
  }
  function renderPartyRanking() {
    var wrap = $('partyRanking');
    wrap.innerHTML = '';
    if (partyFormRanking.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'field-hint party-ranking-empty';
      empty.textContent = 'Choose a leader and members to set the ranking.';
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
      name.textContent = displayName(person) + (id === $('partyLeader').value ? ' (leader)' : '');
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
            syncLeaderMember();
            updatePartyMemberSummary();
            updateLeaderLikeabilityLabel();
          }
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
    partyFormPreviousLeaderId = party ? party.leaderId : '';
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
    none.textContent = 'Choose a leader';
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
    $('partySlogan').value = party ? party.slogan : '';
    $('partyPolicy').value = party ? party.policy : '';
    /* Ideology must be chosen for a new party. An existing party
       shows the ideology already saved for it. */
    fillIdeologyOptions($('partyIdeology'), party ? party.ideology : null, 'Choose an ideology');
    /* Leader likeability defaults to Neutral for a new party. */
    fillLikeabilityOptions($('partyLeaderLikeability'), party ? party.leaderLikeability : 0);
    updateLeaderLikeabilityLabel();
    partyFormRanking = party ? (party.memberIds || []).slice() : [];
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
  $('partySortMode').addEventListener('change', renderPartyPage);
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
    var policy = $('partyPolicy').value.trim();
    var colour = $('partyColour').value || DEFAULT_PARTY_COLOURS[0];
    var logoId = editingPartyLogoId;
    var ideology = normaliseIdeology(parseInt($('partyIdeology').value, 10));
    var leaderLikeability = normaliseLikeability(parseInt($('partyLeaderLikeability').value, 10));
    if (leaderLikeability === null) leaderLikeability = 0;
    /* The ranking is the member list, leader first. Reconcile
       first so it matches the checkboxes exactly. */
    reconcilePartyFormRanking();
    var memberIds = rankedMemberIds(partyFormRanking, leaderId);
    var swing = {};
    Array.prototype.forEach.call(
      document.querySelectorAll('#partySwing input[type="range"]'),
      function (slider) {
        var v = parseInt(slider.value, 10);
        if (v) swing[slider.dataset.targetId] = v;
      }
    );
    if (!name || !leaderId) {
      $('partyFormError').textContent = !name ? 'Give the party a name.' : 'Choose a leader.';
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
    var previousLeaderId = savedParty ? savedParty.leaderId : '';
    var previousMemberIds = savedParty ? (savedParty.memberIds || []).slice() : [];
    if (savedParty) {
      savedParty.name = name;
      savedParty.leaderId = leaderId;
      savedParty.slogan = slogan;
      savedParty.policy = policy;
      savedParty.colour = colour;
      savedParty.logoId = logoId;
      savedParty.memberIds = memberIds;
      savedParty.swing = swing;
      savedParty.ideology = ideology;
      savedParty.leaderLikeability = leaderLikeability;
    } else {
      savedParty = { id: uid('p'), name: name, leaderId: leaderId, slogan: slogan, policy: policy, colour: colour, logoId: logoId, memberIds: memberIds, swing: swing, ideology: ideology, leaderLikeability: leaderLikeability };
      state.parties.push(savedParty);
    }
    var previousLeaders = {}; previousLeaders[savedParty.id] = previousLeaderId;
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
    syncLeaderMember();
    updatePartyMemberSummary();
    updateLeaderLikeabilityLabel();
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
      return !!islanderById(id) && candidateIds.indexOf(id) === index;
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
      if (!independentSlot && (party.slogan || party.policy)) {
        var slotSummary = document.createElement('div');
        slotSummary.className = 'party-card-summary';
        appendPartySloganPolicy(slotSummary, party);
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
      var hasDraftDetails = !!(party.name || party.leaderId || party.slogan || party.policy ||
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
        /* A party with no leader has no candidate, so it is not
           offered here (except this slot's own, so an older save
           can be fixed). */
        if (!islanderById(savedParty.leaderId) && savedParty.id !== party.partyId) return;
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
          party.memberIds = keepLeaderId ? [keepLeaderId] : [];
          assignIndependentIdentity(party, election, i);
          party.swing = {};
          party.ideology = null;
          party.leaderLikeability = 0;
          party.isIndependent = true;
          party.isDraft = false;
          party.partyDeleted = false;
          party.deletedPartyId = '';
          party.candidateExplicit = false;
          party.partyLeaderId = '';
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
          party.memberIds = [];
          party.colour = '';
          party.logoId = defaultPartyLogoId(election.id + '-' + i);
          party.swing = {};
          party.ideology = null;
          party.leaderLikeability = 0;
          party.isDraft = true;
          party.isIndependent = false;
          clearIndependentIdentity(party);
          party.partyDeleted = false;
          party.deletedPartyId = '';
          party.candidateExplicit = false;
          party.partyLeaderId = '';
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
        party.partyLeaderId = savedParty.leaderId;
        party.name = savedParty.name;
        party.leaderId = savedParty.leaderId;
        party.slogan = savedParty.slogan;
        party.policy = savedParty.policy;
        party.colour = partyColour(savedParty);
        party.logoId = savedParty.logoId;
        party.memberIds = (savedParty.memberIds || []).slice();
        party.swing = Object.assign({}, savedParty.swing || {});
        party.ideology = normaliseIdeology(savedParty.ideology);
        party.leaderLikeability = normaliseLikeability(savedParty.leaderLikeability) === null
          ? 0 : normaliseLikeability(savedParty.leaderLikeability);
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
      leaderLabel.textContent = party.partyId || independentSlot ? 'Candidate' : 'Leader';
      var leaderSelect = document.createElement('select');
      leaderSelect.className = 'party-leader';
      var none = document.createElement('option');
      none.value = '';
      none.textContent = independentSlot ? 'Choose a candidate' : 'Choose a leader';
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
              : ' already leads Party ' + (duplicateSlot + 1) + '. Choose a different leader.'), true);
          leaderSelect.value = party.leaderId || '';
          return;
        }
        party.leaderId = chosenId;
        if (independentSlot) {
          party.memberIds = chosenId ? [chosenId] : [];
          party.candidateExplicit = false;
          party.partyLeaderId = '';
          /* An untouched seeded identity follows the candidate.
             A hand-picked colour, and an older independent slot
             with no flag, keep their recorded colour and logo. */
          if (party.independentIdentityAuto === true) {
            assignIndependentIdentity(party, election, i);
          }
        }
        var linkedParty = party.partyId ? partyById(party.partyId) : null;
        party.candidateExplicit = !!(linkedParty && chosenId &&
          chosenId !== linkedParty.leaderId);
        if (linkedParty) party.partyLeaderId = linkedParty.leaderId;
        refreshVotesAfterLeaderChange();
        save();
        /* Re-render so the card header picks up the new leader name. */
        renderParties();
      });
      leaderField.appendChild(leaderLabel);
      leaderField.appendChild(leaderSelect);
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
      policyLabel.textContent = 'Key policy';
      var policyInput = document.createElement('input');
      policyInput.type = 'text';
      policyInput.maxLength = POLICY_MAX_LENGTH;
      policyInput.placeholder = 'e.g. Build a new library and open it every day.';
      policyInput.value = party.policy || '';
      policyInput.setAttribute('aria-describedby', 'partySlotPolicyHint' + i);
      policyInput.addEventListener('change', function () { writeThroughPartyField(party, 'policy', policyInput.value.trim()); save(); renderParties(); });
      var policyHint = document.createElement('p');
      policyHint.className = 'field-hint';
      policyHint.id = 'partySlotPolicyHint' + i;
      policyHint.textContent = 'One specific promise the party will deliver. Up to 140 characters.';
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

      var likeabilityField = document.createElement('div');
      likeabilityField.className = 'field party-likeability-field';
      var likeabilityLabelEl = document.createElement('label');
      likeabilityLabelEl.textContent = 'Leader likeability';
      var likeabilitySelect = document.createElement('select');
      likeabilitySelect.className = 'party-likeability';
      likeabilitySelect.setAttribute('aria-label', 'Leader likeability for party ' + (i + 1));
      likeabilitySelect.setAttribute('aria-describedby', 'partySlotLikeabilityHint' + i);
      fillLikeabilityOptions(likeabilitySelect, party.leaderLikeability);
      likeabilitySelect.addEventListener('change', function () {
        writeThroughPartyField(party, 'leaderLikeability', normaliseLikeability(parseInt(likeabilitySelect.value, 10)) || 0);
        /* Likeability shapes the generated votes for every voter,
           so rebuild them the same way a leader change does. */
        refreshVotesAfterLeaderChange();
        save();
      });
      var likeabilityHint = document.createElement('p');
      likeabilityHint.className = 'field-hint';
      likeabilityHint.id = 'partySlotLikeabilityHint' + i;
      likeabilityHint.textContent = 'A liked leader makes the whole party more electable with every islander, and helps the leader most.';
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
        if (!name || !party.leaderId) {
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = !name ? 'Give the party a name before saving.' : 'Choose a leader before saving.';
          return;
        }
        if (normaliseIdeology(party.ideology) === null) {
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = 'Choose the party ideology before saving.';
          return;
        }
        var memberIds = rankedMemberIds(party.memberIds || [], party.leaderId);
        var savedParty = party.partyId ? partyById(party.partyId) : null;
        var previousSlotMemberIds = savedParty ? (savedParty.memberIds || []).slice() : [];
        var conflict = findPartyConflict(party.leaderId, memberIds, savedParty ? savedParty.id : null);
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
            leaderId: party.leaderId,
            slogan: party.slogan || '',
            policy: party.policy || '',
            colour: partyColour(party),
            logoId: party.logoId,
            memberIds: memberIds,
            swing: {},
            ideology: normaliseIdeology(party.ideology),
            leaderLikeability: normaliseLikeability(party.leaderLikeability) || 0
          };
          state.parties.push(savedParty);
        } else {
          savedParty.name = name;
          savedParty.leaderId = party.leaderId;
          savedParty.slogan = party.slogan || '';
          savedParty.policy = party.policy || '';
          savedParty.colour = partyColour(party);
          savedParty.logoId = party.logoId;
          savedParty.memberIds = memberIds;
          savedParty.ideology = normaliseIdeology(party.ideology);
          savedParty.leaderLikeability = normaliseLikeability(party.leaderLikeability) || 0;
        }
        party.partyId = savedParty.id;
        party.isDraft = false;
        party.isIndependent = false;
        clearIndependentIdentity(party);
        party.partyDeleted = false;
        party.deletedPartyId = '';
        party.candidateExplicit = false;
        party.partyLeaderId = savedParty.leaderId;
        party.swing = Object.assign({}, savedParty.swing || {});
        party.partyLeaderId = savedParty.leaderId;
        party.candidateExplicit = false;
        party.partyDeleted = false;
        party.deletedPartyId = '';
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
      draftConfirmText.textContent = isCabinetElection(election)
        ? 'Replace the counted votes with new generated votes? The result and any government formed will be cleared, along with its transfers, retirements and any dissolution.'
        : 'Replace the counted votes with new generated votes? The result will be cleared.';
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
      hint.textContent = 'Votes are generated mainly from ideology, so islanders favour parties close to their own outlook, plus personality, leader likeability for every voter and party swing, with a little randomness so results can vary between elections. Party members vote along party lines, putting their party\'s candidate first.' +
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
      summary.textContent = 'Choose a leader for every party first.';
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

  function startCount() {
    var election = getEditingElection();
    if (!election || electionIsCounted(election)) return;
    var candidateIds = getCandidateIds(election);
    if (candidateIds.length !== election.candidateCount) return;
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
    $('tieBreakText').textContent =
      'Tied at ' + votes + ' votes each in the final round. Choose the winner. Ties are broken by first preferences, then elimination ties are decided by lot. You only choose when the final two are tied.';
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
        startCount();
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
    election.countResult = result;
    snapshotCountedCandidateNames(election);
    election.countedAt = Date.now();
    lockElectorateSnapshotForCount(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0),
      election.countedAt);
    election.winnerId = result.winner;
    election.winnerName = winner ? winner.name : (election.winnerName || '');
    election.resultStale = false;
    state.activeElectionId = election.id;
    /* A President-elect does not displace the sitting government:
       only forming the new government does. */
    if (!isCabinetElection(election)) rebuildOfficeIfEnded(election);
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
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
  }
  $('deleteElectionBtn').addEventListener('click', function () {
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
    save();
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
    election.voteMode = 'auto';
    setElectionVotes(election, generateVotes(election), 'generated');
    if (isCabinetElection(election)) clearGovernmentResult(election);
    election.countResult = null;
    election.countedAt = null;
    election.winnerName = null;
    election.winnerId = null;
    election.resultStale = false;
    election.tieBreaks = {};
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

  function renderIslanders() {
    islanderListEl.innerHTML = '';
    state.islanders.forEach(function (islander, i) {
      var li = document.createElement('li');
      li.className = 'resident-item';
      li.setAttribute('data-family', islander.family);
      li.appendChild(createTemplateAvatar(islander, 'regular'));
      var text = document.createElement('div');
      text.className = 'resident-item-text';
      var name = document.createElement('div');
      name.className = 'resident-item-name';
      name.textContent = islander.name;
      var sub = document.createElement('div');
      sub.className = 'resident-item-sub';
      sub.textContent = islander.type + ' · ' + islander.family;
      text.appendChild(name);
      text.appendChild(sub);
      text.appendChild(ideologyBadge(islander.ideology));
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'resident-remove';
      remove.setAttribute('aria-label', 'Remove ' + islander.name);
      var icon = svgIcon('trash');
      remove.appendChild(icon);
      remove.addEventListener('click', function () {
        /* During setup the islander may already belong to parties
           or elections (when setup is re-run). Deleting them goes
           through the same removal as the resident page, with a
           confirm naming what they are involved in. */
        var involvement = describeIslanderInvolvement(islander.id);
        if (involvement.length === 0) {
          removeIslander(islander.id);
          renderIslanders();
          updateFinishState();
          saveWizardDraft();
          return;
        }
        var confirmBox = document.createElement('div');
        confirmBox.className = 'delete-confirm resident-delete-confirm';
        var confirmText = document.createElement('p');
        confirmText.textContent = 'Remove ' + islander.name + '? ' + involvement.join(' ') + ' This cannot be undone.';
        confirmBox.appendChild(confirmText);
        var actions = document.createElement('div');
        actions.className = 'form-actions';
        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', function () {
          confirmLi.remove();
          remove.disabled = false;
        });
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-danger';
        confirmBtn.textContent = 'Remove';
        confirmBtn.addEventListener('click', function () {
          removeIslander(islander.id);
          renderIslanders();
          updateFinishState();
          saveWizardDraft();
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
      li.appendChild(remove);
      islanderListEl.appendChild(li);
    });
  }

  function updateFinishState() {
    var have = state.islanders.length;
    finishBtn.disabled = false;
    islanderHintEl.textContent = have === 0
      ? 'You can finish now and add islanders later. Add at least one before creating an election.'
      : have + ' islander' + (have === 1 ? '' : 's') + ' added. You can finish now or add more.';
  }

  function buildPersonalityOptions() {
    Object.keys(PERSONALITIES).forEach(function (family) {
      var group = document.createElement('optgroup');
      group.label = family;
      PERSONALITIES[family].forEach(function (type) {
        var opt = document.createElement('option');
        opt.value = type;
        opt.textContent = type;
        group.appendChild(opt);
      });
      islanderPersonalitySelect.appendChild(group);
    });
  }

  /* ---------- Settings drawer (hamburger on mobile, sidebar on desktop) ---------- */

  var menuToggle = $('menuToggle');
  var menuClose = $('menuClose');
  var navBackdrop = $('navBackdrop');

  function setNav(open) {
    document.body.classList.toggle('nav-open', open);
    navBackdrop.hidden = !open;
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) focusWithoutScroll(menuClose); else focusWithoutScroll(menuToggle);
  }

  menuToggle.addEventListener('click', function () {
    setNav(!document.body.classList.contains('nav-open'));
  });
  menuClose.addEventListener('click', function () { setNav(false); });
  navBackdrop.addEventListener('click', function () { setNav(false); });
  document.addEventListener('keydown', function (e) {
    if (!document.body.classList.contains('nav-open')) return;
    if (e.key === 'Escape') { setNav(false); return; }
    if (e.key !== 'Tab') return;
    var sidebar = $('mobileNav');
    var items = Array.prototype.filter.call(
      sidebar.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null && !el.disabled; }
    );
    if (items.length === 0) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); focusWithoutScroll(last); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); focusWithoutScroll(first); }
  });

  /* ---------- Save and load data ---------- */

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    try {
      document.body.appendChild(a);
      a.click();
    } finally {
      if (a.parentNode) a.parentNode.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
  }

  function saveFileTimestamp(date) {
    function pad(value) { return String(value).padStart(2, '0'); }
    return pad(date.getDate()) + '-' + pad(date.getMonth() + 1) + '-' + date.getFullYear() +
      '_' + pad(date.getHours()) + '-' + pad(date.getMinutes()) + '-' + pad(date.getSeconds());
  }

  $('saveDataBtn').addEventListener('click', function () {
    var savedLocally = save();
    try {
      normaliseState();
      download('tomodachi-political-dream-' + saveFileTimestamp(new Date()) + '.json', JSON.stringify(state, null, 2));
      setDataStatus(savedLocally ? 'Backup downloaded.'
        : saveBlockedByOtherTab
          ? 'Backup downloaded. Your island was changed in another tab, so this tab has not saved over it. Reload this page to see the latest island.'
          : 'Backup downloaded, but browser storage is unavailable.', !savedLocally);
      setNav(false);
    } catch (e) {
      setDataStatus('Could not export data: ' + e.message, true);
    }
  });

  var loadDataFile = $('loadDataFile');
  $('loadDataBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      $('loadDataConfirm').hidden = false;
    } else {
      loadDataFile.click();
    }
  });
  $('loadDataCancelBtn').addEventListener('click', function () {
    $('loadDataConfirm').hidden = true;
  });
  $('loadDataConfirmBtn').addEventListener('click', function () {
    $('loadDataConfirm').hidden = true;
    /* No automatic backup download on load. The confirm above is
       the safeguard; Save data is there for a copy first. Only
       Clear data downloads a backup automatically. */
    loadDataFile.click();
  });
  loadDataFile.addEventListener('change', function () {
    var file = loadDataFile.files && loadDataFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var previousState = state;
      var previousStoredRaw = null;
      try { previousStoredRaw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
      try {
        var data = JSON.parse(reader.result);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The selected file must contain a JSON object.');
        if (!looksLikeIslandData(data)) throw new Error('That file does not look like Political Dream data. It needs an island name or a list of islanders.');
        state = data;
        normaliseState();
        /* save() normalises again, which clears the warnings, so
           keep this load's warnings before saving. */
        var loadWarnings = normaliseWarnings.slice();
        prefillWizard();
        /* The user confirmed replacing the island, so this save is
           allowed past the other-tab check. */
        var savedLocally = save(true);
        clearWizardDraft();
        showMainPage();
        setNav(false);
        var message = savedLocally ? 'Data loaded successfully.' : 'Data loaded, but could not be saved in browser storage.';
        if (loadWarnings.length) message += ' ' + loadWarnings.join(' ');
        setDataStatus(message, !savedLocally || loadWarnings.length > 0);
      } catch (e) {
        state = previousState;
        /* A failure after the new island was already written to
           storage must not leave storage and this tab disagreeing:
           put the previous island back. */
        try {
          if (localStorage.getItem(STORAGE_KEY) !== previousStoredRaw) {
            if (previousStoredRaw === null) localStorage.removeItem(STORAGE_KEY);
            else localStorage.setItem(STORAGE_KEY, previousStoredRaw);
          }
          lastKnownStoredRaw = previousStoredRaw;
        } catch (restoreError) { /* The message below still stands. */ }
        setDataStatus('Could not load data. ' + friendlyLoadMessage(e), true);
      }
      loadDataFile.value = '';
    };
    reader.onerror = function () {
      setDataStatus('Could not read the selected data file.', true);
      loadDataFile.value = '';
    };
    try {
      reader.readAsText(file);
    } catch (e) {
      setDataStatus('Could not read the selected data file: ' + e.message, true);
      loadDataFile.value = '';
    }
  });

  /* Clear data sits under Save and Load. It asks first, in the
     button's own warning: clearing deletes the island, residents,
     parties and every election, and it cannot be undone. It is the
     one destructive action that still downloads a backup of the
     current island automatically before it runs. */
  $('clearDataBtn').addEventListener('click', function () {
    $('clearDataConfirm').hidden = false;
    $('clearDataBtn').hidden = true;
  });
  $('clearDataCancelBtn').addEventListener('click', function () {
    $('clearDataConfirm').hidden = true;
    $('clearDataBtn').hidden = false;
  });
  $('clearDataConfirmBtn').addEventListener('click', function () {
    if (hasSavedIsland() && !downloadBackup()) {
      setDataStatus('Could not download a backup of your current island. Clear cancelled.', true);
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      setDataStatus('Could not clear saved data from this browser: ' + e.message, true);
      return;
    }
    lastKnownStoredRaw = null;
    state = { formatVersion: 1, islandName: '', islanders: [], parties: [], elections: [], referendums: [], polls: [], retirements: [], endedOffices: [], officialNotes: {}, officeRenames: {}, transfers: [], governmentTransfers: [], governmentRetirements: [], dissolvedGovernments: [], activeElectionId: null, createdAt: null, islandFlagId: null };
    $('clearDataConfirm').hidden = true;
    $('clearDataBtn').hidden = false;
    setNav(false);
    clearWizardDraft();
    prefillWizard();
    showOnboarding(1);
    setDataStatus('Saved data cleared.');
  });

  /* ---------- Island rename (S5) ---------- */

  $('renameIslandBtn').addEventListener('click', function () {
    var nameEl = $('statsIslandName');
    if (!nameEl || nameEl.tagName === 'INPUT') return;
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'rename-island-input';
    input.value = state.islandName || '';
    input.setAttribute('aria-label', 'Island name');
    input.maxLength = 60;
    nameEl.replaceWith(input);
    focusWithoutScroll(input);
    input.select();
    var finished = false;
    var done = function (keep) {
      if (finished) return;
      finished = true;
      var next = input.value.trim();
      if (keep && !next) {
        finished = false;
        setDataStatus('Give the island a name.', true);
        focusWithoutScroll(input);
        return;
      }
      var heading = document.createElement('h2');
      heading.id = 'statsIslandName';
      heading.className = 'stats-island-name';
      heading.tabIndex = -1;
      heading.textContent = keep ? next : (state.islandName || 'Your island');
      input.replaceWith(heading);
      if (keep) {
        state.islandName = next;
        if (!save()) return;
        renderMainPage();
        focusPageTitle('statsIslandName');
      }
    };
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); done(true); }
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
    });
    input.addEventListener('blur', function () { done(true); });
  });

  /* ---------- Appearance ---------- */

  function applyTheme(mode) {
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    refreshTintedSurfaces();
  }

  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; }
  }

  function initAppearance() {
    var current = storedTheme();
    var radio = document.querySelector('input[name="appearance"][value="' + current + '"]');
    if (radio) radio.checked = true;
    applyTheme(current);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="appearance"]'), function (r) {
      r.addEventListener('change', function () {
        try { localStorage.setItem(THEME_KEY, r.value); } catch (e) {}
        applyTheme(r.value);
      });
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      applyTheme(storedTheme());
    });
  }

  function initLeadershipMode() {
    var selectedValue = multiLeadershipMode ? 'multiple' : 'single';
    var selectedMode = document.querySelector('input[name="leadershipMode"][value="' + selectedValue + '"]');
    if (selectedMode) selectedMode.checked = true;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="leadershipMode"]'), function (mode) {
      mode.addEventListener('change', function () {
        if (!mode.checked) return;
        multiLeadershipMode = mode.value === 'multiple';
        try {
          localStorage.setItem(MULTI_LEADERSHIP_KEY, String(multiLeadershipMode));
        } catch (error) {
          setDataStatus('Could not save the leadership display preference: ' + error.message, true);
        }
        renderMainPage();
      });
    });
  }

  /* ---------- Main page actions ---------- */

  $('manageIslandersCard').addEventListener('click', function () {
    showResidentPage();
  });

  var governmentCardMain = $('governmentCardMain');
  if (governmentCardMain) {
    governmentCardMain.addEventListener('click', function () { showOfficialsPage(); });
  }
  $('officialsCard').addEventListener('click', function () {
    showOfficialsPage();
  });

  $('historyCard').addEventListener('click', function () {
    showHistoryPage();
  });

  $('islandFlag').addEventListener('click', function () {
    renderIslandFlagOptions();
    $('islandFlagDialog').showModal();
  });
  $('closeIslandFlagDialog').addEventListener('click', function () {
    $('islandFlagDialog').close();
  });
  /* Clicking the backdrop (the dialog element itself, not its
     content) closes the picker. */
  $('islandFlagDialog').addEventListener('click', function (e) {
    if (e.target === $('islandFlagDialog')) $('islandFlagDialog').close();
  });

  $('editElectionsBtn').addEventListener('click', function () {
    electionEditMode = !electionEditMode;
    pendingDeleteElectionId = null;
    renderElections();
  });

  /* The plus button opens a small form so the election can be named
     as it is created, instead of always starting as "Election N". */
  $('addElectionBtn').addEventListener('click', function () {
    if (state.islanders.length === 0) {
      $('electionCreateHint').hidden = false;
      return;
    }
    $('newElectionName').value = 'Election ' + (state.elections.length + 1);
    var officeKind = document.querySelector('input[name="newElectionKind"][value="office"]');
    if (officeKind) officeKind.checked = true;
    $('newElectionKindHint').textContent = 'One winner takes one job, such as Mayor.';
    $('newElectionForm').hidden = false;
    $('newElectionName').focus();
    $('newElectionName').select();
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="newElectionKind"]'), function (radio) {
    radio.addEventListener('change', function () {
      $('newElectionKindHint').textContent = radio.value === 'cabinet'
        ? 'One winner becomes the leader of ' + islandDisplayName() + ', then forms a government and chooses a cabinet.'
        : 'One winner takes one job, such as Mayor.';
    });
  });
  $('newElectionCancel').addEventListener('click', function () {
    $('newElectionForm').hidden = true;
  });
  $('newElectionForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.islanders.length === 0) {
      $('newElectionForm').hidden = true;
      $('electionCreateHint').hidden = false;
      return;
    }
    var name = $('newElectionName').value.trim() || ('Election ' + (state.elections.length + 1));
    var kindRadio = document.querySelector('input[name="newElectionKind"]:checked');
    var election = kindRadio && kindRadio.value === 'cabinet'
      ? createCabinetElection(name)
      : createElection(DEFAULT_CANDIDATE_COUNT, name);
    state.elections.push(election);
    state.activeElectionId = election.id;
    save();
    $('newElectionForm').hidden = true;
    renderMainPage();
  });

  /* ---------- MNN Polling listeners ---------- */

  /* Info descriptions live in tooltips instead of paragraphs.
     They open on hover and keyboard focus, a tap or click pins
     them open or closed, and Escape or tapping elsewhere
     dismisses them. */
  function setupInfoTooltip(buttonId, tooltipId) {
    var button = $(buttonId);
    var tooltip = $(tooltipId);
    if (!button || !tooltip) return;
    var pinned = false;
    var setOpen = function (open) {
      tooltip.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('mouseenter', function () { setOpen(true); });
    button.addEventListener('mouseleave', function () {
      if (!pinned) setOpen(false);
    });
    button.addEventListener('focus', function () { setOpen(true); });
    button.addEventListener('blur', function () {
      if (!pinned) setOpen(false);
    });
    button.addEventListener('click', function () {
      pinned = !pinned;
      setOpen(pinned);
    });
    button.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        pinned = false;
        setOpen(false);
      }
    });
    document.addEventListener('click', function (ev) {
      if (pinned && ev.target !== button && !button.contains(ev.target)) {
        pinned = false;
        setOpen(false);
      }
    });
  }
  var SINGLE_OFFICE_TOOLTIP = 'A single-office election chooses one person for one job, such as Mayor. Islanders rank the candidates. The lowest candidate is eliminated and preferences are distributed until a winner is clear, with the two-candidate-preferred result shown.';
  var CABINET_TOOLTIP = 'One preferential vote chooses the leader. After the count, you decide whether they govern alone or in coalition, then choose the cabinet portfolios and ministers.';
  function updateElectionTypeTooltip(cabinet) {
    var button = $('electionTypeInfoBtn');
    var tooltip = $('electionTypeInfoTooltip');
    if (!button || !tooltip) return;
    button.setAttribute('aria-label', cabinet
      ? 'About President and government elections'
      : 'About single-office elections');
    tooltip.textContent = cabinet ? CABINET_TOOLTIP : SINGLE_OFFICE_TOOLTIP;
  }
  function updateResultsTooltip(election) {
    var button = $('resultsInfoBtn');
    var tooltip = $('resultsInfoTooltip');
    if (!button || !tooltip || !election) return;
    var cabinet = isCabinetElection(election);
    button.setAttribute('aria-label', cabinet
      ? 'About President and government results'
      : 'About single-office election results');
    tooltip.textContent = cabinet
      ? CABINET_TOOLTIP + ' The vote statistics below show how preferences were distributed to choose the leader.'
      : 'Islanders ranked the candidates. The lowest candidate was eliminated and preferences were distributed until a winner was clear. The two-candidate-preferred count shows the final two after preferences.';
  }
  setupInfoTooltip('electionsInfoBtn', 'electionsInfoTooltip');
  setupInfoTooltip('singleOfficeInfoBtn', 'singleOfficeInfoTooltip');
  setupInfoTooltip('cabinetInfoBtn', 'cabinetInfoTooltip');
  setupInfoTooltip('referendumsInfoBtn', 'referendumsInfoTooltip');
  setupInfoTooltip('electionTypeInfoBtn', 'electionTypeInfoTooltip');
  setupInfoTooltip('referendumPageInfoBtn', 'referendumPageInfoTooltip');
  setupInfoTooltip('referendumIdeologyInfoBtn', 'referendumIdeologyInfoTooltip');
  setupInfoTooltip('resultsInfoBtn', 'resultsInfoTooltip');
  setupInfoTooltip('pollingInfoBtn', 'pollingInfoTooltip');
  if ($('pollingShare')) {
    $('pollingShare').addEventListener('input', function () {
      var value = Number($('pollingShare').value);
      if (isFinite(value)) {
        pollPercent = Math.max(POLL_MIN_PERCENT, Math.min(POLL_MAX_PERCENT, value));
      }
      updatePollingShareText();
    });
  }
  if ($('conductPollBtn')) {
    $('conductPollBtn').addEventListener('click', function () { conductPoll(); });
  }
  if ($('pollingHistoryEntry')) {
    $('pollingHistoryEntry').addEventListener('click', function () {
      showPollingHistoryPage();
    });
  }
  if ($('pollingHistoryBack')) {
    $('pollingHistoryBack').addEventListener('click', function () { showMainPage(); });
  }

  /* ---------- Referendum listeners ---------- */

  $('referendumBack').addEventListener('click', function () { leaveReferendumPage(); });

  /* The plus button opens a small form so the referendum can be
     named as it is created, instead of always starting as
     "Referendum N". */
  $('addReferendumBtn').addEventListener('click', function () {
    if (state.islanders.length === 0) {
      $('referendumCreateHint').hidden = false;
      return;
    }
    $('newReferendumQuestion').value = 'Referendum ' + (state.referendums.length + 1);
    $('newReferendumForm').hidden = false;
    $('newReferendumQuestion').focus();
    $('newReferendumQuestion').select();
  });
  $('newReferendumCancel').addEventListener('click', function () {
    $('newReferendumForm').hidden = true;
  });
  $('newReferendumForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.islanders.length === 0) {
      $('newReferendumForm').hidden = true;
      $('referendumCreateHint').hidden = false;
      return;
    }
    var question = $('newReferendumQuestion').value.trim() || ('Referendum ' + (state.referendums.length + 1));
    var ref = createReferendum(question);
    state.referendums.push(ref);
    save();
    $('newReferendumForm').hidden = true;
    renderMainPage();
  });

  /* The question is editable until the referendum is counted. */
  $('referendumQuestionInput').addEventListener('change', function () {
    var ref = getEditingReferendum();
    if (!ref || ref.result) return;
    var question = $('referendumQuestionInput').value.trim();
    if (!question) {
      $('referendumQuestionInput').value = ref.question;
      return;
    }
    ref.question = question.slice(0, 120);
    $('referendumPageTitle').textContent = ref.question;
    save();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="referendumVoteMode"]'), function (radio) {
    radio.addEventListener('change', function () {
      var ref = getEditingReferendum();
      if (!ref || ref.result) return;
      /* Manual to Generate replaces hand-made votes, so it asks
         first, exactly like Generate draft votes. The radio
         reverts to Manual until the user confirms, and
         confirming completes the switch to Generate. */
      if (radio.value === 'auto' && ref.voteMode === 'manual' &&
          Object.keys(ref.votes || {}).length > 0) {
        pendingReferendumGenerateSwitch = true;
        renderReferendumVoteMode();
        $('generateDraftReferendumConfirm').hidden = false;
        focusWithoutScroll($('generateDraftReferendumCancelBtn'));
        return;
      }
      ref.voteMode = radio.value;
      /* Switching to Generate replaces the votes, so any stored
         result no longer matches them. */
      if (ref.voteMode === 'auto') {
        setReferendumVotes(ref, generateReferendumVotes(ref), 'generated');
        ref.result = null;
        ref.countedAt = null;
        delete ref.ideologyBreakdown;
        delete ref.partyBreakdown;
        delete ref.countedVotes;
      }
      if (ref.voteMode === 'manual' && Object.keys(ref.votes).length === 0) {
        setReferendumVotes(ref, generateReferendumVotes(ref), 'manual');
      }
      save();
      renderReferendumVoteMode();
      renderReferendumCountArea();
    });
  });

  /* Generating draft votes replaces hand-made votes, so it asks
     first. On a counted referendum it also clears the result. */
  $('generateDraftReferendumVotesBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (!ref) return;
    pendingReferendumGenerateSwitch = false;
    $('generateDraftReferendumConfirm').hidden = false;
  });
  $('generateDraftReferendumCancelBtn').addEventListener('click', function () {
    var wasSwitch = pendingReferendumGenerateSwitch;
    pendingReferendumGenerateSwitch = false;
    $('generateDraftReferendumConfirm').hidden = true;
    if (wasSwitch) {
      var manualRadio = document.querySelector(
        'input[name="referendumVoteMode"][value="manual"]');
      if (manualRadio) focusWithoutScroll(manualRadio);
    }
  });
  $('generateDraftReferendumConfirmBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (!ref) return;
    $('generateDraftReferendumConfirm').hidden = true;
    var wasCounted = !!ref.result;
    if (pendingReferendumGenerateSwitch) ref.voteMode = 'auto';
    pendingReferendumGenerateSwitch = false;
    setReferendumVotes(ref, generateReferendumVotes(ref),
      ref.voteMode === 'manual' ? 'manual' : 'generated');
    ref.result = null;
    ref.countedAt = null;
    delete ref.ideologyBreakdown;
    delete ref.partyBreakdown;
    delete ref.countedVotes;
    save();
    /* A counted referendum needs the whole page rebuilt to
       unlock it. An uncounted one only needs the votes area,
       so unsaved question text elsewhere survives. */
    if (wasCounted) {
      renderReferendumPage();
    } else {
      renderReferendumVoteMode();
      renderReferendumCountArea();
    }
  });

  $('countReferendumBtn').addEventListener('click', function () {
    countReferendum();
  });

  $('deleteReferendumBtn').addEventListener('click', function () {
    $('deleteReferendumConfirm').hidden = false;
    $('deleteReferendumBtn').hidden = true;
  });
  $('deleteReferendumCancelBtn').addEventListener('click', function () {
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
  });
  $('deleteReferendumConfirmBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (ref) deleteReferendum(ref.id);
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
    showMainPage();
  });

  /* ---------- Onboarding listeners ---------- */

  /* Page 1 -> Page 2. The island name is required. */
  document.getElementById('toIslanders').addEventListener('click', function () {
    var name = islandNameInput.value.trim();
    if (!name) {
      islandNameError.hidden = false;
      islandNameInput.focus();
      return;
    }
    islandNameError.hidden = true;
    state.islandName = name;
    updateFinishState();
    saveWizardDraft();
    goToPage(2);
  });
  islandNameInput.addEventListener('input', function () {
    islandNameError.hidden = true;
    saveWizardDraft();
  });
  /* The starting candidate count: a number box with step buttons.
     At least 2, no maximum. Typing a smaller number or clearing
     the box settles back to a valid count when the box loses
     focus, so the first election always starts with a contest. */
  $('onboardingCandidateCount').addEventListener('input', function () {
    renderOnboardingCandidateCount();
    saveWizardDraft();
  });
  $('onboardingCandidateCount').addEventListener('change', function () {
    setOnboardingCandidateCount(onboardingCandidateCount());
    saveWizardDraft();
  });
  $('onboardingCandidateMinus').addEventListener('click', function () {
    setOnboardingCandidateCount(
      Math.max(MIN_CANDIDATE_COUNT, onboardingCandidateCount() - 1));
    saveWizardDraft();
  });
  $('onboardingCandidatePlus').addEventListener('click', function () {
    setOnboardingCandidateCount(onboardingCandidateCount() + 1);
    saveWizardDraft();
  });

  /* The first screen also offers a demo or a saved island, like a
     login page. "Try a demo election" loads a ready-made island so
     the election can be counted straight away; "Load saved island
     data" opens the same file picker as the sidebar Load data. */
  /* "Try a demo election" and "Load saved island data" replace
     whatever is already here, so when an island exists they ask
     first. No backup is downloaded automatically; only Clear
     data does that. */
  var pendingOnboardingReplace = null;
  document.getElementById('tryDemoBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      pendingOnboardingReplace = 'demo';
      $('onboardingReplaceText').textContent = 'Try a demo election? This will replace your current island. Use Save data first if you want to keep a copy.';
      $('onboardingReplaceConfirm').hidden = false;
    } else {
      tryLoadDemo();
    }
  });
  document.getElementById('onboardingLoadBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      pendingOnboardingReplace = 'load';
      $('onboardingReplaceText').textContent = 'Load a saved island? This will replace your current island. Use Save data first if you want to keep a copy.';
      $('onboardingReplaceConfirm').hidden = false;
    } else {
      $('loadDataFile').click();
    }
  });
  document.getElementById('onboardingReplaceCancelBtn').addEventListener('click', function () {
    pendingOnboardingReplace = null;
    $('onboardingReplaceConfirm').hidden = true;
  });
  document.getElementById('onboardingReplaceConfirmBtn').addEventListener('click', function () {
    var action = pendingOnboardingReplace;
    pendingOnboardingReplace = null;
    $('onboardingReplaceConfirm').hidden = true;
    if (action === 'demo') tryLoadDemo();
    else $('loadDataFile').click();
  });

  /* Page 2 -> Page 1. */
  document.getElementById('backToIsland').addEventListener('click', function () {
    goToPage(1);
  });

  /* Add an islander to the list. */
  islanderForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = islanderNameInput.value.trim();
    var type = islanderPersonalitySelect.value;
    if (!name || !type) {
      islanderFormError.textContent = !name ? 'Give the islander a name.' : 'Choose a personality.';
      islanderFormError.hidden = false;
      if (!name) islanderNameInput.focus(); else islanderPersonalitySelect.focus();
      return;
    }
    islanderFormError.hidden = true;
    state.islanders.push({ id: uid('m'), name: name, type: type, family: TYPE_TO_FAMILY[type], ideology: generateIdeology(type) });
    islanderNameInput.value = '';
    islanderPersonalitySelect.value = '';
    renderIslanders();
    updateFinishState();
    saveWizardDraft();
    islanderNameInput.focus();
  });
  islanderNameInput.addEventListener('input', function () {
    islanderFormError.hidden = true;
  });
  islanderPersonalitySelect.addEventListener('change', function () {
    islanderFormError.hidden = true;
  });

  /* Finish: create the first election only when there is at least one
     islander, then land on the main page. */
  finishBtn.addEventListener('click', function () {
    /* A stored save that could not be loaded and has not been
       dealt with must not be overwritten by finishing setup. */
    if (corruptSaveRaw && !corruptSaveAcknowledged) {
      setDataStatus('Your stored island has not been loaded. Download a copy from the notice at the top before finishing setup, or discard it there.', true);
      var notice = $('corruptSaveNotice');
      if (notice) notice.hidden = false;
      return;
    }
    if (state.islanders.length > 0 && state.elections.length === 0) {
      var firstElection = createElection(onboardingCandidateCount());
      state.elections.push(firstElection);
      state.activeElectionId = firstElection.id;
    } else if (state.elections.length > 0 && state.islanders.length > 0) {
      /* Re-running setup: an un-run first election takes the
         starting candidate count chosen this time, and
         normaliseState pads or trims its slots to match. A
         counted election keeps its count and its result. */
      var first = state.elections[0];
      if (first && !first.countResult) first.candidateCount = onboardingCandidateCount();
    }
    normaliseState();
    /* A failed save is not a finished setup: stay here and say so. */
    if (!save()) return;
    clearWizardDraft();
    showMainPage();
  });

  /* If the wizard draft could not be saved (storage full or
     unavailable), warn before the page is left, so the island is
     not lost without the user knowing. */
  window.addEventListener('beforeunload', function (event) {
    if (onboardingEl.hidden) return;
    if (state.islanders.length === 0 && !islandNameInput.value.trim()) return;
    if (!saveWizardDraft()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* Boot. */
  buildPersonalityOptions();
  initAppearance();
  initLeadershipMode();
  var forceOnboarding = new URLSearchParams(window.location.search).has('onboarding');
  var saved = loadSaved();
  if (saved) {
    var initialState = state;
    try {
      state = saved;
      normaliseState();
      prefillWizard();
      save();
    } catch (e) {
      state = initialState;
      saved = null;
      /* The stored island is still intact. Protect it the same way
         as a damaged save, so finishing setup cannot replace an
         island this build simply could not read, such as one saved
         by a newer version. */
      if (lastKnownStoredRaw) {
        protectStoredSave(lastKnownStoredRaw,
          /newer version of the app/.test(e.message || '')
            ? 'Your saved island was made by a newer version of the app.'
            : 'Your saved island could not be loaded safely.');
      }
      setDataStatus(friendlyLoadMessage(e), true);
    }
  }
  if (saved && !forceOnboarding) {
    showMainPage();
  } else {
    if (!saved) {
      var draft = loadWizardDraft();
      if (draft) {
        state.islandName = draft.islandName || '';
        state.islanders = draft.islanders || [];
        state.islanders.forEach(function (islander) {
          if (islander && normaliseIdeology(islander.ideology) === null) {
            islander.ideology = generateIdeologySeeded(islander.type, (islander.id || '') + '|' + (islander.name || ''));
          }
        });
        islandNameInput.value = state.islandName;
        setOnboardingCandidateCount(draft.candidateCount);
      }
    }
    renderIslanders();
    updateFinishState();
    renderOnboardingCandidateCount();
    showOnboarding(1);
  }
})();
