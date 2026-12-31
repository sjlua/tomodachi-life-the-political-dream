/* The Political Dream app, split into classic scripts loaded in
   order from index.html. They share one global scope on purpose:
   no build step, and file:// keeps working, which ES modules
   would break. app.js is the boot file and loads last.
   This file: Core bindings, shared state, DOM and scroll helpers. */
'use strict';
window.__tlplParts = { foundation: 187 };
/* The Political Dream: paginated onboarding wizard, then a main page, plus
   resident management and election management pages.
   First launch walks the user through island
   details, then adding islanders, then lands on the main page: a stats
   card, a manage-islanders card, and the elections list. The first
   election is created at setup only if at least one islander exists;
   the plus button adds more. Each election can be edited: race type,
   candidate slots (at least 2, no maximum),
   parties (leader, slogan, presidential and mayoral policies), votes (generated or manual),
   and a preferential count with a timer. Counted elections have a
   results page (first preferences, two-candidate preferred, round by
   round, and an editable vote breakdown). Data is saved locally under
   tlpl-v1.
   Add ?onboarding to the URL to force the wizard open again for testing.
   Segmented controls and primary actions use an accessible dark
   green with white text, not the brand green with dark text. */

  /* Pure logic lives in core.js behind the TLPLCore namespace,
     loaded before this script. Bind the names this file has always
     used; derivations that read state get thin wrappers that pass
     state in, so call sites are unchanged. */
  var TLPLCore = window.TLPLCore || {};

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
    'likeabilityBonus',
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
  var TLPLStorage = window.TLPLStorage || {};
  var TLPLDomain = window.TLPLDomain || {};
  var TLPLStore = window.TLPLStore || {};
  var TLPLIdentity = window.TLPLIdentity || {};
  var coreMismatch = !window.TLPLCore ||
    typeof TLPLStorage.migrateSave !== 'function' ||
    typeof TLPLStorage.exportEnvelope !== 'function' ||
    typeof TLPLDomain.generateElectionBallots !== 'function' ||
    typeof TLPLDomain.generateReferendumBallots !== 'function' ||
    typeof TLPLStore.createStore !== 'function' ||
    typeof TLPLIdentity.createTemplateAvatar !== 'function' ||
    typeof TLPLIdentity.createPartyLogo !== 'function' ||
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
    window.__tlplCoreMismatch = true;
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
  var likeabilityBonus = TLPLCore.likeabilityBonus;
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
  /* Parties carry two commitments: a Presidential Policy for
     island-wide government and a Mayoral Policy for the elected
     local office. An election uses one or the other, never both:
     President and government elections, and other single offices,
     use the Presidential Policy; a Mayor election uses the
     Mayoral Policy. The old single key policy becomes the
     Presidential Policy on load. It is never copied into the
     Mayoral Policy, and a counted legacy Mayor election keeps
     its recorded text labelled Key policy. */
  function electionPolicyKind(election) {
    var title = String((election && election.winnerTitle) || '')
      .trim().replace(/\s+/g, ' ').toLowerCase();
    return election && election.kind !== 'cabinet' && title === 'mayor'
      ? 'mayoral' : 'presidential';
  }
  function policyKindLabel(kind) {
    return kind === 'mayoral' ? 'Mayoral policy'
      : kind === 'key' ? 'Key policy' : 'Presidential policy';
  }
  function policyFieldForKind(kind) {
    return kind === 'mayoral' ? 'mayoralPolicy' : 'presidentialPolicy';
  }
  /* A party has two named candidates. The Leader is its
     Presidential candidate. The Deputy Leader is its Mayoral
     candidate and always sits at rank 2. A party with only a
     Leader has no Deputy Leader yet, so a mayoral slot falls
     back to the Leader and says so. Other single offices use
     the Leader, matching their Presidential Policy. */
  function partyLeaderId(party) {
    return party && party.leaderId ? party.leaderId : '';
  }
  function partyDeputyLeaderId(party) {
    if (!party) return '';
    if (party.deputyLeaderId && party.deputyLeaderId !== partyLeaderId(party)) {
      return party.deputyLeaderId;
    }
    if (!partyLeaderId(party)) return '';
    var ranked = rankedMemberIds(party.memberIds, partyLeaderId(party), party.deputyLeaderId);
    return ranked.length > 1 ? ranked[1] : '';
  }
  function partyCandidateIdForElection(party, election) {
    if (!party) return '';
    if (electionPolicyKind(election) === 'mayoral') {
      return partyDeputyLeaderId(party) || partyLeaderId(party);
    }
    return partyLeaderId(party);
  }
  function slotPartyLeaderId(slot) {
    return slot && slot.partyLeaderId ? slot.partyLeaderId : '';
  }
  function slotPartyDeputyLeaderId(slot) {
    if (!slot) return '';
    if (slot.partyDeputyLeaderId && slot.partyDeputyLeaderId !== slotPartyLeaderId(slot)) {
      return slot.partyDeputyLeaderId;
    }
    if (!slotPartyLeaderId(slot)) return '';
    var ranked = rankedMemberIds(slot.memberIds, slotPartyLeaderId(slot), slot.partyDeputyLeaderId);
    return ranked.length > 1 ? ranked[1] : '';
  }
  function slotDefaultCandidateId(slot, election) {
    if (!slot || slot.independent) return '';
    if (electionPolicyKind(election) === 'mayoral') {
      return slotPartyDeputyLeaderId(slot) || slotPartyLeaderId(slot);
    }
    return slotPartyLeaderId(slot) || slot.leaderId || '';
  }
  /* Each role has its own likeability rating, and an election
     uses exactly one of them, never both. A mayoral election
     uses the Deputy Leader rating when there is a Deputy
     Leader, and the Leader rating when the Leader stands for
     Mayor as the fallback. Presidential and other single-office
     elections use the Leader rating. The role person gets the
     extra candidate component; an explicit candidate who is
     not that role gets the party component only. A missing
     role has no rating and no effect: a leaderless party with
     a Deputy Leader still counts in a mayoral election, and a
     party with neither role counts nowhere. A draft slot with
     no party record yet treats its candidate as its Leader. */
  function slotLikeabilityInfo(slot, election) {
    var none = { value: null, roleId: '', field: '', roleLabel: '' };
    if (!slot || isIndependentSlot(slot)) return none;
    var leaderId = slotPartyLeaderId(slot);
    var deputyId = slotPartyDeputyLeaderId(slot);
    if (!leaderId && !deputyId && !slot.partyId && !slot.partyDeleted) {
      leaderId = slot.leaderId || '';
    }
    if (electionPolicyKind(election) === 'mayoral' && deputyId) {
      var deputyValue = normaliseLikeability(slot.deputyLeaderLikeability);
      return { value: deputyValue === null ? 0 : deputyValue,
        roleId: deputyId, field: 'deputyLeaderLikeability',
        roleLabel: 'Deputy Leader' };
    }
    if (!leaderId) return none;
    var leaderValue = normaliseLikeability(slot.leaderLikeability);
    return { value: leaderValue === null ? 0 : leaderValue,
      roleId: leaderId, field: 'leaderLikeability',
      roleLabel: 'Leader' };
  }
  function recordPolicyText(record, kind) {
    if (!record) return '';
    var field = policyFieldForKind(kind);
    if (typeof record[field] === 'string') return record[field];
    if (kind === 'presidential' && typeof record.policy === 'string') {
      return record.policy;
    }
    return '';
  }
  function slotPolicyInfo(slot, election) {
    var kind = electionPolicyKind(election);
    if (!slot) return { text: '', kind: kind, label: policyKindLabel(kind) };
    var field = policyFieldForKind(kind);
    if (typeof slot[field] === 'string' ||
        slot.policyKind === 'presidential' || slot.policyKind === 'mayoral') {
      return { text: typeof slot[field] === 'string' ? slot[field] : '',
        kind: kind, label: policyKindLabel(kind) };
    }
    if (typeof slot.policy === 'string' && slot.policy) {
      return { text: slot.policy, kind: 'key', label: 'Key policy' };
    }
    return { text: '', kind: kind, label: policyKindLabel(kind) };
  }
  function refreshSlotPolicy(slot, election) {
    if (!slot || slot.isIndependent) return;
    var info = slotPolicyInfo(slot, election);
    if (info.kind !== 'key') {
      slot.policy = info.text;
      slot.policyKind = info.kind;
    }
  }
  /* Slogan as a quoted tagline, policies labelled as the
     commitments, so none of them read as the same thing. With
     no kind given both policies show, each labelled, for the
     party list. With a kind, only that election's policy shows,
     plus a small honest note when a mayoral policy is missing. */
  function appendPartySloganPolicy(container, party, policyKind) {
    if (!party) return;
    if (party.slogan) {
      var tagline = document.createElement('div');
      tagline.className = 'party-tagline';
      tagline.textContent = '"' + party.slogan + '"';
      container.appendChild(tagline);
    }
    var kinds = policyKind ? [policyKind] : ['presidential', 'mayoral'];
    kinds.forEach(function (kind) {
      var text = kind === 'key' ? (party.policy || '')
        : recordPolicyText(party, kind);
      if (!text && !(policyKind === 'mayoral')) return;
      var policyLine = document.createElement('div');
      policyLine.className = 'party-key-policy';
      var policyLabel = document.createElement('span');
      policyLabel.className = 'party-key-policy-label';
      policyLabel.textContent = policyKindLabel(kind) + ': ';
      policyLine.appendChild(policyLabel);
      policyLine.appendChild(document.createTextNode(
        text || 'No mayoral policy yet.'));
      container.appendChild(policyLine);
    });
  }
  var STORAGE_KEY = 'tlpl-v1';
  var THEME_KEY = 'tlpl-theme';
  var MULTI_LEADERSHIP_KEY = 'tlpl-multi-leadership';
  var multiLeadershipMode = false;
  try { multiLeadershipMode = localStorage.getItem(MULTI_LEADERSHIP_KEY) === 'true'; } catch (e) {}

  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var DEFAULT_CANDIDATE_COUNT = 4;
  var MIN_CANDIDATE_COUNT = 2;
  /* A slogan is the short tagline people remember; each policy
     is a specific commitment, so it gets the longer limit.
     Existing saved text over a limit is grandfathered: it loads
     and saves unchanged, and maxlength only limits new typing. */
  var SLOGAN_MAX_LENGTH = 48;
  var POLICY_MAX_LENGTH = 140;
  /* Above this many candidates, a plain note warns that ranking
     everyone by hand will take a while. It never blocks anything. */
  var LARGE_FIELD_THRESHOLD = 8;
  var state = { formatVersion: 1, islandName: '', islanders: [], parties: [], elections: [], referendums: [], polls: [], retirements: [], endedOffices: [], officialNotes: {}, officeRenames: {}, transfers: [], appointments: [], governmentTransfers: [], governmentRetirements: [], dissolvedGovernments: [], activeElectionId: null, createdAt: null, islandFlagId: null };
  var stateStore = TLPLStore.createStore(state);
  var resizePreserver = typeof TLPLStore.createResizePreserver === 'function'
    ? TLPLStore.createResizePreserver(window, stateStore, 120) : null;
  var lastMigrationWarnings = [];
  function syncStateStore(type) {
    if (stateStore.getState() !== state) stateStore.replaceState(state, type);
    stateStore.setUiSelection({
      selectedElectionId: state.activeElectionId || null,
      selectedReferendumId: typeof editingReferendumId !== 'undefined'
        ? editingReferendumId : null,
      activeTab: typeof pollSelection !== 'undefined' && pollSelection
        ? pollSelection.kind : null
    });
    return stateStore;
  }
  var generatedSvgCounter = 0;

  /* Dynamic info tooltip for rendered sections, matching the
     static heading tooltips: hover and focus open it, a tap or
     click pins it, Escape or tapping elsewhere dismisses it.
     Explanation detail lives here instead of a paragraph. */
  var dynamicTooltipCounter = 0;
  function createInfoTooltip(label, text) {
    dynamicTooltipCounter++;
    var tooltipId = 'dynamicInfoTooltip' + dynamicTooltipCounter;
    var wrap = document.createElement('span');
    wrap.className = 'info-tooltip-anchor dynamic-info-tooltip';
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'info-tooltip-btn';
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-describedby', tooltipId);
    button.appendChild(svgIcon('info'));
    var tooltip = document.createElement('span');
    tooltip.className = 'info-tooltip';
    tooltip.id = tooltipId;
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    tooltip.textContent = text;
    var pinned = false;
    function setOpen(open) {
      tooltip.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    }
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
      if (ev.key === 'Escape') { pinned = false; setOpen(false); }
    });
    document.addEventListener('click', function (ev) {
      if (pinned && ev.target !== button && !button.contains(ev.target)) {
        pinned = false;
        setOpen(false);
      }
    });
    wrap.appendChild(button);
    wrap.appendChild(tooltip);
    return wrap;
  }
  var editingPartyLogoId = 0;
  var editingElectionId = null;
  var electionEditMode = false;
  /* Main-page Elections and Referendums each show the newest
     three votes first. Older votes stay behind a SEE MORE button
     so a long island history does not bury polling below it.
     Each section remembers its own open state across rerenders;
     a fresh page load starts collapsed again. */
  var MAIN_LIST_VISIBLE_COUNT = 3;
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
  var partyFormPreviousDeputyLeaderId = '';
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
    if (!info.slogan && slot && slot.slogan) info.slogan = slot.slogan;
    if (!info.slogan && party && party.slogan) info.slogan = party.slogan;
    if (typeof info.slogan !== 'string') info.slogan = '';
    /* Policy fallback stays inside the election's own kind. A
       mayoral snapshot with no mayoral policy never borrows the
       Presidential Policy; a counted legacy snapshot keeps its
       recorded key policy under that label. */
    var kind = electionPolicyKind(election);
    var slotInfo = slot ? slotPolicyInfo(slot, election) : null;
    if (typeof info[policyFieldForKind(kind)] === 'string' ||
        info.policyKind === 'presidential' || info.policyKind === 'mayoral') {
      info.policy = recordPolicyText(info, kind);
      info.policyKind = kind;
    } else if (typeof info.policy === 'string' && info.policy) {
      info.policyKind = kind === 'mayoral' ? 'key' : 'presidential';
    } else if (slotInfo && slotInfo.text) {
      info.policy = slotInfo.text;
      info.policyKind = slotInfo.kind;
    } else if (party) {
      info.policy = recordPolicyText(party, kind);
      info.policyKind = kind;
    } else {
      info.policy = '';
      info.policyKind = kind;
    }
    info.policyLabel = policyKindLabel(info.policyKind);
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

