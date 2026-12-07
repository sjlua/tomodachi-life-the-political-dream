/* Tomodachi Life: The Political Life
   Static, client-side only. Data is saved in localStorage under 'tlpl-v1'.
   Australian English throughout. No emojis as UI icons.
*/
(function () {
  'use strict';

  var STORAGE_KEY = 'tlpl-v1';

  var PERSONALITIES = {
    'Easy-going': ['Softie', 'Optimist', 'Carer', 'Dreamer'],
    'Energetic': ['Charmer', 'Adventurer', 'Bubbly', 'Hot-Blooded'],
    'Confident': ['Busy Bee', 'Leader', 'Individualist', 'Headstrong'],
    'Reserved': ['Patient', 'Perfectionist', 'Introvert', 'Thinker']
  };

  var FAMILIES = Object.keys(PERSONALITIES);

  // House rule for auto-fill, not a game rule. Neighbouring families first.
  var FAMILY_PRIORITY = {
    'Easy-going': ['Easy-going', 'Energetic', 'Confident', 'Reserved'],
    'Energetic': ['Energetic', 'Confident', 'Easy-going', 'Reserved'],
    'Confident': ['Confident', 'Energetic', 'Reserved', 'Easy-going'],
    'Reserved': ['Reserved', 'Confident', 'Easy-going', 'Energetic']
  };

  var PRESET_SLIDERS = {
    'Leader': [8, 8, 4, 4],
    'Charmer': [5, 5, 8, 8],
    'Carer': [1, 1, 5, 5],
    'Thinker': [4, 4, 1, 1]
  };

  var DEFAULT_PARTY_COLOURS = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];

  var FAMILY_ICONS = { 'Easy-going': 'sun', 'Energetic': 'zap', 'Confident': 'crown', 'Reserved': 'book' };
  var FAMILY_TAG_CLASS = { 'Easy-going': 'tag-easygoing', 'Energetic': 'tag-energetic', 'Confident': 'tag-confident', 'Reserved': 'tag-reserved' };
  function icon(name, cls) { return '<svg class="icon' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#icon-' + name + '"></use></svg>'; }
  function familyIcon(family) { return icon(FAMILY_ICONS[family] || 'users', 'icon-small'); }
  function winnerTitle() { var e = activeElection(); var t = (e && e.winnerTitle ? String(e.winnerTitle).trim() : ''); return t || 'Mayor'; }

  /* Hand-coded SVG Mii-style faces. No photos, no AI images, no Nintendo art.
     Skin, hair style and hair colour vary deterministically by name. */
  var MII_SKINS = ['#ffd9b3', '#f2c89b', '#e8b88a', '#ffe0c2'];
  var MII_HAIRS = ['#1c1c1c', '#7c3aed', '#92400e', '#0f766e', '#b3261e', '#d97706'];
  function miiFaceSVG(m, size) {
    var name = (m && m.name) || '?';
    var seed = 0; for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) >>> 0;
    var skin = MII_SKINS[seed % MII_SKINS.length];
    var hair = MII_HAIRS[(seed >> 3) % MII_HAIRS.length];
    var style = seed % 8;
    var hairPath = '';
    if (style === 0) hairPath = '<path d="M14 34a26 26 0 0 1 52-4l-5 3a20 20 0 0 0-42 3z" fill="' + hair + '"/>';
    else if (style === 1) hairPath = '<path d="M12 36q4-28 28-26t28 24l-8 2q-4-16-20-16t-20 14z" fill="' + hair + '"/>';
    else if (style === 2) hairPath = '<path d="M18 30l6-14 6 10 8-12 8 12 6-8 4 14a24 24 0 0 0-38-2z" fill="' + hair + '"/>';
    else if (style === 3) hairPath = '<circle cx="28" cy="22" r="9" fill="' + hair + '"/><circle cx="52" cy="18" r="10" fill="' + hair + '"/><circle cx="70" cy="26" r="8" fill="' + hair + '"/>';
    else if (style === 4) hairPath = '<path d="M14 34a26 26 0 0 1 52-4l-5 3a20 20 0 0 0-42 3z" fill="' + hair + '"/><rect x="10" y="30" width="10" height="38" rx="5" fill="' + hair + '"/><rect x="60" y="30" width="10" height="38" rx="5" fill="' + hair + '"/>';
    else if (style === 5) hairPath = '<path d="M28 36l6-24 6 14 6-22 6 20 6-12 6 24a24 24 0 0 0-36 0z" fill="' + hair + '"/>';
    else if (style === 6) hairPath = '<path d="M14 34a26 26 0 0 1 52-4l-5 3a20 20 0 0 0-42 3z" fill="' + hair + '"/><circle cx="40" cy="10" r="9" fill="' + hair + '"/>';
    else hairPath = '<circle cx="40" cy="14" r="14" fill="' + hair + '"/><circle cx="22" cy="22" r="10" fill="' + hair + '"/><circle cx="58" cy="22" r="10" fill="' + hair + '"/><circle cx="14" cy="34" r="8" fill="' + hair + '"/><circle cx="66" cy="34" r="8" fill="' + hair + '"/>';
    return '<svg class="mii-svg mii-svg-' + (size || 'large') + '" viewBox="0 0 80 80" role="img" aria-label="Drawn face of ' + escapeHtml(name) + '">' +
      '<circle cx="40" cy="42" r="30" fill="' + skin + '" stroke="#1c1c1c" stroke-width="3"/>' + hairPath +
      '<circle cx="30" cy="42" r="3" fill="#1c1c1c"/><circle cx="50" cy="42" r="3" fill="#1c1c1c"/>' +
      '<path d="M30 56q10 8 20 0" fill="none" stroke="#1c1c1c" stroke-width="3" stroke-linecap="round"/></svg>';
  }
  function trophySVG() {
    return '<svg class="trophy-svg" viewBox="0 0 200 160" role="img" aria-label="A trophy and a ballot box">' +
      '<g stroke="#1c1c1c" stroke-width="4" stroke-linejoin="round" fill="none">' +
      '<path d="M70 20h60v38a30 30 0 0 1-60 0V20z" fill="#ffd94d"/>' +
      '<path d="M70 30H48a12 12 0 0 0 12 24h10M130 30h22a12 12 0 0 1-12 24h-10"/>' +
      '<path d="M100 88v18M78 128h44M88 106h24" stroke-width="5"/>' +
      '<path d="m100 30 4 8 9 1-6 6 2 9-9-5-9 5 2-9-6-6 9-1 4-8z" fill="#ff8c1a" stroke="none"/>' +
      '<rect x="128" y="96" width="56" height="40" rx="6" fill="#ffffff"/><rect x="122" y="88" width="68" height="12" rx="4" fill="#0f766e"/>' +
      '<path d="m140 120 6 6 12-12" stroke="#2e7d32" stroke-width="5" stroke-linecap="round"/></g></svg>';
  }

  var NEWS_HEADLINES = [
    'Warm Fuzzies as a Clean Energy Source?',
    'Islanders Debate the Best Pizza Topping',
    'A Mii-Sized Cloud Spotted Over the Island',
    'New Bench Installed, Locals Delighted',
    'Treasure Meteor Shower Expected Tonight',
    'Who Makes the Best Cup of Tea on the Island?',
    'Island Cat Convention Grows in Popularity',
    'Local Mii Forgets a Word, Island Laughs Kindly'
  ];

  /* ---------- Pure preferential count logic (also tested in Node) ---------- */
  /* Tie rule, following the Victorian Electoral Commission approach:
     when candidates tie for last, first look back through earlier rounds:
     the tied candidate who had the fewest votes in the most recent earlier
     round drops out, then the round before that, back to Round 1. Only if
     they are still tied on every earlier round do we ask the user to choose
     (standing in for the returning officer), or let them decide by lot.
     The VEC also does a full distribution to the last 2 candidates in every
     seat, even when one candidate already has more than half the votes, so
     this count always finishes with a final head-to-head table too. */
  function lookBackLoser(tied, rounds) {
    for (var r = rounds.length - 1; r >= 0; r--) {
      var counts = rounds[r].counts;
      var min = Math.min.apply(null, tied.map(function (id) { return counts[id] || 0; }));
      var losers = tied.filter(function (id) { return (counts[id] || 0) === min; });
      if (losers.length === 1) return losers[0];
    }
    return null;
  }

  function normaliseTieBreak(tb) {
    if (!tb) return null;
    if (typeof tb === 'string') return { eliminate: tb, winner: null };
    if (typeof tb === 'object') return { eliminate: tb.eliminate || null, winner: tb.winner || null };
    return null;
  }

  function countPreferential(ballots, candidateIds, tieBreaks) {
    tieBreaks = tieBreaks || {};
    var remaining = candidateIds.slice();
    var rounds = [];
    var formal = ballots.filter(function (b) { return isFormalBallot(b, candidateIds); });

    if (formal.length === 0) {
      return { status: 'no-ballots', rounds: [], formal: 0, informal: ballots.length, winner: null, tie: null, tcp: null };
    }

    var majorityWinner = null;
    while (remaining.length > 0) {
      var counts = {};
      remaining.forEach(function (id) { counts[id] = 0; });
      formal.forEach(function (ballot) {
        for (var i = 0; i < ballot.length; i++) {
          if (remaining.indexOf(ballot[i]) !== -1) { counts[ballot[i]] += 1; break; }
        }
      });
      var total = formal.length;
      var round = {
        round: rounds.length + 1,
        counts: counts,
        total: total,
        remaining: remaining.slice(),
        eliminated: null,
        eliminatedBy: null,
        winner: null,
        majority: null
      };

      // Majority: more than 50% of formal votes. Record it, but do NOT stop:
      // like the VEC, keep distributing to the final 2 so the final
      // head-to-head is always shown.
      var winnerId = null;
      remaining.forEach(function (id) {
        if (counts[id] > total / 2) winnerId = id;
      });
      if (winnerId && !majorityWinner) { majorityWinner = winnerId; round.majority = winnerId; }

      if (remaining.length === 1) {
        round.winner = remaining[0];
        rounds.push(round);
        var sole = majorityWinner || remaining[0];
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: sole, tie: null, tcp: null };
      }

      // Final 2: the head-to-head round.
      if (remaining.length === 2) {
        var a = remaining[0], b = remaining[1];
        if (counts[a] === counts[b]) {
          var loser = lookBackLoser([a, b], rounds);
          if (loser) {
            var tcpWinner = loser === a ? b : a;
            round.eliminated = loser;
            round.eliminatedBy = 'lookback';
            round.winner = majorityWinner || tcpWinner;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
          }
          var tb = normaliseTieBreak(tieBreaks[String(round.round)]);
          if (tb && tb.winner && (tb.winner === a || tb.winner === b)) {
            round.winner = tb.winner;
            round.eliminated = tb.winner === a ? b : a;
            round.eliminatedBy = 'choice';
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: tb.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
          }
          if (tb && tb.eliminate && (tb.eliminate === a || tb.eliminate === b)) {
            var other = tb.eliminate === a ? b : a;
            round.eliminated = tb.eliminate;
            round.eliminatedBy = 'choice';
            round.winner = majorityWinner || other;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
          }
          // Still tied on every earlier round: show this round, then pause.
          round.tie = [a, b];
          rounds.push(round);
          return { status: 'tie', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: null, tie: { round: round.round, candidates: [a, b], counts: counts, final: true } };
        }
        var tcpW = counts[a] > counts[b] ? a : b;
        round.winner = majorityWinner || tcpW;
        rounds.push(round);
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
      }

      // More than 2 left: eliminate the lowest.
      var min = Math.min.apply(null, remaining.map(function (id) { return counts[id]; }));
      var lowest = remaining.filter(function (id) { return counts[id] === min; });
      var toEliminate = null;
      var elimBy = null;
      if (lowest.length === 1) {
        toEliminate = lowest[0];
      } else {
        var lb = lookBackLoser(lowest, rounds);
        if (lb) { toEliminate = lb; elimBy = 'lookback'; }
        else {
          var tb2 = normaliseTieBreak(tieBreaks[String(round.round)]);
          if (tb2 && tb2.eliminate && lowest.indexOf(tb2.eliminate) !== -1) { toEliminate = tb2.eliminate; elimBy = 'choice'; }
          else {
            round.tie = lowest.slice();
            rounds.push(round);
            return { status: 'tie', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: null, tie: { round: round.round, candidates: lowest, counts: counts, final: false } };
          }
        }
      }
      round.eliminated = toEliminate;
      round.eliminatedBy = elimBy;
      rounds.push(round);
      remaining = remaining.filter(function (id) { return id !== toEliminate; });
    }
    return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: majorityWinner, tie: null, tcp: null };
  }

  /* TomodachiShare links (item 11). No public API, no direct Mii transfer:
     a page link is a recreation guide, so the site cannot pull a design or
     picture from it. A direct picture link can be shown as the Mii's photo. */
  function isTomodachiShareUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try { return /(^|\.)tomodachishare\.com$/i.test(new URL(url).hostname); } catch (e) { return false; }
  }
  function isShareImageUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /\.(png|jpe?g|webp)(\?|#|$)/i.test(url.trim());
  }
  function validShareUrl(url) {
    if (!url) return true;
    return /^https?:\/\//i.test(url.trim());
  }
  function miiPhotoHTML(m, size) {
    var name = (m && m.name) || '?';
    var url = (m && m.shareUrl) ? String(m.shareUrl).trim() : '';
    var face = miiFaceSVG(m, size);
    if (url && isShareImageUrl(url)) {
      return '<span class="mii-photo">' +
        '<img class="mii-img mii-img-' + (size || 'large') + '" src="' + escapeHtml(url) + '" alt="Photo of ' + escapeHtml(name) + ' from TomodachiShare" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'">' +
        '<span class="mii-fallback" style="display:none">' + face + '</span></span>';
    }
    return face;
  }
  function shareLinkHTML(m) {
    var url = (m && m.shareUrl) ? String(m.shareUrl).trim() : '';
    if (!url) return '';
    return ' <a class="share-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' + icon('globe', 'icon-small') + ' View on TomodachiShare</a>';
  }

  function isFormalBallot(ballot, candidateIds) {
    if (!Array.isArray(ballot) || ballot.length !== candidateIds.length) return false;
    var seen = {};
    for (var i = 0; i < ballot.length; i++) {
      if (!ballot[i] || candidateIds.indexOf(ballot[i]) === -1) return false;
      if (seen[ballot[i]]) return false;
      seen[ballot[i]] = true;
    }
    return true;
  }

  // Expose for Node testing without breaking the browser.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { countPreferential: countPreferential, isFormalBallot: isFormalBallot, lookBackLoser: lookBackLoser, isTomodachiShareUrl: isTomodachiShareUrl, isShareImageUrl: isShareImageUrl, validShareUrl: validShareUrl, migrateState: migrateState, firstPrefShare: firstPrefShare, swingBetween: swingBetween, seededRandom: seededRandom, scoreCandidateForVoter: scoreCandidateForVoter };
  }

  /* ---------- State ---------- */
  function emptyState() {
    var first = newElection('Election 1', 4);
    return {
      islandName: '',
      islanders: [],
      elections: [first],
      activeElectionId: first.id,
      islanderSort: 'created'
    };
  }

  // How many main candidates the ACTIVE election uses: 2, 3 or 4.
  function electionSize() {
    var e = activeElection();
    var c = e && e.candidateCount;
    return c === 2 ? 2 : (c === 3 ? 3 : 4);
  }

  // The demo loads as ONE demo election inside the hub: the 12 demo
  // islanders are the shared pool, and 4 of them are the candidates.
  function demoState() {
    var demo = emptyState();
    demo.islandName = 'Demo Island (DEMO)';
    var people = [
      ['Demo Maya', 'Confident', 'Leader', 12, 'DEMO candidate. Serious and organised.'],
      ['Demo Leo', 'Energetic', 'Charmer', 9, 'DEMO candidate. The fun one.'],
      ['Demo Ruby', 'Easy-going', 'Carer', 10, 'DEMO candidate. Looks after everyone.'],
      ['Demo Finn', 'Reserved', 'Thinker', 7, 'DEMO candidate. Quiet, full of ideas.'],
      ['Demo Sam', 'Easy-going', 'Dreamer', 5, 'DEMO voter.'],
      ['Demo Alex', 'Energetic', 'Bubbly', 6, 'DEMO voter.'],
      ['Demo Priya', 'Confident', 'Busy Bee', 8, 'DEMO voter.'],
      ['Demo Tom', 'Reserved', 'Introvert', 4, 'DEMO voter.'],
      ['Demo Jess', 'Easy-going', 'Optimist', 6, 'DEMO voter.'],
      ['Demo Max', 'Energetic', 'Adventurer', 3, 'DEMO voter.'],
      ['Demo Zoe', 'Confident', 'Headstrong', 5, 'DEMO voter.'],
      ['Demo Eli', 'Reserved', 'Patient', 4, 'DEMO voter.']
    ];
    people.forEach(function (p) {
      demo.islanders.push({ id: 'demo-' + slugify(p[0].replace(/^Demo /, '')), name: p[0], family: p[1], type: p[2], level: p[3], notes: p[4] });
    });
    var e = demo.elections[0];
    e.name = 'Demo election';
    e.candidateCount = 4;
    e.parkedCandidateIds = [];
    e.candidateIds = demo.islanders.slice(0, 4).map(function (m) { return m.id; });
    var partyData = [
      ['The Big Plans Party', '#0f766e', 'Let us build it properly.', 'Free community hall upgrades for everyone'],
      ['The Fun Party', '#ff6b5e', 'More fun, less fuss.', 'Free pizza for everyone on Fridays'],
      ['The Kind Island Party', '#fbbf24', 'Look after each other.', 'Free warm fuzzies for every neighbour'],
      ['The Quiet Ideas Party', '#7c5cbf', 'Think first, then act.', 'A new library corner in every home']
    ];
    e.candidateIds.forEach(function (id, i) {
      e.parties[id] = { name: partyData[i][0], colour: partyData[i][1], slogan: partyData[i][2], pledge: partyData[i][3] };
    });
    // Fill the demo votes with the same house-rule auto-fill the
    // "Fill in my votes for me" button uses, so the demo state itself
    // counts straight away instead of arriving with empty preferences.
    // Round 1 is 3-5-1-3 (Ruby out), then Maya and Finn tie at 3 in
    // Round 2, so the demo still shows the tie-breaker box. autoFillPreferences works on the
    // module-level state, so point that at the demo, fill, then restore
    // whatever was there before. demoState is only called from the
    // Load demo handler, which saves the demo right after, so the
    // save inside autoFillPreferences is harmless here.
    var previousState = state;
    state = demo;
    autoFillPreferences();
    state = previousState;
    return demo;
  }

  var state = load();
  var editingId = null;
  var showingResults = false;
  var showingVotes = false;

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      return migrateState(JSON.parse(raw));
    } catch (e) { return emptyState(); }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or unavailable */ }
  }

  /* ---------- Election hub ----------
     The islanders are one shared voting pool, stored once at the top
     of state. Everything election-specific lives in state.elections,
     one object per election, and every render/count function works
     on the active election only. */
  function activeElection() {
    if (!state || !Array.isArray(state.elections) || !state.elections.length) return null;
    var found = null;
    state.elections.forEach(function (e) { if (e.id === state.activeElectionId) found = e; });
    return found || state.elections[0];
  }

  function newElection(name, candidateCount) {
    return {
      id: uid(),
      name: name || 'Election 1',
      candidateIds: [],
      candidateCount: candidateCount === 2 ? 2 : (candidateCount === 3 ? 3 : 4),
      parkedCandidateIds: [],
      parties: {},
      preferences: {},
      tieBreaks: {},
      lastCount: null,
      winnerTitle: 'Mayor',
      newsText: '',
      autoFillDone: false
    };
  }

  // Fill in defaults for one election object, whether it came from a
  // new-format save or was wrapped from an old single-election save.
  function normaliseElection(e, fallbackName) {
    e = e || {};
    return {
      id: typeof e.id === 'string' && e.id ? e.id : uid(),
      name: typeof e.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 60) : fallbackName,
      candidateIds: Array.isArray(e.candidateIds) ? e.candidateIds.filter(function (id) { return typeof id === 'string'; }) : [],
      candidateCount: e.candidateCount === 2 ? 2 : (e.candidateCount === 3 ? 3 : 4),
      parkedCandidateIds: Array.isArray(e.parkedCandidateIds) ? e.parkedCandidateIds.filter(function (id) { return typeof id === 'string'; }) : [],
      parties: e.parties && typeof e.parties === 'object' ? e.parties : {},
      preferences: e.preferences && typeof e.preferences === 'object' ? e.preferences : {},
      tieBreaks: e.tieBreaks && typeof e.tieBreaks === 'object' ? e.tieBreaks : {},
      lastCount: e.lastCount && typeof e.lastCount === 'object' ? e.lastCount : null,
      winnerTitle: typeof e.winnerTitle === 'string' && e.winnerTitle.trim() ? e.winnerTitle.trim().slice(0, 40) : 'Mayor',
      newsText: typeof e.newsText === 'string' ? e.newsText : '',
      autoFillDone: e.autoFillDone === true
    };
  }

  // Accept both save formats. A new-format save has an elections
  // array. An old single-election save has candidateIds, parties and
  // the rest at the top level; it becomes one election called
  // "Election 1", so nothing is lost. Unknown fields (candidateMode,
  // source, isCandidate) are dropped on the way through.
  function migrateState(parsed) {
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.islanders)) return emptyState();
    var islanders = parsed.islanders;
    islanders.forEach(function (m) { delete m.source; delete m.isCandidate; if (m.shareUrl && typeof m.shareUrl !== 'string') delete m.shareUrl; });
    var islandName = typeof parsed.islandName === 'string' ? parsed.islandName : '';
    var elections;
    if (Array.isArray(parsed.elections) && parsed.elections.length) {
      elections = parsed.elections.map(function (e, i) { return normaliseElection(e, 'Election ' + (i + 1)); });
    } else {
      elections = [normaliseElection({
        candidateIds: parsed.candidateIds,
        candidateCount: parsed.candidateCount,
        parkedCandidateIds: parsed.parkedCandidateIds,
        parties: parsed.parties,
        preferences: parsed.preferences,
        tieBreaks: parsed.tieBreaks,
        lastCount: parsed.lastCount,
        winnerTitle: parsed.winnerTitle
      }, 'Election 1')];
    }
    // Drop candidate ids that no longer have an islander, and cap the
    // list at the election size.
    elections.forEach(function (e) {
      e.candidateIds = e.candidateIds.filter(function (id) { return islanders.some(function (m) { return m.id === id; }); }).slice(0, e.candidateCount);
      e.parkedCandidateIds = e.parkedCandidateIds.filter(function (id) { return islanders.some(function (m) { return m.id === id; }); });
    });
    var activeId = parsed.activeElectionId;
    if (!elections.some(function (e) { return e.id === activeId; })) activeId = elections[0].id;
    var islanderSort = (parsed.islanderSort === 'az' || parsed.islanderSort === 'za') ? parsed.islanderSort : 'created';
    return { islandName: islandName, islanders: islanders, elections: elections, activeElectionId: activeId, islanderSort: islanderSort };
  }

  /* ---------- Election hub UI ---------- */
  function electionStatus(election) {
    var n = election.candidateCount === 2 ? 2 : (election.candidateCount === 3 ? 3 : 4);
    if (election.lastCount && election.lastCount.status === 'done') {
      var w = islanderById(election.lastCount.winner);
      return 'Counted · ' + (w ? w.name : 'Winner') + ' won';
    }
    if (election.candidateIds.length === n) return 'Voting · ' + n + ' candidates';
    if (election.candidateIds.length > 0) return 'Not started · ' + election.candidateIds.length + ' of ' + n + ' candidates';
    return 'Not started';
  }

  function hubButton(label, action, id, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.setAttribute('data-action', action);
    b.setAttribute('data-id', id);
    return b;
  }

  function renderElectionHub() {
    var list = $('electionList');
    if (!list) return;
    list.innerHTML = '';
    state.elections.forEach(function (election) {
      var row = document.createElement('div');
      row.className = 'election-row' + (election.id === state.activeElectionId ? ' is-active' : '');
      if (election.id === state.activeElectionId) row.setAttribute('aria-current', 'true');
      var info = document.createElement('div');
      info.className = 'election-info';
      var nameEl = document.createElement('strong');
      nameEl.textContent = election.name;
      var statusEl = document.createElement('span');
      statusEl.textContent = electionStatus(election);
      info.appendChild(nameEl);
      info.appendChild(statusEl);
      row.appendChild(info);
      var actions = document.createElement('div');
      actions.className = 'election-actions';
      if (election.id !== state.activeElectionId) {
        var switchBtn = hubButton('Switch', 'switch', election.id, 'btn btn-small');
        switchBtn.setAttribute('aria-label', 'Switch to ' + election.name);
        actions.appendChild(switchBtn);
      }
      var renameBtn = hubButton('Rename', 'rename', election.id, 'btn btn-small btn-secondary');
      renameBtn.setAttribute('aria-label', 'Rename ' + election.name);
      actions.appendChild(renameBtn);
      var deleteBtn = hubButton('Delete', 'delete', election.id, 'btn btn-small btn-danger');
      deleteBtn.setAttribute('aria-label', 'Delete ' + election.name);
      actions.appendChild(deleteBtn);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  function switchElection(id) {
    if (!state.elections.some(function (e) { return e.id === id; })) return;
    state.activeElectionId = id;
    save();
    showSetup();
    renderAll();
  }

  function createElection() {
    promptDialog('Name this election', 'Election name', 'Election ' + (state.elections.length + 1), 'Create election').then(function (name) {
      if (name === null) return;
      name = name.trim() || ('Election ' + (state.elections.length + 1));
      var e = newElection(name, 4);
      /* A new election starts with no votes, so its tally stays separate
         from the election it was made from. The user fills them in on
         the votes page, or with Fill in my votes for me. */
      e.autoFillDone = true;
      state.elections.push(e);
      state.activeElectionId = e.id;
      save();
      showSetup();
      renderAll();
      var step3 = document.getElementById('step-3');
      if (step3) step3.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }

  function renameElection(id) {
    var e = null;
    state.elections.forEach(function (x) { if (x.id === id) e = x; });
    if (!e) return;
    promptDialog('Rename election', 'Election name', e.name, 'Save name').then(function (name) {
      if (name === null) return;
      name = name.trim();
      if (!name) return;
      e.name = name.slice(0, 60);
      save();
      renderAll();
    });
  }

  function deleteElection(id) {
    if (state.elections.length <= 1) {
      alertDialog('Cannot delete this election', 'You need at least one election. Create a new one first if you want to replace this one.');
      return;
    }
    var e = null;
    state.elections.forEach(function (x) { if (x.id === id) e = x; });
    if (!e) return;
    confirmDialog('Delete this election?', 'Delete the election "' + e.name + '"? Your islanders stay, but its candidates, parties, votes, news bulletin and count will be gone.', 'Delete election').then(function (ok) {
      if (!ok) return;
      state.elections = state.elections.filter(function (x) { return x.id !== id; });
      if (state.activeElectionId === id) state.activeElectionId = state.elections[0].id;
      save();
      showSetup();
      renderAll();
    });
  }

  /* ---------- Step locking ----------
     Each step has a prerequisite, checked against the ACTIVE election.
     A locked step is greyed out with a note saying what to do first.
     This is guidance, not a hard block: the controls inside a locked
     card still work, because the app handles half-finished states. */
  function stepState(n) {
    var e = activeElection();
    var size = electionSize();
    var cands = candidates();
    var allCandidates = cands.length === size;
    var ballots = ballotsFromState();
    var allVoted = state.islanders.length > 0 && ballots.ballots.length === state.islanders.length;
    var counted = !!(e && e.lastCount && e.lastCount.status === 'done');
    var partiesNamed = allCandidates && cands.every(function (c) { return (partyFor(c.id).name || '').trim() !== ''; });
    switch (n) {
      case 1:
        return { locked: false, done: !!(state.islandName || '').trim(), lockText: '' };
      case 2:
        return { locked: false, done: state.islanders.length >= size, lockText: '' };
      case 3:
        return { locked: state.islanders.length < size, done: partiesNamed, lockText: 'This step is locked. Add at least ' + size + ' islanders first, in step 2.' };
      case 4:
        return { locked: !allCandidates, done: allCandidates && allVoted, lockText: 'This step is locked. Pick all ' + size + ' candidates first, in step 3.' };
      case 5:
        return { locked: !(allCandidates && allVoted), done: counted, lockText: 'This step is locked. Rank every voter first, in step 4, or use Fill in my votes for me.' };
      case 6:
        return { locked: !counted, done: !!(e && e.newsText), lockText: 'This step is locked. Run the count first, in step 5.' };
      case 7:
        return { locked: !counted, done: counted, lockText: state.islanders.length === 0 ? 'This step is locked. Add at least one islander first, in step 2.' : 'This step is locked. Run the count first, in step 5, to share results. You can still save or load an election.' };
      default:
        return { locked: false, done: false, lockText: '' };
    }
  }

  var STEP_NAMES = ['Island setup', 'Add islanders', 'Candidates and parties', 'Voters', 'Count', 'Mii News', 'Results'];

  function renderProgress(states, firstOpen) {
    var wrap = $('progressWrap');
    if (!wrap) return;
    var doneCount = 0;
    for (var n = 1; n <= 7; n++) if (states[n] && states[n].done) doneCount++;
    var current = firstOpen; /* null when every step is done */
    var labelStep = current || 7;
    var fill = $('progressFill');
    var bar = $('progressBar');
    var text = $('progressText');
    var nameEl = $('progressStepName');
    if (fill) fill.style.width = Math.round(doneCount / 7 * 100) + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(doneCount));
    if (text) text.textContent = 'Step ' + labelStep + ' of 7';
    if (nameEl) nameEl.textContent = STEP_NAMES[labelStep - 1];
    document.querySelectorAll('#progressSteps li').forEach(function (li) {
      var n = Number(li.getAttribute('data-step'));
      var st = states[n] || { done: false, locked: false };
      var dot = li.querySelector('.progress-dot');
      li.classList.toggle('is-done', !!st.done);
      li.classList.toggle('is-current', current !== null && n === current);
      li.classList.toggle('is-upcoming', !st.done && !(current !== null && n === current));
      if (current !== null && n === current) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
      if (dot) {
        if (st.done) dot.innerHTML = '<svg class="icon icon-small" aria-hidden="true"><use href="#icon-check"/></svg>';
        else if (current !== null && n === current) dot.textContent = String(n);
        else dot.textContent = '';
      }
    });
  }

  function renderStepNav() {
    var e = activeElection();
    if (!e) return;
    var states = {};
    var firstOpen = null;
    for (var n = 1; n <= 7; n++) {
      states[n] = stepState(n);
      if (firstOpen === null && !states[n].locked && !states[n].done) firstOpen = n;
    }
    document.querySelectorAll('#stepList li').forEach(function (li) {
      var n = Number(li.getAttribute('data-step'));
      var st = states[n];
      li.classList.toggle('is-done', !!st.done);
      li.classList.toggle('is-locked', !!st.locked);
      li.classList.toggle('is-current', n === firstOpen);
      var stepLink = li.querySelector('a');
      if (stepLink) {
        if (n === firstOpen) stepLink.setAttribute('aria-current', 'step');
        else stepLink.removeAttribute('aria-current');
      }
      var stateEl = li.querySelector('.step-state');
      if (stateEl) stateEl.textContent = st.done ? 'Done' : st.locked ? 'Locked' : n === firstOpen ? 'Next up' : '';
      var countEl = li.querySelector('.step-count');
      if (countEl) {
        if (n === 2) countEl.textContent = state.islanders.length > 0 ? String(state.islanders.length) : '';
        else if (n === 3) countEl.textContent = candidates().length > 0 ? candidates().length + ' of ' + electionSize() : '';
        else if (n === 4) {
          var b = ballotsFromState();
          countEl.textContent = b.ballots.length > 0 ? b.ballots.length + ' of ' + state.islanders.length : '';
        }
      }
    });
    for (var m = 1; m <= 7; m++) {
      var card = document.getElementById('step-' + m);
      if (card) card.classList.toggle('step-locked', !!states[m].locked);
      var note = document.getElementById('lock-note-' + m);
      if (note) {
        note.hidden = !states[m].locked;
        note.textContent = states[m].locked ? states[m].lockText : '';
      }
    }
    var sidebarVr = $('sidebarViewResults');
    if (sidebarVr) sidebarVr.hidden = !e.lastCount || countAnimating();
    var status = $('stepNavStatus');
    if (status) status.textContent = (state.islandName || 'Unnamed Island') + ' · ' + state.islanders.length + ' islanders · ' + e.name;
    renderProgress(states, firstOpen);
    renderElectionHub();
  }

  /* ---------- Results page ----------
     A dedicated results view for the active election, styled like a
     real results page. Swing is measured against the most recent
     earlier counted election where the same islander also ran, using
     first-preference shares (not raw votes), so elections with
     different numbers of voters or candidates are comparable. A
     candidate who has never run in an earlier counted election is
     marked New, never given a made-up number. */
  function firstPrefShare(count, candidateId) {
    if (!count || !count.formal || !count.rounds || !count.rounds.length) return null;
    var r1 = count.rounds[0];
    if (!r1 || !r1.counts) return null;
    return ((r1.counts[candidateId] || 0) / count.formal) * 100;
  }

  function swingBetween(currentCount, earlierCount, candidateId) {
    var cur = firstPrefShare(currentCount, candidateId);
    var prev = firstPrefShare(earlierCount, candidateId);
    if (cur === null || prev === null) return null;
    return cur - prev;
  }

  function swingFor(candidateId) {
    var current = activeElection();
    if (!current || !current.lastCount) return null;
    for (var i = state.elections.length - 1; i >= 0; i--) {
      var other = state.elections[i];
      if (other.id === current.id) continue;
      if (!other.lastCount || other.lastCount.status !== 'done') continue;
      if (other.candidateIds.indexOf(candidateId) === -1) continue;
      var value = swingBetween(current.lastCount, other.lastCount, candidateId);
      if (value === null) continue;
      return { value: value, against: other.name };
    }
    return null;
  }

  function showVotesPage() {
    if (!activeElection() || candidates().length !== electionSize()) return;
    showingVotes = true;
    showingResults = false;
    document.querySelectorAll('.step-content > section.card:not(#votesPage)').forEach(function (s) { s.hidden = true; });
    $('votesPage').hidden = false;
    $('votesPage').scrollIntoView();
    var votesHeading = document.getElementById('votes-heading');
    if (votesHeading) votesHeading.focus();
  }

  function showResultsPage() {
    if (!activeElection() || !activeElection().lastCount || countAnimating()) return;
    showingResults = true;
    showingVotes = false;
    renderResultsPage();
    document.querySelectorAll('.step-content > section.card:not(#resultsPage)').forEach(function (s) { s.hidden = true; });
    $('resultsPage').hidden = false;
    $('resultsPage').scrollIntoView();
    var resultsHeading = document.getElementById('results-heading');
    if (resultsHeading) resultsHeading.focus();
  }

  function showSetup() {
    showingResults = false;
    showingVotes = false;
    document.querySelectorAll('.step-content > section.card:not(#resultsPage)').forEach(function (s) { s.hidden = false; });
    $('resultsPage').hidden = true;
    $('votesPage').hidden = true;
    var firstHeading = document.querySelector('#step-1 h2');
    if (firstHeading) firstHeading.focus();
  }

  function renderResultsPage() {
    var box = $('resultsContent');
    var e = activeElection();
    if (!box) return;
    if (!e || !e.lastCount) { box.innerHTML = '<p>No count has been run yet for this election.</p>'; return; }
    var count = e.lastCount;
    if (!count.rounds || !count.rounds.length) { box.innerHTML = '<p>No votes to count yet for this election.</p>'; return; }
    var cands = candidates();
    var title = winnerTitle();
    var island = state.islandName || 'the island';
    var r1 = count.rounds[0];
    var html = '';
    html += '<p class="results-kicker">Results</p>';
    html += '<h2 class="results-title" id="results-heading" tabindex="-1">' + escapeHtml(e.name) + '</h2>';
    html += '<p>' + escapeHtml(island) + ' &middot; ' + escapeHtml(title) + ' election &middot; ' + count.formal + ' formal votes, ' + count.informal + ' informal.</p>';
    if (count.status === 'tie') {
      html += '<p class="notice">The count is paused on a tie. These are the results so far. Use the tie-breaker in step 5 to continue.</p>';
    }
    if (count.status === 'done' && count.winner) {
      var winner = islanderById(count.winner);
      var winnerParty = partyFor(count.winner);
      html += '<div class="winner-banner"' + winnerBannerStyle(winnerParty) + '>' + trophySVG() + (winner ? miiPhotoHTML(winner, 'large') : '') +
        '<div class="winner-text"><p class="elected-tag">Elected</p><h3>' + icon('trophy') + ' ' + escapeHtml(winner ? winner.name : count.winner) + ' wins</h3>' +
        '<p class="winner-title-line">' + escapeHtml(title) + ' of ' + escapeHtml(island) + '</p>' +
        (winnerParty.name ? '<p>' + escapeHtml(winnerParty.name) + '</p>' : '') + '</div></div>';
    }
    html += '<h3>First preferences</h3>';
    html += '<div class="table-scroll"><table><thead><tr><th>Candidate</th><th>Party</th><th class="num">Votes</th><th class="num">Share</th><th class="num">Swing</th></tr></thead><tbody>';
    cands.forEach(function (c) {
      var votes = r1 ? (r1.counts[c.id] || 0) : 0;
      var share = count.formal ? (votes / count.formal) * 100 : 0;
      var p = partyFor(c.id);
      var sw = swingFor(c.id);
      var swHtml;
      if (sw) {
        var v = Math.round(sw.value * 10) / 10;
        var sign = v > 0 ? '+' : '';
        swHtml = '<span class="' + (v > 0 ? 'swing-up' : v < 0 ? 'swing-down' : '') + '">' + sign + v.toFixed(1) + '</span><br><span class="hint">vs ' + escapeHtml(sw.against) + '</span>';
      } else {
        swHtml = 'New';
      }
      html += '<tr><td><span class="party-bar" style="background:' + escapeHtml(p.colour || '#0f766e') + '"></span> ' + escapeHtml(c.name) + '</td><td>' + escapeHtml(p.name || 'No party name') + '</td><td class="num">' + votes + '</td><td class="num">' + share.toFixed(1) + '%</td><td class="num">' + swHtml + '</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<p class="hint">Swing is the change in first-preference share, in percentage points, against the most recent earlier counted election where the candidate also ran. Candidates who have not run in an earlier counted election are marked New.</p>';
    var tcp = count.tcp;
    if (!tcp) {
      var lastRound = count.rounds[count.rounds.length - 1];
      if (lastRound && lastRound.remaining.length === 2) tcp = { candidates: lastRound.remaining, counts: lastRound.counts };
    }
    if (tcp) {
      var a = tcp.candidates[0];
      var b = tcp.candidates[1];
      var va = tcp.counts[a] || 0;
      var vb = tcp.counts[b] || 0;
      var total = va + vb;
      var pa = total ? (va / total) * 100 : 50;
      html += '<h3>Two-candidate-preferred</h3>';
      html += '<p>' + escapeHtml(candidateLabel(a)) + ' ' + va + ' (' + pa.toFixed(1) + '%) vs ' + escapeHtml(candidateLabel(b)) + ' ' + vb + ' (' + (100 - pa).toFixed(1) + '%)</p>';
      html += '<div class="tcp-bar"><div class="tcp-seg" style="width:' + pa + '%;background:' + escapeHtml(partyFor(a).colour || '#0f766e') + '"></div><div class="tcp-seg" style="width:' + (100 - pa) + '%;background:' + escapeHtml(partyFor(b).colour || '#ff6b5e') + '"></div></div>';
    }
    html += '<h3>Preference distribution, round by round</h3>';
    html += '<div class="table-scroll"><table><thead><tr><th>Candidate</th>';
    count.rounds.forEach(function (r) { html += '<th class="num">Round ' + r.round + '</th>'; });
    html += '</tr></thead><tbody>';
    cands.forEach(function (c) {
      html += '<tr><td>' + escapeHtml(c.name) + '</td>';
      count.rounds.forEach(function (r) {
        if (r.remaining.indexOf(c.id) === -1) html += '<td class="num">Out</td>';
        else html += '<td class="num">' + (r.counts[c.id] || 0) + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table></div>';
    html += '<h3>Preference flow</h3><ul>';
    cands.forEach(function (c) {
      var first = r1 ? (r1.counts[c.id] || 0) : 0;
      var lastPresent = first;
      count.rounds.forEach(function (r) { if (r.remaining.indexOf(c.id) !== -1) lastPresent = r.counts[c.id] || 0; });
      var gain = lastPresent - first;
      html += '<li>' + escapeHtml(c.name) + ': ' + first + ' first preferences, ' + lastPresent + ' after preferences' + (gain > 0 ? ' (+' + gain + ' from preferences)' : ' (no gain from preferences)') + '.</li>';
    });
    html += '</ul>';
    box.innerHTML = html;
  }

  function uid() {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function slugify(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  /* Islander ids use the island name as a prefix, so a saved file reads
     as island-person, for example trium-josef. A twin name gets a number
     so two islanders with the same name still have different ids. If the
     island has no name yet, fall back to a random id. */
  function newIslanderId(name) {
    var islandSlug = slugify(state.islandName);
    var personSlug = slugify(name);
    if (!islandSlug || !personSlug) return uid();
    var base = islandSlug + '-' + personSlug;
    var id = base;
    var n = 2;
    while (islanderById(id)) { id = base + '-' + n; n += 1; }
    return id;
  }

  /* Slogan and pledge wording. The slogan is shown in quotes on its
     own line, so it is written like a sentence: capital first letter,
     full stop at the end. The pledge is also shown on its own line
     ("Pledge: ...") and inside a sentence in Mii News ("...give
     everyone <pledge>"), so it is written as a thing to give everyone,
     lower-case first letter and no full stop. These helpers make every
     use follow those rules even if the typed text does not. */
  function withFullStop(s) {
    s = (s || '').trim();
    if (!s) return '';
    return (/[.!?]$/.test(s)) ? s : s + '.';
  }
  function asSentenceFragment(s) {
    s = (s || '').trim().replace(/[.!?]+$/, '');
    if (!s) return '';
    return s.charAt(0).toLowerCase() + s.slice(1);
  }

  /* Ink colour (dark or white) that stays readable on a party colour,
     used for the winner banner when it takes the winning party's colour. */
  function contrastInk(hex) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#1c1c1c';
    var r = parseInt(m[1].slice(0, 2), 16) / 255, g = parseInt(m[1].slice(2, 4), 16) / 255, b = parseInt(m[1].slice(4, 6), 16) / 255;
    function lin(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    var lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    /* 0.179 is where dark and white text have equal contrast: above it,
       dark text reads better, even on vivid oranges. */
    return lum > 0.179 ? '#1c1c1c' : '#ffffff';
  }
  function winnerBannerStyle(party) {
    var colour = (party && party.colour) || '#0f766e';
    var ink = contrastInk(colour);
    var tagBg = ink === '#ffffff' ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.45)';
    return ' style="--winner-bg:' + escapeHtml(colour) + ';--winner-ink:' + ink + ';--winner-tag-bg:' + tagBg + '"';
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function islanderById(id) {
    return state.islanders.find(function (m) { return m.id === id; });
  }

  function candidates() {
    return activeElection().candidateIds.map(islanderById).filter(Boolean);
  }

  // Switch between 2, 3 and 4 candidates. Going down parks the extra
  // candidates (they are not deleted) so switching back restores them.
  // Going up restores parked candidates, or leaves an empty slot.
  function setCandidateCount(newCount) {
    newCount = newCount === 2 ? 2 : (newCount === 3 ? 3 : 4);
    if (newCount === activeElection().candidateCount) return;
    var e = activeElection();
    if (newCount < e.candidateIds.length) {
      var parked = e.candidateIds.slice(newCount);
      e.parkedCandidateIds = parked.concat(e.parkedCandidateIds.filter(function (id) { return parked.indexOf(id) === -1; }));
      e.candidateIds = e.candidateIds.slice(0, newCount);
    } else if (newCount > e.candidateIds.length) {
      while (e.candidateIds.length < newCount) {
        var restored = e.parkedCandidateIds.filter(function (id) { return islanderById(id) && e.candidateIds.indexOf(id) === -1; })[0];
        if (!restored) break;
        e.parkedCandidateIds = e.parkedCandidateIds.filter(function (id) { return id !== restored; });
        e.candidateIds.push(restored);
      }
    }
    e.candidateCount = newCount;
    e.preferences = {};
    e.tieBreaks = {};
    e.lastCount = null;
    e.autoFillDone = false;
    save();
  }

  function partyFor(candidateId) {
    return activeElection().parties[candidateId] || { name: '', colour: '#0f766e', slogan: '', pledge: '' };
  }

  function candidateLabel(id) {
    var m = islanderById(id);
    if (!m) return 'Unknown';
    var p = partyFor(id);
    return p.name ? m.name + ' (' + p.name + ')' : m.name;
  }

  /* ---------- In-page dialog ----------
     One reusable dialog for confirmations, alerts and name prompts,
     replacing the browser's native pop-ups, so they look the same in
     every browser, can be styled to match the site, and work with a
     keyboard and a screen reader. Returns a Promise: a confirm
     resolves true/false, an alert resolves true, a prompt resolves
     the typed string or null when cancelled. Escape and a tap on the
     backdrop cancel; Tab stays inside the dialog; focus returns to
     the control that opened it. */
  function showDialog(opts) {
    var backdrop = $('dialogBackdrop');
    var title = $('dialogTitle');
    var message = $('dialogMessage');
    var inputWrap = $('dialogInputWrap');
    var inputLabel = $('dialogInputLabel');
    var input = $('dialogInput');
    var cancelBtn = $('dialogCancel');
    var confirmBtn = $('dialogConfirm');
    title.textContent = opts.title || '';
    message.textContent = opts.message || '';
    message.hidden = !opts.message;
    confirmBtn.textContent = opts.confirmLabel || 'OK';
    confirmBtn.className = 'btn' + (opts.danger ? ' btn-danger' : '');
    if (opts.input) {
      inputWrap.hidden = false;
      inputLabel.textContent = opts.input.label || '';
      input.value = opts.input.value || '';
      input.maxLength = opts.input.maxLength || 60;
    } else {
      inputWrap.hidden = true;
      input.value = '';
    }
    cancelBtn.hidden = !!opts.alert;
    cancelBtn.textContent = opts.cancelLabel || 'Cancel';
    var opener = document.activeElement;
    return new Promise(function (resolve) {
      var done = false;
      function finish(result) {
        if (done) return;
        done = true;
        backdrop.hidden = true;
        document.body.classList.remove('dialog-open');
        document.removeEventListener('keydown', onKey, true);
        backdrop.removeEventListener('click', onBackdrop);
        confirmBtn.removeEventListener('click', onConfirm);
        cancelBtn.removeEventListener('click', onCancel);
        if (opener && opener.focus) opener.focus();
        resolve(result);
      }
      function cancelValue() { return opts.input ? null : (opts.alert ? true : false); }
      function onConfirm() { finish(opts.input ? input.value : true); }
      function onCancel() { finish(cancelValue()); }
      function onBackdrop(e) { if (e.target === backdrop) finish(cancelValue()); }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(cancelValue()); }
        else if (e.key === 'Enter' && opts.input) { e.preventDefault(); finish(input.value); }
        else if (e.key === 'Tab') {
          var focusables = [input, cancelBtn, confirmBtn].filter(function (el) {
            return el && !el.hidden && el.offsetParent !== null;
          });
          if (!focusables.length) return;
          var first = focusables[0], last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      document.addEventListener('keydown', onKey, true);
      backdrop.addEventListener('click', onBackdrop);
      confirmBtn.addEventListener('click', onConfirm);
      cancelBtn.addEventListener('click', onCancel);
      backdrop.hidden = false;
      document.body.classList.add('dialog-open');
      if (opts.input) { input.focus(); input.select(); } else { confirmBtn.focus(); }
    });
  }
  function confirmDialog(title, message, confirmLabel) {
    return showDialog({ title: title, message: message, confirmLabel: confirmLabel, danger: true });
  }
  function alertDialog(title, message) {
    return showDialog({ title: title, message: message, alert: true });
  }
  function promptDialog(title, label, value, confirmLabel) {
    return showDialog({ title: title, input: { label: label, value: value }, confirmLabel: confirmLabel });
  }
  function prefersReducedMotion() {
    return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ---------- Auto-fill preferences ----------
     A house rule, not a game rule. Each voter scores every candidate
     and ranks them best score first. The score has three parts:
       family: 4 for the voter's own family, 3 for the next closest
         family, 2, then 1 for the furthest. Personality is a pull,
         not a rule.
       level: the candidate's level / 20 (0.05 to 1). A higher level
         is a small popularity nudge, never enough on its own to
         beat a one-step family gap.
       jitter: a seeded random 0 to 2, different for every
         voter-candidate pair. Two islanders with the same
         personality get different rankings, and about one voter
         in six puts another family's candidate first.
     The jitter is seeded from the two names, so the same island
     always fills the same way (and the demo is stable), but a
     re-run after editing names or levels can shift votes.
     Candidates still put themselves first: they are running.
     Everything else is scored. Final ties break by name so the
     order is always stable. */
  function seededRandom(key) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  function scoreCandidateForVoter(cand, voter) {
    var prio = FAMILY_PRIORITY[voter.family] || FAMILIES;
    var familyScore = 4 - prio.indexOf(cand.family);
    var levelScore = (cand.level || 1) / 20;
    var jitter = seededRandom(voter.name + '|' + cand.name) * 2;
    return familyScore + levelScore + jitter;
  }

  function autoFillPreferences() {
    var cands = candidates();
    if (cands.length !== electionSize()) return false;
    state.islanders.forEach(function (voter) {
      var ranked = cands.slice();
      var isCandidate = activeElection().candidateIds.indexOf(voter.id) !== -1;
      ranked.sort(function (a, b) {
        if (isCandidate) {
          if (a.id === voter.id) return -1;
          if (b.id === voter.id) return 1;
        }
        var sa = scoreCandidateForVoter(a, voter);
        var sb = scoreCandidateForVoter(b, voter);
        if (sb !== sa) return sb - sa;
        return a.name.localeCompare(b.name);
      });
      activeElection().preferences[voter.id] = ranked.map(function (c) { return c.id; });
    });
    activeElection().tieBreaks = {};
    activeElection().autoFillDone = true;
    save();
    return true;
  }

  function ballotsFromState() {
    var ballots = [];
    var informal = 0;
    state.islanders.forEach(function (voter) {
      var pref = activeElection().preferences[voter.id];
      if (isFormalBallot(pref, activeElection().candidateIds)) ballots.push(pref.slice());
      else informal += 1;
    });
    return { ballots: ballots, informal: informal };
  }

  /* ---------- Rendering ---------- */
  var $ = function (id) { return document.getElementById(id); };

  function renderAll() {
    renderHeader();
    renderIslanders();
    renderCandidates();
    renderParties();
    renderVoters();
    updatePreferenceSummary();
    renderStepNav();
    renderCountResults();
    var news = $('newsOutput');
    var e = activeElection();
    if (news && e) {
      news.value = e.newsText || '';
      $('copyNews').disabled = !e.newsText;
    }
  }

  function renderHeader() {
    $('islandNameDisplay').textContent = state.islandName || 'Unnamed Island';
    $('islanderCountDisplay').textContent = String(state.islanders.length);
    $('candidateCountDisplay').textContent = String(activeElection().candidateIds.length);
    $('candidateTotalDisplay').textContent = String(electionSize());
    // Keep the settings radios in sync with state.
    document.querySelectorAll('input[name="candidateCount"]').forEach(function (r) { r.checked = Number(r.value) === electionSize(); });
    if ($('winnerTitle') && $('winnerTitle').value !== winnerTitle()) $('winnerTitle').value = winnerTitle();
    var parked = $('parkedNote');
    var parkedIds = activeElection().parkedCandidateIds.filter(function (id) { return islanderById(id); });
    if (parkedIds.length > 0) {
      var parkedNames = parkedIds.map(function (id) { return islanderById(id).name; });
      parked.textContent = 'Parked, not deleted: ' + parkedNames.join(', ') + (parkedNames.length > 1 ? ' are' : ' is') + ' sitting out while you run a ' + electionSize() + '-candidate race. Switch back to ' + (parkedIds.length + electionSize()) + ' candidates to restore them.';
    } else {
      parked.textContent = 'Switching to fewer candidates parks the extras. They are not deleted.';
    }
    var intro = $('candidateIntro');
    if (intro) intro.textContent = 'Choose ' + electionSize() + ' islanders to run. For the fairest preferential race, pick one from each personality family.';
    var voterIntro = $('voterIntro');
    if (voterIntro) voterIntro.textContent = 'Every non-candidate islander is a voter. Candidates vote too, and they put themselves first. Each voter ranks all ' + electionSize() + ' parties from 1 to ' + electionSize() + '.';
    if ($('islandName').value !== state.islandName) $('islandName').value = state.islandName || '';
  }

  /* Islanders show in creation order unless the user picks a sort.
     The sort never reorders the stored list, so Creation order always
     means the order islanders were added. Voters follow the same order. */
  function sortedIslanders() {
    var list = state.islanders.slice();
    var sort = state.islanderSort || 'created';
    if (sort === 'az') list.sort(function (x, y) { return x.name.localeCompare(y.name); });
    if (sort === 'za') list.sort(function (x, y) { return y.name.localeCompare(x.name); });
    return list;
  }

  function renderIslanders() {
    var list = $('islanderList');
    list.innerHTML = '';
    $('islanderSort').value = state.islanderSort || 'created';
    $('islanderEmpty').hidden = state.islanders.length !== 0;
    sortedIslanders().forEach(function (m) {
      var div = document.createElement('div');
      div.className = 'islander-item';
      var isDemo = m.name.indexOf('Demo ') === 0;
      div.innerHTML =
        '<div class="islander-head">' + miiPhotoHTML(m, 'large') +
        '<div class="meta"><strong>' + escapeHtml(m.name) + '</strong><span class="islander-level">Level ' + m.level + '</span>' + shareLinkHTML(m) +
        (isDemo ? ' <span class="tag tag-demo">DEMO</span>' : '') +
        ((activeElection().candidateIds.indexOf(m.id) !== -1) ? ' <span class="tag">' + icon('vote', 'icon-small') + ' Candidate</span>' : '') +
        '</div></div>' +
        '<div class="islander-personality"><span class="tag ' + (FAMILY_TAG_CLASS[m.family] || '') + '">' + familyIcon(m.family) + ' ' + escapeHtml(m.family) + ' &middot; ' + escapeHtml(m.type) + '</span></div>' +
        (m.notes ? '<p class="hint">' + escapeHtml(m.notes) + '</p>' : '') +
        '<div class="actions">' +
        '<button type="button" class="btn btn-secondary btn-small" data-edit="' + m.id + '" aria-label="Edit ' + escapeHtml(m.name) + '">' + icon('edit', 'icon-small') + ' Edit</button>' +
        '<button type="button" class="btn btn-danger btn-small" data-delete="' + m.id + '" aria-label="Delete ' + escapeHtml(m.name) + '">' + icon('trash', 'icon-small') + ' Delete</button>' +
        '</div>';
      list.appendChild(div);
    });
    list.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () { startEdit(btn.getAttribute('data-edit')); });
    });
    list.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteIslander(btn.getAttribute('data-delete')); });
    });
  }

  /* The islander form doubles as the edit form: while editing a Mii
     its submit button says Save, and it goes back to Add islander
     once the edit is saved or the form is cleared. */
  function setIslanderSubmitLabel(editing) {
    var label = $('islanderSubmitLabel');
    var icon = $('islanderSubmitIcon');
    if (label) label.textContent = editing ? 'Save' : 'Add islander';
    if (icon) icon.setAttribute('href', editing ? '#icon-check' : '#icon-plus');
  }

  function startEdit(id) {
    var m = islanderById(id);
    if (!m) return;
    editingId = id;
    setIslanderSubmitLabel(true);
    $('newName').value = m.name;
    $('newFamily').value = m.family;
    fillTypeOptions();
    $('newType').value = m.type;
    $('newLevel').value = m.level;
    $('newNotes').value = m.notes || '';
    $('newShareUrl').value = m.shareUrl || '';
    $('newName').focus();
    window.scrollTo({ top: $('addIslanderForm').offsetTop - 20, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function deleteIslander(id) {
    var m = islanderById(id);
    if (!m) return;
    confirmDialog('Delete ' + m.name + '?', 'This also removes them as a candidate or voter in every election.', 'Delete').then(function (ok) {
      if (!ok) return;
      deleteIslanderNow(id);
    });
  }
  function deleteIslanderNow(id) {
    state.islanders = state.islanders.filter(function (x) { return x.id !== id; });
    // An islander is in the shared pool, so deleting them removes them
    // from every election: their candidacy, their ballot, and any vote
    // for them. A count that included them is stale, so it is cleared.
    state.elections.forEach(function (e) {
      e.candidateIds = e.candidateIds.filter(function (x) { return x !== id; });
      e.parkedCandidateIds = e.parkedCandidateIds.filter(function (x) { return x !== id; });
      delete e.parties[id];
      delete e.preferences[id];
      Object.keys(e.preferences).forEach(function (voterId) {
        e.preferences[voterId] = e.preferences[voterId].filter(function (x) { return x !== id; });
      });
      e.tieBreaks = {};
      e.lastCount = null;
    });
    save(); renderAll(); renderCountResults();
  }

  function renderCandidates() {
    var picker = $('candidatePicker');
    picker.innerHTML = '';
    var n = electionSize();
    for (var slot = 0; slot < n; slot++) {
      (function (slotIndex) {
        var row = document.createElement('div');
        row.className = 'candidate-row';
        var label = document.createElement('label');
        label.setAttribute('for', 'candidate-' + slotIndex);
        label.textContent = 'Candidate ' + (slotIndex + 1);
        var select = document.createElement('select');
        select.id = 'candidate-' + slotIndex;
        var empty = document.createElement('option');
        empty.value = '';
        empty.textContent = 'Choose an islander';
        select.appendChild(empty);
        state.islanders.forEach(function (m) {
          var opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = m.name + ' (Level ' + m.level + ')';
          if (activeElection().candidateIds[slotIndex] === m.id) opt.selected = true;
          select.appendChild(opt);
        });
        select.addEventListener('change', function () {
          var val = select.value;
          // Prevent the same islander in two slots.
          activeElection().candidateIds = activeElection().candidateIds.filter(function (id, i) { return i !== slotIndex; });
          if (val) {
            activeElection().candidateIds = activeElection().candidateIds.filter(function (id) { return id !== val; });
            activeElection().candidateIds[slotIndex] = val;
          }
          // Compact the list, keeping slot order.
          activeElection().candidateIds = activeElection().candidateIds.filter(Boolean);
          activeElection().candidateIds.forEach(function (id, i) {
            if (!activeElection().parties[id]) activeElection().parties[id] = { name: '', colour: DEFAULT_PARTY_COLOURS[i % 4], slogan: '', pledge: '' };
          });
          activeElection().tieBreaks = {};
          activeElection().lastCount = null;
          save(); renderAll(); renderCountResults();
        });
        row.appendChild(label);
        row.appendChild(select);
        picker.appendChild(row);
      })(slot);
    }

    var cands = candidates();
    var warning = $('candidateWarning');
    if (cands.length === n) {
      var families = cands.map(function (c) { return c.family; });
      var unique = families.filter(function (f, i) { return families.indexOf(f) === i; });
      if (unique.length < n) {
        warning.hidden = false;
        warning.className = 'notice';
        warning.setAttribute('role', 'alert');
        warning.textContent = 'Warning: two or more candidates share the same personality family (' + families.join(', ') + '). For a fairer preferential race, try one candidate from each family: Easy-going, Energetic, Confident and Reserved.';
      } else {
        warning.hidden = false;
        warning.className = 'notice notice-info';
        warning.setAttribute('role', 'status');
        warning.textContent = 'Nice balance: one candidate from each family. Second preferences should flow in an interesting way.';
      }
    } else {
      warning.hidden = true;
    }

  }

  /* Live preview inside the slogan/pledge tooltips, so the writer sees
     exactly how each one will appear. */
  function updatePartyTip(card, cand) {
    var party = partyFor(cand.id);
    var sp = card.querySelector('#slogan-preview-' + cand.id);
    if (sp) sp.textContent = '\u201c' + ((party.slogan || '').trim() || 'More fun, less fuss.') + '\u201d';
    var pp = card.querySelector('#pledge-preview-' + cand.id);
    if (pp) pp.textContent = 'Pledge: ' + withFullStop((party.pledge || '').trim() || 'free pizza for everyone on Fridays');
    var np = card.querySelector('#pledge-news-preview-' + cand.id);
    if (np) np.textContent = '\u2026give everyone ' + asSentenceFragment((party.pledge || '').trim() || 'free pizza for everyone on Fridays') + '\u2026';
  }
  function closePartyTips() {
    document.querySelectorAll('.tip-bubble').forEach(function (b) { b.hidden = true; });
    document.querySelectorAll('.tip-btn').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }

  function renderParties() {
    var grid = $('partyEditor');
    grid.innerHTML = '';
    var cands = candidates();
    $('partyEmpty').hidden = cands.length !== 0;
    cands.forEach(function (cand, i) {
      var party = partyFor(cand.id);
      var card = document.createElement('article');
      card.className = 'party-card';
      card.style.borderTopColor = party.colour || DEFAULT_PARTY_COLOURS[i % 4];
      card.innerHTML =
        miiPhotoHTML(cand, 'large') + shareLinkHTML(cand) +
        '<h3>' + icon('flag', 'icon-small') + ' <span class="party-swatch" style="background:' + escapeHtml(party.colour || '#0f766e') + '"></span> ' + escapeHtml(cand.name) + '</h3>' +
        '<p class="hint"><span class="tag ' + (FAMILY_TAG_CLASS[cand.family] || '') + '">' + familyIcon(cand.family) + ' ' + escapeHtml(cand.family) + ' &middot; ' + escapeHtml(cand.type) + '</span> &middot; Level ' + cand.level + '</p>' +
        '<label for="party-name-' + cand.id + '">Party name for ' + escapeHtml(cand.name) + '</label>' +
        '<input id="party-name-' + cand.id + '" type="text" maxlength="60" value="' + escapeHtml(party.name) + '" placeholder="e.g. The Fun Party">' +
        '<label for="party-colour-' + cand.id + '">Party colour</label>' +
        '<div class="colour-field" id="party-colour-wrap-' + cand.id + '"><input id="party-colour-' + cand.id + '" class="colour-swatch" type="color" value="' + escapeHtml(party.colour || DEFAULT_PARTY_COLOURS[i % 4]) + '" aria-label="Party colour for ' + escapeHtml(cand.name) + '" aria-describedby="party-colour-value-' + cand.id + '"><span class="colour-value" id="party-colour-value-' + cand.id + '">' + escapeHtml(party.colour || DEFAULT_PARTY_COLOURS[i % 4]) + '</span></div>' +
        '<div class="field-label-row"><label for="party-slogan-' + cand.id + '">Slogan for ' + escapeHtml(cand.name) + '</label>' +
        '<button type="button" class="tip-btn" aria-expanded="false" aria-controls="tip-slogan-' + cand.id + '" aria-label="How the slogan is used">?</button></div>' +
        '<div class="tip-bubble" id="tip-slogan-' + cand.id + '" hidden><p><strong>How it is used:</strong> Your slogan is shown in quotes, on its own line, next to the winner and in the news bulletin.</p><p>Write it like a sentence: start with a capital letter and end with a full stop.</p><p class="tip-preview">Shown as: <span id="slogan-preview-' + cand.id + '"></span></p></div>' +
        '<input id="party-slogan-' + cand.id + '" type="text" maxlength="100" value="' + escapeHtml(party.slogan) + '" placeholder="e.g. More fun, less fuss.">' +
        '<div class="field-label-row"><label for="party-pledge-' + cand.id + '">Pledge for ' + escapeHtml(cand.name) + '</label>' +
        '<button type="button" class="tip-btn" aria-expanded="false" aria-controls="tip-pledge-' + cand.id + '" aria-label="How the pledge is used">?</button></div>' +
        '<div class="tip-bubble" id="tip-pledge-' + cand.id + '" hidden><p><strong>How it is used:</strong> Your pledge is shown on its own line, and inside a sentence in Mii News.</p><p>Write it as a thing to give everyone, starting with a lower-case letter and no full stop at the end.</p><p class="tip-preview"><span id="pledge-preview-' + cand.id + '"></span></p><p class="tip-preview">In Mii News: <span id="pledge-news-preview-' + cand.id + '"></span></p></div>' +
        '<input id="party-pledge-' + cand.id + '" type="text" maxlength="140" value="' + escapeHtml(party.pledge) + '" placeholder="e.g. Free pizza for everyone on Fridays">';
      grid.appendChild(card);
      card.querySelector('#party-name-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); activeElection().parties[cand.id].name = e.target.value; save(); renderHeader(); renderStepNav(); });
      updatePartyTip(card, cand);
      card.querySelectorAll('.tip-btn').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var bubble = card.querySelector('#' + btn.getAttribute('aria-controls'));
          var willOpen = bubble.hidden;
          document.querySelectorAll('.tip-bubble').forEach(function (b) { b.hidden = true; });
          document.querySelectorAll('.tip-btn').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
          bubble.hidden = !willOpen;
          btn.setAttribute('aria-expanded', String(willOpen));
        });
      });
      var colourInput = card.querySelector('#party-colour-' + cand.id);
      colourInput.addEventListener('input', function (e) {
        ensureParty(cand.id, i);
        activeElection().parties[cand.id].colour = e.target.value;
        save();
        card.style.borderTopColor = e.target.value;
        var sw = card.querySelector('.party-swatch');
        if (sw) sw.style.background = e.target.value;
        var v = card.querySelector('#party-colour-value-' + cand.id);
        if (v) v.textContent = e.target.value;
      });
      /* Tapping anywhere on the field (the chip or the hex value)
         opens the picker, the way tapping a text input focuses it. */
      card.querySelector('#party-colour-wrap-' + cand.id).addEventListener('click', function (e) {
        if (e.target === colourInput) return;
        if (colourInput.showPicker) colourInput.showPicker(); else colourInput.click();
      });
      card.querySelector('#party-slogan-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); activeElection().parties[cand.id].slogan = e.target.value; save(); updatePartyTip(card, cand); });
      card.querySelector('#party-pledge-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); activeElection().parties[cand.id].pledge = e.target.value; save(); updatePartyTip(card, cand); });
    });
  }

  function ensureParty(id, index) {
    if (!activeElection().parties[id]) activeElection().parties[id] = { name: '', colour: DEFAULT_PARTY_COLOURS[(index || 0) % 4], slogan: '', pledge: '' };
  }

  function renderVoters() {
    var list = $('voterList');
    list.innerHTML = '';
    var cands = candidates();
    var n = electionSize();
    $('voterEmpty').hidden = cands.length === n;
    $('editVotes').disabled = cands.length !== n;
    if (cands.length !== n) return;
    /* Votes are filled in by default the first time voters are ready.
       After that, rankings the user made stand: auto-fill never runs
       again on its own, so a manual ranking is never overwritten. Use
       "Fill in my votes for me" on the votes page to re-fill. */
    if (!activeElection().autoFillDone && ballotsFromState().ballots.length === 0) autoFillPreferences();
    sortedIslanders().forEach(function (voter) {
      var div = document.createElement('div');
      div.className = 'voter-item';
      var pref = activeElection().preferences[voter.id] || [];
      while (pref.length < n) pref.push('');
      var isCandidateVoter = activeElection().candidateIds.indexOf(voter.id) !== -1;
      var meta = '<div class="voter-head">' + miiPhotoHTML(voter, 'small') +
        '<div class="meta"><strong>' + escapeHtml(voter.name) + '</strong>' + shareLinkHTML(voter) +
        (isCandidateVoter ? ' <span class="tag">' + icon('vote', 'icon-small') + ' Candidate, votes self first</span>' : '') +
        '<span class="hint"><span class="tag ' + (FAMILY_TAG_CLASS[voter.family] || '') + '">' + familyIcon(voter.family) + ' ' + escapeHtml(voter.family) + ' &middot; ' + escapeHtml(voter.type) + '</span> &middot; Level ' + voter.level + '</span></div></div>';
      var grid = document.createElement('div');
      grid.className = 'pref-grid';
      ['1st', '2nd', '3rd', '4th'].slice(0, n).forEach(function (labelText, pos) {
        var field = document.createElement('div');
        field.className = 'pref-field';
        var label = document.createElement('label');
        label.textContent = labelText;
        label.setAttribute('for', 'pref-' + voter.id + '-' + pos);
        var select = document.createElement('select');
        select.id = 'pref-' + voter.id + '-' + pos;
        select.setAttribute('aria-label', labelText + ' preference for ' + voter.name);
        var emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = 'Choose';
        select.appendChild(emptyOpt);
        cands.forEach(function (c) {
          var opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = (islanderById(c.id) || {}).name || candidateLabel(c.id);
          if (pref[pos] === c.id) opt.selected = true;
          select.appendChild(opt);
        });
        if (isCandidateVoter && pos === 0) {
          select.value = voter.id;
          select.disabled = true;
          // Keep the stored value in sync.
          if (!activeElection().preferences[voter.id]) activeElection().preferences[voter.id] = Array(electionSize()).fill('');
          activeElection().preferences[voter.id][0] = voter.id;
        }
        select.addEventListener('change', function () {
          if (!activeElection().preferences[voter.id]) activeElection().preferences[voter.id] = Array(electionSize()).fill('');
          activeElection().preferences[voter.id][pos] = select.value;
          activeElection().tieBreaks = {};
          activeElection().lastCount = null;
          save(); updatePreferenceSummary(); renderStepNav();
        });
        field.appendChild(label);
        field.appendChild(select);
        grid.appendChild(field);
      });
      div.innerHTML = meta;
      div.appendChild(grid);
      list.appendChild(div);
    });
  }

  function updatePreferenceSummary() {
    var cands = candidates();
    var el = $('preferenceSummary');
    var fillBtns = [$('autoFill'), $('autoFillMain')];
    if (cands.length !== electionSize()) {
      el.textContent = '';
      fillBtns.forEach(function (b) { if (b) b.disabled = true; });
      return;
    }
    var result = ballotsFromState();
    var formal = result.ballots.length;
    var total = state.islanders.length;
    el.textContent = formal + ' of ' + total + ' people have voted so far. ' + (result.informal ? result.informal + ' vote' + (result.informal === 1 ? '' : 's') + ' didn\'t count, because the ranking was incomplete or had a repeat.' : 'Every vote counted.');
    /* Once every vote is in, Fill in my votes for me stays visible but
       greyed out, so it cannot overwrite the rankings by accident.
       Clearing the votes (Start the votes again) makes it usable again.
       The button is on the main Voters step and on the votes subpage. */
    fillBtns.forEach(function (b) { if (b) b.disabled = total > 0 && formal === total; });
  }

  /* ---------- Count display: the count is computed at once, then
     revealed round by round on a timer, like a real count. The timer
     runs 30 seconds for a landslide to 4 minutes for the closest race
     (a tie), based on the final head-to-head margin. */
  var countAnim = null;
  function countAnimating() { return !!countAnim; }
  function stopCountAnimation() {
    if (countAnim && countAnim.timer) clearInterval(countAnim.timer);
    countAnim = null;
  }
  function countDurationMs(count) {
    var margin = 0;
    var last = count.rounds && count.rounds[count.rounds.length - 1];
    if (last && last.remaining && last.remaining.length === 2) {
      var x = last.counts[last.remaining[0]] || 0, y = last.counts[last.remaining[1]] || 0;
      margin = Math.abs(x - y) / (count.formal || 1);
    }
    var closeness = 1 - Math.min(margin, 0.5) / 0.5;
    return Math.round((30 + closeness * 210) * 1000);
  }
  function fmtCountTime(ms) {
    var s = Math.round(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function startCountAnimation(count) {
    stopCountAnimation();
    if (!count || !count.rounds || !count.rounds.length) return;
    countAnim = { electionId: activeElection().id, totalMs: countDurationMs(count), startedAt: Date.now(), timer: null };
    countAnim.timer = setInterval(tickCountAnimation, 250);
  }
  function skipCountAnimation() {
    if (!countAnim) return;
    stopCountAnimation();
    renderCountResults();
    renderStepNav();
  }
  function tickCountAnimation() {
    if (!countAnim) return;
    var e = activeElection();
    var count = e && e.lastCount;
    if (!count || e.id !== countAnim.electionId) { stopCountAnimation(); renderCountResults(); return; }
    var elapsed = Date.now() - countAnim.startedAt;
    var total = countAnim.totalMs;
    var rounds = count.rounds.length;
    var slice = total / Math.max(rounds, 1);
    var revealed = Math.min(rounds, Math.floor(elapsed / slice));
    var finished = elapsed >= total;
    if (finished) revealed = rounds;
    var fill = document.getElementById('countBarFill');
    if (fill) fill.style.width = Math.min(100, (elapsed / total) * 100) + '%';
    var txt = document.getElementById('countProgressText');
    if (txt) txt.textContent = finished ? 'Done.' : 'Round ' + Math.min(revealed + 1, rounds) + ' of ' + rounds + '.';
    var time = document.getElementById('countProgressTime');
    if (time) time.textContent = fmtCountTime(elapsed) + ' of ' + fmtCountTime(total);
    document.querySelectorAll('#countResults .count-round').forEach(function (div) {
      if (Number(div.getAttribute('data-round')) < revealed) div.hidden = false;
    });
    if (finished) { stopCountAnimation(); renderCountResults(); renderStepNav(); }
  }

  /* ---------- Count display ---------- */
  function runCount() {
    var cands = candidates();
    if (cands.length !== electionSize()) {
      $('countResults').innerHTML = '<p class="notice notice-danger">Pick exactly ' + electionSize() + ' candidates before running the count.</p>';
      return;
    }
    var result = ballotsFromState();
    if (result.ballots.length === 0) {
      $('countResults').innerHTML = '<p class="notice notice-danger">No votes to count yet. Rank all ' + electionSize() + ' parties for at least one voter, or use \'Fill in my votes for me\'.</p>';
      $('tieBreaker').hidden = true;
      return;
    }
    var count = countPreferential(result.ballots, activeElection().candidateIds, activeElection().tieBreaks);
    activeElection().lastCount = count;
    save();
    if (showingResults) showSetup();
    startCountAnimation(count);
    renderCountResults();
    renderStepNav();
  }

  function renderCountResults() {
    var box = $('countResults');
    var tieBox = $('tieBreaker');
    tieBox.hidden = true;
    tieBox.innerHTML = '';
    var vr = $('viewResults');
    if (vr) vr.hidden = !activeElection().lastCount || countAnimating();
    var countStatus = $('countStatus');
    if (!activeElection().lastCount) { box.innerHTML = ''; if (countStatus) countStatus.textContent = ''; return; }
    var count = activeElection().lastCount;
    if (count.status === 'no-ballots') {
      box.innerHTML = '<p>No votes to count yet.</p>';
      return;
    }
    var html = '';
    html += '<p><strong>Votes counted:</strong> ' + count.formal + ' &middot; <strong>Votes that didn\'t count:</strong> ' + count.informal + '. To win, a candidate needs more than half the counted votes: more than ' + (count.formal / 2) + ' votes.</p>';
    var animating = countAnimating() && countAnim.electionId === activeElection().id;
    var revealed = Infinity;
    if (animating) {
      var sliceMs = countAnim.totalMs / Math.max(count.rounds.length, 1);
      revealed = Math.min(count.rounds.length, Math.floor((Date.now() - countAnim.startedAt) / sliceMs));
      html += '<div class="count-progress" role="status"><p><strong>Counting the votes…</strong> <span id="countProgressText">Round 1 of ' + count.rounds.length + '.</span></p>' +
        '<p class="hint">The final result will be revealed at the end of the timer.</p>' +
        '<div class="count-bar" role="progressbar" aria-label="Count progress"><div class="count-bar-fill" id="countBarFill" style="width:0%"></div></div>' +
        '<p class="hint"><span id="countProgressTime">0:00 of ' + fmtCountTime(countAnim.totalMs) + '</span> <button type="button" id="skipCount" class="btn btn-small btn-secondary">Skip to the result</button></p></div>';
    }

    count.rounds.forEach(function (round, idx) {
      html += '<div class="count-round" data-round="' + idx + '"' + (idx < revealed ? '' : ' hidden') + '>';
      html += '<h3>Round ' + round.round + '</h3>';
      html += '<div class="table-scroll"><table><thead><tr><th scope="col">Candidate</th><th scope="col">Party</th><th scope="col" class="num">Votes</th><th scope="col" class="num">Share</th><th scope="col">Status</th></tr></thead><tbody>';
      round.remaining.forEach(function (id) {
        var votes = round.counts[id] || 0;
        var pct = count.formal ? ((votes / count.formal) * 100).toFixed(1) : '0.0';
        var status = '';
        if (round.winner === id) status = 'Winner';
        else if (round.eliminated === id) status = 'Eliminated';
        html += '<tr class="' + (round.winner === id ? 'winner' : '') + '"><td>' + escapeHtml(islanderById(id) ? islanderById(id).name : id) + '</td><td>' + escapeHtml(partyFor(id).name || 'No party name') + '</td><td class="num">' + votes + '</td><td class="num">' + pct + '%</td><td>' + status + '</td></tr>';
      });
      html += '</tbody></table></div>';
      // Bar chart for this round.
      var colours = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];
      round.remaining.forEach(function (id, i) {
        var votes = round.counts[id] || 0;
        var pct = count.formal ? (votes / count.formal) * 100 : 0;
        var colour = (partyFor(id).colour || colours[i % 4]);
        html += '<div class="bar-row"><span>' + escapeHtml(islanderById(id) ? islanderById(id).name : id) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(pct, 2) + '%;background:' + escapeHtml(colour) + '"></div></div><span>' + votes + ' votes</span></div>';
      });
      if (round.majority) {
        html += '<p><strong>' + escapeHtml(candidateLabel(round.majority)) + '</strong> has more than half the votes. The count keeps going so you can see the final head-to-head.</p>';
      }
      if (round.eliminated) {
        html += '<p>Eliminated this round: <strong>' + escapeHtml(candidateLabel(round.eliminated)) + '</strong>' +
          (round.eliminatedBy === 'lookback' ? ' (they had the fewest votes in an earlier round, so they drop out first)' : round.eliminatedBy === 'choice' ? ' (you picked them to drop out)' : '') +
          '. Their ballots move to the next available preference.</p>';
      }
      html += '</div>';
    });

    if (count.status === 'tie' && count.tie) {
      var isFinal = !!count.tie.final;
      html += '<p class="notice"><strong>' + (isFinal ? 'Final two are tied.' : 'Tie for last place.') + '</strong> The count has paused. ' +
        (isFinal ? 'Both candidates have the same votes, and they were tied on every earlier round too, so the look-back could not split them.' : 'They were tied on every earlier round too, so the look-back could not split them.') +
        ' Pick what happens next.</p>';
      tieBox.hidden = false;
      tieBox.innerHTML = '';
      var tieHead = document.createElement('p');
      tieHead.innerHTML = '<strong>Tie-breaker, round ' + count.tie.round + ':</strong>';
      tieBox.appendChild(tieHead);
      var tieActions = document.createElement('div');
      tieActions.className = 'tie-actions';
      count.tie.candidates.forEach(function (id) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-small';
        btn.textContent = 'Eliminate ' + candidateLabel(id) + ' (' + (count.tie.counts[id] || 0) + ' votes)';
        btn.addEventListener('click', function () {
          activeElection().tieBreaks[String(count.tie.round)] = { eliminate: id };
          save();
          runCount();
        });
        tieActions.appendChild(btn);
      });
      var lotBtn = document.createElement('button');
      lotBtn.type = 'button';
      lotBtn.className = 'btn btn-small btn-secondary';
      lotBtn.textContent = 'Decide by lot (pick one at random)';
      lotBtn.addEventListener('click', function () {
        var pick = count.tie.candidates[Math.floor(Math.random() * count.tie.candidates.length)];
        activeElection().tieBreaks[String(count.tie.round)] = { eliminate: pick };
        save();
        runCount();
      });
      tieActions.appendChild(lotBtn);
      tieBox.appendChild(tieActions);
      if (isFinal) {
        var winHead = document.createElement('p');
        winHead.textContent = 'Or pick the winner directly:';
        tieBox.appendChild(winHead);
        var winActions = document.createElement('div');
        winActions.className = 'tie-actions';
        count.tie.candidates.forEach(function (id) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-small';
          btn.textContent = 'Pick ' + candidateLabel(id) + ' as winner';
          btn.addEventListener('click', function () {
            activeElection().tieBreaks[String(count.tie.round)] = { winner: id };
            save();
            runCount();
          });
          winActions.appendChild(btn);
        });
        tieBox.appendChild(winActions);
      }
    }

    if (count.status === 'done' && count.winner) {
      html += '<div class="count-finish"' + (revealed < count.rounds.length ? ' hidden' : '') + '>';
      var winner = islanderById(count.winner);
      var winnerParty = partyFor(count.winner);
      var title = winnerTitle();
      var island = state.islandName || 'the island';
      html += '<div class="winner-banner"' + winnerBannerStyle(winnerParty) + '>' + trophySVG() +
        (winner ? miiPhotoHTML(winner, 'large') : '') +
        '<div class="winner-text"><h3>' + icon('trophy') + ' ' + escapeHtml(winner ? winner.name : count.winner) + ' wins</h3>' +
        '<p class="winner-title-line">' + escapeHtml(title) + ' of ' + escapeHtml(island) + '</p>' +
        (winner ? shareLinkHTML(winner) : '') + '</div></div>';
      html += '<p><strong>Winner: ' + escapeHtml(winner ? winner.name : count.winner) + '</strong> (' + escapeHtml(title) + ' of ' + escapeHtml(island) + ', ' + escapeHtml(winnerParty.name || 'No party name') + '). ' +
        (winnerParty.slogan ? '“' + escapeHtml(winnerParty.slogan) + '” ' : '') +
        (winnerParty.pledge ? 'Pledge: ' + escapeHtml(withFullStop(winnerParty.pledge)) : '') + '</p>';
      // Final head-to-head: always shown, even if the winner already had
      // more than half the votes in an earlier round (VEC full distribution).
      var tcp = count.tcp;
      if (!tcp) {
        var lastRound = count.rounds[count.rounds.length - 1];
        if (lastRound && lastRound.remaining.length === 2) tcp = { candidates: lastRound.remaining, counts: lastRound.counts };
      }
      if (tcp) {
        html += '<h3>Final head-to-head</h3><p>' +
          tcp.candidates.map(function (id) {
            var v = tcp.counts[id] || 0;
            var pct = count.formal ? ((v / count.formal) * 100).toFixed(1) : '0.0';
            return escapeHtml(candidateLabel(id)) + ' ' + v + ' (' + pct + '%)';
          }).join(' vs ') + '.</p>';
      }
      html += '</div>';
    }
    box.innerHTML = html;
    if (animating) {
      var skipBtn = $('skipCount');
      if (skipBtn) skipBtn.addEventListener('click', skipCountAnimation);
      tickCountAnimation();
    }
    if (countStatus) {
      var winnerName = count.winner ? candidateLabel(count.winner) : null;
      countStatus.textContent = count.status === 'tie'
        ? 'The count has paused on a tie. Pick what happens next in the tie-breaker.'
        : (winnerName ? winnerName + ' won with ' + (count.rounds[count.rounds.length - 1].counts[count.winner] || 0) + ' votes out of ' + count.formal + '.' : 'Count finished.');
    }
    if (showingResults) renderResultsPage();
  }

  /* ---------- Mii News ---------- */
  function generateNews() {
    var cands = candidates();
    if (cands.length !== electionSize()) {
      $('newsOutput').value = 'Pick exactly ' + electionSize() + ' candidates first, then generate a bulletin.';
      $('copyNews').disabled = true;
      return;
    }
    var island = state.islandName || 'the island';
    var headline = NEWS_HEADLINES[Math.floor(Math.random() * NEWS_HEADLINES.length)];
    var lines = [];
    lines.push('MII NEWS: ' + island.toUpperCase());
    lines.push('Hello, and welcome to the Mii News bulletin for ' + island + '.');
    lines.push('');
    var title = winnerTitle();
    lines.push(title.toUpperCase() + ' RACE HEATS UP');
    lines.push('Now here is a hot topic the entire island is talking about: the ' + island + ' ' + title.toLowerCase() + ' race.');
    lines.push('Today, ' + cands.map(function (c) { return c.name; }).join(', ') + ' all announced their candidacy.');
    lines.push('');
    cands.forEach(function (c) {
      var p = partyFor(c.id);
      lines.push('- ' + c.name + ' (' + (p.name || 'No party name') + '): ' + (p.slogan ? '“' + p.slogan + '” ' : '') + (p.pledge ? 'Pledge: ' + withFullStop(p.pledge) : 'No pledge yet.'));
    });
    lines.push('');
    var first = cands[0];
    var firstParty = partyFor(first.id);
    lines.push(first.name + ' is gathering strong support from younger voters, thanks in large part to the campaign pledge to give everyone ' + (firstParty.pledge ? asSentenceFragment(firstParty.pledge) : 'something nice') + '.');
    lines.push('The other candidates were caught on live microphones saying, "Not bad. I will pledge that too." So, we guess we will all get ' + (firstParty.pledge ? asSentenceFragment(firstParty.pledge) : 'something nice') + ' no matter who wins?');
    lines.push('');
    lines.push('Whoever wins becomes the ' + title + ' of ' + island + '.');
    lines.push('');
    lines.push('ALSO TODAY: ' + headline);
    lines.push('We asked residents for their reactions. Thanks for watching, this has been Mii News.');
    lines.push('');
    lines.push('Note: this bulletin is fan-made for fun. The "Mayoral Race Heats Up" story is a random Mii News joke in Tomodachi Life: Living the Dream, not a real election in the game.');
    activeElection().newsText = lines.join('\n');
    $('newsOutput').value = activeElection().newsText;
    $('copyNews').disabled = false;
    renderStepNav();
  }

  /* ---------- Export / import / reset ---------- */
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
  }

  function resultsText() {
    var lines = [];
    lines.push('Tomodachi Life: The Political Life: Election Results');
    lines.push('Island: ' + (state.islandName || 'Unnamed Island'));
    lines.push('Election: ' + (activeElection() ? activeElection().name : 'Election 1'));
    lines.push('Winner title: ' + winnerTitle());
    lines.push('');
    candidates().forEach(function (c) {
      var p = partyFor(c.id);
      lines.push('- ' + c.name + ' (' + (p.name || 'No party name') + '): ' + (p.slogan ? '“' + p.slogan + '” ' : '') + 'Pledge: ' + (p.pledge ? withFullStop(p.pledge) : ''));
    });
    lines.push('');
    if (!activeElection().lastCount) { lines.push('No count has been run yet.'); return lines.join('\n'); }
    var count = activeElection().lastCount;
    lines.push('Votes counted: ' + count.formal + ', Votes that didn\'t count: ' + count.informal);
    count.rounds.forEach(function (round) {
      lines.push('Round ' + round.round + ': ' + round.remaining.map(function (id) {
        return candidateLabel(id) + ' ' + (round.counts[id] || 0);
      }).join(', ') + (round.eliminated ? ', eliminated: ' + candidateLabel(round.eliminated) : '') + (round.winner ? ', winner: ' + candidateLabel(round.winner) : ''));
    });
    if (count.winner) lines.push('Winner: ' + candidateLabel(count.winner) + ' (' + winnerTitle() + ' of ' + (state.islandName || 'the island') + ')');
    if (count.tcp) lines.push('Final head-to-head: ' + count.tcp.candidates.map(function (id) { return candidateLabel(id) + ' ' + (count.tcp.counts[id] || 0); }).join(' vs '));
    if (count.status === 'tie') lines.push('Count paused on a tie for last place. Use the tie-breaker in the app to continue.');
    return lines.join('\n');
  }

  function fillTypeOptions() {
    var family = $('newFamily').value;
    var select = $('newType');
    select.innerHTML = '';
    PERSONALITIES[family].forEach(function (t) {
      var opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      select.appendChild(opt);
    });
  }

  /* ---------- Wire up ---------- */
  /* ---------- Appearance: Light / Dark / System ----------
     The setting lives in step 1, Election settings. The choice is
     saved under its own key so it survives election saves and
     loads. System follows the device: the bootstrap script in
     index.html resolves it before first paint, and this listener
     keeps it in step if the device theme changes while the page
     is open. */
  var THEME_KEY = 'tlpl-theme';
  var themeMedia = (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : { matches: false, addEventListener: function () {}, addListener: function () {} };
  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; }
  }
  function applyTheme(mode) {
    var dark = mode === 'dark' || (mode === 'system' && themeMedia.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.querySelectorAll('input[name="appearance"]').forEach(function (r) { r.checked = r.value === mode; });
  }
  function initTheme() {
    applyTheme(storedTheme());
    document.querySelectorAll('input[name="appearance"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (!radio.checked) return;
        try { localStorage.setItem(THEME_KEY, radio.value); } catch (e) {}
        applyTheme(radio.value);
      });
    });
    var onSystemChange = function () { applyTheme(storedTheme()); };
    if (themeMedia.addEventListener) themeMedia.addEventListener('change', onSystemChange);
    else if (themeMedia.addListener) themeMedia.addListener(onSystemChange);
  }

  function init() {
    initTheme();
    fillTypeOptions();
    document.addEventListener('click', function (e) {
      /* A tip stays open while the user works inside its own party card,
         so they can click the slogan or pledge field and watch the
         preview update as they type. Clicking outside that card closes it. */
      var openBubble = document.querySelector('.tip-bubble:not([hidden])');
      if (!openBubble) return;
      var card = openBubble.closest('.party-card');
      if (!card || !card.contains(e.target)) closePartyTips();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePartyTips(); });
    $('newFamily').addEventListener('change', fillTypeOptions);
    $('islanderSort').addEventListener('change', function () {
      state.islanderSort = $('islanderSort').value;
      save();
      renderIslanders();
      renderVoters();
    });

    document.querySelectorAll('input[name="candidateCount"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        setCandidateCount(Number(radio.value));
        renderAll(); renderCountResults();
      });
    });
    $('winnerTitle').addEventListener('input', function () {
      activeElection().winnerTitle = $('winnerTitle').value.trim().slice(0, 40) || 'Mayor';
      save();
    });
    $('winnerTitle').addEventListener('change', function () {
      activeElection().winnerTitle = $('winnerTitle').value.trim().slice(0, 40) || 'Mayor';
      save(); renderCountResults();
    });

    $('saveIslandName').addEventListener('click', function () {
      state.islandName = $('islandName').value.trim();
      save(); renderHeader();
    });

    $('addIslanderForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('newName').value.trim();
      if (!name) return;
      if (state.islanders.length >= 70 && !editingId) {
        alertDialog('Island is full', 'Your island is full at 70 islanders, the same as in the game.');
        return;
      }
      var shareUrl = $('newShareUrl').value.trim();
      if (shareUrl && !validShareUrl(shareUrl)) {
        alertDialog('Link does not look right', 'That TomodachiShare link does not look right. Links need to start with http:// or https://');
        return;
      }
      if (shareUrl && !isTomodachiShareUrl(shareUrl) && !isShareImageUrl(shareUrl)) {
        confirmDialog('Save this link anyway?', 'That link is not a TomodachiShare link. Save it anyway?', 'Save anyway').then(function (ok) {
          if (ok) saveIslanderFromForm();
        });
        return;
      }
      saveIslanderFromForm();
    });
    function saveIslanderFromForm() {
      var name = $('newName').value.trim();
      if (!name) return;
      var level = Math.max(1, Math.min(20, parseInt($('newLevel').value, 10) || 1));
      var shareUrl = $('newShareUrl').value.trim();
      var data = {
        name: name,
        family: $('newFamily').value,
        type: $('newType').value,
        level: level,
        notes: $('newNotes').value.trim(),
        shareUrl: shareUrl
      };
      if (editingId) {
        var existing = islanderById(editingId);
        if (existing) Object.assign(existing, data);
        editingId = null;
        setIslanderSubmitLabel(false);
      } else {
        data.id = newIslanderId(name);
        state.islanders.push(data);
      }
      save();
      $('addIslanderForm').reset();
      $('newLevel').value = '1';
      $('newShareUrl').value = '';
      fillTypeOptions();
      renderAll();
    }

    $('loadDemo').addEventListener('click', function () {
      function loadDemoNow() {
        editingId = null;
        setIslanderSubmitLabel(false);
        state = demoState();
        autoFillPreferences();
        save();
        renderAll();
        runCount();
      }
      if (!state.islanders.length) { loadDemoNow(); return; }
      confirmDialog('Load the DEMO island?', 'This replaces your current island and all your elections. Export first if you want to keep them.', 'Load demo island').then(function (ok) {
        if (ok) loadDemoNow();
      });
    });

    $('clearAll').addEventListener('click', function () {
      confirmDialog('Reset everything?', 'This clears your island and all your elections.', 'Reset everything').then(function (ok) {
        if (!ok) return;
        state = emptyState();
        editingId = null;
        setIslanderSubmitLabel(false);
        save(); renderAll(); renderCountResults();
        $('newsOutput').value = '';
      });
    });

    $('resetElection').addEventListener('click', function () {
      confirmDialog('Reset this election?', 'This clears its preferences, tie-breakers, news bulletin and the last count, but keeps your islanders and candidates.', 'Reset election').then(function (ok) {
        if (!ok) return;
        activeElection().preferences = {};
        activeElection().tieBreaks = {};
        activeElection().lastCount = null;
        activeElection().newsText = '';
        activeElection().autoFillDone = false;
        save(); renderAll(); renderCountResults();
      });
    });

    function fillVotes() {
      if (!autoFillPreferences()) {
        alertDialog('Pick your candidates first', 'Pick exactly ' + electionSize() + ' candidates first.');
        return;
      }
      renderAll();
    }
    $('autoFill').addEventListener('click', fillVotes);
    $('autoFillMain').addEventListener('click', fillVotes);

    $('clearPreferences').addEventListener('click', function () {
      activeElection().preferences = {};
      activeElection().tieBreaks = {};
      activeElection().lastCount = null;
      activeElection().autoFillDone = true;
      save(); renderAll(); renderCountResults();
    });

    $('runCount').addEventListener('click', runCount);
    $('generateNews').addEventListener('click', generateNews);
    $('copyNews').addEventListener('click', function () {
      var text = $('newsOutput').value;
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { $('copyNews').innerHTML = icon('copy', 'icon-small') + ' Copied'; setTimeout(function () { $('copyNews').innerHTML = icon('copy', 'icon-small') + ' Copy my bulletin'; }, 2000); });
      } else {
        $('newsOutput').select();
        document.execCommand('copy');
      }
    });

    /* Save data and Load data at the top of the sidebar do exactly
       what Save my progress and Load saved progress do in step 7. */
    $('saveDataTop').addEventListener('click', function () { $('exportJson').click(); });
    $('loadDataTop').addEventListener('click', function () { $('importFile').click(); });

    $('exportJson').addEventListener('click', function () {
      var clean = JSON.parse(JSON.stringify(state));
      delete clean.candidateMode;
      clean.islanders.forEach(function (m) { delete m.source; delete m.isCandidate; });
      download('tomodachi-political-life.json', JSON.stringify(clean, null, 2), 'application/json');
    });

    $('exportText').addEventListener('click', function () {
      download('tomodachi-political-life-results.txt', resultsText(), 'text/plain');
    });

    $('importFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.islanders)) throw new Error('bad file');
          state = migrateState(parsed);
          save(); renderAll(); renderCountResults();
        } catch (err) {
          alertDialog('Could not open that file', 'That file could not be opened. Please choose a copy you saved from this app.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('newElection').addEventListener('click', createElection);
    $('electionList').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var action = btn.getAttribute('data-action');
      if (action === 'switch') switchElection(id);
      else if (action === 'rename') renameElection(id);
      else if (action === 'delete') deleteElection(id);
    });
    $('viewResults').addEventListener('click', showResultsPage);
    $('backToSetup').addEventListener('click', showSetup);
    $('sidebarViewResults').addEventListener('click', showResultsPage);
    $('editVotes').addEventListener('click', showVotesPage);
    $('backToSteps').addEventListener('click', showSetup);
    document.querySelectorAll('#stepList a').forEach(function (a) {
      a.addEventListener('click', function () { showSetup(); setNavOpen(false); });
    });

    /* Mobile navigation drawer: hamburger in the sticky top bar opens
       the sidebar (Elections panel and step list) as a slide-in
       drawer. Close it from the close button, the backdrop, a step
       link, or the Escape key. */
    var menuToggle = $('menuToggle');
    var menuClose = $('menuClose');
    var navBackdrop = $('navBackdrop');
    var lastNavFocus = null;
    function setNavOpen(open) {
      document.body.classList.toggle('nav-open', open);
      if (menuToggle) menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (menuToggle) menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (navBackdrop) navBackdrop.hidden = !open;
      /* While the drawer is open the page behind it is inert, so Tab
         cannot wander off behind the backdrop. Focus moves into the
         drawer on open and back to where it came from on close. */
      ['header', 'main', 'footer'].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (!el) return;
        if (open) el.setAttribute('inert', '');
        else el.removeAttribute('inert');
      });
      var sidebar = document.querySelector('.sidebar');
      if (open) {
        lastNavFocus = document.activeElement;
        if (menuClose) menuClose.focus();
      } else if (lastNavFocus && lastNavFocus.focus && sidebar && sidebar.contains(document.activeElement)) {
        lastNavFocus.focus();
        lastNavFocus = null;
      } else {
        lastNavFocus = null;
      }
    }
    /* Keep Tab inside the open drawer. */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !document.body.classList.contains('nav-open')) return;
      var sidebar = document.querySelector('.sidebar');
      if (!sidebar || !sidebar.contains(document.activeElement)) return;
      var focusables = Array.prototype.slice.call(sidebar.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (el) {
        return !el.disabled && el.offsetParent !== null;
      });
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    if (menuToggle) menuToggle.addEventListener('click', function () {
      setNavOpen(!document.body.classList.contains('nav-open'));
    });
    if (menuClose) menuClose.addEventListener('click', function () { setNavOpen(false); });
    if (navBackdrop) navBackdrop.addEventListener('click', function () { setNavOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !document.body.classList.contains('dialog-open')) setNavOpen(false);
    });

    renderAll();
  }

  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else if (typeof document !== 'undefined') init();
})();
